import { createHash, randomBytes } from "node:crypto"
import type { Role } from "@prisma/client"
import type { Actor } from "@/server/actor"
import type { ClientSystem } from "@/server/client-system"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { verifyPassword } from "@/server/passwords"

export const SESSION_COOKIE = "pariksha_session"

const ROLE_PRIORITY: Role[] = [
  "SUPERADMIN",
  "SCHOOL_ADMIN",
  "EXAM_CONTROLLER",
  "PRINCIPAL",
  "ACADEMIC_COORDINATOR",
  "TEACHER",
  "LAB_INSTRUCTOR",
  "INVIGILATOR",
  "SUPPORT_AUDITOR",
  "STUDENT",
  "PARENT",
]

const failures = new Map<string, { count: number; resetAt: number }>()

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

function assertLoginRate(email: string) {
  if (process.env.VITEST) return
  const now = Date.now()
  const current = failures.get(email)
  if (current && current.resetAt > now && current.count >= 8) {
    throw new AppError(
      "VALIDATION",
      "Too many sign-in attempts. Wait a few minutes and try again.",
    )
  }
}

function recordFailure(email: string) {
  if (process.env.VITEST) return
  const now = Date.now()
  const current = failures.get(email)
  if (!current || current.resetAt < now) {
    failures.set(email, { count: 1, resetAt: now + 10 * 60 * 1000 })
    return
  }
  current.count += 1
}

export async function authenticate(
  email: string,
  password: string,
): Promise<Actor> {
  const normalised = email.trim().toLowerCase()
  assertLoginRate(normalised)
  const user = await getDb().user.findUnique({
    where: { email: normalised },
    include: {
      roleAssignments: { where: { active: true } },
    },
  })
  const passwordOk =
    user && (await verifyPassword(password, user.passwordHash))
  if (!user || !passwordOk) {
    recordFailure(normalised)
    throw new AppError("UNAUTHENTICATED", "Email or password is incorrect.")
  }
  if (user.status !== "ACTIVE") {
    throw new AppError(
      "FORBIDDEN",
      "This account is deactivated. Ask a school admin to restore it.",
    )
  }
  const assignments = [...user.roleAssignments].sort(
    (a, b) => ROLE_PRIORITY.indexOf(a.role) - ROLE_PRIORITY.indexOf(b.role),
  )
  const assignment = assignments[0]
  if (!assignment) {
    throw new AppError(
      "FORBIDDEN",
      "No active role is assigned to this account.",
    )
  }
  let organizationStatus: Actor["organizationStatus"] = null
  if (assignment.organizationId) {
    const organization = await getDb().organization.findUnique({
      where: { id: assignment.organizationId },
    })
    if (!organization) {
      throw new AppError("FORBIDDEN", "This school is no longer available.")
    }
    if (organization.status === "SUSPENDED") {
      throw new AppError(
        "FORBIDDEN",
        "This school is suspended. The platform superadmin can restore access.",
      )
    }
    if (organization.status === "ARCHIVED") {
      throw new AppError("FORBIDDEN", "This school has been archived.")
    }
    organizationStatus = organization.status
  }
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: assignment.role,
    organizationId: assignment.organizationId,
    organizationStatus,
  }
}

export async function createSession(actor: Actor, system?: ClientSystem) {
  const token = randomBytes(32).toString("hex")
  await getDb().session.create({
    data: {
      tokenHash: hashToken(token),
      userId: actor.userId,
      role: actor.role,
      organizationId: actor.organizationId,
      expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000),
      ipAddress: (system?.ipAddress ?? "").slice(0, 80),
      userAgent: (system?.userAgent ?? "").slice(0, 400),
      browser: (system?.browser ?? "").slice(0, 40),
      os: (system?.os ?? "").slice(0, 40),
      device: (system?.device ?? "").slice(0, 40),
    },
  })
  return token
}

export async function actorFromToken(token: string): Promise<Actor | null> {
  const session = await getDb().session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  })
  if (!session || session.expiresAt.getTime() < Date.now()) return null
  if (session.user.status !== "ACTIVE") return null
  const assignment = await getDb().roleAssignment.findFirst({
    where: {
      userId: session.userId,
      role: session.role,
      organizationId: session.organizationId,
      active: true,
    },
  })
  if (!assignment) return null
  let organizationStatus: Actor["organizationStatus"] = null
  if (session.organizationId) {
    const organization = await getDb().organization.findUnique({
      where: { id: session.organizationId },
    })
    if (!organization) return null
    if (
      organization.status === "SUSPENDED" ||
      organization.status === "ARCHIVED"
    ) {
      return null
    }
    organizationStatus = organization.status
  }
  return {
    userId: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.role,
    organizationId: session.organizationId,
    organizationStatus,
  }
}

export async function destroySession(token: string) {
  await getDb().session.deleteMany({
    where: { tokenHash: hashToken(token) },
  })
}

export async function listActiveRoles(userId: string) {
  return getDb().roleAssignment.findMany({
    where: { userId, active: true },
    include: { organization: { select: { name: true, status: true } } },
    orderBy: { createdAt: "asc" },
  })
}

export async function switchSessionRole(token: string, assignmentId: string) {
  const session = await getDb().session.findUnique({
    where: { tokenHash: hashToken(token) },
  })
  if (!session) throw new AppError("UNAUTHENTICATED", "Sign in again.")
  const assignment = await getDb().roleAssignment.findFirst({
    where: { id: assignmentId, userId: session.userId, active: true },
    include: { organization: true },
  })
  if (!assignment) {
    throw new AppError("FORBIDDEN", "That role is not active on your account.")
  }
  if (
    assignment.organization &&
    (assignment.organization.status === "SUSPENDED" ||
      assignment.organization.status === "ARCHIVED")
  ) {
    throw new AppError("FORBIDDEN", "That school is not open for sign-in.")
  }
  await getDb().session.update({
    where: { id: session.id },
    data: {
      role: assignment.role,
      organizationId: assignment.organizationId,
    },
  })
  return assignment.role
}
