import type { Actor } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import { writeAudit } from "@/server/audit"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { assertPermission } from "@/server/permissions"
import {
  isChecked,
  isSittingKind,
  ruleForKind,
  sittingFromRecord,
  type SittingRules,
} from "@/lib/sitting"

export function rulesFromBody(body: Record<string, unknown>): SittingRules {
  return {
    restrictCopyPaste: isChecked(body.restrictCopyPaste),
    requireCamera: isChecked(body.requireCamera),
    requireMicrophone: isChecked(body.requireMicrophone),
    restrictTabChange: isChecked(body.restrictTabChange),
    requireScreenShare: isChecked(body.requireScreenShare),
  }
}

export async function saveSittingRules(actor: Actor, examId: string, rules: SittingRules) {
  assertPermission(actor.role, "exam.open")
  const organizationId = requireOrg(actor)
  const updated = await getDb().exam.updateMany({
    where: { id: examId, organizationId, status: { in: ["APPROVED", "IN_REVIEW"] } },
    data: rules,
  })
  if (updated.count === 0) {
    throw new AppError("VALIDATION", "Set sitting access on a paper that is in review or approved.")
  }
  await writeAudit(getDb(), {
    organizationId,
    actorId: actor.userId,
    action: "exam.sitting",
    targetType: "exam",
    targetId: examId,
    metadata: rules,
  })
}

export async function recordSittingSignal(actor: Actor, examId: string, kind: string) {
  assertPermission(actor.role, "attempt.answer")
  if (actor.role !== "STUDENT") {
    throw new AppError("FORBIDDEN", "Only the student sitting the paper can send this.")
  }
  if (!isSittingKind(kind)) {
    throw new AppError("VALIDATION", "That sitting check is not recognised.")
  }
  const organizationId = requireOrg(actor)
  const attempt = await getDb().examAttempt.findFirst({
    where: { examId, organizationId, studentId: actor.userId },
    include: { exam: true },
  })
  if (!attempt) throw new AppError("NOT_FOUND", "Exam not found.")
  if (attempt.status !== "IN_PROGRESS") {
    throw new AppError("VALIDATION", "Start the exam before this check.")
  }
  if (attempt.expiresAt && attempt.expiresAt < new Date()) {
    throw new AppError("VALIDATION", "Time is up.")
  }
  const rules = sittingFromRecord(attempt.exam)
  if (!rules[ruleForKind(kind)]) {
    throw new AppError("VALIDATION", "That check is not on for this paper.")
  }
  const existing = await getDb().sittingSignal.count({
    where: { attemptId: attempt.id, kind },
  })
  if (existing >= 40) return { recorded: false }
  await getDb().sittingSignal.create({
    data: {
      organizationId,
      examId: attempt.examId,
      attemptId: attempt.id,
      kind,
    },
  })
  return { recorded: true }
}
