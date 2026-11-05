import Link from "next/link"
import { RecordFilters } from "@/components/record-filters"
import { StatusPill } from "@/components/status-pill"
import { formatWhen } from "@/lib/format"
import { EXAM_STATUS_LABEL, classLabel } from "@/lib/labels"

function nextFor(exam: { status: string; scheduledOpenAt?: Date | null }) {
  switch (exam.status) {
    case "DRAFT":
      return "Next: the teacher submits it for approval."
    case "IN_REVIEW":
      return "Next: the examination controller approves it."
    case "APPROVED":
      return exam.scheduledOpenAt
        ? "Next: students can start it when the sitting opens."
        : "Next: the controller opens it now, or schedules the sitting."
    case "LIVE":
      return "The class can sit this now."
    case "CLOSED":
      return "Closed. Results stay hidden until they are published."
    case "PUBLISHED":
      return "Results are published."
    case "CANCELLED":
      return "Cancelled before it went live."
    default:
      return ""
  }
}

export function ExamList({
  exams,
  hrefFor,
}: {
  exams: {
    id: string
    title: string
    status: string
    totalMarks: number
    durationMinutes: number
    subjectName: string
    gradeLabel: string
    division: string
    questionCount: number
    assigned: number
    submitted: number
    scheduledOpenAt?: Date | null
    scheduledCloseAt?: Date | null
  }[]
  hrefFor?: (exam: { id: string; status: string }) => string | null
}) {
  if (exams.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
        No papers yet. A teacher generates one from the question bank, then the examination controller approves it.
      </p>
    )
  }
  return (
    <RecordFilters
      groupLabel="Subject"
      placeholder="Title, subject, or class"
      items={exams.map((exam) => {
        const href = hrefFor?.(exam)
        const detail = `${exam.subjectName} · ${classLabel(exam.gradeLabel, exam.division)} · ${exam.totalMarks} marks · ${exam.durationMinutes} min`
        const extra = [
          `${exam.questionCount} questions`,
          exam.assigned > 0 ? `${exam.submitted} of ${exam.assigned} scripts submitted` : "",
          exam.scheduledOpenAt ? `opens ${formatWhen(exam.scheduledOpenAt)}` : "",
          exam.scheduledCloseAt ? `closes ${formatWhen(exam.scheduledCloseAt)}` : "",
        ].filter(Boolean).join(" · ")
        const body = (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-heading text-xl">{exam.title}</p>
                <p className="text-sm text-muted-foreground">{detail}</p>
              </div>
              <StatusPill value={exam.status} />
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{extra}</p>
            <p className="mt-1 text-sm">{nextFor(exam)}</p>
          </>
        )
        return {
          id: exam.id,
          text: `${exam.title} ${detail} ${extra}`,
          group: exam.subjectName,
          status: EXAM_STATUS_LABEL[exam.status] ?? exam.status,
          content: (
            <li className="rounded-xl border border-border bg-card p-4">
              {href ? (
                <Link href={href} className="block hover:opacity-90">
                  {body}
                </Link>
              ) : (
                body
              )}
            </li>
          ),
        }
      })}
    />
  )
}
