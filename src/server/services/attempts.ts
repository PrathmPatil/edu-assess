import type { Actor } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { logEvent } from "@/server/log"
import { assertPermission } from "@/server/permissions"
import { studentCanSeeExam } from "@/lib/exam-release"
import { stemWithoutHiddenCases } from "@/server/released-text"
import { sittingFromRecord } from "@/lib/sitting"
import { parentCanRead } from "@/server/services/family"
import { gradeSubmittedAttempt } from "@/server/services/grading"

const playerItemInclude = {
  section: true,
  questionVersion: {
    include: { options: { orderBy: { sortOrder: "asc" as const } } },
  },
} as const

async function ownAttempt(actor: Actor, attemptId: string) {
  const attempt = await getDb().examAttempt.findFirst({
    where: {
      id: attemptId,
      organizationId: requireOrg(actor),
      studentId: actor.userId,
    },
    include: {
      answers: true,
      exam: {
        include: {
          subject: true,
          classSection: true,
          items: { orderBy: { sortOrder: "asc" }, include: playerItemInclude },
        },
      },
    },
  })
  if (!attempt) throw new AppError("NOT_FOUND", "Exam not found.")
  return attempt
}

export async function listUpcomingExams(actor: Actor) {
  assertPermission(actor.role, "report.student.view")
  if (actor.role !== "STUDENT") return []
  const organizationId = requireOrg(actor)
  const enrollments = await getDb().enrollment.findMany({
    where: { organizationId, studentId: actor.userId },
    select: { classSectionId: true },
  })
  if (enrollments.length === 0) return []
  return getDb().exam.findMany({
    where: {
      organizationId,
      classSectionId: { in: enrollments.map((row) => row.classSectionId) },
      status: "APPROVED",
      scheduledOpenAt: { not: null },
    },
    include: { subject: true, classSection: true },
    orderBy: { scheduledOpenAt: "asc" },
  })
}

export async function listStudentExams(actor: Actor) {
  assertPermission(actor.role, "report.student.view")
  if (actor.role !== "STUDENT") {
    throw new AppError(
      "FORBIDDEN",
      "Parent links are not part of this release. Sign in as the student.",
    )
  }
  const organizationId = requireOrg(actor)
  return getDb().examAttempt.findMany({
    where: { organizationId, studentId: actor.userId },
    include: {
      exam: { include: { subject: true, classSection: true } },
      grades: true,
    },
    orderBy: { exam: { openedAt: "desc" } },
  })
}

export async function startAttempt(actor: Actor, examId: string) {
  assertPermission(actor.role, "attempt.start")
  const organizationId = requireOrg(actor)
  const exam = await getDb().exam.findFirst({
    where: { id: examId, organizationId, status: "LIVE" },
  })
  if (!exam) throw new AppError("NOT_FOUND", "Exam not found.")
  if (exam.scheduledCloseAt && exam.scheduledCloseAt.getTime() <= Date.now()) {
    throw new AppError("VALIDATION", "This exam has closed.")
  }
  const enrollment = await getDb().enrollment.findFirst({
    where: {
      organizationId,
      studentId: actor.userId,
      classSectionId: exam.classSectionId,
    },
  })
  if (!enrollment) throw new AppError("NOT_FOUND", "Exam not found.")
  let attempt = await getDb().examAttempt.findUnique({
    where: { examId_studentId: { examId, studentId: actor.userId } },
  })
  if (!attempt) {
    attempt = await getDb().examAttempt.create({
      data: {
        organizationId,
        examId,
        studentId: actor.userId,
        status: "NOT_STARTED",
      },
    })
  }
  if (attempt.status === "SUBMITTED" || attempt.status === "GRADED") {
    throw new AppError("VALIDATION", "This paper has been submitted.")
  }
  if (attempt.status === "IN_PROGRESS" && attempt.expiresAt && attempt.expiresAt < new Date()) {
    await submitAttempt(actor, attempt.id, true)
    return { attemptId: attempt.id, started: false }
  }
  if (attempt.status !== "NOT_STARTED") {
    return { attemptId: attempt.id, started: false }
  }
  const startedAt = new Date()
  let expiresAt = new Date(startedAt.getTime() + exam.durationMinutes * 60 * 1000)
  if (exam.scheduledCloseAt && expiresAt > exam.scheduledCloseAt) {
    expiresAt = exam.scheduledCloseAt
  }
  await getDb().examAttempt.update({
    where: { id: attempt.id },
    data: { status: "IN_PROGRESS", startedAt, expiresAt },
  })
  return { attemptId: attempt.id, started: true }
}

