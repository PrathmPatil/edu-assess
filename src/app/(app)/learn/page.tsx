import Link from "next/link"
import { Suspense } from "react"
import { StatusPill } from "@/components/status-pill"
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

async function LearnHome() {
  const actor = await requireActor(["STUDENT"])
  const [attempts, programming] = await Promise.all([listStudentExams(actor), listStudentProgramming(actor)])
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-3xl">Assessments</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          You only see papers for your class. Results appear after the school publishes them.
        </p>
      </div>
      {programming.length > 0 ? (
        <section className="space-y-2">
          <h2 className="font-heading text-xl">Programming Language</h2>
          <ul className="space-y-2">
            {programming.map((paper) => (
              <li key={paper.examId}>
                <Link href={`/learn/programming/${paper.examId}`} className="block rounded-xl border border-border bg-card p-4 hover:bg-accent">
                  <p className="font-medium">{paper.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {paper.classLabel} · coding test · {paper.totalMarks} marks
                    {paper.submitted ? " · Submitted" : ""}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {attempts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          No assessment is assigned to you yet.
        </p>
      ) : (
        <ul className="space-y-3">
          {attempts.map((attempt) => {
            const exam = attempt.exam
            const published = exam.status === "PUBLISHED"
            const writable =
              exam.status === "LIVE" &&
              (attempt.status === "NOT_STARTED" || attempt.status === "IN_PROGRESS")
            const href = published
              ? `/learn/results/${exam.id}`
              : writable || attempt.status === "SUBMITTED" || attempt.status === "GRADED"
                ? `/learn/exams/${exam.id}`
                : null
            const note = published
              ? "Results released"
              : attempt.status === "NOT_STARTED" && exam.status !== "LIVE"
                ? "You did not sit this paper"
                : attempt.status === "SUBMITTED" || attempt.status === "GRADED"
                  ? "Submitted · results not released"
                  : exam.status === "LIVE"
                    ? "Open now"
                    : "Not open"
            const body = (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-heading text-xl">{exam.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {exam.subject.name} · {classLabel(exam.classSection.gradeLabel, exam.classSection.division)} · {exam.totalMarks} marks · {exam.durationMinutes} min
                    </p>
                  </div>
                  <StatusPill value={attempt.status} />
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{note}</p>
              </>
            )
            return (
              <li key={attempt.id} className="rounded-xl border border-border bg-card p-4">
                {href ? (
                  <Link href={href} className="block hover:opacity-90">
                    {body}
                  </Link>
                ) : (
                  body
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
