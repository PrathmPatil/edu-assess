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
          columns={["Paper", "Class", "Marks", "Minutes", "Status"]}
          items={papers.map((paper) => {
            const sittable = studentCanSitExam(paper.status) && !paper.submitted
            const note = paper.submitted
              ? "Submitted. This paper cannot be opened again."
              : sittable
                ? "Open"
                : paper.scheduledOpenAt
                  ? `Opens ${formatWhen(paper.scheduledOpenAt)}`
                  : "Not open"
            const title = sittable ? (
              <Link href={`/learn/programming/${paper.examId}`} className="font-medium text-primary">
                {paper.title}
              </Link>
            ) : (
              <span className="font-medium">{paper.title}</span>
            )
            return {
              id: paper.examId,
              text: `${paper.title} ${paper.classLabel} ${note}`,
              status: paper.submitted ? "Submitted" : sittable ? "Open" : "Not open",
              content: (
                <tr className="border-b border-border/70 last:border-0">
                  <td className="whitespace-nowrap px-3 py-3">{title}</td>
                  <td className="whitespace-nowrap px-3 py-3">{paper.classLabel}</td>
                  <td className="whitespace-nowrap px-3 py-3">{paper.totalMarks}</td>
                  <td className="whitespace-nowrap px-3 py-3">{paper.durationMinutes}</td>
                  <td className="whitespace-nowrap px-3 py-3">{note}</td>
                </tr>
              ),
            }
          })}
        />
      )}
    </div>
  )
}
