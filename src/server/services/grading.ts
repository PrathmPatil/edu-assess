import type { Prisma } from "@prisma/client"
import type { Actor, Tx } from "@/server/actor"
import { liveOrganization, requireOrg } from "@/server/actor"
import { writeAudit } from "@/server/audit"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { assertPermission, roleHas } from "@/server/permissions"
import { stemWithoutHiddenCases } from "@/server/released-text"
import type { RubricCriterion } from "@/server/papers"
import { rubricIdentity, suggestWrittenMarks } from "@/server/ai/provider"
import { assertMarkValue, scoreDescriptive, scoreMcq, scoreShort } from "@/server/score"

function readRubric(value: Prisma.JsonValue | null): RubricCriterion[] | null {
  if (!Array.isArray(value)) return null
  const rubric: RubricCriterion[] = []
  for (const row of value) {
    if (!row || typeof row !== "object" || Array.isArray(row)) return null
    const record = row as Record<string, unknown>
    if (
      typeof record.name !== "string" ||
      typeof record.maximumMarks !== "number" ||
      typeof record.detail !== "string"
    ) {
      return null
    }
    rubric.push({
      name: record.name,
      maximumMarks: record.maximumMarks,
      detail: record.detail,
    })
  }
  return rubric
}

export async function gradeSubmittedAttempt(tx: Tx, attemptId: string) {
  const attempt = await tx.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      answers: true,
      exam: {
        include: {
          items: {
            include: {
              questionVersion: { include: { options: true } },
            },
          },
        },
      },
    },
  })
  if (!attempt) throw new AppError("NOT_FOUND", "Attempt not found.")
  const existing = await tx.gradeEntry.count({ where: { attemptId } })
  if (existing > 0) return
  for (const item of attempt.exam.items) {
    const answer = attempt.answers.find((row) => row.examQuestionId === item.id)
    const version = item.questionVersion
    let suggestion =
      version.type === "MCQ"
        ? scoreMcq(
            answer?.selectedOptionId ?? null,
            version.options.find((option) => option.isCorrect)?.id ?? null,
            item.marks,
          )
        : version.type === "SHORT"
          ? scoreShort(answer?.responseText ?? "", version.answerKey, item.marks)
          : scoreDescriptive(
              answer?.responseText ?? "",
              version.answerKey,
              item.marks,
              readRubric(version.rubric),
            )
    if (version.type !== "MCQ") {
      const remote = await suggestWrittenMarks({
        stem: version.stem,
        answerKey: version.answerKey,
        response: answer?.responseText ?? "",
        maximumMarks: item.marks,
        rubric: readRubric(version.rubric),
      })
      if (remote) {
        const identity = rubricIdentity()
        suggestion = {
          ...suggestion,
          suggestedMarks: remote.suggestedMarks,
          evidence: remote.evidence,
          modelVersion: identity.model,
          requiresTeacherReview: true,
          method: "RUBRIC_SUGGESTION",
          criteria: remote.criteria ?? suggestion.criteria,
        }
      }
    }
    await tx.gradeEntry.create({
      data: {
        organizationId: attempt.organizationId,
        attemptId,
        examQuestionId: item.id,
        maximumMarks: item.marks,
        suggestedMarks: suggestion.suggestedMarks,
        finalMarks: suggestion.requiresTeacherReview
          ? null
          : suggestion.suggestedMarks,
        method: suggestion.method,
        status: suggestion.requiresTeacherReview ? "AI_SUGGESTED" : "APPROVED",
        evidence: suggestion.evidence,
        criteria:
          suggestion.criteria.length > 0 ? suggestion.criteria : undefined,
        modelVersion: suggestion.modelVersion,
      },
    })
  }
  const pending = await tx.gradeEntry.count({
    where: { attemptId, status: "AI_SUGGESTED" },
  })
  if (pending === 0) {
    await tx.examAttempt.update({
      where: { id: attemptId },
      data: { status: "GRADED" },
    })
  }
  const identity = rubricIdentity()
  await tx.aiRun.create({
    data: {
      organizationId: attempt.organizationId,
      purpose: "grade.suggest",
      provider: identity.provider,
      model: identity.model,
      targetType: "exam_attempt",
      targetId: attemptId,
    },
  })
}

