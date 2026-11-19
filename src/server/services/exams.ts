import type { Prisma, QuestionType } from "@prisma/client"
import { z } from "zod"
import { draftIdentity } from "@/server/ai/provider"
import type { Actor, Tx } from "@/server/actor"
import { liveOrganization, requireOrg } from "@/server/actor"
import { writeAudit } from "@/server/audit"
import { getDb } from "@/server/db"
import { AppError, zodMessage } from "@/server/errors"
import {
  SECTION_META,
  buildBlueprint,
  draftQuestion,
  pickForSlots,
  validatePaper,
  type PaperCheckQuestion,
  type SectionKey,
} from "@/server/papers"
import { assertPermission, roleHas } from "@/server/permissions"
import type { SittingRules } from "@/lib/sitting"
import { formatWhen } from "@/lib/format"
import { parseKolkata } from "@/lib/time"
import {
  controllerExamHref,
  notifyPaperEvent,
  studentExamHref,
  teacherPaperHref,
} from "@/server/services/notifications"
import { dispatchResults } from "@/server/services/result-release"
import { gradeSubmittedAttempt } from "@/server/services/grading"
import { purgeExpiredScripts } from "@/server/services/retention"
import { generateProgrammingDraft } from "@/server/services/programming"
import { saveSittingRules } from "@/server/services/sitting"
import { PROGRAMMING_SUBJECT } from "@/server/programming-catalog"

const generateSchema = z.object({
  classSectionId: z.uuid(),
  subjectId: z.uuid(),
  topicIds: z.array(z.uuid()).min(1, "Choose at least one chapter."),
  title: z.string().trim().min(3, "Name the paper.").max(140),
  totalMarks: z.coerce.number().int().min(1).max(100),
  durationMinutes: z.coerce.number().int().min(5).max(240),
  difficulty: z.enum(["easy", "moderate", "hard"]),
  language: z.string().trim().min(2).max(12).default("en"),
})

export type GenerateInput = z.input<typeof generateSchema>

const authoringInclude = {
  subject: true,
  classSection: true,
  academicYear: true,
  topics: { include: { topic: true } },
  sections: { orderBy: { sortOrder: "asc" as const } },
  items: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      section: true,
      questionVersion: {
        include: { options: { orderBy: { sortOrder: "asc" as const } } },
      },
    },
  },
} satisfies Prisma.ExamInclude

async function assertAssignedTeacher(
  actor: Actor,
  exam: { organizationId: string; classSectionId: string; subjectId: string },
) {
  const offering = await getDb().classSubject.findFirst({
    where: {
      organizationId: exam.organizationId,
      classSectionId: exam.classSectionId,
      subjectId: exam.subjectId,
    },
  })
  if (!offering) throw new AppError("NOT_FOUND", "Class subject not found.")
  const assigned = await getDb().teacherAssignment.findFirst({
    where: {
      organizationId: exam.organizationId,
      userId: actor.userId,
      classSubjectId: offering.id,
    },
  })
  if (!assigned) {
    throw new AppError(
      "FORBIDDEN",
      "You are not assigned to this class and subject.",
    )
  }
}

function toCheck(
  item: Prisma.ExamGetPayload<{ include: typeof authoringInclude }>["items"][number],
): PaperCheckQuestion {
  const rubric = Array.isArray(item.questionVersion.rubric)
    ? (item.questionVersion.rubric as { maximumMarks: number }[])
    : null
  return {
    stem: item.questionVersion.stem,
    type: item.questionVersion.type,
    marks: item.marks,
    answerKey: item.questionVersion.answerKey,
    source: item.questionVersion.source,
    topicId: item.questionVersion.questionId ? null : null,
    options: item.questionVersion.options.map((option) => ({
      text: option.text,
      isCorrect: option.isCorrect,
    })),
    rubric,
  }
}

async function loadAuthoring(actor: Actor, examId: string) {
  const organizationId = requireOrg(actor)
  const exam = await getDb().exam.findFirst({
    where: { id: examId, organizationId },
    include: authoringInclude,
  })
  if (!exam) throw new AppError("NOT_FOUND", "Exam not found.")
  return exam
}

function withTopics(
  exam: Prisma.ExamGetPayload<{ include: typeof authoringInclude }>,
) {
  const topicByQuestion = new Map<string, string | null>()
  return getDb()
    .question.findMany({
      where: {
        id: {
          in: exam.items.map((item) => item.questionVersion.questionId),
        },
      },
      select: { id: true, topicId: true },
    })
    .then((rows) => {
      for (const row of rows) topicByQuestion.set(row.id, row.topicId)
      const questions = exam.items.map((item) => {
        const check = toCheck(item)
        check.topicId = topicByQuestion.get(item.questionVersion.questionId) ?? null
        return check
      })
      return {
        exam,
        validation: validatePaper(questions, exam.totalMarks),
        topicByQuestion,
      }
    })
}

