import { beforeEach, describe, expect, it } from "vitest"
import type { Actor } from "@/server/actor"
import { runAction } from "@/server/action"
import { getDb } from "@/server/db"
import { hashPassword } from "@/server/passwords"
import { createSchool } from "@/server/services/platform"
import { emptyDatabase } from "../prisma/wipe"

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform@test.dev",
      passwordHash: await hashPassword("test-pass-1"),
      status: "ACTIVE",
      roleAssignments: { create: { role: "SUPERADMIN" } },
    },
  })
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: "SUPERADMIN",
    organizationId: null,
    organizationStatus: null,
  }
}

describe("create school", () => {
  beforeEach(emptyDatabase)

  it("returns a separate message for every invalid field and still records the call", async () => {
    const platform = await platformActor()
    const input = {
      name: "North Ridge",
      slug: "North Ridge",
      code: "N",
      city: "Pune",
      board: "C",
      adminName: "A",
      adminEmail: "not-an-email",
      adminPassword: "password",
    }
    const state = await runAction(async () => {
      await createSchool(platform, input)
    }, { action: "createSchool" })

    expect(state?.fieldErrors).toMatchObject({
      slug: "Use lowercase letters, numbers, and hyphens.",
      code: "Use 2–12 letters or numbers.",
      board: "Enter the board.",
      adminName: "Enter the admin's name.",
      adminEmail: "Enter a valid email for the school admin.",
      adminPassword: "Include a number.",
    })
    expect(state?.fieldErrors?.name).toBeUndefined()
    expect(state?.error).toContain("Slug: Use lowercase letters, numbers, and hyphens.")
    expect(state?.error).toContain("School code: Use 2–12 letters or numbers.")

    const log = await getDb().requestLog.findFirst({ where: { action: "createSchool" } })
    expect(log?.statusCode).toBe(400)
    expect(log?.status).toBe("VALIDATION")
    expect(log?.message).toContain("Slug:")
    expect(log?.message).toContain("Temporary password:")
    expect(log?.message).not.toContain("not-an-email")
  })

  it("creates the school once every field is valid", async () => {
    const platform = await platformActor()
    const created = await createSchool(platform, {
      name: "North Ridge",
      slug: "north-ridge",
      code: "NRD",
      city: "Pune",
      board: "CBSE",
      adminName: "Asha Rao",
      adminEmail: "asha.rao@test.dev",
      adminPassword: "test-pass-1",
    })
    const school = await getDb().organization.findUniqueOrThrow({ where: { id: created.organizationId } })
    expect(school.slug).toBe("north-ridge")
    expect(school.code).toBe("NRD")
  })
})
