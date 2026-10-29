import { Prisma } from "@prisma/client"
import { z } from "zod"
import type { Actor } from "@/server/actor"
import { writeAudit, PLATFORM_AUDIT_ACTIONS } from "@/server/audit"
import { getDb } from "@/server/db"
import { AppError, labeledFieldErrors, rethrowKnown, zodFieldErrors } from "@/server/errors"
import { hashPassword } from "@/server/passwords"
import { assertPermission } from "@/server/permissions"

const createSchoolSchema = z.object({
  name: z.string().trim().min(2, "Enter the school name.").max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Use lowercase letters, numbers, and hyphens.",
    )
    .max(48),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,12}$/, "Use 2–12 letters or numbers."),
  city: z.string().trim().max(80).optional().default(""),
  board: z.string().trim().min(2, "Enter the board.").max(40),
  adminName: z.string().trim().min(2, "Enter the admin's name.").max(80),
  adminEmail: z.email("Enter a valid email for the school admin."),
  adminPassword: z
    .string()
    .min(8, "Use at least 8 characters.")
    .regex(/[A-Za-z]/, "Include a letter.")
    .regex(/[0-9]/, "Include a number."),
})

const SCHOOL_FIELD_LABELS: Record<string, string> = {
  name: "School name",
  slug: "Slug",
  code: "School code",
  city: "City",
  board: "Board",
  adminName: "First school admin",
  adminEmail: "Admin email",
  adminPassword: "Temporary password",
}

export type CreateSchoolInput = z.input<typeof createSchoolSchema>

export async function createSchool(actor: Actor, input: CreateSchoolInput) {
  assertPermission(actor.role, "school.create")
  const parsed = createSchoolSchema.safeParse(input)
  if (!parsed.success) {
    const fields = zodFieldErrors(parsed.error)
    throw new AppError("VALIDATION", labeledFieldErrors(fields, SCHOOL_FIELD_LABELS), fields)
  }
  const data = parsed.data
  const email = data.adminEmail.toLowerCase()
  const existing = await getDb().user.findUnique({ where: { email } })
  if (existing) {
    throw new AppError("CONFLICT", "Admin email: That email already belongs to an account.", {
      adminEmail: "That email already belongs to an account.",
    })
  }
  const passwordHash = await hashPassword(data.adminPassword)
  try {
    return await getDb().$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name: data.name,
          slug: data.slug,
          code: data.code,
          city: data.city,
          board: data.board,
          status: "PENDING_SETUP",
          settings: { create: {} },
        },
      })
      const admin = await tx.user.create({
        data: {
          name: data.adminName,
          email,
          passwordHash,
          status: "ACTIVE",
        },
      })
      await tx.roleAssignment.create({
        data: {
          userId: admin.id,
          organizationId: organization.id,
          role: "SCHOOL_ADMIN",
        },
      })
      await writeAudit(tx, {
        organizationId: organization.id,
        actorId: actor.userId,
        action: "school.create",
        targetType: "organization",
        targetId: organization.id,
        metadata: { slug: organization.slug, adminEmail: email },
      })
      return { organizationId: organization.id }
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const target = JSON.stringify(error.meta?.target ?? "")
      if (target.includes("slug")) {
        throw new AppError("CONFLICT", "Slug: This slug is already used by another school.", {
          slug: "This slug is already used by another school.",
        })
      }
      if (target.includes("code")) {
        throw new AppError("CONFLICT", "School code: This code is already used by another school.", {
          code: "This code is already used by another school.",
        })
      }
    }
    rethrowKnown(error, "A school with that slug or code already exists.")
  }
}

async function setSchoolStatus(
  actor: Actor,
  organizationId: string,
  status: "ACTIVE" | "SUSPENDED" | "ARCHIVED",
  action: "school.activate" | "school.suspend" | "school.archive",
  permission: "school.activate" | "school.suspend" | "school.archive",
  reason: string,
) {
  assertPermission(actor.role, permission)
  if (status !== "ACTIVE" && reason.trim().length < 8) {
    throw new AppError(
      "VALIDATION",
      "Write a short reason (at least 8 characters).",
    )
  }
  const organization = await getDb().organization.findUnique({
    where: { id: organizationId },
  })
  if (!organization) throw new AppError("NOT_FOUND", "School not found.")
  await getDb().$transaction(async (tx) => {
    await tx.organization.update({
      where: { id: organizationId },
      data: { status },
    })
    await writeAudit(tx, {
      organizationId,
      actorId: actor.userId,
      action,
      targetType: "organization",
      targetId: organizationId,
      reason: reason.trim(),
      metadata: { from: organization.status, to: status },
    })
  })
}

