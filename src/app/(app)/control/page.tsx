import Link from "next/link"
import { Suspense } from "react"
import { ExamList } from "@/components/exam-list"
import { requireActor } from "@/server/auth"
import { listExams } from "@/server/services/exams"
import { listGradingQueue } from "@/server/services/grading"

export const metadata = { title: "Exam board" }

export default function ControlHomePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the exam board…</p>}>
      <ControlHome />
    </Suspense>
  )
}

async function ControlHome() {
  const actor = await requireActor(["EXAM_CONTROLLER"])
  const [exams, queue] = await Promise.all([listExams(actor), listGradingQueue(actor)])
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-3xl">Exam board</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          A teacher generates the paper and submits it. You approve it, then open it now or on a schedule. The teacher and that class are notified. Publish results only after every submitted script has a confirmed mark.
        </p>
      </div>
      {queue.length > 0 ? (
        <Link href="/control/grading" className="block rounded-xl border border-border bg-accent px-4 py-3 text-sm">
          {queue.length} {queue.length === 1 ? "script still has" : "scripts still have"} a suggestion. Confirm the official mark before publishing.
        </Link>
      ) : null}
      <ExamList exams={exams} hrefFor={(exam) => `/control/exams/${exam.id}`} />
    </div>
  )
}