export async function saveAnswer(
  actor: Actor,
  input: {
    attemptId: string
    examQuestionId: string
    responseText: string
    selectedOptionId: string | null
  },
) {
  assertPermission(actor.role, "attempt.answer")
  const attempt = await ownAttempt(actor, input.attemptId)
  if (attempt.status !== "IN_PROGRESS") {
    throw new AppError("VALIDATION", "This paper has been submitted.")
  }
  const now = new Date()
  const schedulePast = Boolean(
    attempt.exam.scheduledCloseAt && attempt.exam.scheduledCloseAt.getTime() <= now.getTime(),
  )
  const personalPast = Boolean(attempt.expiresAt && attempt.expiresAt.getTime() <= now.getTime())
  if (personalPast || (attempt.reopenCount === 0 && (attempt.exam.status !== "LIVE" || schedulePast))) {
    if (attempt.status === "IN_PROGRESS") {
      await submitAttempt(actor, attempt.id, true)
    }
    throw new AppError("VALIDATION", "This exam has closed.")
  }
  const item = attempt.exam.items.find((row) => row.id === input.examQuestionId)
  if (!item) throw new AppError("NOT_FOUND", "Question not found.")
  if (input.responseText.length > 8000) {
    throw new AppError("VALIDATION", "That answer is too long.")
  }
  if (input.selectedOptionId) {
    const option = item.questionVersion.options.find(
      (row) => row.id === input.selectedOptionId,
    )
    if (!option) throw new AppError("VALIDATION", "Choose one of the options shown.")
  }
  await getDb().attemptAnswer.upsert({
    where: {
      attemptId_examQuestionId: {
        attemptId: attempt.id,
        examQuestionId: item.id,
      },
    },
    create: {
      attemptId: attempt.id,
      examQuestionId: item.id,
      responseText: input.responseText,
      selectedOptionId: input.selectedOptionId,
    },
    update: {
      responseText: input.responseText,
      selectedOptionId: input.selectedOptionId,
    },
  })
  await getDb().examAttempt.update({
    where: { id: attempt.id },
    data: { autosavedAt: now },
  })
  return {
    savedAt: now.toISOString(),
    remainingSeconds: attempt.expiresAt
      ? Math.max(0, Math.floor((attempt.expiresAt.getTime() - now.getTime()) / 1000))
      : null,
  }
}

export async function submitAttempt(
  actor: Actor,
  attemptId: string,
  timedOut = false,
) {
  assertPermission(actor.role, "attempt.submit")
  const organizationId = requireOrg(actor)
  return getDb().$transaction(async (tx) => {
    const current = await tx.examAttempt.findFirst({
      where: { id: attemptId, organizationId, studentId: actor.userId },
    })
    if (!current) throw new AppError("NOT_FOUND", "Exam not found.")
    if (current.status === "SUBMITTED" || current.status === "GRADED") {
      return { attemptId: current.id, alreadySubmitted: true }
    }
    if (current.status !== "IN_PROGRESS") {
      throw new AppError("VALIDATION", "Start the exam before submitting it.")
    }
    const updated = await tx.examAttempt.updateMany({
      where: { id: current.id, status: "IN_PROGRESS" },
      data: {
        status: "SUBMITTED",
        submittedAt: new Date(),
        timedOut,
      },
    })
    if (updated.count === 0) {
      return { attemptId: current.id, alreadySubmitted: true }
    }
    await gradeSubmittedAttempt(tx, current.id)
    logEvent("attempt.submit", {
      attemptId: current.id,
      examId: current.examId,
      timedOut,
      alreadySubmitted: false,
    })
    return { attemptId: current.id, alreadySubmitted: false }
  })
}

function publicQuestions(
  items: Awaited<ReturnType<typeof ownAttempt>>["exam"]["items"],
) {
  return items.map((item, index) => ({
    examQuestionId: item.id,
    number: index + 1,
    marks: item.marks,
    type: item.questionVersion.type,
    stem: stemWithoutHiddenCases(item.questionVersion.stem),
    sectionTitle: item.section.title,
    options: item.questionVersion.options.map((option) => ({
      id: option.id,
      label: option.label,
      text: option.text,
    })),
  }))
}

