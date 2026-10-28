import type { OrganizationStatus, Prisma, Role } from "@prisma/client"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"

export type Actor = {
  userId: string
  email: string
  name: string
  role: Role
  organizationId: string | null
  organizationStatus: OrganizationStatus | null
}

export function requireOrg(actor: Actor) {
  if (!actor.organizationId) {
    throw new AppError(
      "FORBIDDEN",
      "This action belongs to a school workspace.",
    )
  }
  return actor.organizationId
}

export async function liveOrganization(actor: Actor) {
  const organizationId = requireOrg(actor)
  const organization = await getDb().organization.findUnique({
    where: { id: organizationId },
  })
  if (!organization) throw new AppError("NOT_FOUND", "School not found.")
  if (
    organization.status === "SUSPENDED" ||
    organization.status === "ARCHIVED"
  ) {
    throw new AppError(
      "FORBIDDEN",
      "This school is suspended or archived, so changes are blocked.",
    )
  }
  return organization
}

export type Tx = Prisma.TransactionClient
