import type { QuestionType } from "@prisma/client"
import { z } from "zod"
import type { Actor } from "@/server/actor"
import { liveOrganization, requireOrg } from "@/server/actor"
import { getDb } from "@/server/db"
import { AppError, zodMessage } from "@/server/errors"
import type { RubricCriterion } from "@/server/papers"
import {
  PROGRAMMING_MARKS,
  PROGRAMMING_RUBRIC,
  programmingAnswerKey,
  programmingStem,
  type ProgrammingCase,
  type ProgrammingQuestion,
} from "@/server/programming-catalog"
import { assertPermission } from "@/server/permissions"

const questionSchema = z.object({
  subjectId: z.uuid(),
  topicId: z.string().optional(),
  type: z.enum(["MCQ", "SHORT", "DESCRIPTIVE"]),
  difficulty: z.enum(["easy", "moderate", "hard"]),
  stem: z.string().trim().min(8, "Write the question.").max(4000),
  marks: z.coerce.number().int().min(1).max(20),
  answerKey: z.string().trim().max(4000).optional().default(""),
  explanation: z.string().trim().max(4000).optional().default(""),
  options: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(500),
        isCorrect: z.boolean(),
      }),
    )
    .max(4)
    .optional()
    .default([]),
  rubric: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(80),
        maximumMarks: z.number().int().min(1).max(20),
        detail: z.string().trim().min(2).max(500),
      }),
    )
    .optional(),
})

export type QuestionInput = z.input<typeof questionSchema>

async function assertCanAuthorSubject(actor: Actor, subjectId: string) {
  const organizationId = requireOrg(actor)
  const subject = await getDb().subject.findFirst({
    where: { id: subjectId, organizationId },
  })
  if (!subject) throw new AppError("NOT_FOUND", "Subject not found.")
  if (actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR") {
    const taught = await getDb().teacherAssignment.findFirst({
      where: {
        organizationId,
        userId: actor.userId,
        classSubject: { subjectId },
      },
    })
    if (!taught) {
      throw new AppError("FORBIDDEN", "You do not teach this subject.")
    }
  }
  return subject
}

function prefixed(label: string, message: string) {
  return label ? `${label}: ${message}` : message
}

function failLabeled(label: string, error: unknown): never {
  if (error instanceof AppError) throw new AppError(error.code, prefixed(label, error.message))
  throw error
}

export async function createBankQuestions(actor: Actor, inputs: QuestionInput[], noun = "Question") {
  assertPermission(actor.role, "question.create")
  await liveOrganization(actor)
  if (inputs.length < 1 || inputs.length > 20) {
    throw new AppError("VALIDATION", `Add between 1 and 20 ${noun === "Program" ? "programs" : "questions"}.`)
  }
  const prepared: {
    data: z.infer<typeof questionSchema>
    organizationId: string
    subjectId: string
    topicId: string | null
  }[] = []
  for (const [index, input] of inputs.entries()) {
    const label = inputs.length > 1 ? `${noun} ${index + 1}` : ""
    const parsed = questionSchema.safeParse(input)
    if (!parsed.success) throw new AppError("VALIDATION", prefixed(label, zodMessage(parsed.error)))
    let subject: Awaited<ReturnType<typeof assertCanAuthorSubject>>
    try {
      subject = await assertCanAuthorSubject(actor, parsed.data.subjectId)
    } catch (error) {
      failLabeled(label, error)
    }
    let topicId: string | null = null
    if (parsed.data.topicId) {
      const topic = await getDb().syllabusTopic.findFirst({
        where: {
          id: parsed.data.topicId,
          organizationId: subject.organizationId,
          subjectId: subject.id,
        },
      })
      if (!topic) throw new AppError("NOT_FOUND", prefixed(label, "Chapter not found."))
      topicId = topic.id
    }
    try {
      validateQuestionShape(
        parsed.data.type,
        parsed.data.options,
        parsed.data.answerKey,
        parsed.data.rubric,
        parsed.data.marks,
      )
    } catch (error) {
      failLabeled(label, error)
    }
    prepared.push({
      data: parsed.data,
      organizationId: subject.organizationId,
      subjectId: subject.id,
      topicId,
    })
  }
  const questionIds = await getDb().$transaction(async (tx) => {
    const ids: string[] = []
    for (const item of prepared) {
      const question = await tx.question.create({
        data: {
          organizationId: item.organizationId,
          subjectId: item.subjectId,
          topicId: item.topicId,
          createdById: actor.userId,
        },
      })
      await tx.questionVersion.create({
        data: {
          organizationId: item.organizationId,
          questionId: question.id,
          version: 1,
          type: item.data.type,
          difficulty: item.data.difficulty,
          stem: item.data.stem,
          marks: item.data.marks,
          answerKey:
            item.data.type === "MCQ"
              ? (item.data.options.find((option) => option.isCorrect)?.text ?? "")
              : item.data.answerKey,
          explanation: item.data.explanation,
          rubric: item.data.rubric && item.data.rubric.length > 0 ? item.data.rubric : undefined,
          source: "bank",
          options:
            item.data.type === "MCQ"
              ? {
                  create: item.data.options.map((option, index) => ({
                    label: String.fromCharCode(65 + index),
                    text: option.text,
                    isCorrect: option.isCorrect,
                    sortOrder: index,
                  })),
                }
              : undefined,
        },
      })
      ids.push(question.id)
    }
    return ids
  })
  return { questionIds, count: questionIds.length }
}