export async function generatePaper(actor: Actor, input: GenerateInput) {
  assertPermission(actor.role, "paper.generate")
  const organization = await liveOrganization(actor)
  const parsed = generateSchema.safeParse(input)
  if (!parsed.success) throw new AppError("VALIDATION", zodMessage(parsed.error))
  const data = parsed.data
  await assertAssignedTeacher(actor, {
    organizationId: organization.id,
    classSectionId: data.classSectionId,
    subjectId: data.subjectId,
  })
  const classSection = await getDb().classSection.findFirst({
    where: { id: data.classSectionId, organizationId: organization.id },
  })
  if (!classSection) throw new AppError("NOT_FOUND", "Class not found.")
  const topics = await getDb().syllabusTopic.findMany({
    where: {
      organizationId: organization.id,
      subjectId: data.subjectId,
      id: { in: data.topicIds },
    },
  })
  if (topics.length !== data.topicIds.length) {
    throw new AppError("NOT_FOUND", "One or more chapters are not in this subject.")
  }
  const subject = await getDb().subject.findFirst({
    where: { id: data.subjectId, organizationId: organization.id },
  })
  if (subject?.code === PROGRAMMING_SUBJECT.code) {
    const examId = await generateProgrammingDraft(actor, {
      organizationId: organization.id,
      classSection,
      subjectId: subject.id,
      topics,
      title: data.title,
      durationMinutes: data.durationMinutes,
      difficulty: data.difficulty,
      language: data.language,
    })
    return { examId }
  }
  const slots = buildBlueprint(data.totalMarks)
  const versions = await getDb().questionVersion.findMany({
    where: {
      organizationId: organization.id,
      question: {
        subjectId: data.subjectId,
        topicId: { in: data.topicIds },
      },
    },
    orderBy: [{ version: "desc" }, { createdAt: "asc" }],
  })
  const latest = new Map<string, (typeof versions)[number]>()
  for (const version of versions) {
    if (!latest.has(version.questionId)) latest.set(version.questionId, version)
  }
  const picked = pickForSlots(
    [...latest.values()].map((version) => ({
      questionId: version.questionId,
      versionId: version.id,
      type: version.type,
      marks: version.marks,
      difficulty: version.difficulty,
    })),
    slots,
    data.difficulty,
  )
  const identity = draftIdentity()
  const examId = await getDb().$transaction(async (tx) => {
    const exam = await tx.exam.create({
      data: {
        organizationId: organization.id,
        academicYearId: classSection.academicYearId,
        classSectionId: classSection.id,
        subjectId: data.subjectId,
        title: data.title,
        status: "DRAFT",
        durationMinutes: data.durationMinutes,
        totalMarks: data.totalMarks,
        language: data.language,
        difficulty: data.difficulty,
        generationModel: identity.model,
        instructions:
          "The server keeps the clock. Objective items are marked from the answer key. Longer answers stay as suggestions until a teacher confirms them.",
        generationMeta: {
          engine: identity.model,
          provider: identity.provider,
          topicIds: data.topicIds,
          difficulty: data.difficulty,
          language: data.language,
        },
        createdById: actor.userId,
      },
    })
    await tx.aiRun.create({
      data: {
        organizationId: organization.id,
        purpose: "paper.draft",
        provider: identity.provider,
        model: identity.model,
        targetType: "exam",
        targetId: exam.id,
      },
    })
    await tx.examTopic.createMany({
      data: topics.map((topic) => ({ examId: exam.id, topicId: topic.id })),
    })
    const sectionIds = new Map<SectionKey, string>()
    const usedSections = [...new Set(slots.map((slot) => slot.section))]
    for (const key of usedSections) {
      const section = await tx.examSection.create({
        data: {
          examId: exam.id,
          title: SECTION_META[key].title,
          instructions: SECTION_META[key].instructions,
          sortOrder: key === "A" ? 0 : key === "B" ? 1 : 2,
        },
      })
      sectionIds.set(key, section.id)
    }
    for (const [index, pick] of picked.entries()) {
      const versionId = pick.chosen
        ? await snapshotVersion(tx, pick.chosen.versionId, organization.id)
        : await createDraftVersion(tx, {
            organizationId: organization.id,
            actorId: actor.userId,
            subjectId: data.subjectId,
            language: data.language,
            difficulty: data.difficulty,
            draft: draftQuestion(
              pick.slot,
              topics[index % topics.length] ?? null,
              index,
            ),
          })
      await tx.examQuestion.create({
        data: {
          examId: exam.id,
          sectionId: sectionIds.get(pick.slot.section)!,
          questionVersionId: versionId,
          sortOrder: index,
          marks: pick.slot.marks,
        },
      })
    }
    return exam.id
  })
  return { examId }
}

async function snapshotVersion(
  tx: Tx,
  versionId: string,
  organizationId: string,
) {
  const source = await tx.questionVersion.findFirst({
    where: { id: versionId, organizationId },
    include: { options: { orderBy: { sortOrder: "asc" } } },
  })
  if (!source) throw new AppError("NOT_FOUND", "Question not found.")
  const max = await tx.questionVersion.aggregate({
    where: { questionId: source.questionId },
    _max: { version: true },
  })
  const copy = await tx.questionVersion.create({
    data: {
      organizationId,
      questionId: source.questionId,
      version: (max._max.version ?? 0) + 1,
      type: source.type,
      difficulty: source.difficulty,
      stem: source.stem,
      marks: source.marks,
      answerKey: source.answerKey,
      explanation: source.explanation,
      rubric: source.rubric ?? undefined,
      language: source.language,
      source: "bank",
      options: {
        create: source.options.map((option) => ({
          label: option.label,
          text: option.text,
          isCorrect: option.isCorrect,
          sortOrder: option.sortOrder,
        })),
      },
    },
  })
  return copy.id
}

