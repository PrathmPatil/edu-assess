import type { Actor } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import { getDb } from "@/server/db"
import { assertPermission } from "@/server/permissions"

export async function listLiveSittings(actor: Actor) {
  assertPermission(actor.role, "attempt.monitor")
  const organizationId = requireOrg(actor)
  const exams = await getDb().exam.findMany({
    where: { organizationId, status: "LIVE" },
    include: {
      subject: true,
      classSection: true,
      attempts: { include: { student: true } },
    },
    orderBy: { openedAt: "desc" },
  })
  return exams.map((exam) => ({
    id: exam.id,
    title: exam.title,
    subjectName: exam.subject.name,
    classLabel: `Class ${exam.classSection.gradeLabel} ${exam.classSection.division}`,
    scheduledCloseAt: exam.scheduledCloseAt,
    students: exam.attempts
      .map((attempt) => ({
        name: attempt.student.name,
        status: attempt.status,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }))
}
