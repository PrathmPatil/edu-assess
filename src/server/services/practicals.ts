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
  testCases: z.string().trim().optional().default(""),
})

async function assigned(actor: Actor, classSectionId: string, subjectId: string) {
  // ... existing code ...
}

export async function createPractical(actor: Actor, input: z.input<typeof taskSchema>) {
  assertPermission(actor.role, "practical.manage")
  await requireModule(actor, "practicalsEnabled")
  const organization = await liveOrganization(actor)
  const parsed = taskSchema.safeParse(input)
  if (!parsed.success) throw new AppError("VALIDATION", zodMessage(parsed.error))
  await assigned(actor, parsed.data.classSectionId, parsed.data.subjectId)

  const cases: { input: string; expected: string }[] = []
  if (parsed.data.testCases) {
    for (const line of parsed.data.testCases.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const [caseInput, caseExpected] = trimmed.split("|").map((part) => part.trim())
      if (!caseInput || !caseExpected) {
        throw new AppError("VALIDATION", "Each test case line needs input and expected output separated by |.")
      }
      cases.push({ input: caseInput, expected: caseExpected })
    }
  }

  const task = await getDb().practicalTask.create({
    data: {
      organizationId: organization.id,
      classSectionId: parsed.data.classSectionId,
      subjectId: parsed.data.subjectId,
      title: parsed.data.title,
      brief: parsed.data.brief,
      starterCode: parsed.data.starterCode,
      expectedOutput: parsed.data.expectedOutput,
      testCases: cases.length > 0 ? cases : undefined,
      createdById: actor.userId,
    },
  })
  return { taskId: task.id }
}

export async function listTeacherPracticals(actor: Actor) {
  // ... existing code ...
}

export async function listStudentPracticals(actor: Actor) {
  // ... existing code ...
}

export async function getStudentPractical(actor: Actor, taskId: string) {
  // ... existing code ...
}

export async function submitPractical(actor: Actor, taskId: string, source: string) {
  assertPermission(actor.role, "practical.submit")
  await requireModule(actor, "practicalsEnabled")
  const { task } = await getStudentPractical(actor, taskId)

  const testCases = (task.testCases as { input: string; expected: string }[]) || []
  const allCases = [{ input: "", expected: task.expectedOutput }, ...testCases]
  const caseResults: { input: string; expected: string; actual: string; pass: boolean }[] = []

  for (const item of allCases) {
    const inputs = item.input ? item.input.split(",").map((s) => s.trim()) : []
    const result = runLab(source, item.expected, task.instructionLimit, inputs)
    caseResults.push({
      input: item.input || "Default",
      expected: item.expected,
      actual: result.stdout,
      pass: result.passed,
    })
  }

  const overallPassed = caseResults.every((r) => r.pass)
  const firstResult = caseResults[0]!

  await getDb().practicalSubmission.upsert({
    where: { taskId_studentId: { taskId: task.id, studentId: actor.userId } },
    create: {
      organizationId: task.organizationId,
      taskId: task.id,
      studentId: actor.userId,
      source,
      stdout: firstResult.actual,
      stderr: overallPassed ? "" : "One or more test cases failed.",
      passed: overallPassed,
      steps: 0, // we don't track overall steps easily across multiple runs
      status: "SUBMITTED",
      caseResults,
    },
    update: {
      source,
      stdout: firstResult.actual,
      stderr: overallPassed ? "" : "One or more test cases failed.",
      passed: overallPassed,
      status: "SUBMITTED",
      reviewerNote: "",
      caseResults,
    },
  })
  return { passed: overallPassed, results: caseResults }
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