async function createDraftVersion(
  tx: Tx,
  input: {
    organizationId: string
    actorId: string
    subjectId: string
    language: string
    difficulty: string
    draft: ReturnType<typeof draftQuestion>
  },
) {
  const question = await tx.question.create({
    data: {
      organizationId: input.organizationId,
      subjectId: input.subjectId,
      topicId: input.draft.topicId,
      createdById: input.actorId,
    },
  })
  const version = await tx.questionVersion.create({
    data: {
      organizationId: input.organizationId,
      questionId: question.id,
      version: 1,
      type: input.draft.type,
      difficulty: input.difficulty,
      stem: input.draft.stem,
      marks: input.draft.marks,
      answerKey: input.draft.answerKey,
      explanation: input.draft.explanation,
      rubric: input.draft.rubric ?? undefined,
      language: input.language,
      source: "generated",
      options: {
        create: input.draft.options.map((option, index) => ({
          label: String.fromCharCode(65 + index),
          text: option.text,
          isCorrect: option.isCorrect,
          sortOrder: index,
        })),
      },
    },
  })
  return version.id
}

const editSchema = z.object({
  stem: z.string().trim().min(8).max(4000),
  marks: z.coerce.number().int().min(1).max(20),
  answerKey: z.string().trim().max(4000).optional().default(""),
  explanation: z.string().trim().max(4000).optional().default(""),
  options: z
    .array(z.object({ text: z.string().trim().min(1).max(500), isCorrect: z.boolean() }))
    .max(4)
    .optional()
    .default([]),
})

export async function updateExamQuestion(
  actor: Actor,
  examQuestionId: string,
  input: z.input<typeof editSchema>,
) {
  assertPermission(actor.role, "paper.edit")
  await liveOrganization(actor)
  const parsed = editSchema.safeParse(input)
  if (!parsed.success) throw new AppError("VALIDATION", zodMessage(parsed.error))
  const item = await getDb().examQuestion.findFirst({
    where: {
      id: examQuestionId,
      exam: { organizationId: requireOrg(actor) },
    },
    include: { exam: true, questionVersion: { include: { options: true } } },
  })
  if (!item) throw new AppError("NOT_FOUND", "Question not found.")
  if (item.exam.status !== "DRAFT") {
    throw new AppError("VALIDATION", "Only a draft paper can be edited.")
  }
  await assertAssignedTeacher(actor, item.exam)
  const data = parsed.data
  if (item.questionVersion.type === "MCQ") {
    if (data.options.length !== 4 || data.options.filter((option) => option.isCorrect).length !== 1) {
      throw new AppError("VALIDATION", "An MCQ needs four options and one correct answer.")
    }
  } else if ((data.answerKey ?? "").trim().length < 3) {
    throw new AppError("VALIDATION", "Write an answer key.")
  }
  await getDb().$transaction(async (tx) => {
    const shared = await tx.examQuestion.count({
      where: { questionVersionId: item.questionVersionId, NOT: { id: item.id } },
    })
    let versionId = item.questionVersionId
    if (shared > 0 || item.questionVersion.frozen) {
      versionId = await snapshotVersion(tx, item.questionVersionId, item.exam.organizationId)
    }
    await tx.questionVersion.update({
      where: { id: versionId },
      data: {
        stem: data.stem,
        marks: data.marks,
        answerKey:
          item.questionVersion.type === "MCQ"
            ? data.options.find((option) => option.isCorrect)?.text ?? ""
            : data.answerKey,
        explanation: data.explanation,
        source: "bank",
      },
    })
    if (item.questionVersion.type === "MCQ") {
      await tx.questionOption.deleteMany({
        where: { questionVersionId: versionId },
      })
      await tx.questionOption.createMany({
        data: data.options.map((option, index) => ({
          questionVersionId: versionId,
          label: String.fromCharCode(65 + index),
          text: option.text,
          isCorrect: option.isCorrect,
          sortOrder: index,
        })),
      })
    }
    await tx.examQuestion.update({
      where: { id: item.id },
      data: { questionVersionId: versionId, marks: data.marks },
    })
  })
}

export async function regenerateExamQuestion(actor: Actor, examQuestionId: string) {
  assertPermission(actor.role, "paper.edit")
  const organization = await liveOrganization(actor)
  const item = await getDb().examQuestion.findFirst({
    where: { id: examQuestionId, exam: { organizationId: organization.id } },
    include: {
      exam: { include: { topics: { include: { topic: true } }, items: { include: { questionVersion: true } } } },
      questionVersion: true,
    },
  })
  if (!item) throw new AppError("NOT_FOUND", "Question not found.")
  if (item.exam.status !== "DRAFT") {
    throw new AppError("VALIDATION", "Only a draft question can be replaced.")
  }
  await assertAssignedTeacher(actor, item.exam)
  const blocked = new Set(
    item.exam.items.map((row) => row.questionVersion.questionId),
  )
  const versions = await getDb().questionVersion.findMany({
    where: {
      organizationId: organization.id,
      marks: item.marks,
      type: item.questionVersion.type,
      source: "bank",
      question: { subjectId: item.exam.subjectId },
    },
    orderBy: { version: "desc" },
  })
  const latest = new Map<string, (typeof versions)[number]>()
  for (const version of versions) {
    if (!latest.has(version.questionId)) latest.set(version.questionId, version)
  }
  const candidate = [...latest.values()].find(
    (version) => !blocked.has(version.questionId),
  )
  const topic = item.exam.topics[0]?.topic ?? null
  await getDb().$transaction(async (tx) => {
    const versionId = candidate
      ? await snapshotVersion(tx, candidate.id, organization.id)
      : await createDraftVersion(tx, {
          organizationId: organization.id,
          actorId: actor.userId,
          subjectId: item.exam.subjectId,
          language: item.exam.language,
          difficulty: item.exam.difficulty,
          draft: draftQuestion(
            {
              type: item.questionVersion.type,
              marks: item.marks,
              section: "A",
            },
            topic,
            item.sortOrder,
          ),
        })
    await tx.examQuestion.update({
      where: { id: item.id },
      data: { questionVersionId: versionId },
    })
  })
}

