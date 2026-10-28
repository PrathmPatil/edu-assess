import type { Actor } from "@/server/actor"
import { liveOrganization, requireOrg } from "@/server/actor"
import { writeAudit } from "@/server/audit"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { assertPermission } from "@/server/permissions"

export async function redactStudentScripts(actor: Actor, studentId: string, reason: string) {
  assertPermission(actor.role, "retention.manage")
  const organization = await liveOrganization(actor)
  if (reason.trim().length < 8) {
    throw new AppError("VALIDATION", "Write why these answers should be removed.")
  }
  const enrollment = await getDb().enrollment.findFirst({
    where: { organizationId: organization.id, studentId },
  })
  const link = await getDb().roleAssignment.findFirst({
    where: { organizationId: organization.id, userId: studentId, role: "STUDENT" },
  })
  if (!enrollment && !link) throw new AppError("NOT_FOUND", "Student not found.")
  const attempts = await getDb().examAttempt.findMany({
    where: { organizationId: organization.id, studentId },
    select: { id: true },
  })
  await getDb().$transaction(async (tx) => {
    if (attempts.length > 0) {
      await tx.attemptAnswer.updateMany({
        where: { attemptId: { in: attempts.map((attempt) => attempt.id) } },
        data: { responseText: "", selectedOptionId: null },
      })
    }
    await tx.deletionRequest.create({
      data: {
        organizationId: organization.id,
        studentId,
        requestedById: actor.userId,
        reason: reason.trim(),
        status: "COMPLETED",
      },
    })
    await writeAudit(tx, {
      organizationId: organization.id,
      actorId: actor.userId,
      action: "retention.redact",
      targetType: "user",
      targetId: studentId,
      reason: reason.trim(),
      metadata: { scripts: attempts.length },
    })
  })
}

export async function listDeletionRequests(actor: Actor) {
  assertPermission(actor.role, "retention.manage")
  const organizationId = requireOrg(actor)
  return getDb().deletionRequest.findMany({
    where: { organizationId },
    include: { student: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  })
}
