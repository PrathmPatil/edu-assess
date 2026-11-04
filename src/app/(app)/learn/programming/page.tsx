import Link from "next/link"
import { Suspense } from "react"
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
        <ul className="space-y-3">
          {papers.map((paper) => (
            <li key={paper.examId}>
              <Link href={`/learn/programming/${paper.examId}`} className="block rounded-xl border border-border bg-card p-4 hover:bg-accent">
                <p className="font-heading text-xl">{paper.title}</p>
                <p className="text-sm text-muted-foreground">
                  {paper.classLabel} · {paper.totalMarks} marks · {paper.durationMinutes} min
                </p>
                <p className="mt-2 text-sm text-primary">
                  {paper.submitted ? "Submitted. A teacher confirms the mark." : "Open the coding test"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
