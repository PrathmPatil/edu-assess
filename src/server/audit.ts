import type { Prisma } from "@prisma/client"
import type { Tx } from "@/server/actor"
import type { Db } from "@/server/db"

type Writer = Db | Tx

export async function writeAudit(
  db: Writer,
  entry: {
    organizationId?: string | null
    actorId: string
    action: string
    targetType: string
    targetId: string
    reason?: string
    metadata?: Prisma.InputJsonValue
  },
) {
  await db.auditLog.create({
    data: {
      organizationId: entry.organizationId ?? null,
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      reason: entry.reason ?? "",
      metadata: entry.metadata,
    },
  })
}

export const PLATFORM_AUDIT_ACTIONS = [
  "school.create",
  "school.update",
  "school.activate",
  "school.suspend",
  "school.archive",
] as const