async function teacherCanMark(actor: Actor, classSectionId: string, subjectId: string) {
  const organizationId = requireOrg(actor)
  if (roleHas(actor.role, "grade.moderate")) return
  if (!roleHas(actor.role, "grade.review")) {
    throw new AppError("FORBIDDEN", "You cannot mark this script.")
  }
  const offering = await getDb().classSubject.findFirst({
    where: { organizationId, classSectionId, subjectId },
  })
  if (!offering) throw new AppError("NOT_FOUND", "Class subject not found.")
  const assigned = await getDb().teacherAssignment.findFirst({
    where: {
      organizationId,
      userId: actor.userId,
      classSubjectId: offering.id,
    },
  })
  if (!assigned) {
    throw new AppError("FORBIDDEN", "You are not assigned to this class.")
  }
}

export async function listGradingQueue(actor: Actor) {
  if (
    !roleHas(actor.role, "grade.review") &&
    !roleHas(actor.role, "grade.moderate")
  ) {
    throw new AppError("FORBIDDEN", "You do not have a marking queue.")
  }
  const organizationId = requireOrg(actor)
  const assigned =
    actor.role === "EXAM_CONTROLLER"
      ? null
      : await getDb().teacherAssignment.findMany({
          where: { organizationId, userId: actor.userId },
          include: { classSubject: true },
        })
  const pairs = assigned?.map((row) => row.classSubject) ?? null
  if (pairs && pairs.length === 0) return []
  const attempts = await getDb().examAttempt.findMany({
    where: {
      organizationId,
      grades: { some: { status: "AI_SUGGESTED" } },
      exam: pairs
        ? {
            OR: pairs.map((pair) => ({
              classSectionId: pair.classSectionId,
              subjectId: pair.subjectId,
            })),
          }
        : undefined,
    },
    include: {
      student: true,
      exam: { include: { subject: true, classSection: true } },
      grades: true,
    },
    orderBy: { submittedAt: "asc" },
  })
  return attempts.map((attempt) => ({
    attemptId: attempt.id,
    studentName: attempt.student.name,
    examTitle: attempt.exam.title,
    subjectName: attempt.exam.subject.name,
    classLabel: `Class ${attempt.exam.classSection.gradeLabel} ${attempt.exam.classSection.division}`,
    pending: attempt.grades.filter((grade) => grade.status === "AI_SUGGESTED")
      .length,
    submittedAt: attempt.submittedAt,
  }))
}

export async function listMarkingBoard(actor: Actor) {
  if (
    !roleHas(actor.role, "grade.review") &&
    !roleHas(actor.role, "grade.moderate")
  ) {
    throw new AppError("FORBIDDEN", "You do not have a marking queue.")
  }
  const organizationId = requireOrg(actor)
  const assigned =
    actor.role === "EXAM_CONTROLLER"
      ? null
      : await getDb().teacherAssignment.findMany({
          where: { organizationId, userId: actor.userId },
          include: { classSubject: true },
        })
  const pairs = assigned?.map((row) => row.classSubject) ?? null
  if (pairs && pairs.length === 0) return []
  const attempts = await getDb().examAttempt.findMany({
    where: {
      organizationId,
      exam: pairs
        ? {
            OR: pairs.map((pair) => ({
              classSectionId: pair.classSectionId,
              subjectId: pair.subjectId,
            })),
          }
        : undefined,
    },
    include: {
      student: true,
      exam: { include: { subject: true, classSection: true } },
      grades: true,
    },
    orderBy: [{ exam: { classSection: { gradeLabel: "asc" } } }, { student: { name: "asc" } }],
  })
  const enrollments = await getDb().enrollment.findMany({
    where: { organizationId, studentId: { in: attempts.map((attempt) => attempt.studentId) } },
  })
  const roll = new Map(enrollments.map((row) => [`${row.classSectionId}:${row.studentId}`, row.rollNumber]))
  return attempts.map((attempt) => {
    const scored = attempt.grades.some((grade) => grade.finalMarks !== null)
    const total = attempt.grades.reduce((sum, grade) => sum + (grade.finalMarks ?? 0), 0)
    const maximum = attempt.grades.reduce((sum, grade) => sum + grade.maximumMarks, 0)
    return {
      attemptId: attempt.id,
      studentName: attempt.student.name,
      rollNumber: roll.get(`${attempt.exam.classSectionId}:${attempt.studentId}`) ?? "",
      classSectionId: attempt.exam.classSectionId,
      classLabel: `Class ${attempt.exam.classSection.gradeLabel} ${attempt.exam.classSection.division}`,
      subjectId: attempt.exam.subjectId,
      subjectName: attempt.exam.subject.name,
      examId: attempt.exam.id,
      examTitle: attempt.exam.title,
      examStatus: attempt.exam.status,
      attemptStatus: attempt.status,
      pending: attempt.grades.filter((grade) => grade.status === "AI_SUGGESTED").length,
      marks: scored || attempt.grades.length > 0 ? `${total}/${maximum || attempt.exam.totalMarks}` : "—",
      submittedAt: attempt.submittedAt,
    }
  })
}