async function requireDraftValidation(actor: Actor, examId: string) {
  const exam = await loadAuthoring(actor, examId)
  await assertAssignedTeacher(actor, exam)
  const view = await withTopics(exam)
  if (view.validation.errors.length > 0) {
    throw new AppError(
      "VALIDATION",
      view.validation.errors[0] ?? "Fix the paper before sending it for review.",
    )
  }
  return exam
}

export async function submitForReview(actor: Actor, examId: string) {
  assertPermission(actor.role, "paper.submit_review")
  await liveOrganization(actor)
  const exam = await requireDraftValidation(actor, examId)
  if (exam.status !== "DRAFT") {
    throw new AppError("VALIDATION", "Only a draft can be sent for review.")
  }
  await getDb().$transaction(async (tx) => {
    await tx.exam.update({
      where: { id: exam.id },
      data: { status: "IN_REVIEW" },
    })
    await writeAudit(tx, {
      organizationId: exam.organizationId,
      actorId: actor.userId,
      action: "paper.submit_review",
      targetType: "exam",
      targetId: exam.id,
    })
    await notifyPaperEvent(tx, exam, {
      kind: "paper.submitted",
      teachers: {
        title: "Sent for approval",
        body: `${exam.title} is with the examination controller.`,
        href: teacherPaperHref(exam.id),
      },
      controllers: {
        title: "Paper waiting for approval",
        body: `${exam.title} is ready for you to approve.`,
        href: controllerExamHref(exam.id),
      },
    })
  })
}

export async function withdrawToDraft(actor: Actor, examId: string) {
  assertPermission(actor.role, "paper.edit")
  await liveOrganization(actor)
  const exam = await loadAuthoring(actor, examId)
  await assertAssignedTeacher(actor, exam)
  if (exam.status !== "IN_REVIEW") {
    throw new AppError("VALIDATION", "Only a paper in review can be withdrawn.")
  }
  await getDb().$transaction(async (tx) => {
    await tx.exam.update({
      where: { id: exam.id },
      data: { status: "DRAFT" },
    })
    await notifyPaperEvent(tx, exam, {
      kind: "paper.withdrawn",
      controllers: {
        title: "Paper withdrawn",
        body: `${exam.title} is a draft again.`,
        href: controllerExamHref(exam.id),
      },
    })
  })
}

export async function returnToTeacher(actor: Actor, examId: string, reason: string) {
  assertPermission(actor.role, "paper.approve")
  await liveOrganization(actor)
  if (reason.trim().length < 8) {
    throw new AppError("VALIDATION", "Tell the teacher what to change.")
  }
  const exam = await loadAuthoring(actor, examId)
  if (exam.status !== "IN_REVIEW") {
    throw new AppError("VALIDATION", "Only a paper in review can be returned.")
  }
  await getDb().$transaction(async (tx) => {
    await tx.exam.update({ where: { id: exam.id }, data: { status: "DRAFT" } })
    await writeAudit(tx, {
      organizationId: exam.organizationId,
      actorId: actor.userId,
      action: "paper.return",
      targetType: "exam",
      targetId: exam.id,
      reason: reason.trim(),
    })
    await notifyPaperEvent(tx, exam, {
      kind: "paper.returned",
      teachers: {
        title: "Paper returned",
        body: `${exam.title} needs changes. ${reason.trim()}`,
        href: teacherPaperHref(exam.id),
      },
    })
  })
}

export async function approveExam(actor: Actor, examId: string) {
  assertPermission(actor.role, "paper.approve")
  await liveOrganization(actor)
  const exam = await loadAuthoring(actor, examId)
  if (exam.status !== "IN_REVIEW") {
    throw new AppError("VALIDATION", "Only a paper in review can be approved.")
  }
  const view = await withTopics(exam)
  if (view.validation.errors.length > 0) {
    throw new AppError("VALIDATION", view.validation.errors[0] ?? "The paper is not valid.")
  }
  await getDb().$transaction(async (tx) => {
    await tx.questionVersion.updateMany({
      where: { id: { in: exam.items.map((item) => item.questionVersionId) } },
      data: { frozen: true },
    })
    await tx.exam.update({
      where: { id: exam.id },
      data: { status: "APPROVED" },
    })
    await writeAudit(tx, {
      organizationId: exam.organizationId,
      actorId: actor.userId,
      action: "paper.approve",
      targetType: "exam",
      targetId: exam.id,
    })
    await notifyPaperEvent(tx, exam, {
      kind: "paper.approved",
      teachers: {
        title: "Paper approved",
        body: `${exam.title} is approved. Students receive it when the examination controller opens the sitting.`,
        href: teacherPaperHref(exam.id),
      },
      controllers: {
        title: "Paper approved",
        body: `${exam.title} is frozen. Schedule the sitting, or open it for the class.`,
        href: controllerExamHref(exam.id),
      },
    })
  })
}

