import type { Actor } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { studentCanSitExam } from "@/lib/exam-release"
import { sittingFromRecord } from "@/lib/sitting"
import {
  isLanguageId,
  LANGUAGES,
  PROGRAMMING_PROBLEMS,
  type CodingWorkspaceData,
  type LanguageId,
} from "@/lib/programming-problems"
import { PROGRAMMING_KIND, PROGRAMMING_QUESTIONS } from "@/server/programming-catalog"
import { roleHas } from "@/server/permissions"
import { saveAnswer, submitAttempt } from "@/server/services/attempts"

const EMPTY_FILES = Object.fromEntries(LANGUAGES.map((language) => [language.id, ""])) as Record<LanguageId, string>

function cleanFiles(value: unknown): Record<LanguageId, string> {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {}
  const files = { ...EMPTY_FILES }
  for (const language of LANGUAGES) {
    const text = source[language.id]
    files[language.id] = typeof text === "string" ? text.slice(0, 6000) : ""
  }
  return files
}

function isProgrammingExam(exam: { subject: { code: string }; generationMeta: unknown }) {
  if (exam.subject.code === "PROG") return true
  const meta = exam.generationMeta
  return Boolean(meta && typeof meta === "object" && !Array.isArray(meta) && "kind" in meta && meta.kind === PROGRAMMING_KIND)
}

async function loadExam(actor: Actor, examId: string) {
  const organizationId = requireOrg(actor)
  const exam = await getDb().exam.findFirst({
    where: { id: examId, organizationId },
    include: {
      subject: true,
      classSection: true,
      items: {
        orderBy: { sortOrder: "asc" },
        include: { questionVersion: { select: { stem: true } } },
      },
    },
  })
  if (!exam || exam.status === "CANCELLED" || !isProgrammingExam(exam)) {
    throw new AppError("NOT_FOUND", "Programming paper not found.")
  }
  if (exam.items.length < 1 || exam.items.length > PROGRAMMING_PROBLEMS.length) {
    throw new AppError("NOT_FOUND", "Programming paper not found.")
  }
  return { organizationId, exam }
}

function problemIndexes(items: { questionVersion: { stem: string } }[]) {
  const ranked = [...PROGRAMMING_QUESTIONS.entries()].sort((a, b) => b[1].prompt.length - a[1].prompt.length)
  const indexes = items.map((item) => ranked.find(([, question]) => item.questionVersion.stem.includes(question.prompt))?.[0] ?? -1)
  const unique = new Set(indexes)
  if (indexes.every((index) => index >= 0) && unique.size === indexes.length) return indexes
  if (items.length === PROGRAMMING_PROBLEMS.length) return items.map((_, index) => index)
  throw new AppError("NOT_FOUND", "Programming paper not found.")
}

async function openMode(actor: Actor, organizationId: string, exam: Awaited<ReturnType<typeof loadExam>>["exam"]) {
  if (actor.role === "STUDENT") {
    if (!studentCanSitExam(exam.status)) {
      throw new AppError("NOT_FOUND", "Programming paper not found.")
    }
    const enrollment = await getDb().enrollment.findFirst({
      where: { organizationId, studentId: actor.userId, classSectionId: exam.classSectionId },
    })
    if (!enrollment) throw new AppError("NOT_FOUND", "Programming paper not found.")
    const attempt = await getDb().examAttempt.findUnique({
      where: { examId_studentId: { examId: exam.id, studentId: actor.userId } },
    })
    const classClosed =
      attempt?.reopenCount === 0 &&
      Boolean(exam.scheduledCloseAt && exam.scheduledCloseAt.getTime() <= Date.now())
    if (
      attempt?.status === "IN_PROGRESS" &&
      ((attempt.expiresAt && attempt.expiresAt < new Date()) || classClosed)
    ) {
      await submitAttempt(actor, attempt.id, true)
      return { mode: "exam" as const, locked: true, attemptId: attempt.id, expiresAt: attempt.expiresAt?.toISOString() ?? null }
    }
    if (attempt?.status === "IN_PROGRESS") {
      return {
        mode: "exam" as const,
        locked: false,
        attemptId: attempt.id,
        expiresAt: attempt.expiresAt?.toISOString() ?? null,
      }
    }
    if (attempt?.status === "SUBMITTED" || attempt?.status === "GRADED") {
      return { mode: "exam" as const, locked: true, attemptId: attempt.id, expiresAt: null }
    }
    return { mode: "practice" as const, locked: false, attemptId: null, expiresAt: null }
  }
  if (actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR") {
    const assigned = await getDb().teacherAssignment.findFirst({
      where: {
        organizationId,
        userId: actor.userId,
        classSubject: { classSectionId: exam.classSectionId, subjectId: exam.subjectId },
      },
    })
    if (!assigned) throw new AppError("FORBIDDEN", "You are not assigned to this class and subject.")
  } else if (!roleHas(actor.role, "school.view") && !roleHas(actor.role, "paper.approve")) {
    throw new AppError("FORBIDDEN", "You cannot open this programming paper.")
  }
  return { mode: "preview" as const, locked: false, attemptId: null, expiresAt: null }
}