export async function createBankQuestion(actor: Actor, input: QuestionInput) {
  const created = await createBankQuestions(actor, [input])
  return { questionId: created.questionIds[0]! }
}

export function parseCaseLines(text: string, label: string): ProgrammingCase[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const rows: ProgrammingCase[] = []
  for (const [index, line] of lines.entries()) {
    const bar = line.indexOf("|")
    const input = bar === -1 ? "" : line.slice(0, bar).trim()
    const expected = bar === -1 ? "" : line.slice(bar + 1).trim()
    if (!input || !expected) {
      throw new AppError(
        "VALIDATION",
        `${label}, line ${index + 1}: write the input, a vertical bar, then the expected result.`,
      )
    }
    if (input.length > 200 || expected.length > 200) {
      throw new AppError(
        "VALIDATION",
        `${label}, line ${index + 1}: keep the input and the expected result under 200 characters.`,
      )
    }
    rows.push({ input, expected })
  }
  return rows
}

const programSchema = z.object({
  subjectId: z.uuid(),
  topicId: z.uuid("Choose a chapter."),
  title: z.string().trim().min(2, "Enter a title.").max(80),
  prompt: z.string().trim().min(8, "Write the question.").max(2000),
  functionName: z
    .string()
    .trim()
    .regex(/^[A-Za-z_][A-Za-z0-9_]{0,39}$/, "Use a letter or underscore, then letters, numbers, or underscores."),
  marks: z.coerce.number().int().min(1).max(20),
  sample: z.string().trim().min(3, "Write a sample answer.").max(3000),
})

export type ProgramDraft = {
  subjectId: string
  topicId: string
  title: string
  prompt: string
  functionName: string
  marks: number
  samples: ProgrammingCase[]
  hidden: ProgrammingCase[]
  sample: string
}

function programBankInput(draft: ProgramDraft): QuestionInput {
  const parsed = programSchema.safeParse(draft)
  if (!parsed.success) throw new AppError("VALIDATION", zodMessage(parsed.error))
  if (draft.samples.length < 1) {
    throw new AppError("VALIDATION", "Add at least one sample case. Write the input, a vertical bar, then the expected result.")
  }
  const seen = new Set<string>()
  for (const row of [...draft.samples, ...draft.hidden]) {
    if (seen.has(row.input)) {
      throw new AppError("VALIDATION", `The input ${row.input} is listed twice.`)
    }
    seen.add(row.input)
  }
  const data = parsed.data
  const question: ProgrammingQuestion = {
    chapter: "custom",
    title: data.title,
    prompt: `${data.title}\n\n${data.prompt}`,
    rule: `Write a function named ${data.functionName}. Return the value. Do not print it.`,
    examples: draft.samples,
    cases: [...draft.samples, ...draft.hidden],
    sample: data.sample,
  }
  const stem = programmingStem(question)
  const answerKey = `Function: ${data.functionName}\n\n${programmingAnswerKey(question)}`
  if (stem.length > 4000) throw new AppError("VALIDATION", "Shorten the question or the sample cases.")
  if (answerKey.length > 4000) throw new AppError("VALIDATION", "Shorten the sample answer or the hidden cases.")
  return {
    subjectId: data.subjectId,
    topicId: data.topicId,
    type: "DESCRIPTIVE",
    difficulty: "moderate",
    stem,
    marks: data.marks,
    answerKey,
    explanation: "Mark the program from the cases. The sample is a reference and is not executed.",
    rubric: data.marks === PROGRAMMING_MARKS ? PROGRAMMING_RUBRIC.map((item) => ({ ...item })) : undefined,
  }
}

export function programQuestionInput(draft: ProgramDraft) {
  return programBankInput(draft)
}

