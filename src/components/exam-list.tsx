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
      columns={["Paper", "Subject", "Class", "Status", "Scripts", "Next"]}
      items={exams.map((exam) => {
        const href = hrefFor?.(exam)
        const label = classLabel(exam.gradeLabel, exam.division)
        const scripts = exam.assigned > 0 ? `${exam.submitted} of ${exam.assigned}` : "—"
        const schedule = [
          exam.scheduledOpenAt ? `Opens ${formatWhen(exam.scheduledOpenAt)}` : "",
          exam.scheduledCloseAt ? `Closes ${formatWhen(exam.scheduledCloseAt)}` : "",
        ].filter(Boolean).join(" · ")
        const title = href ? (
          <Link href={href} className="font-medium text-primary">
            {exam.title}
          </Link>
        ) : (
          <span className="font-medium">{exam.title}</span>
        )
        return {
          id: exam.id,
          text: `${exam.title} ${exam.subjectName} ${label} ${schedule}`,
          group: exam.subjectName,
          status: EXAM_STATUS_LABEL[exam.status] ?? exam.status,
          content: (
            <tr className="border-b border-border/70 last:border-0">
              <td className="whitespace-nowrap px-3 py-3">
                {title}
                <span className="block text-xs text-muted-foreground">
                  {exam.questionCount} questions · {exam.totalMarks} marks · {exam.durationMinutes} min
                </span>
              </td>
              <td className="whitespace-nowrap px-3 py-3">{exam.subjectName}</td>
              <td className="whitespace-nowrap px-3 py-3">{label}</td>
              <td className="whitespace-nowrap px-3 py-3">
                <StatusPill value={exam.status} />
              </td>
              <td className="whitespace-nowrap px-3 py-3">{scripts}</td>
              <td className="px-3 py-3 text-muted-foreground">
                {nextFor(exam)}
                {schedule ? <span className="block">{schedule}</span> : null}
              </td>
            </tr>
          ),
        }
      })}
    />
  )
}