export async function listStudentProgramming(actor: Actor) {
  if (actor.role !== "STUDENT") throw new AppError("FORBIDDEN", "Open this from the student workspace.")
  const organizationId = requireOrg(actor)
  const enrollments = await getDb().enrollment.findMany({
    where: { organizationId, studentId: actor.userId },
  })
  if (enrollments.length === 0) return []
  const exams = await getDb().exam.findMany({
    where: {
      organizationId,
      classSectionId: { in: enrollments.map((row) => row.classSectionId) },
      AND: [
        { OR: [{ subject: { code: "PROG" } }, { generationMeta: { path: ["kind"], equals: PROGRAMMING_KIND } }] },
        {
          OR: [
            { status: { in: ["LIVE", "CLOSED", "PUBLISHED"] } },
            { status: "APPROVED", scheduledOpenAt: { not: null } },
          ],
        },
      ],
    },
    include: { subject: true, classSection: true },
    orderBy: { title: "asc" },
  })
  const attempts = exams.length
    ? await getDb().examAttempt.findMany({
        where: {
          organizationId,
          studentId: actor.userId,
          examId: { in: exams.map((exam) => exam.id) },
        },
        select: { examId: true, status: true },
      })
    : []
  const submittedIds = new Set(
    attempts
      .filter((attempt) => attempt.status === "SUBMITTED" || attempt.status === "GRADED")
      .map((attempt) => attempt.examId),
  )
  return exams.map((exam) => ({
    examId: exam.id,
    title: exam.title,
    classLabel: `Class ${exam.classSection.gradeLabel} ${exam.classSection.division}`,
    totalMarks: exam.totalMarks,
    durationMinutes: exam.durationMinutes,
    status: exam.status,
    scheduledOpenAt: exam.scheduledOpenAt,
    submitted: submittedIds.has(exam.id),
  }))
}

export async function loadProgrammingWorkspace(actor: Actor, examId: string): Promise<CodingWorkspaceData> {
  const { organizationId, exam } = await loadExam(actor, examId)
  const access = await openMode(actor, organizationId, exam)
  const drafts = await getDb().programmingDraft.findMany({
    where: { organizationId, userId: actor.userId, examId: exam.id },
  })
  const locked = access.locked
  const indexes = problemIndexes(exam.items)
  const questions = indexes.map((problemIndex, index) => {
    const problem = PROGRAMMING_PROBLEMS[problemIndex]
    const item = exam.items[index]
    const bank = PROGRAMMING_QUESTIONS[problemIndex]
    if (!item || !problem || !bank) throw new AppError("NOT_FOUND", "Programming paper not found.")
    const shown = new Set(bank.examples.map((row) => row.input))
    return {
      examQuestionId: item.id,
      number: index + 1,
      marks: item.marks,
      title: problem.title,
      prompt: problem.prompt,
      signature: problem.signature,
      points: problem.points,
      kind: problem.kind,
      functionName: problem.functionName,
      invoke: problem.invoke,
      starters: problem.starters,
      cases: bank.examples.map((row) => ({ input: row.input, expected: row.expected, hidden: false })),
      hiddenCaseCount: bank.cases.filter((row) => !shown.has(row.input)).length,
    }
  })
  return {
    examId: exam.id,
    title: exam.title,
    classLabel: `Class ${exam.classSection.gradeLabel} ${exam.classSection.division}`,
    durationMinutes: exam.durationMinutes,
    totalMarks: exam.totalMarks,
    mode: access.mode,
    locked,
    expiresAt: access.expiresAt,
    attemptId: access.attemptId,
    questions,
    drafts: drafts.map((draft) => ({
      examQuestionId: draft.examQuestionId,
      language: isLanguageId(draft.language) ? draft.language : "python",
      files: cleanFiles(draft.files),
      handedIn: Boolean(draft.handedInAt),
    })),
    sitting: access.mode === "exam" ? sittingFromRecord(exam) : null,
  }
}

