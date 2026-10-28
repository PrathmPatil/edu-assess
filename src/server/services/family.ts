import type { Actor } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { assertPermission } from "@/server/permissions"
import { requireModule } from "@/server/flags"

export async function listFamilyResults(actor: Actor) {
  assertPermission(actor.role, "report.student.view")
  if (actor.role !== "PARENT") {
    throw new AppError("FORBIDDEN", "Open your own released results.")
  }
  await requireModule(actor, "parentPortalEnabled")
  const organizationId = requireOrg(actor)
  const links = await getDb().parentLink.findMany({
    where: { organizationId, parentId: actor.userId },
    include: { student: true },
  })
  const studentIds = links.map((link) => link.studentId)
  const attempts = await getDb().examAttempt.findMany({
    where: {
      organizationId,
      studentId: { in: studentIds },
      exam: { status: "PUBLISHED" },
    },
    include: {
      exam: { include: { subject: true, classSection: true } },
      grades: true,
      student: true,
    },
    orderBy: { exam: { publishedAt: "desc" } },
  })
  return {
    children: links.map((link) => link.student),
    results: attempts.map((attempt) => ({
      examId: attempt.examId,
      studentId: attempt.studentId,
      studentName: attempt.student.name,
      title: attempt.exam.title,
      subjectName: attempt.exam.subject.name,
      classLabel: `Class ${attempt.exam.classSection.gradeLabel} ${attempt.exam.classSection.division}`,
      total: attempt.grades.reduce((sum, grade) => sum + (grade.finalMarks ?? 0), 0),
      maximum: attempt.grades.reduce((sum, grade) => sum + grade.maximumMarks, 0),
      publishedAt: attempt.exam.publishedAt,
    })),
  }
}

export async function parentCanRead(actor: Actor, studentId: string) {
  if (actor.role === "STUDENT") return actor.userId === studentId
  if (actor.role !== "PARENT") return false
  await requireModule(actor, "parentPortalEnabled")
  const link = await getDb().parentLink.findFirst({
    where: {
      organizationId: requireOrg(actor),
      parentId: actor.userId,
      studentId,
    },
  })
  return Boolean(link)
}