export async function openExam(actor: Actor, examId: string, rules?: SittingRules) {
  assertPermission(actor.role, "exam.open")
  const organization = await liveOrganization(actor)
  if (organization.status !== "ACTIVE") {
    throw new AppError(
      "VALIDATION",
      "Activate the school before opening an exam.",
    )
  }
  if (rules) await saveSittingRules(actor, examId, rules)
  await openLiveExam(organization.id, examId, actor.userId, "exam.open")
}

export async function openLiveExam(
  organizationId: string,
  examId: string,
  actorId: string,
  action: string,
  options?: { quiet?: boolean },
) {
  const exam = await getDb().exam.findFirst({
    where: { id: examId, organizationId },
  })
  if (!exam) {
    if (options?.quiet) return false
    throw new AppError("NOT_FOUND", "Exam not found.")
  }
  if (exam.status !== "APPROVED") {
    if (options?.quiet) return false
    throw new AppError("VALIDATION", "Approve the paper before opening it.")
  }
  const enrollments = await getDb().enrollment.findMany({
    where: { organizationId, classSectionId: exam.classSectionId },
  })
  if (enrollments.length === 0) {
    if (options?.quiet) return false
    throw new AppError("VALIDATION", "Enrol at least one student before opening.")
  }
  await getDb().$transaction(async (tx) => {
    const updated = await tx.exam.updateMany({
      where: { id: exam.id, status: "APPROVED" },
      data: { status: "LIVE", openedAt: new Date() },
    })
    if (updated.count === 0) return
    await tx.examAttempt.createMany({
      data: enrollments.map((enrollment) => ({
        organizationId,
        examId: exam.id,
        studentId: enrollment.studentId,
        status: "NOT_STARTED" as const,
      })),
      skipDuplicates: true,
    })
    await writeAudit(tx, {
      organizationId,
      actorId,
      action,
      targetType: "exam",
      targetId: exam.id,
      metadata: { assigned: enrollments.length },
    })
    await notifyPaperEvent(tx, exam, {
      kind: "exam.opened",
      teachers: {
        title: "Exam is open",
        body: `${exam.title} is open for the class.`,
        href: teacherPaperHref(exam.id),
      },
      students: {
        title: "Exam is open",
        body: `${exam.title} is open. You can start it now.`,
        href: studentExamHref(exam.id),
      },
    })
  })
  return true
}

export async function closeExam(actor: Actor, examId: string) {
  assertPermission(actor.role, "exam.close")
  const organization = await liveOrganization(actor)
  await closeLiveExam(organization.id, examId, actor.userId, "exam.close")
}

export async function closeLiveExam(
  organizationId: string,
  examId: string,
  actorId: string,
  action: string,
  options?: { quiet?: boolean },
) {
  const exam = await getDb().exam.findFirst({
    where: { id: examId, organizationId },
  })
  if (!exam) {
    if (options?.quiet) return false
    throw new AppError("NOT_FOUND", "Exam not found.")
  }
  if (exam.status !== "LIVE") {
    if (options?.quiet) return false
    throw new AppError("VALIDATION", "Only a live exam can be closed.")
  }
  await getDb().$transaction(async (tx) => {
    const updated = await tx.exam.updateMany({
      where: { id: exam.id, status: "LIVE" },
      data: { status: "CLOSED", closedAt: new Date() },
    })
    if (updated.count === 0) return
    const openAttempts = await tx.examAttempt.findMany({
      where: { examId: exam.id, status: "IN_PROGRESS" },
    })
    const now = new Date()
    for (const attempt of openAttempts) {
      if (attempt.reopenCount > 0 && attempt.expiresAt && attempt.expiresAt > now) continue
      await tx.examAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "SUBMITTED",
          submittedAt: new Date(),
          timedOut: true,
        },
      })
      await gradeSubmittedAttempt(tx, attempt.id)
    }
    await writeAudit(tx, {
      organizationId,
      actorId,
      action,
      targetType: "exam",
      targetId: exam.id,
    })
    await notifyPaperEvent(tx, exam, {
      kind: "exam.closed",
      teachers: {
        title: "Exam closed",
        body: `${exam.title} is closed. Confirm marks before results are released.`,
        href: teacherPaperHref(exam.id),
      },
      students: {
        title: "Exam closed",
        body: `${exam.title} is closed. Results stay hidden until they are published.`,
        href: "/learn",
      },
    })
  })
  return true
}

