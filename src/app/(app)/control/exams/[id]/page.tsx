import { Suspense, type ReactNode } from "react"
import Link from "next/link"
import { BackLink } from "@/components/back-link"
import {
  approveAction,
  closeExamAction,
  publishAction,
  returnPaperAction,
} from "@/app/actions"
import { CancelExam } from "@/components/cancel-exam"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { PaperSheet } from "@/components/paper-sheet"
import { ResultRelease } from "@/components/result-release"
import { ReschedulePanel } from "@/components/reschedule-panel"
import { SittingOpenPanel } from "@/components/sitting-open-panel"
import { StudentPreviews } from "@/components/student-previews"
import { Textarea } from "@/components/ui/textarea"
import { formatWhen } from "@/lib/format"
import { sittingFromRecord, sittingNotes, type SittingRules } from "@/lib/sitting"
import { orNotFound } from "@/lib/load"
import { ATTEMPT_STATUS_LABEL } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { getExamAuthoring, listExams, listRoster } from "@/server/services/exams"
import { listLiveSittings } from "@/server/services/invigilation"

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
  const [exam, exams, roster, live] = await Promise.all([
    orNotFound(() => getExamAuthoring(actor, id)),
    listExams(actor),
    orNotFound(() => listRoster(actor, id)),
    listLiveSittings(actor),
  ])
  const sittingLive = live.find((item) => item.id === exam.id) ?? null
  const summary = exams.find((item) => item.id === exam.id)
  return (
    <div className="space-y-6">
      <BackLink href="/control">Back to the exam board</BackLink>
      <div className="print:hidden space-y-4">
        <ExamActions
          status={exam.status}
          examId={exam.id}
          summary={summary}
          roster={roster}
          sitting={sittingFromRecord(exam)}
          previews={sittingLive}
          release={exam.status === "PUBLISHED" ? <ResultRelease actor={actor} examId={exam.id} /> : null}
        />
        {exam.status === "DRAFT" || exam.status === "IN_REVIEW" || exam.status === "APPROVED" ? (
          <CancelExam examId={exam.id} />
        ) : null}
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
  previews,
  release,
}: {
  status: string
  examId: string
  summary?: { assigned: number; submitted: number; scheduledOpenAt?: Date | null; scheduledCloseAt?: Date | null }
  roster: { attemptId: string; studentName: string; status: string; reopenCount: number }[]
  sitting: SittingRules
  previews?: {
    rules: SittingRules
    students: { attemptId: string; name: string; status: string; notes: string[] }[]
  } | null
  release?: ReactNode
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
          <div className="space-y-4">
            <ActionForm action={approveAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
              <input type="hidden" name="examId" value={examId} />
              <p className="font-medium text-sm">Approve the paper</p>
              <p className="text-sm text-muted-foreground">Approving freezes the questions and tells the teacher. Students are told when you open or schedule the sitting.</p>
              <SubmitButton pendingLabel="Approving…">Approve paper</SubmitButton>
            </ActionForm>
            <ActionForm action={returnPaperAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
              <input type="hidden" name="examId" value={examId} />
              <p className="font-medium text-sm">Return to teacher</p>
              <Field label="Reason for returning it" hint="At least 8 characters.">
                <Textarea name="reason" required minLength={8} className="min-h-20" />
              </Field>
              <SubmitButton variant="outline" pendingLabel="Returning…">
                Return to teacher
              </SubmitButton>
            </ActionForm>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <SittingOpenPanel examId={examId} initial={sitting} reviewMode={true} />
          </div>
        </div>
      ) : null}
      {status === "APPROVED" ? <SittingOpenPanel examId={examId} initial={sitting} /> : null}
      {status === "LIVE" || status === "CLOSED" || status === "PUBLISHED" ? (
        <div>
          <h3 className="font-medium">Sitting access</h3>
          {notes.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Copy and paste, the camera, the microphone, tab changes, and screen share were left open.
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
      {status === "LIVE" && previews ? (
        <StudentPreviews
          requireScreen={previews.rules.requireScreenShare}
          requireCamera={previews.rules.requireCamera}
          students={previews.students}
        />
      ) : null}
      {status === "LIVE" ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Close the exam before publishing results. Anyone still writing is submitted.</p>
          <ActionForm action={closeExamAction} confirm="Close the exam? Anyone still writing will be submitted.">
            <input type="hidden" name="examId" value={examId} />
            <SubmitButton pendingLabel="Closing…">Close exam</SubmitButton>
          </ActionForm>
        </div>
      ) : null}
      {status === "CLOSED" ? (
        <>
          <ReschedulePanel examId={examId} />
          <ActionForm action={publishAction} className="grid max-w-lg gap-3">
            <input type="hidden" name="examId" value={examId} />
            <div className="text-sm">
              <p className="font-medium">Publish the result</p>
              <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted-foreground">
                <li>Confirm every submitted script. A suggestion is not an official mark.</li>
                <li>Write why this result can be released.</li>
                <li>Publish. Students and parents get their own marks. Teachers and the school office can open the whole sheet.</li>
              </ol>
              {roster.some((row) => row.status === "SUBMITTED" || row.status === "IN_PROGRESS") ? (
                <p className="mt-2">
                  Some scripts are still open or unconfirmed.{" "}
                  <Link href="/control/grading" className="text-primary">
                    Open marking
                  </Link>
                </p>
              ) : (
                <p className="mt-2">Submitted scripts are confirmed. Absentees can stay not started.</p>
              )}
            </div>
            <Field label="Why these results can be released" hint="At least 8 characters.">
              <Textarea name="reason" required minLength={8} className="min-h-20" />
            </Field>
            <SubmitButton pendingLabel="Publishing…">Publish results</SubmitButton>
          </ActionForm>
        </>
      ) : null}
      {status === "PUBLISHED" ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Results are published. Marks on this paper stay as released.{" "}
            <Link href={`/control/exams/${examId}/results`} className="text-primary">
              Open the class sheet
            </Link>
          </p>
          {release}
        </div>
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
                  </p>
                  {row.status === "SUBMITTED" || row.status === "GRADED" ? (
                    <p className="mt-1 text-muted-foreground">Submitted. This script cannot be reopened.</p>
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
