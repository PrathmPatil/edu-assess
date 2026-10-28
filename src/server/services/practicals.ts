import { z } from "zod"
import type { Actor } from "@/server/actor"
import { liveOrganization, requireOrg } from "@/server/actor"
import { writeAudit } from "@/server/audit"
import { getDb } from "@/server/db"
import { AppError, zodMessage } from "@/server/errors"
import { assertPermission, roleHas } from "@/server/permissions"
import { requireModule } from "@/server/flags"
import { runLab } from "@/server/runner/lab"

const taskSchema = z.object({
  classSectionId: z.uuid(),
  subjectId: z.uuid(),
  title: z.string().trim().min(3).max(140),
  brief: z.string().trim().min(8).max(2000),
  starterCode: z.string().max(4000).default(""),
  expectedOutput: z.string().trim().min(1).max(2000),
})

async function assigned(actor: Actor, classSectionId: string, subjectId: string) {
  const organizationId = requireOrg(actor)
  const offering = await getDb().classSubject.findFirst({
    where: { organizationId, classSectionId, subjectId },
  })
  if (!offering) throw new AppError("NOT_FOUND", "Class subject not found.")
  if (roleHas(actor.role, "grade.moderate")) return offering
  const row = await getDb().teacherAssignment.findFirst({
    where: { organizationId, userId: actor.userId, classSubjectId: offering.id },
  })
  if (!row) throw new AppError("FORBIDDEN", "You are not assigned to this class and subject.")
  return offering
}

export async function createPractical(actor: Actor, input: z.input<typeof taskSchema>) {
  assertPermission(actor.role, "practical.manage")
  await requireModule(actor, "practicalsEnabled")
  const organization = await liveOrganization(actor)
  const parsed = taskSchema.safeParse(input)
  if (!parsed.success) throw new AppError("VALIDATION", zodMessage(parsed.error))
  await assigned(actor, parsed.data.classSectionId, parsed.data.subjectId)
  const task = await getDb().practicalTask.create({
    data: {
      organizationId: organization.id,
      classSectionId: parsed.data.classSectionId,
      subjectId: parsed.data.subjectId,
      title: parsed.data.title,
      brief: parsed.data.brief,
      starterCode: parsed.data.starterCode,
      expectedOutput: parsed.data.expectedOutput,
      createdById: actor.userId,
    },
  })
  return { taskId: task.id }
}

export async function listTeacherPracticals(actor: Actor) {
  assertPermission(actor.role, "practical.manage")
  await requireModule(actor, "practicalsEnabled")
  const organizationId = requireOrg(actor)
  const rows = await getDb().teacherAssignment.findMany({
    where: { organizationId, userId: actor.userId },
    include: { classSubject: true },
  })
  if (rows.length === 0) return []
  return getDb().practicalTask.findMany({
    where: {
      organizationId,
      OR: rows.map((row) => ({
        classSectionId: row.classSubject.classSectionId,
        subjectId: row.classSubject.subjectId,
      })),
    },
    include: { subject: true, classSection: true, submissions: true },
    orderBy: { createdAt: "desc" },
  })
}

export async function listStudentPracticals(actor: Actor) {
  assertPermission(actor.role, "practical.submit")
  await requireModule(actor, "practicalsEnabled")
  const organizationId = requireOrg(actor)
  const enrollment = await getDb().enrollment.findFirst({
    where: { organizationId, studentId: actor.userId },
  })
  if (!enrollment) return []
  return getDb().practicalTask.findMany({
    where: { organizationId, classSectionId: enrollment.classSectionId },
    include: {
      subject: true,
      submissions: { where: { studentId: actor.userId } },
    },
    orderBy: { createdAt: "desc" },
  })
}

export async function getStudentPractical(actor: Actor, taskId: string) {
  assertPermission(actor.role, "practical.submit")
  await requireModule(actor, "practicalsEnabled")
  const organizationId = requireOrg(actor)
  const task = await getDb().practicalTask.findFirst({
    where: { id: taskId, organizationId },
    include: { subject: true, classSection: true },
  })
  if (!task) throw new AppError("NOT_FOUND", "Practical not found.")
  const enrollment = await getDb().enrollment.findFirst({
    where: {
      organizationId,
      studentId: actor.userId,
      classSectionId: task.classSectionId,
    },
  })
  if (!enrollment) throw new AppError("NOT_FOUND", "Practical not found.")
  const submission = await getDb().practicalSubmission.findUnique({
    where: { taskId_studentId: { taskId: task.id, studentId: actor.userId } },
  })
  return { task, submission }
}

export async function submitPractical(actor: Actor, taskId: string, source: string) {
  assertPermission(actor.role, "practical.submit")
  await requireModule(actor, "practicalsEnabled")
  const { task } = await getStudentPractical(actor, taskId)
  const result = runLab(source, task.expectedOutput, task.instructionLimit)
  await getDb().practicalSubmission.upsert({
    where: { taskId_studentId: { taskId: task.id, studentId: actor.userId } },
    create: {
      organizationId: task.organizationId,
      taskId: task.id,
      studentId: actor.userId,
      source,
      stdout: result.stdout,
      stderr: result.stderr,
      passed: result.passed,
      steps: result.steps,
      status: "SUBMITTED",
    },
    update: {
      source,
      stdout: result.stdout,
      stderr: result.stderr,
      passed: result.passed,
      steps: result.steps,
      status: "SUBMITTED",
      reviewerNote: "",
    },
  })
  return result
}

export async function getPracticalReview(actor: Actor, taskId: string) {
  assertPermission(actor.role, "practical.evaluate")
  await requireModule(actor, "practicalsEnabled")
  const task = await getDb().practicalTask.findFirst({
    where: { id: taskId, organizationId: requireOrg(actor) },
    include: {
      subject: true,
      classSection: true,
      submissions: { include: { student: true }, orderBy: { student: { name: "asc" } } },
    },
  })
  if (!task) throw new AppError("NOT_FOUND", "Practical not found.")
  await assigned(actor, task.classSectionId, task.subjectId)
  return task
}

export async function reviewPractical(actor: Actor, submissionId: string, note: string) {
  assertPermission(actor.role, "practical.evaluate")
  await requireModule(actor, "practicalsEnabled")
  const organization = await liveOrganization(actor)
  if (note.trim().length < 8) {
    throw new AppError("VALIDATION", "Write a short note for the student.")
  }
  const submission = await getDb().practicalSubmission.findFirst({
    where: { id: submissionId, organizationId: organization.id },
    include: { task: true },
  })
  if (!submission) throw new AppError("NOT_FOUND", "Submission not found.")
  await assigned(actor, submission.task.classSectionId, submission.task.subjectId)
  await getDb().$transaction(async (tx) => {
    await tx.practicalSubmission.update({
      where: { id: submission.id },
      data: { status: "REVIEWED", reviewerNote: note.trim() },
    })
    await writeAudit(tx, {
      organizationId: organization.id,
      actorId: actor.userId,
      action: "practical.evaluate",
      targetType: "practical_submission",
      targetId: submission.id,
      reason: note.trim(),
    })
  })
}