export async function scheduleExam(
  actor: Actor,
  examId: string,
  openAt: string,
  closeAt: string,
  rules?: SittingRules,
) {
  assertPermission(actor.role, "exam.open")
  const organization = await liveOrganization(actor)
  let opens: Date
  let closes: Date
  try {
    opens = parseKolkata(openAt)
    closes = parseKolkata(closeAt)
  } catch (error) {
    throw new AppError(
      "VALIDATION",
      error instanceof Error ? error.message : "Use a date and time.",
    )
  }
  if (closes <= opens) {
    throw new AppError("VALIDATION", "The close time has to be after the open time.")
  }
  const exam = await loadAuthoring(actor, examId)
  if (exam.status !== "APPROVED") {
    throw new AppError("VALIDATION", "Approve the paper before scheduling it.")
  }
  const now = new Date()
  await getDb().$transaction(async (tx) => {
    await tx.exam.update({
      where: { id: exam.id },
      data: {
        scheduledOpenAt: opens,
        scheduledCloseAt: closes,
        ...(rules ?? {}),
      },
    })
    await writeAudit(tx, {
      organizationId: organization.id,
      actorId: actor.userId,
      action: "exam.schedule",
      targetType: "exam",
      targetId: exam.id,
      metadata: {
        openAt: opens.toISOString(),
        closeAt: closes.toISOString(),
        ...(rules ?? {}),
      },
    })
    if (opens > now) {
      await notifyPaperEvent(tx, exam, {
        kind: "exam.scheduled",
        teachers: {
          title: "Sitting scheduled",
          body: `${exam.title} opens ${formatWhen(opens)} and closes ${formatWhen(closes)}.`,
          href: teacherPaperHref(exam.id),
        },
        students: {
          title: "Exam scheduled",
          body: `${exam.title} opens ${formatWhen(opens)}. You can start it then.`,
          href: "/learn",
        },
      })
    }
  })
  if (opens <= now) {
    if (organization.status !== "ACTIVE") {
      throw new AppError("VALIDATION", "Activate the school before opening an exam.")
    }
    await openLiveExam(organization.id, exam.id, actor.userId, "exam.open.scheduled")
    return { opened: true }
  }
  return { opened: false }
}

export async function rescheduleExam(
  actor: Actor,
  examId: string,
  openAt: string,
  closeAt: string,
) {
  assertPermission(actor.role, "exam.open")
  const organization = await liveOrganization(actor)
  let opens: Date
  let closes: Date
  try {
    opens = parseKolkata(openAt)
    closes = parseKolkata(closeAt)
  } catch (error) {
    throw new AppError(
      "VALIDATION",
      error instanceof Error ? error.message : "Use a date and time.",
    )
  }
  if (closes <= opens) {
    throw new AppError("VALIDATION", "The close time has to be after the open time.")
  }
  if (closes <= new Date()) {
    throw new AppError("VALIDATION", "Choose a close time that is still ahead.")
  }
  const exam = await getDb().exam.findFirst({
    where: { id: examId, organizationId: organization.id },
  })
  if (!exam) throw new AppError("NOT_FOUND", "Exam not found.")
  if (exam.status !== "CLOSED") {
    throw new AppError("VALIDATION", "Only a closed exam can be rescheduled.")
  }
  const now = new Date()
  await getDb().$transaction(async (tx) => {
    const updated = await tx.exam.updateMany({
      where: { id: exam.id, status: "CLOSED" },
      data: {
        status: "APPROVED",
        scheduledOpenAt: opens,
        scheduledCloseAt: closes,
        closedAt: null,
      },
    })
    if (updated.count === 0) {
      throw new AppError("VALIDATION", "Only a closed exam can be rescheduled.")
    }
    await writeAudit(tx, {
      organizationId: organization.id,
      actorId: actor.userId,
      action: "exam.reschedule",
      targetType: "exam",
      targetId: exam.id,
      metadata: { openAt: opens.toISOString(), closeAt: closes.toISOString() },
    })
    await notifyPaperEvent(tx, exam, {
      kind: "exam.rescheduled",
      teachers: {
        title: "Sitting rescheduled",
        body: `${exam.title} opens ${formatWhen(opens)} and closes ${formatWhen(closes)}. Scripts already submitted stay submitted.`,
        href: teacherPaperHref(exam.id),
      },
      students: {
        title: "Exam rescheduled",
        body: `${exam.title} opens ${formatWhen(opens)}. A script you already submitted stays submitted.`,
        href: "/learn",
      },
    })
  })
  if (opens <= now) {
    if (organization.status !== "ACTIVE") {
      throw new AppError("VALIDATION", "Activate the school before opening an exam.")
    }
    await openLiveExam(organization.id, exam.id, actor.userId, "exam.open.scheduled")
    return { opened: true }
  }
  return { opened: false }
}

export async function sweepDueExams(now = new Date()) {
  const opening = await getDb().exam.findMany({
    where: { status: "APPROVED", scheduledOpenAt: { lte: now } },
    include: { organization: true },
  })
  for (const exam of opening) {
    if (exam.organization.status !== "ACTIVE") continue
    await openLiveExam(
      exam.organizationId,
      exam.id,
      exam.createdById,
      "exam.open.scheduled",
      { quiet: true },
    )
  }
  const closing = await getDb().exam.findMany({
    where: { status: "LIVE", scheduledCloseAt: { lte: now } },
  })
  for (const exam of closing) {
    await closeLiveExam(
      exam.organizationId,
      exam.id,
      exam.createdById,
      "exam.close.scheduled",
      { quiet: true },
    )
  }
  await purgeExpiredScripts(now)
}

export async function listRoster(actor: Actor, examId: string) {
  assertPermission(actor.role, "attempt.monitor")
  const organizationId = requireOrg(actor)
  const exam = await getDb().exam.findFirst({
    where: { id: examId, organizationId },
    include: {
      attempts: { include: { student: true }, orderBy: { student: { name: "asc" } } },
      classSection: { include: { enrollments: { include: { student: true } } } },
    },
  })
  if (!exam) throw new AppError("NOT_FOUND", "Exam not found.")
  return exam.attempts.map((attempt) => ({
    attemptId: attempt.id,
    studentName: attempt.student.name,
    status: attempt.status,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    reopenCount: attempt.reopenCount,
  }))
}

