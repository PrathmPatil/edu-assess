import { Suspense } from "react"
import {
  approveAction,
  cancelExamAction,
  closeExamAction,
  openExamAction,
  publishAction,
  returnPaperAction,
} from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { PaperSheet } from "@/components/paper-sheet"
import { Textarea } from "@/components/ui/textarea"
import { orNotFound } from "@/lib/load"
import { requireActor } from "@/server/auth"
import { getExamAuthoring, listExams } from "@/server/services/exams"

export const metadata = { title: "Exam" }

export default function ControlExamPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the exam…</p>}>
      <ControlExam params={params} />
    </Suspense>
  )
}

async function ControlExam({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const actor = await requireActor(["EXAM_CONTROLLER"])
  const [exam, exams] = await Promise.all([
    orNotFound(() => getExamAuthoring(actor, id)),
    listExams(actor),
  ])
  const summary = exams.find((item) => item.id === exam.id)
  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <ExamActions status={exam.status} examId={exam.id} summary={summary} />
      </div>
      <PaperSheet exam={exam} author={false} />
    </div>
  )
}

function ExamActions({
  status,
  examId,
  summary,
}: {
  status: string
  examId: string
  summary?: { assigned: number; submitted: number }
}) {
  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div>
        <h2 className="font-heading text-xl">Controller actions</h2>
        {summary ? (
          <p className="text-sm text-muted-foreground">
            {summary.submitted} of {summary.assigned} scripts submitted. Absentees can remain not started.
          </p>
        ) : null}
      </div>
      {status === "IN_REVIEW" ? (
        <div className="grid gap-4 md:grid-cols-2">
          <ActionForm action={approveAction} className="grid gap-3">
            <input type="hidden" name="examId" value={examId} />
            <p className="text-sm">Approving freezes every question version on this paper.</p>
            <SubmitButton pendingLabel="Approving…">Approve paper</SubmitButton>
          </ActionForm>
          <ActionForm action={returnPaperAction} className="grid gap-3">
            <input type="hidden" name="examId" value={examId} />
            <Field label="Reason for returning it" hint="At least 8 characters.">
              <Textarea name="reason" required minLength={8} className="min-h-20" />
            </Field>
            <SubmitButton variant="outline" pendingLabel="Returning…">
              Return to teacher
            </SubmitButton>
          </ActionForm>
        </div>
      ) : null}
      {status === "APPROVED" ? (
        <ActionForm action={openExamAction}>
          <input type="hidden" name="examId" value={examId} />
          <SubmitButton pendingLabel="Opening…">Open exam</SubmitButton>
        </ActionForm>
      ) : null}
      {status === "LIVE" ? (
        <ActionForm action={closeExamAction} confirm="Close the exam? Anyone still writing will be submitted.">
          <input type="hidden" name="examId" value={examId} />
          <SubmitButton pendingLabel="Closing…">Close exam</SubmitButton>
        </ActionForm>
      ) : null}
      {status === "CLOSED" ? (
        <ActionForm action={publishAction} className="grid max-w-lg gap-3">
          <input type="hidden" name="examId" value={examId} />
          <Field label="Why these results can be released" hint="At least 8 characters. Every submitted script must already have a confirmed mark.">
            <Textarea name="reason" required minLength={8} className="min-h-20" />
          </Field>
          <SubmitButton pendingLabel="Publishing…">Publish results</SubmitButton>
        </ActionForm>
      ) : null}
      {status === "DRAFT" || status === "IN_REVIEW" || status === "APPROVED" ? (
        <ActionForm action={cancelExamAction} className="grid max-w-lg gap-3">
          <input type="hidden" name="examId" value={examId} />
          <Field label="Reason for cancelling" hint="At least 8 characters. A live exam has to be closed, not cancelled.">
            <Textarea name="reason" required minLength={8} className="min-h-16" />
          </Field>
          <SubmitButton variant="destructive" pendingLabel="Cancelling…">
            Cancel exam
          </SubmitButton>
        </ActionForm>
      ) : null}
      {status === "PUBLISHED" ? (
        <p className="text-sm text-muted-foreground">Results are published. Marks on this paper stay as released.</p>
      ) : null}
      {status === "CANCELLED" ? (
        <p className="text-sm text-muted-foreground">This exam was cancelled before it went live.</p>
      ) : null}
    </div>
  )
}
