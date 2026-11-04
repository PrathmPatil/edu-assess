import { Suspense } from "react"
import Link from "next/link"
import { BackLink } from "@/components/back-link"
import {
  approveAction,
  cancelExamAction,
  closeExamAction,
  publishAction,
  reopenAttemptAction,
  returnPaperAction,
} from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { PaperSheet } from "@/components/paper-sheet"
import { SittingOpenPanel } from "@/components/sitting-open-panel"
import { Textarea } from "@/components/ui/textarea"
import { formatWhen } from "@/lib/format"
import { sittingFromRecord, sittingNotes, type SittingRules } from "@/lib/sitting"
import { orNotFound } from "@/lib/load"
import { ATTEMPT_STATUS_LABEL } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { getExamAuthoring, listExams, listRoster } from "@/server/services/exams"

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
  const [exam, exams, roster] = await Promise.all([
    orNotFound(() => getExamAuthoring(actor, id)),
    listExams(actor),
    orNotFound(() => listRoster(actor, id)),
  ])
  const summary = exams.find((item) => item.id === exam.id)
  return (
    <div className="space-y-6">
      <BackLink href="/control">Back to the exam board</BackLink>
      <div className="print:hidden">
        <ExamActions
          status={exam.status}
          examId={exam.id}
          summary={summary}
          roster={roster}
          sitting={sittingFromRecord(exam)}
        />
      </div>
      <PaperSheet
        exam={exam}
        author={false}
        sheetHref={`/control/exams/${exam.id}/print`}
        resultsHref={exam.status === "PUBLISHED" ? `/control/exams/${exam.id}/results` : undefined}
      />
    </div>
  )
}

function ExamActions({
  status,
  examId,
  summary,
  roster,
  sitting,
}: {
  status: string
  examId: string
  summary?: { assigned: number; submitted: number; scheduledOpenAt?: Date | null; scheduledCloseAt?: Date | null }
  roster: { attemptId: string; studentName: string; status: string; reopenCount: number }[]
  sitting: SittingRules
}) {
  const notes = sittingNotes(sitting)
  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div>
        <h2 className="font-heading text-xl">Controller actions</h2>
        {summary ? (
          <p className="text-sm text-muted-foreground">
            {summary.submitted} of {summary.assigned} scripts submitted. Absentees can remain not started.
            {summary.scheduledOpenAt ? ` Opens ${formatWhen(summary.scheduledOpenAt)}.` : ""}
            {summary.scheduledCloseAt ? ` Closes ${formatWhen(summary.scheduledCloseAt)}.` : ""}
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
      {status === "APPROVED" ? <SittingOpenPanel examId={examId} initial={sitting} /> : null}
      {status === "LIVE" || status === "CLOSED" || status === "PUBLISHED" ? (
        <div>
          <h3 className="font-medium">Sitting access</h3>
          {notes.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Copy and paste, the camera, the microphone, and tab changes were left open.
            </p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {notes.map((note) => (
                <li key={note.title}>
                  <span className="font-medium">{note.title}.</span> {note.detail}
                </li>
              ))}
            </ul>
          )}
        </div>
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
        <p className="text-sm text-muted-foreground">
          Results are published. Marks on this paper stay as released.{" "}
          <Link href={`/control/exams/${examId}/results`} className="text-primary">
            Open the class sheet
          </Link>
        </p>
      ) : null}
      {status === "CANCELLED" ? (
        <p className="text-sm text-muted-foreground">This exam was cancelled before it went live.</p>
      ) : null}
      {status === "LIVE" || status === "CLOSED" ? (
        <div className="space-y-3">
          <h3 className="font-medium">Scripts</h3>
          {roster.length === 0 ? (
            <p className="text-sm text-muted-foreground">No one is assigned yet.</p>
          ) : (
            <ul className="space-y-3">
              {roster.map((row) => (
                <li key={row.attemptId} className="rounded-lg border border-border px-3 py-3 text-sm">
                  <p>
                    {row.studentName} · {ATTEMPT_STATUS_LABEL[row.status] ?? row.status}
                    {row.reopenCount > 0 ? ` · reopened ${row.reopenCount}` : ""}
                  </p>
                  {row.status === "SUBMITTED" || row.status === "GRADED" ? (
                    <ActionForm action={reopenAttemptAction} className="mt-2 grid gap-2">
                      <input type="hidden" name="attemptId" value={row.attemptId} />
                      <Field label="Reason for reopening" hint="At least 8 characters. Previous suggestions are cleared and the student gets a fresh clock.">
                        <Textarea name="reason" required minLength={8} className="min-h-16" />
                      </Field>
                      <SubmitButton variant="outline" pendingLabel="Reopening…">
                        Reopen this script
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}
