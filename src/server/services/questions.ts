import type { QuestionType } from "@prisma/client"
import { z } from "zod"
import type { Actor } from "@/server/actor"
import { liveOrganization, requireOrg } from "@/server/actor"
import { getDb } from "@/server/db"
import { AppError, zodMessage } from "@/server/errors"
import type { RubricCriterion } from "@/server/papers"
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

export async function createBankQuestion(actor: Actor, input: QuestionInput) {
  assertPermission(actor.role, "question.create")
  await liveOrganization(actor)
  const parsed = questionSchema.safeParse(input)
  if (!parsed.success) throw new AppError("VALIDATION", zodMessage(parsed.error))
  const data = parsed.data
  const subject = await assertCanAuthorSubject(actor, data.subjectId)
  let topicId: string | null = null
  if (data.topicId) {
    const topic = await getDb().syllabusTopic.findFirst({
      where: {
        id: data.topicId,
        organizationId: subject.organizationId,
        subjectId: subject.id,
      },
    })
    if (!topic) throw new AppError("NOT_FOUND", "Chapter not found.")
    topicId = topic.id
  }
  validateQuestionShape(data.type, data.options, data.answerKey, data.rubric, data.marks)
  return getDb().$transaction(async (tx) => {
    const question = await tx.question.create({
      data: {
        organizationId: subject.organizationId,
        subjectId: subject.id,
        topicId,
        createdById: actor.userId,
      },
    })
    await tx.questionVersion.create({
      data: {
        organizationId: subject.organizationId,
        questionId: question.id,
        version: 1,
        type: data.type,
        difficulty: data.difficulty,
        stem: data.stem,
        marks: data.marks,
        answerKey:
          data.type === "MCQ"
            ? (data.options.find((option) => option.isCorrect)?.text ?? "")
            : data.answerKey,
        explanation: data.explanation,
        rubric: data.rubric && data.rubric.length > 0 ? data.rubric : undefined,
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
    return { questionId: question.id }
  })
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
  return questions.flatMap((question) => {
    const version = question.versions[0]
    if (!version) return []
    return [
      {
        questionId: question.id,
        subjectName: question.subject.name,
        topicTitle: question.topic?.title ?? null,
        version,
      },
    ]
  })
}
