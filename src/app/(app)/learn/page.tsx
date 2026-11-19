import { Suspense } from "react"
import { AssessmentList, type AssessmentCard, type AssessmentGroup } from "@/components/assessment-list"
import { StudentPath } from "@/components/student-path"
import { formatWhen } from "@/lib/format"
import { classLabel } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { listStudentExams, listUpcomingExams } from "@/server/services/attempts"
import { listStudentProgramming } from "@/server/services/programming-workspace"

export const metadata = { title: "Assessments" }

export default function LearnPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading your assessments…</p>}>
      <LearnHome />
    </Suspense>
  )
}

function programmingGroup(status: string, submitted: boolean): AssessmentGroup {
  if (status === "PUBLISHED") return "results"
  if (submitted) return "submitted"
  if (status === "LIVE") return "open"
  return "closed"
}

async function LearnHome() {
  const actor = await requireActor(["STUDENT"])
  const [attempts, programming, upcoming] = await Promise.all([
    listStudentExams(actor),
    listStudentProgramming(actor),
    listUpcomingExams(actor),
  ])
  const programmingIds = new Set(programming.map((paper) => paper.examId))
  const items: AssessmentCard[] = [
    ...programming.map((paper) => {
      const group = programmingGroup(paper.status, paper.submitted)
      const sittable = paper.status === "LIVE" && !paper.submitted
      return {
        id: `programming-${paper.examId}`,
        href:
          paper.status === "PUBLISHED"
            ? `/learn/results/${paper.examId}`
            : sittable
              ? `/learn/programming/${paper.examId}`
              : null,
        title: paper.title,
        subject: "Programming Language",
        detail: `${paper.classLabel} · coding test · ${paper.totalMarks} marks · ${paper.durationMinutes} min`,
        note:
          group === "submitted"
            ? "Submitted. This paper cannot be opened again."
            : group === "results"
              ? "Results released"
              : sittable
                ? "Open the coding test"
                : paper.scheduledOpenAt
                  ? `Opens ${formatWhen(paper.scheduledOpenAt)}. You can start it then.`
                  : "Not open yet",
        pill: paper.status === "LIVE" && !paper.submitted ? "LIVE" : paper.attemptStatus,
        group,
        sortDate: paper.openedAt || paper.createdAt || new Date(0),
      } as any
    }),
    ...attempts
      .filter((attempt) => !programmingIds.has(attempt.exam.id))
      .map((attempt) => {
        const exam = attempt.exam
        const published = exam.status === "PUBLISHED"
        const submitted = attempt.status === "SUBMITTED" || attempt.status === "GRADED"
        const writable =
          exam.status === "LIVE" && (attempt.status === "NOT_STARTED" || attempt.status === "IN_PROGRESS")
        const href = published ? `/learn/results/${exam.id}` : writable ? `/learn/exams/${exam.id}` : null
        const group: AssessmentGroup = published
          ? "results"
          : attempt.status === "SUBMITTED" || attempt.status === "GRADED"
            ? "submitted"
            : writable
              ? "open"
              : "closed"
        const note = published
          ? "Results released"
          : submitted
            ? "Submitted. This paper cannot be opened again."
            : attempt.status === "NOT_STARTED" && exam.status !== "LIVE"
              ? "You did not sit this paper"
              : exam.status === "LIVE"
                ? "Open now"
                : "Not open"
        return {
          id: attempt.id,
          href,
          title: exam.title,
          subject: exam.subject.name,
          detail: `${exam.subject.name} · ${classLabel(exam.classSection.gradeLabel, exam.classSection.division)} · ${exam.totalMarks} marks · ${exam.durationMinutes} min`,
          note,
          pill: exam.status === "LIVE" && !submitted ? "LIVE" : attempt.status,
          group,
          sortDate: exam.openedAt || exam.createdAt || new Date(0),
        } as any
      }),
    ...upcoming
      .filter((exam) => !programmingIds.has(exam.id) && !attempts.some((attempt) => attempt.exam.id === exam.id))
      .map((exam) => ({
        id: `upcoming-${exam.id}`,
        href: null,
        title: exam.title,
        subject: exam.subject.name,
        detail: `${exam.subject.name} · ${classLabel(exam.classSection.gradeLabel, exam.classSection.division)} · ${exam.totalMarks} marks · ${exam.durationMinutes} min`,
        note: `Opens ${formatWhen(exam.scheduledOpenAt)}. You can start it then.`,
        pill: "APPROVED",
        group: "closed" as const,
        sortDate: exam.scheduledOpenAt || exam.createdAt || new Date(0),
      })),
  ].sort((a, b) => (b as any).sortDate.getTime() - (a as any).sortDate.getTime())

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-3xl">Assessments</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          You only see papers for the class the school placed you in. A notice arrives when one is scheduled or open.
        </p>
      </div>
      <StudentPath audience="student" />
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          Nothing is assigned yet. A paper shows up here after the examination controller schedules or opens it for your class.
        </p>
      ) : (
        <AssessmentList items={items} />
      )}
    </div>
  )
}
