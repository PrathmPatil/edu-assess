import { notFound } from "next/navigation"
import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { formatWhen } from "@/lib/format"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { getResult } from "@/server/services/attempts"
import { questionTypeLabel } from "@/server/services/exams"

export const metadata = { title: "Result" }

export default function ResultPage({ params }: { params: Promise<{ examId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the result…</p>}>
      <Result params={params} />
    </Suspense>
  )
}

async function Result({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params
  const actor = await requireActor(["STUDENT"])
  let result: Awaited<ReturnType<typeof getResult>> | null = null
  let unpublished = false
  try {
    result = await getResult(actor, examId)
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound()
    if (error instanceof AppError && error.code === "FORBIDDEN") unpublished = true
    else throw error
  }
  if (unpublished || !result) {
    return (
      <div className="max-w-lg">
        <h1 className="font-heading text-3xl">Results are not published yet</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your script is saved. The school releases marks only after every submitted paper has a confirmed mark.
        </p>
        <BackLink href="/learn" className="mt-4">
          Back to assessments
        </BackLink>
      </div>
    )
  }
  return (
    <div className="space-y-5">
      <div>
        <BackLink href="/learn">Back to assessments</BackLink>
        <h1 className="mt-2 font-heading text-3xl">{result.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {result.subjectName} · {result.classLabel}
          {result.publishedAt ? ` · released ${formatWhen(result.publishedAt)}, Asia/Kolkata` : ""}
        </p>
      </div>
      <p className="font-heading text-4xl">
        {result.total}
        <span className="text-2xl text-muted-foreground"> / {result.maximum}</span>
      </p>
      <p className="text-sm text-muted-foreground">
        {result.items.some((item) => item.type === "MCQ" && item.correctOption)
          ? "These are the official marks. Each objective question shows the answer key."
          : "These are the official marks."}
      </p>
      <ol className="space-y-4">
        {result.items.map((item) => (
          <li key={item.number} className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              Question {item.number} · {questionTypeLabel(item.type)} · official {item.finalMarks} / {item.maximumMarks}
            </p>
            <p className="mt-2 whitespace-pre-wrap leading-7">{item.stem}</p>
            <p className="mt-3 text-sm">
              <span className="text-muted-foreground">Your answer. </span>
              {item.response}
              {item.matched === true ? " · Correct" : null}
              {item.matched === false ? " · Not the key" : null}
            </p>
            {item.evidence ? <p className="mt-2 text-sm text-muted-foreground">{item.evidence}</p> : null}
            {item.teacherNote ? (
              <p className="mt-2 text-sm">
                <span className="text-muted-foreground">Teacher&apos;s note. </span>
                {item.teacherNote}
              </p>
            ) : null}
            {item.correctOption || (result.showKey && item.answerKey) ? (
              <div className="mt-3 rounded-lg border border-border bg-muted px-3 py-2 text-sm">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Answer key</p>
                <p className="mt-1 whitespace-pre-wrap">{item.correctOption || item.answerKey}</p>
              </div>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  )
}