export function readStoredProgram(stem: string, answerKey: string) {
  const name = /^Function:\s*([A-Za-z_][A-Za-z0-9_]*)/.exec(answerKey.trim())?.[1]
  if (!name) return null
  const exampleSplit = stem.split("\n\nExamples\n")
  if (exampleSplit.length < 2) return null
  const head = exampleSplit[0] ?? ""
  const ruleAt = head.lastIndexOf(`\n\nWrite a function named ${name}.`)
  if (ruleAt < 0) return null
  const titleAndPrompt = head.slice(0, ruleAt).trim()
  const [title, ...rest] = titleAndPrompt.split("\n\n")
  const prompt = rest.join("\n\n").trim()
  if (!title || title.length < 2 || prompt.length < 8) return null
  const exampleBlock = (exampleSplit[1] ?? "").split("\n\n")[0] ?? ""
  const samples = caseBlock(exampleBlock)
  const body = answerKey.replace(/^Function:\s*\S+\s*\n\n/, "")
  const hiddenMatch = /\n\nHidden cases(?:\n|$)/.exec(body)
  if (!hiddenMatch || samples.length < 1) return null
  const beforeHidden = body.slice(0, hiddenMatch.index)
  const sampleStart = beforeHidden.indexOf("\n\n")
  if (sampleStart < 0) return null
  const sample = beforeHidden.slice(sampleStart + 2).replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim()
  const hidden = caseBlock(body.slice(hiddenMatch.index + hiddenMatch[0].length))
  if (sample.length < 3) return null
  return { title: title.trim(), prompt, functionName: name, samples, hidden, sample }
}

function caseBlock(text: string): ProgrammingCase[] {
  const rows: ProgrammingCase[] = []
  for (const line of text.split("\n")) {
    if (!line.startsWith("- Input ")) continue
    const rest = line.slice("- Input ".length)
    const arrow = rest.indexOf(" → ")
    if (arrow <= 0) return []
    rows.push({ input: rest.slice(0, arrow).trim(), expected: rest.slice(arrow + 3).trim() })
  }
  return rows
}

export async function createProgrammingQuestions(actor: Actor, drafts: ProgramDraft[]) {
  if (drafts.length < 1 || drafts.length > 20) {
    throw new AppError("VALIDATION", "Add between 1 and 20 programs.")
  }
  const inputs: QuestionInput[] = []
  for (const [index, draft] of drafts.entries()) {
    const label = drafts.length > 1 ? `Program ${index + 1}` : ""
    try {
      inputs.push(programQuestionInput(draft))
    } catch (error) {
      failLabeled(label, error)
    }
  }
  return createBankQuestions(actor, inputs, "Program")
}

function validateQuestionShape(
  type: QuestionType,
  options: { text: string; isCorrect: boolean }[],
  answerKey: string,
  rubric: RubricCriterion[] | undefined,
  marks: number,
) {
  if (type === "MCQ") {
    if (options.length !== 4) {
      throw new AppError("VALIDATION", "An MCQ needs exactly four options.")
    }
    if (options.filter((option) => option.isCorrect).length !== 1) {
      throw new AppError("VALIDATION", "Mark exactly one correct option.")
    }
  } else if (answerKey.trim().length < 3) {
    throw new AppError("VALIDATION", "Write an answer key.")
  }
  if (rubric && rubric.length > 0) {
    const sum = rubric.reduce((total, item) => total + item.maximumMarks, 0)
    if (sum !== marks) {
      throw new AppError(
        "VALIDATION",
        `Rubric marks add up to ${sum}, not ${marks}.`,
      )
    }
  }
}

export async function listBank(actor: Actor, subjectId?: string) {
  assertPermission(actor.role, "question.view")
  const organizationId = requireOrg(actor)
  const taught =
    actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR"
      ? await getDb().teacherAssignment.findMany({
          where: { organizationId, userId: actor.userId },
          include: { classSubject: true },
        })
      : null
  const subjectIds = taught
    ? [...new Set(taught.map((row) => row.classSubject.subjectId))]
    : null
  if (subjectId && subjectIds && !subjectIds.includes(subjectId)) {
    throw new AppError("FORBIDDEN", "You do not teach this subject.")
  }
  const questions = await getDb().question.findMany({
    where: {
      organizationId,
      ...(subjectId
        ? { subjectId }
        : subjectIds
          ? { subjectId: { in: subjectIds } }
          : {}),
    },
    include: {
      subject: true,
      topic: true,
      versions: {
        orderBy: { version: "desc" },
        take: 1,
        include: { options: { orderBy: { sortOrder: "asc" } } },
      },
    },
    orderBy: { updatedAt: "desc" },
  })
  const ids = questions.map((question) => question.id)
  const used =
    ids.length === 0
      ? []
      : await getDb().examQuestion.findMany({
          where: { questionVersion: { questionId: { in: ids } } },
          select: { questionVersion: { select: { questionId: true } } },
        })
  const onPaper = new Set(used.map((row) => row.questionVersion.questionId))
  return questions.flatMap((question) => {
    const version = question.versions[0]
    if (!version) return []
    return [
      {
        questionId: question.id,
        subjectId: question.subjectId,
        subjectName: question.subject.name,
        topicTitle: question.topic?.title ?? null,
        onPaper: onPaper.has(question.id),
        version,
      },
    ]
  })
}

