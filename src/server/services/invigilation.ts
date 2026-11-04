import type { Actor } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import { getDb } from "@/server/db"
import { signalNotes, sittingFromRecord } from "@/lib/sitting"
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
  const signals = exams.length
    ? await getDb().sittingSignal.findMany({
        where: { organizationId, examId: { in: exams.map((exam) => exam.id) } },
        orderBy: { createdAt: "asc" },
      })
    : []
  return exams.map((exam) => {
    const rules = sittingFromRecord(exam)
    return {
      id: exam.id,
      title: exam.title,
      subjectName: exam.subject.name,
      classLabel: `Class ${exam.classSection.gradeLabel} ${exam.classSection.division}`,
      scheduledCloseAt: exam.scheduledCloseAt,
      rules,
      students: exam.attempts
        .map((attempt) => ({
          name: attempt.student.name,
          status: attempt.status,
          notes: signalNotes(
            rules,
            signals.filter((signal) => signal.attemptId === attempt.id).map((signal) => signal.kind),
          ),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }
  })
}
