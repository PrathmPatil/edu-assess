import Link from "next/link"
import { Suspense } from "react"
import { orNotFound } from "@/lib/load"
import { requireActor } from "@/server/auth"
import { getResult } from "@/server/services/attempts"

export const metadata = { title: "Result" }

export default function FamilyResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ examId: string }>
  searchParams: Promise<{ student?: string }>
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the result…</p>}>
      <Result params={params} searchParams={searchParams} />
    </Suspense>
  )
}

async function Result({
  params,
  searchParams,
}: {
  params: Promise<{ examId: string }>
  searchParams: Promise<{ student?: string }>
}) {
  const { examId } = await params
  const { student } = await searchParams
  const actor = await requireActor(["PARENT"])
  const result = await orNotFound(() => getResult(actor, examId, student))
  return (
    <div className="space-y-4">
      <Link href="/family" className="text-sm text-primary">
        All results
      </Link>
      <header>
        <h1 className="font-heading text-3xl">{result.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {result.subjectName} · {result.classLabel} · {result.total} / {result.maximum}
        </p>
      </header>
      <ul className="space-y-3">
        {result.items.map((item) => (
          <li key={item.number} className="rounded-xl border border-border bg-card p-4 text-sm">
            <p className="font-medium">
              Question {item.number} · {item.finalMarks} / {item.maximumMarks}
            </p>
            <p className="mt-2 whitespace-pre-wrap leading-6">{item.stem}</p>
            <p className="mt-2 text-muted-foreground">Answer: {item.response}</p>
            {item.teacherNote ? <p className="mt-1">Note: {item.teacherNote}</p> : null}
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Answer keys stay with the school. This page shows the released mark and the answer your child submitted.
      </p>
    </div>
  )
}
