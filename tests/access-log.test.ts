import { beforeEach, describe, expect, it } from "vitest"
import type { Actor } from "@/server/actor"
import { runAction } from "@/server/action"
import { listRequestLogs, recordAccess, type AccessIdentity } from "@/server/access-log"
import { describeUserAgent, systemFromHeaders } from "@/server/client-system"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { hashPassword } from "@/server/passwords"
import { createSession } from "@/server/session"
import { createPerson } from "@/server/services/academic"
import { activateSchool, createSchool } from "@/server/services/platform"
import { emptyDatabase } from "../prisma/wipe"

const SECRET = "test-pass-1"

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform@test.dev",
      passwordHash: await hashPassword(SECRET),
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

async function actorByEmail(email: string): Promise<Actor> {
  const user = await getDb().user.findUniqueOrThrow({
    where: { email },
    include: {
      roleAssignments: { where: { active: true }, include: { organization: true } },
    },
  })
  const assignment = user.roleAssignments[0]
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: assignment.role,
    organizationId: assignment.organizationId,
    organizationStatus: assignment.organization?.status ?? null,
  }
}

describe("request activity log", () => {
  beforeEach(emptyDatabase)

  it("reads the browser, system, and device from the user agent", () => {
    expect(
      describeUserAgent(
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      ),
    ).toEqual({ browser: "Chrome", os: "Linux", device: "Desktop" })
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0",
      ),
    ).toEqual({ browser: "Edge", os: "Windows", device: "Desktop" })
    expect(
      describeUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      ),
    ).toEqual({ browser: "Safari", os: "iOS", device: "Phone" })
    expect(
      describeUserAgent(
        "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      ),
    ).toEqual({ browser: "Safari", os: "iOS", device: "Tablet" })
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      ),
    ).toEqual({ browser: "Chrome", os: "Android", device: "Tablet" })
    expect(
      systemFromHeaders({
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0",
        forwardedFor: "203.0.113.8, 10.0.0.1",
        realIp: "10.0.0.9",
      }),
    ).toMatchObject({ ipAddress: "203.0.113.8", browser: "Edge", os: "Windows", device: "Desktop" })
  })

  it("records status codes with the sign-in system and keeps each school in its own list", async () => {
    const platform = await platformActor()
    const schoolA = await createSchool(platform, {
      name: "School A",
      slug: "school-a",
      code: "SCHA",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin A",
      adminEmail: "admin.a@test.dev",
      adminPassword: SECRET,
    })
    await createSchool(platform, {
      name: "School B",
      slug: "school-b",
      code: "SCHB",
      city: "Kochi",
      board: "ICSE",
      adminName: "Admin B",
      adminEmail: "admin.b@test.dev",
      adminPassword: SECRET,
    })
    await activateSchool(platform, schoolA.organizationId)
    const adminA = await actorByEmail("admin.a@test.dev")
    const adminB = await actorByEmail("admin.b@test.dev")
    await createPerson(adminA, {
      name: "Teacher A",
      email: "teacher.a@test.dev",
      role: "TEACHER",
      password: SECRET,
    })
    const teacher = await actorByEmail("teacher.a@test.dev")
    await createPerson(adminA, {
      name: "Controller A",
      email: "controller.a@test.dev",
      role: "EXAM_CONTROLLER",
      password: SECRET,
    })
    const controller = await actorByEmail("controller.a@test.dev")
    const chrome = {
      ipAddress: "203.0.113.10",
      userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0.0.0 Safari/537.36",
      browser: "Chrome",
      os: "Linux",
      device: "Desktop",
    }
    const phone = {
      ipAddress: "203.0.113.20",
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile/15E148 Safari/604.1",
      browser: "Safari",
      os: "iOS",
      device: "Phone",
    }

    await recordAccess(
      {
        action: "login",
        statusCode: 401,
        status: "UNAUTHENTICATED",
        email: "Admin.A@test.dev",
        message: "Email or password is incorrect.",
      },
      chrome,
    )
    await recordAccess(
      {
        action: "login",
        statusCode: 401,
        status: "UNAUTHENTICATED",
        email: "nobody@test.dev",
        message: "Email or password is incorrect.",
      },
      { ...chrome, ipAddress: "198.51.100.4" },
    )
    await recordAccess(
      { action: "openExam", statusCode: 200, status: "OK", email: "admin.b@test.dev" },
      phone,
    )

    await createSession(adminA, chrome)
    const session = await getDb().session.findFirstOrThrow({ where: { userId: adminA.userId } })
    const signedIn: AccessIdentity = {
      system: chrome,
      userId: adminA.userId,
      organizationId: adminA.organizationId,
      email: adminA.email,
      sessionId: session.id,
    }
    await getDb().session.delete({ where: { id: session.id } })
    await recordAccess({ action: "logout", statusCode: 303, status: "REDIRECT" }, signedIn)

    async function rejectLateAnswer() {
      return runAction(
        async () => {
          throw new AppError("VALIDATION", "Answer text is required.")
        },
        { email: "admin.a@test.dev" },
      )
    }
    await expect(rejectLateAnswer()).resolves.toEqual({ error: "Answer text is required." })

    const stored = await getDb().requestLog.findMany()
    expect(JSON.stringify(stored)).not.toContain(SECRET)

    const failed = stored.find((row) => row.email === "admin.a@test.dev" && row.statusCode === 401)
    expect(failed?.organizationId).toBe(adminA.organizationId)
    expect(failed?.browser).toBe("Chrome")
    expect(failed?.os).toBe("Linux")
    expect(failed?.ipAddress).toBe("203.0.113.10")
    expect(failed?.userId).toBe(adminA.userId)

    const unknown = stored.find((row) => row.email === "nobody@test.dev")
    expect(unknown?.organizationId).toBeNull()
    expect(unknown?.userId).toBeNull()

    const left = stored.find((row) => row.action === "logout")
    expect(left?.sessionId).toBe(session.id)
    expect(left?.ipAddress).toBe("203.0.113.10")
    expect(left?.device).toBe("Desktop")

    const rejected = stored.find((row) => row.action === "rejectLateAnswer")
    expect(rejected?.statusCode).toBe(400)
    expect(rejected?.status).toBe("VALIDATION")

    const platformRows = await listRequestLogs(platform)
    expect(platformRows.map((row) => row.email).sort()).toEqual(
      ["admin.a@test.dev", "admin.a@test.dev", "admin.a@test.dev", "admin.b@test.dev", "nobody@test.dev"].sort(),
    )
    const schoolARows = await listRequestLogs(adminA)
    expect(schoolARows.every((row) => row.organizationId === adminA.organizationId)).toBe(true)
    expect(schoolARows.some((row) => row.email === "nobody@test.dev")).toBe(false)
    expect(schoolARows.some((row) => row.email === "admin.b@test.dev")).toBe(false)
    const schoolBRows = await listRequestLogs(adminB)
    expect(schoolBRows.map((row) => row.action)).toEqual(["openExam"])
    await expect(listRequestLogs(teacher)).rejects.toMatchObject({ code: "FORBIDDEN" })
    await expect(listRequestLogs(controller)).rejects.toMatchObject({ code: "FORBIDDEN" })
  })
})