export function activateSchool(actor: Actor, organizationId: string) {
  return setSchoolStatus(
    actor,
    organizationId,
    "ACTIVE",
    "school.activate",
    "school.activate",
    "",
  )
}

export function suspendSchool(
  actor: Actor,
  organizationId: string,
  reason: string,
) {
  return setSchoolStatus(
    actor,
    organizationId,
    "SUSPENDED",
    "school.suspend",
    "school.suspend",
    reason,
  )
}

export function archiveSchool(
  actor: Actor,
  organizationId: string,
  reason: string,
) {
  return setSchoolStatus(
    actor,
    organizationId,
    "ARCHIVED",
    "school.archive",
    "school.archive",
    reason,
  )
}

export async function listSchools(actor: Actor) {
  assertPermission(actor.role, "school.view")
  if (actor.role !== "SUPERADMIN") {
    throw new AppError("FORBIDDEN", "School directory is a platform view.")
  }
  const schools = await getDb().organization.findMany({
    orderBy: { createdAt: "desc" },
  })
  const [staff, students, exams] = await Promise.all([
    getDb().roleAssignment.groupBy({
      by: ["organizationId"],
      where: {
        active: true,
        role: { not: "STUDENT" },
        organizationId: { not: null },
      },
      _count: true,
    }),
    getDb().enrollment.groupBy({
      by: ["organizationId"],
      _count: true,
    }),
    getDb().exam.groupBy({
      by: ["organizationId"],
      where: { status: { not: "CANCELLED" } },
      _count: true,
    }),
  ])
  const count = (
    rows: { organizationId: string | null; _count: number }[],
    id: string,
  ) => rows.find((row) => row.organizationId === id)?._count ?? 0
  return schools.map((school) => ({
    ...school,
    staffCount: count(staff, school.id),
    studentCount: count(students, school.id),
    examCount: count(exams, school.id),
  }))
}

export async function getSchool(actor: Actor, organizationId: string) {
  assertPermission(actor.role, "school.view")
  if (actor.role !== "SUPERADMIN") {
    throw new AppError("FORBIDDEN", "Open the school from its own workspace.")
  }
  const school = await getDb().organization.findUnique({
    where: { id: organizationId },
    include: { settings: true },
  })
  if (!school) throw new AppError("NOT_FOUND", "School not found.")
  const [staffCount, studentCount, examCount] = await Promise.all([
    getDb().roleAssignment.count({
      where: {
        organizationId,
        active: true,
        role: { not: "STUDENT" },
      },
    }),
    getDb().enrollment.count({ where: { organizationId } }),
    getDb().exam.count({
      where: { organizationId, status: { not: "CANCELLED" } },
    }),
  ])
  return { ...school, staffCount, studentCount, examCount }
}

export async function getPlatformUsage(actor: Actor) {
  assertPermission(actor.role, "platform.usage.view")
  const [schools, active, suspended, users, liveExams] = await Promise.all([
    getDb().organization.count(),
    getDb().organization.count({ where: { status: "ACTIVE" } }),
    getDb().organization.count({ where: { status: "SUSPENDED" } }),
    getDb().user.count({ where: { status: "ACTIVE" } }),
    getDb().exam.count({ where: { status: "LIVE" } }),
  ])
  return { schools, active, suspended, users, liveExams }
}

export async function listAudit(actor: Actor) {
  assertPermission(actor.role, "audit.view")
  if (actor.role === "SUPERADMIN") {
    return getDb().auditLog.findMany({
      where: { action: { in: [...PLATFORM_AUDIT_ACTIONS] } },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        actor: { select: { name: true, email: true } },
        organization: { select: { name: true } },
      },
    })
  }
  if (!actor.organizationId) {
    throw new AppError("FORBIDDEN", "Audit is scoped to a school.")
  }
  return getDb().auditLog.findMany({
    where: { organizationId: actor.organizationId },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      actor: { select: { name: true, email: true } },
      organization: { select: { name: true } },
    },
  })
}