export async function getGradeReview(actor: Actor, attemptId: string) {
  const organizationId = requireOrg(actor)
  const attempt = await getDb().examAttempt.findFirst({
    where: { id: attemptId, organizationId },
    include: {
      student: true,
      answers: true,
      grades: true,
      exam: {
        include: {
          subject: true,
          classSection: true,
          items: {
            orderBy: { sortOrder: "asc" },
            include: {
              section: true,
              questionVersion: {
                include: { options: { orderBy: { sortOrder: "asc" } } },
              },
            },
          },
        },
      },
    },
  })
  if (!attempt) throw new AppError("NOT_FOUND", "Script not found.")
  const showKey =
    roleHas(actor.role, "paper.edit") ||
    roleHas(actor.role, "paper.approve") ||
    roleHas(actor.role, "paper.export")
  if (!showKey) {
    for (const item of attempt.exam.items) {
      item.questionVersion.answerKey = ""
      item.questionVersion.stem = stemWithoutHiddenCases(item.questionVersion.stem)
    }
    for (const grade of attempt.grades) {
      grade.evidence = ""
      grade.criteria = null
    }
  }
  await teacherCanMark(
    actor,
    attempt.exam.classSectionId,
    attempt.exam.subjectId,
  )
  await writeAudit(getDb(), {
    organizationId,
    actorId: actor.userId,
    action: "script.view",
    targetType: "exam_attempt",
    targetId: attempt.id,
    metadata: { examId: attempt.examId },
  })
  return attempt
}

export async function reviewGrade(
  actor: Actor,
  gradeEntryId: string,
  finalMarks: number,
  reason: string,
) {
  await liveOrganization(actor)
  const organizationId = requireOrg(actor)
  const grade = await getDb().gradeEntry.findFirst({
    where: { id: gradeEntryId, organizationId },
    include: {
      attempt: { include: { exam: true } },
    },
  })
  if (!grade) throw new AppError("NOT_FOUND", "Mark entry not found.")
  if (grade.attempt.exam.status === "PUBLISHED") {
    throw new AppError(
      "VALIDATION",
      "Results are published. A published mark cannot be edited here.",
    )
  }
  await teacherCanMark(
    actor,
    grade.attempt.exam.classSectionId,
    grade.attempt.exam.subjectId,
  )
  assertMarkValue(finalMarks, grade.maximumMarks)
  const changed = finalMarks !== grade.suggestedMarks
  if (changed) {
    assertPermission(actor.role, "grade.override")
    if (reason.trim().length < 8) {
      throw new AppError(
        "VALIDATION",
        "When you change the suggestion, write a reason of at least 8 characters.",
      )
    }
  }
  await getDb().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Exam" WHERE id = CAST(${grade.attempt.examId} AS uuid) FOR UPDATE`
    const exam = await tx.exam.findFirst({ where: { id: grade.attempt.examId } })
    if (!exam || exam.status === "PUBLISHED") {
      throw new AppError(
        "VALIDATION",
        "Results are published. A published mark cannot be edited here.",
      )
    }
    await tx.gradeEntry.update({
      where: { id: grade.id },
      data: {
        finalMarks,
        status: "APPROVED",
        method: changed ? "TEACHER" : grade.method,
        reviewerId: actor.userId,
        overrideReason: reason.trim(),
      },
    })
    const pending = await tx.gradeEntry.count({
      where: { attemptId: grade.attemptId, status: "AI_SUGGESTED" },
    })
    if (pending === 0) {
      await tx.examAttempt.update({
        where: { id: grade.attemptId },
        data: { status: "GRADED" },
      })
    }
    await writeAudit(tx, {
      organizationId,
      actorId: actor.userId,
      action: changed ? "grade.override" : "grade.review",
      targetType: "grade_entry",
      targetId: grade.id,
      reason: reason.trim(),
      metadata: {
        examId: grade.attempt.examId,
        suggestedMarks: grade.suggestedMarks,
        finalMarks,
      },
    })
  })
}