export async function saveProgrammingDraft(
  actor: Actor,
  input: { examId: string; examQuestionId: string; language: string; files: unknown; handIn?: boolean },
) {
  const workspace = await loadProgrammingWorkspace(actor, input.examId)
  if (workspace.locked) throw new AppError("VALIDATION", "This paper has been submitted.")
  const question = workspace.questions.find((row) => row.examQuestionId === input.examQuestionId)
  if (!question) throw new AppError("NOT_FOUND", "Question not found.")
  if (!isLanguageId(input.language)) {
    throw new AppError("VALIDATION", "Choose Python, JavaScript, Java, or C++.", {
      language: "Choose Python, JavaScript, Java, or C++.",
    })
  }
  const files = cleanFiles(input.files)
  const organizationId = requireOrg(actor)
  const previous = await getDb().programmingDraft.findUnique({
    where: { userId_examQuestionId: { userId: actor.userId, examQuestionId: question.examQuestionId } },
  })
  const unchanged =
    previous !== null &&
    previous.language === input.language &&
    JSON.stringify(cleanFiles(previous.files)) === JSON.stringify(files)
  const handedInAt = input.handIn ? new Date() : unchanged ? (previous?.handedInAt ?? null) : null
  await getDb().programmingDraft.upsert({
    where: { userId_examQuestionId: { userId: actor.userId, examQuestionId: question.examQuestionId } },
    create: {
      organizationId,
      userId: actor.userId,
      examId: workspace.examId,
      examQuestionId: question.examQuestionId,
      language: input.language,
      files,
      handedInAt,
    },
    update: { language: input.language, files, handedInAt },
  })
  if (workspace.mode === "practice") {
    await getDb().programmingDraft.updateMany({
      where: { userId: actor.userId, examId: workspace.examId, submittedAt: { not: null } },
      data: { submittedAt: null },
    })
  }
  if (workspace.mode === "exam" && workspace.attemptId) {
    await saveAnswer(actor, {
      attemptId: workspace.attemptId,
      examQuestionId: question.examQuestionId,
      responseText: files[input.language],
      selectedOptionId: null,
    })
  }
  return { savedAt: new Date().toISOString() }
}

export async function submitProgrammingPaper(
  actor: Actor,
  input: { examId: string; language: string; answers: { examQuestionId: string; files: unknown }[] },
) {
  const workspace = await loadProgrammingWorkspace(actor, input.examId)
  if (workspace.mode === "preview") {
    throw new AppError("FORBIDDEN", "A preview cannot submit a student's paper.")
  }
  if (workspace.locked) throw new AppError("VALIDATION", "This paper has been submitted.")
  if (!isLanguageId(input.language)) {
    throw new AppError("VALIDATION", "Choose Python, JavaScript, Java, or C++.")
  }
  const byId = new Map(input.answers.map((answer) => [answer.examQuestionId, cleanFiles(answer.files)]))
  for (const question of workspace.questions) {
    const files = byId.get(question.examQuestionId) ?? EMPTY_FILES
    await saveProgrammingDraft(actor, {
      examId: workspace.examId,
      examQuestionId: question.examQuestionId,
      language: input.language,
      files,
    })
  }
  if (workspace.mode === "practice") {
    await getDb().programmingDraft.updateMany({
      where: { userId: actor.userId, examId: workspace.examId },
      data: { submittedAt: new Date() },
    })
    return { submitted: true, official: false }
  }
  if (!workspace.attemptId) throw new AppError("VALIDATION", "Start the exam before submitting it.")
  await submitAttempt(actor, workspace.attemptId)
  return { submitted: true, official: true }
}
