import { Suspense } from "react"
import { AssessmentList, type AssessmentCard, type AssessmentGroup } from "@/components/assessment-list"
import { classLabel } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { listStudentExams } from "@/server/services/attempts"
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
  if (status === "CLOSED" || status === "CANCELLED") return "closed"
  return "open"
}

async function LearnHome() {
  const actor = await requireActor(["STUDENT"])
  const [attempts, programming] = await Promise.all([listStudentExams(actor), listStudentProgramming(actor)])
  const programmingIds = new Set(programming.map((paper) => paper.examId))
  const items: AssessmentCard[] = [
    ...programming.map((paper) => {
      const group = programmingGroup(paper.status, paper.submitted)
      return {
        id: `programming-${paper.examId}`,
        href: `/learn/programming/${paper.examId}`,
        title: paper.title,
        subject: "Programming Language",
        detail: `${paper.classLabel} · coding test · ${paper.totalMarks} marks · ${paper.durationMinutes} min`,
        note: group === "submitted" ? "Submitted" : group === "results" ? "Results released" : group === "closed" ? "Not open" : "Open the coding test",
        pill: paper.submitted ? "SUBMITTED" : null,
        group,
      }
    }),
    ...attempts
      .filter((attempt) => !programmingIds.has(attempt.exam.id))
      .map((attempt) => {
        const exam = attempt.exam
        const published = exam.status === "PUBLISHED"
        const writable = exam.status === "LIVE" && (attempt.status === "NOT_STARTED" || attempt.status === "IN_PROGRESS")
        const href = published
          ? `/learn/results/${exam.id}`
          : writable || attempt.status === "SUBMITTED" || attempt.status === "GRADED"
            ? `/learn/exams/${exam.id}`
            : null
        const group: AssessmentGroup = published
          ? "results"
          : attempt.status === "SUBMITTED" || attempt.status === "GRADED"
            ? "submitted"
            : writable
              ? "open"
              : "closed"
        const note = published
          ? "Results released"
          : attempt.status === "NOT_STARTED" && exam.status !== "LIVE"
            ? "You did not sit this paper"
            : attempt.status === "SUBMITTED" || attempt.status === "GRADED"
              ? "Submitted · results not released"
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
          pill: attempt.status,
          group,
        }
      }),
  ]

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-3xl">Assessments</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          You only see papers for your class. Results appear after the school publishes them.
        </p>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          No assessment is assigned to you yet.
        </p>
      ) : (
        <AssessmentList items={items} />
      )}
    </div>
  )
}