export async function getBankQuestion(actor: Actor, questionId: string) {
  assertPermission(actor.role, "question.edit")
  await liveOrganization(actor)
  const organizationId = requireOrg(actor)
  const question = await getDb().question.findFirst({
    where: { id: questionId, organizationId },
    include: {
      subject: true,
      topic: true,
      versions: {
        orderBy: { version: "desc" },
        take: 1,
        include: { options: { orderBy: { sortOrder: "asc" } } },
      },
    },
  })
  if (!question) throw new AppError("NOT_FOUND", "Question not found.")
  await assertCanAuthorSubject(actor, question.subjectId)
  const version = question.versions[0]
  if (!version) throw new AppError("NOT_FOUND", "Question not found.")
  return {
    questionId: question.id,
    subjectId: question.subjectId,
    subjectName: question.subject.name,
    subjectCode: question.subject.code,
    topicId: question.topicId ?? "",
    version,
    program: readStoredProgram(version.stem, version.answerKey),
  }
}

export async function updateBankQuestion(actor: Actor, questionId: string, input: QuestionInput) {
  assertPermission(actor.role, "question.edit")
  await liveOrganization(actor)
  const organizationId = requireOrg(actor)
  const parsed = questionSchema.safeParse(input)
  if (!parsed.success) throw new AppError("VALIDATION", zodMessage(parsed.error))
  const data = parsed.data
  const question = await getDb().question.findFirst({
    where: { id: questionId, organizationId },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  })
  if (!question) throw new AppError("NOT_FOUND", "Question not found.")
  const subject = await assertCanAuthorSubject(actor, question.subjectId)
  if (data.subjectId !== question.subjectId) {
    throw new AppError("VALIDATION", "Keep this question in the same subject.")
  }
  let topicId: string | null = null
  if (data.topicId) {
    const topic = await getDb().syllabusTopic.findFirst({
      where: { id: data.topicId, organizationId: subject.organizationId, subjectId: subject.id },
    })
    if (!topic) throw new AppError("NOT_FOUND", "Chapter not found.")
    topicId = topic.id
  }
  const previous = question.versions[0]
  let rubric = data.rubric
  if ((!rubric || rubric.length === 0) && previous && previous.marks === data.marks && Array.isArray(previous.rubric)) {
    rubric = previous.rubric as RubricCriterion[]
  }
  validateQuestionShape(data.type, data.options, data.answerKey, rubric, data.marks)
  const nextVersion = (previous?.version ?? 0) + 1
  await getDb().$transaction(async (tx) => {
    await tx.question.update({
      where: { id: question.id },
      data: { topicId },
    })
    await tx.questionVersion.create({
      data: {
        organizationId,
        questionId: question.id,
        version: nextVersion,
        type: data.type,
        difficulty: data.difficulty,
        stem: data.stem,
        marks: data.marks,
        answerKey:
          data.type === "MCQ" ? (data.options.find((option) => option.isCorrect)?.text ?? "") : data.answerKey,
        explanation: data.explanation,
        rubric: rubric && rubric.length > 0 ? rubric : undefined,
        source: "bank",
        options:
          data.type === "MCQ"
            ? {
                create: data.options.map((option, index) => ({
                  label: String.fromCharCode(65 + index),
                  text: option.text,
                  isCorrect: option.isCorrect,
                  sortOrder: index,
                })),
              }
            : undefined,
      },
    })
  })
  return { questionId: question.id }
}

export async function deleteBankQuestion(actor: Actor, questionId: string) {
  assertPermission(actor.role, "question.edit")
  await liveOrganization(actor)
  const organizationId = requireOrg(actor)
  const question = await getDb().question.findFirst({
    where: { id: questionId, organizationId },
  })
  if (!question) throw new AppError("NOT_FOUND", "Question not found.")
  await assertCanAuthorSubject(actor, question.subjectId)
  const used = await getDb().examQuestion.count({
    where: { questionVersion: { questionId: question.id } },
  })
  if (used > 0) {
    throw new AppError("VALIDATION", "A paper still uses this question, so it cannot be removed.")
  }
  await getDb().question.delete({ where: { id: question.id } })
}