export async function reopenAttempt(actor: Actor, attemptId: string, _reason: string) {
  assertPermission(actor.role, "attempt.reopen")
  const organization = await liveOrganization(actor)
  const attempt = await getDb().examAttempt.findFirst({
    where: { id: attemptId, organizationId: organization.id },
  })
  if (!attempt) throw new AppError("NOT_FOUND", "Script not found.")
  throw new AppError("VALIDATION", "A submitted paper cannot be reopened.")
}

export async function classResultSheet(actor: Actor, examId: string) {
  const allowed =
    roleHas(actor.role, "report.class.view") || roleHas(actor.role, "report.school.view")
  if (!allowed) throw new AppError("FORBIDDEN", "You cannot view this result sheet.")
  const organizationId = requireOrg(actor)
  const exam = await getDb().exam.findFirst({
    where: { id: examId, organizationId },
    include: {
      subject: true,
      classSection: true,
      attempts: {
        include: { student: true, grades: true },
        orderBy: { student: { name: "asc" } },
      },
    },
  })
  if (!exam) throw new AppError("NOT_FOUND", "Exam not found.")
  if (exam.status !== "PUBLISHED") {
    throw new AppError("FORBIDDEN", "Results are not published yet.")
  }
  if (actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR") {
    await assertAssignedTeacher(actor, exam)
  }
  const enrollments = await getDb().enrollment.findMany({
    where: { organizationId, classSectionId: exam.classSectionId },
  })
  const rollByStudent = new Map(enrollments.map((row) => [row.studentId, row.rollNumber]))
  const rows = exam.attempts
    .map((attempt) => {
      const total = attempt.grades.reduce((sum, grade) => sum + (grade.finalMarks ?? 0), 0)
      const maximum = attempt.grades.reduce((sum, grade) => sum + grade.maximumMarks, 0)
      return {
        rollNumber: rollByStudent.get(attempt.studentId) ?? "",
        studentName: attempt.student.name,
        status: attempt.status,
        total: attempt.status === "NOT_STARTED" ? null : total,
        maximum: attempt.status === "NOT_STARTED" ? exam.totalMarks : maximum || exam.totalMarks,
      }
    })
    .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }))
  return {
    title: exam.title,
    subjectName: exam.subject.name,
    classLabel: `Class ${exam.classSection.gradeLabel} ${exam.classSection.division}`,
    totalMarks: exam.totalMarks,
    publishedAt: exam.publishedAt,
    rows,
  }
}

export async function cancelExam(actor: Actor, examId: string, reason: string) {
  assertPermission(actor.role, "exam.cancel")
  await liveOrganization(actor)
  if (reason.trim().length < 8) {
    throw new AppError("VALIDATION", "Write a reason for cancelling.")
  }
  const exam = await loadAuthoring(actor, examId)
  if (!["DRAFT", "IN_REVIEW", "APPROVED"].includes(exam.status)) {
    throw new AppError(
      "VALIDATION",
      "Close a live exam instead of cancelling it.",
    )
  }
  await getDb().$transaction(async (tx) => {
    await tx.exam.update({
      where: { id: exam.id },
      data: { status: "CANCELLED" },
    })
    await writeAudit(tx, {
      organizationId: exam.organizationId,
      actorId: actor.userId,
      action: "exam.cancel",
      targetType: "exam",
      targetId: exam.id,
      reason: reason.trim(),
    })
    await notifyPaperEvent(tx, exam, {
      kind: "exam.cancelled",
      teachers: {
        title: "Paper cancelled",
        body: `${exam.title} was cancelled. ${reason.trim()}`,
        href: teacherPaperHref(exam.id),
      },
      students: {
        title: "Exam cancelled",
        body: `${exam.title} will not be held. ${reason.trim()}`,
        href: "/learn",
      },
    })
  })
}

export async function publishResults(
  actor: Actor,
  examId: string,
  reason: string,
) {
  assertPermission(actor.role, "result.publish")
  await liveOrganization(actor)
  if (reason.trim().length < 8) {
    throw new AppError("VALIDATION", "Write why these results can be released.")
  }
  const exam = await loadAuthoring(actor, examId)
  if (exam.status !== "CLOSED") {
    throw new AppError("VALIDATION", "Close the exam before publishing results.")
  }
  const attempts = await getDb().examAttempt.findMany({
    where: { examId: exam.id },
    include: { grades: true },
  })
  if (attempts.some((attempt) => attempt.status === "IN_PROGRESS")) {
    throw new AppError("VALIDATION", "Some students are still writing.")
  }
  const needsReview = attempts.some((attempt) =>
    attempt.grades.some((grade) => grade.status === "AI_SUGGESTED"),
  )
  if (needsReview || attempts.some((attempt) => attempt.status === "SUBMITTED")) {
    throw new AppError(
      "VALIDATION",
      "Every submitted script needs a confirmed mark before results are published.",
    )
  }
  await getDb().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Exam" WHERE id = CAST(${exam.id} AS uuid) FOR UPDATE`
    const current = await tx.exam.findFirst({
      where: { id: exam.id },
      include: { attempts: { include: { grades: true } } },
    })
    if (!current || current.status !== "CLOSED") {
      throw new AppError("VALIDATION", "Close the exam before publishing results.")
    }
    if (current.attempts.some((attempt) => attempt.status === "IN_PROGRESS")) {
      throw new AppError("VALIDATION", "Some students are still writing.")
    }
    const stillOpen = current.attempts.some(
      (attempt) =>
        attempt.status === "SUBMITTED" ||
        attempt.grades.some((grade) => grade.status === "AI_SUGGESTED"),
    )
    if (stillOpen) {
      throw new AppError(
        "VALIDATION",
        "Every submitted script needs a confirmed mark before results are published.",
      )
    }
    await tx.gradeEntry.updateMany({
      where: { attempt: { examId: exam.id }, status: { not: "AI_SUGGESTED" } },
      data: { status: "PUBLISHED" },
    })
    const published = await tx.exam.updateMany({
      where: { id: exam.id, status: "CLOSED" },
      data: { status: "PUBLISHED", publishedAt: new Date() },
    })
    if (published.count !== 1) {
      throw new AppError("VALIDATION", "Close the exam before publishing results.")
    }
    await writeAudit(tx, {
      organizationId: exam.organizationId,
      actorId: actor.userId,
      action: "result.publish",
      targetType: "exam",
      targetId: exam.id,
      reason: reason.trim(),
    })
  })
  try {
    return await dispatchResults(actor, exam.id)
  } catch (error) {
    console.error(error)
    return null
  }
}

