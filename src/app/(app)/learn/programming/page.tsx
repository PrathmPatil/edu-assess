import Link from "next/link"
import { Suspense } from "react"
import { RecordFilters } from "@/components/record-filters"
import { studentCanSitExam } from "@/lib/exam-release"
import { formatWhen } from "@/lib/format"
import { requireActor } from "@/server/auth"
import { listStudentProgramming } from "@/server/services/programming-workspace"

export const metadata = { title: "Programming Language" }

export default function LearnProgrammingPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the programming paper…</p>}>
      <LearnProgramming />
    </Suspense>
  )
}

async function LearnProgramming() {
  const actor = await requireActor(["STUDENT"])
  const papers = await listStudentProgramming(actor)
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-3xl">Programming Language</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Open the coding test for your class. Write a function, run the sample cases, and submit. Python and JavaScript run in your browser.
        </p>
      </div>
      {papers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          Programming Language is not on your class yet.
        </p>
      ) : (
        <RecordFilters
          placeholder="Paper or class"
          items={papers.map((paper) => {
            const detail = `${paper.classLabel} · ${paper.totalMarks} marks · ${paper.durationMinutes} min`
            const sittable = studentCanSitExam(paper.status)
            const note = paper.submitted
              ? "Submitted. A teacher confirms the mark."
              : sittable
                ? "Open the coding test"
                : paper.scheduledOpenAt
                  ? `Opens ${formatWhen(paper.scheduledOpenAt)}.`
                  : "Not open yet."
            const body = (
              <>
                <p className="font-heading text-xl">{paper.title}</p>
                <p className="text-sm text-muted-foreground">{detail}</p>
                <p className={`mt-2 text-sm ${sittable || paper.submitted ? "text-primary" : "text-muted-foreground"}`}>{note}</p>
              </>
            )
            return {
              id: paper.examId,
              text: `${paper.title} ${detail} ${note}`,
              status: paper.submitted ? "Submitted" : sittable ? "Open" : "Not open",
              content: (
                <li className="rounded-xl border border-border bg-card p-4">
                  {sittable || paper.submitted ? (
                    <Link href={`/learn/programming/${paper.examId}`} className="block hover:opacity-90">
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
      )}
    </div>
  )
}
