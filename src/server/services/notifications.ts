import type { Actor, Tx } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import type { Db } from "@/server/db"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"

type Writer = Db | Tx

export type PaperRef = {
  id: string
  organizationId: string
  classSectionId: string
  subjectId: string
  createdById: string
  title: string
}

type Notice = {
  title: string
  body: string
  href: string
}

export function teacherPaperHref(examId: string) {
  return `/teach/papers/${examId}`
}

export function controllerExamHref(examId: string) {
  return `/control/exams/${examId}`
}

export function studentExamHref(examId: string) {
  return `/learn/exams/${examId}`
}

export function studentResultHref(examId: string) {
  return `/learn/results/${examId}`
}

async function notifyMany(
  db: Writer,
  input: {
    organizationId: string
    userIds: string[]
    kind: string
    title: string
    body: string
    href: string
  },
) {
  const userIds = [...new Set(input.userIds.filter(Boolean))]
  if (userIds.length === 0) return
  await db.notification.createMany({
    data: userIds.map((userId) => ({
      organizationId: input.organizationId,
      userId,
      kind: input.kind,
      title: input.title,
      body: input.body,
      href: input.href,
    })),
  })
}

export async function notifyPaperEvent(
  db: Writer,
  exam: PaperRef,
  event: {
    kind: string
    teachers?: Notice
    students?: Notice
    controllers?: Notice
  },
) {
  const [enrollments, assignments, controllers] = await Promise.all([
    db.enrollment.findMany({
      where: { organizationId: exam.organizationId, classSectionId: exam.classSectionId },
      select: { studentId: true },
    }),
    db.teacherAssignment.findMany({
      where: {
        organizationId: exam.organizationId,
        classSubject: { classSectionId: exam.classSectionId, subjectId: exam.subjectId },
      },
      select: { userId: true },
    }),
    db.roleAssignment.findMany({
      where: { organizationId: exam.organizationId, role: "EXAM_CONTROLLER", active: true },
      select: { userId: true },
    }),
  ])
  const teachers = [exam.createdById, ...assignments.map((row) => row.userId)]
  const students = enrollments.map((row) => row.studentId)
  if (event.teachers) {
    await notifyMany(db, { organizationId: exam.organizationId, userIds: teachers, kind: event.kind, ...event.teachers })
  }
  if (event.students) {
    await notifyMany(db, { organizationId: exam.organizationId, userIds: students, kind: event.kind, ...event.students })
  }
  if (event.controllers) {
    await notifyMany(db, {
      organizationId: exam.organizationId,
      userIds: controllers.map((row) => row.userId),
      kind: event.kind,
      ...event.controllers,
    })
  }
}

export async function listNotifications(actor: Actor) {
  if (!actor.organizationId) return []
  return getDb().notification.findMany({
    where: { userId: actor.userId, organizationId: actor.organizationId },
    orderBy: { createdAt: "desc" },
    take: 100,
  })
}

export async function unreadCount(actor: Actor) {
  if (!actor.organizationId) return 0
  return getDb().notification.count({
    where: { userId: actor.userId, organizationId: actor.organizationId, readAt: null },
  })
}

export async function openNotification(actor: Actor, id: string) {
  const row = await getDb().notification.findFirst({
    where: { id, userId: actor.userId, organizationId: requireOrg(actor) },
  })
  if (!row) throw new AppError("NOT_FOUND", "That notice is not yours.")
  if (!row.readAt) {
    await getDb().notification.update({ where: { id: row.id }, data: { readAt: new Date() } })
  }
  return row.href || "/notifications"
}

export async function markNotificationsRead(actor: Actor) {
  if (!actor.organizationId) return
  await getDb().notification.updateMany({
    where: { userId: actor.userId, organizationId: actor.organizationId, readAt: null },
    data: { readAt: new Date() },
  })
}