export async function publishClassSubject(actor: Actor, classSectionId: string, subjectId: string) {
  assertPermission(actor.role, "result.publish")
  const organizationId = requireOrg(actor)
  if (!classSectionId || !subjectId) {
    throw new AppError("VALIDATION", "Choose a class and a subject before publishing.")
  }
  const exams = await getDb().exam.findMany({
    where: { organizationId, classSectionId, subjectId, status: "CLOSED" },
    orderBy: { title: "asc" },
  })
  if (exams.length === 0) {
    throw new AppError(
      "VALIDATION",
      "No closed paper is waiting for this class and subject. Close a live paper, and confirm every submitted mark, before publishing.",
    )
  }
  const released: string[] = []
  const blocked: string[] = []
  for (const exam of exams) {
    try {
      await publishResults(actor, exam.id, "Published for this class and subject.")
      released.push(exam.title)
    } catch (error) {
      blocked.push(`${exam.title}: ${error instanceof AppError ? error.message : "Could not publish."}`)
    }
  }
  if (released.length === 0) {
    throw new AppError("VALIDATION", blocked.join(" "))
  }
  return blocked.length
    ? `Published ${released.join(", ")}. Still waiting: ${blocked.join(" ")}`
    : `Published ${released.join(", ")}.`
}

export async function listExams(actor: Actor) {
  const organizationId = requireOrg(actor)
  const allowed =
    roleHas(actor.role, "report.school.view") ||
    roleHas(actor.role, "report.class.view") ||
    roleHas(actor.role, "paper.generate") ||
    roleHas(actor.role, "paper.approve")
  if (!allowed) throw new AppError("FORBIDDEN", "You cannot view exams.")
  let classFilter: { classSectionId: string; subjectId: string }[] | null = null
  if (actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR") {
    const rows = await getDb().teacherAssignment.findMany({
      where: { organizationId, userId: actor.userId },
      include: { classSubject: true },
    })
    classFilter = rows.map((row) => ({
      classSectionId: row.classSubject.classSectionId,
      subjectId: row.classSubject.subjectId,
    }))
    if (classFilter.length === 0) return []
  }
  const exams = await getDb().exam.findMany({
    where: {
      organizationId,
      ...(classFilter ? { OR: classFilter } : {}),
    },
    include: {
      subject: true,
      classSection: true,
      attempts: { select: { status: true } },
      _count: { select: { items: true } },
    },
    orderBy: [{ openedAt: "desc" }, { createdAt: "desc" }],
  })
  return exams.map((exam) => ({
    id: exam.id,
    title: exam.title,
    status: exam.status,
    totalMarks: exam.totalMarks,
    durationMinutes: exam.durationMinutes,
    subjectName: exam.subject.name,
    gradeLabel: exam.classSection.gradeLabel,
    division: exam.classSection.division,
    questionCount: exam._count.items,
    assigned: exam.attempts.length,
    submitted: exam.attempts.filter((attempt) =>
      ["SUBMITTED", "GRADED"].includes(attempt.status),
    ).length,
    scheduledOpenAt: exam.scheduledOpenAt,
    scheduledCloseAt: exam.scheduledCloseAt,
    generationModel: exam.generationModel,
  }))
}

export async function getExamAuthoring(actor: Actor, examId: string) {
  const canAuthor =
    roleHas(actor.role, "paper.edit") ||
    roleHas(actor.role, "paper.approve") ||
    roleHas(actor.role, "paper.export")
  if (!canAuthor) throw new AppError("FORBIDDEN", "You cannot open this paper.")
  const exam = await loadAuthoring(actor, examId)
  if (actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR") {
    await assertAssignedTeacher(actor, exam)
  }
  const view = await withTopics(exam)
  return { ...view.exam, validation: view.validation }
}

export type AuthoringExam = Awaited<ReturnType<typeof getExamAuthoring>>

export function questionTypeLabel(type: QuestionType) {
  if (type === "MCQ") return "Objective"
  if (type === "SHORT") return "Short answer"
  return "Long answer"
}
