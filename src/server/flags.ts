import type { Actor } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"

export async function schoolSettings(organizationId: string) {
  return getDb().organizationSettings.findUnique({ where: { organizationId } })
}

export async function requireModule(
  actor: Actor,
  module: "vivaEnabled" | "practicalsEnabled" | "parentPortalEnabled",
) {
  const organizationId = requireOrg(actor)
  const settings = await schoolSettings(organizationId)
  if (!settings?.[module]) {
    throw new AppError("FORBIDDEN", "The school has not turned this on.")
  }
  return settings
}