export async function getPlayer(actor: Actor, examId: string) {
  assertPermission(actor.role, "attempt.start")
  const organizationId = requireOrg(actor)
  const exam = await getDb().exam.findFirst({
    where: { id: examId, organizationId },
    include: {
      subject: true,
      classSection: true,
      items: { orderBy: { sortOrder: "asc" }, include: playerItemInclude },
    },
  })
  if (!exam || !studentCanSeeExam(exam.status, exam.scheduledOpenAt)) {
    throw new AppError("NOT_FOUND", "Exam not found.")
  }
  const enrollment = await getDb().enrollment.findFirst({
    where: {
      organizationId,
      studentId: actor.userId,
      classSectionId: exam.classSectionId,
    },
  })
  if (!enrollment) throw new AppError("NOT_FOUND", "Exam not found.")
  let attempt = await getDb().examAttempt.findUnique({
    where: { examId_studentId: { examId, studentId: actor.userId } },
    include: { answers: true },
  })
  const classClosed =
    attempt?.reopenCount === 0 &&
    Boolean(exam.scheduledCloseAt && exam.scheduledCloseAt.getTime() <= Date.now())
  if (
    attempt?.status === "IN_PROGRESS" &&
    ((attempt.expiresAt && attempt.expiresAt < new Date()) || classClosed)
  ) {
    await submitAttempt(actor, attempt.id, true)
    attempt = await getDb().examAttempt.findUnique({
      where: { id: attempt.id },
      include: { answers: true },
    })
  }
  const serverNow = new Date().toISOString()
  const base = {
    examId: exam.id,
    title: exam.title,
    subjectName: exam.subject.name,
    classLabel: `Class ${exam.classSection.gradeLabel} ${exam.classSection.division}`,
    durationMinutes: exam.durationMinutes,
    totalMarks: exam.totalMarks,
    instructions: exam.instructions,
    examStatus: exam.status,
    sitting: sittingFromRecord(exam),
    serverNow,
  }
  const windowOpen =
    exam.status === "LIVE" &&
    !(exam.scheduledCloseAt && exam.scheduledCloseAt.getTime() <= Date.now())
  if (!attempt || attempt.status === "NOT_STARTED") {
    return {
      ...base,
      phase: windowOpen ? ("ready" as const) : ("closed" as const),
      attemptId: attempt?.id ?? null,
      expiresAt: null,
      questions: [],
      answers: [],
    }
  }
  if (attempt.status === "SUBMITTED" || attempt.status === "GRADED") {
    return {
      ...base,
      phase: "submitted" as const,
      attemptId: attempt.id,
      expiresAt: null,
      questions: [],
      answers: [],
    }
  }
  return {
    ...base,
    phase: "writing" as const,
    attemptId: attempt.id,
    expiresAt: attempt.expiresAt?.toISOString() ?? null,
    timedOut: attempt.timedOut,
    questions: publicQuestions(exam.items),
    answers: attempt.answers.map((answer) => ({
      examQuestionId: answer.examQuestionId,
      responseText: answer.responseText,
      selectedOptionId: answer.selectedOptionId,
    })),
  }
}

export async function getResult(actor: Actor, examId: string, studentId?: string) {
  assertPermission(actor.role, "report.student.view")
  const organizationId = requireOrg(actor)
  let owner = actor.userId
  if (actor.role === "PARENT") {
    if (!studentId || !(await parentCanRead(actor, studentId))) {
      throw new AppError("NOT_FOUND", "Result not found.")
    }
    owner = studentId
  } else if (actor.role !== "STUDENT") {
    throw new AppError("FORBIDDEN", "Open your own released results.")
  }
  const attempt = await getDb().examAttempt.findFirst({
    where: { examId, organizationId, studentId: owner },
    include: {
      grades: true,
      answers: true,
      exam: {
        include: {
          subject: true,
          classSection: true,
          organization: { include: { settings: true } },
          items: {
            orderBy: { sortOrder: "asc" },
            include: playerItemInclude,
          },
        },
      },
    },
  })
  if (!attempt) throw new AppError("NOT_FOUND", "Result not found.")
  if (attempt.exam.status !== "PUBLISHED") {
    throw new AppError("FORBIDDEN", "Results are not published yet.")
  }
  const schoolShowsKey =
    actor.role === "STUDENT" && (attempt.exam.organization.settings?.answerKeyAfterPublish ?? true)
  const total = attempt.grades.reduce(
    (sum, grade) => sum + (grade.finalMarks ?? 0),
    0,
  )
  const maximum = attempt.grades.reduce((sum, grade) => sum + grade.maximumMarks, 0)
  return {
    title: attempt.exam.title,
    subjectName: attempt.exam.subject.name,
    classLabel: `Class ${attempt.exam.classSection.gradeLabel} ${attempt.exam.classSection.division}`,
    publishedAt: attempt.exam.publishedAt,
    total,
    maximum,
    showKey: schoolShowsKey || attempt.exam.items.some((item) => item.questionVersion.type === "MCQ" && actor.role === "STUDENT"),
    items: attempt.exam.items.map((item, index) => {
      const grade = attempt.grades.find((row) => row.examQuestionId === item.id)
      const answer = attempt.answers.find((row) => row.examQuestionId === item.id)
      const selected = item.questionVersion.options.find(
        (option) => option.id === answer?.selectedOptionId,
      )
      const correct = item.questionVersion.options.find((option) => option.isCorrect)
      const objective = item.questionVersion.type === "MCQ"
      const showKey = actor.role === "STUDENT" && (objective || schoolShowsKey)
      return {
        number: index + 1,
        stem: showKey ? item.questionVersion.stem : stemWithoutHiddenCases(item.questionVersion.stem),
        type: item.questionVersion.type,
        maximumMarks: item.marks,
        finalMarks: grade?.finalMarks ?? 0,
        evidence: showKey ? (grade?.evidence ?? "") : "",
        teacherNote: grade?.overrideReason ?? "",
        response: selected
          ? `${selected.label}. ${selected.text}`
          : answer?.responseText || "No answer",
        matched: showKey && objective ? Boolean(correct && answer?.selectedOptionId === correct.id) : null,
        answerKey: showKey ? item.questionVersion.answerKey : null,
        correctOption:
          showKey && correct ? `${correct.label}. ${correct.text}` : null,
      }
    }),
  }
}
