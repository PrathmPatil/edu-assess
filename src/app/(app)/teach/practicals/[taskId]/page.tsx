import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { reviewPracticalAction } from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { Textarea } from "@/components/ui/textarea"
import { orNotFound } from "@/lib/load"
import { requireActor } from "@/server/auth"
import { getPracticalReview } from "@/server/services/practicals"

export const metadata = { title: "Practical" }

export default function Page({ params }: { params: Promise<{ taskId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading submissions…</p>}>
      <Review params={params} />
    </Suspense>
  )
}

async function Review({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params
  const actor = await requireActor(["TEACHER", "LAB_INSTRUCTOR"])
  const task = await orNotFound(() => getPracticalReview(actor, taskId))
  return (
    <div className="space-y-5">
      <BackLink href="/teach/practicals">Back to practicals</BackLink>
      <header>
        <h1 className="font-heading text-3xl">{task.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{task.brief}</p>
        <p className="mt-2 font-mono text-xs text-muted-foreground">Expected: {task.expectedOutput}</p>
      </header>
      {task.submissions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No submission yet.</p>
      ) : (
        task.submissions.map((submission) => (
          <article key={submission.id} className="space-y-3 rounded-xl border border-border bg-card p-4">
            <p className="font-medium">
              {submission.student.name} · {submission.passed ? "Output matches" : "Output differs"} · {submission.status.toLowerCase()}
            </p>
            <pre className="overflow-x-auto rounded-lg bg-background p-3 font-mono text-xs">{submission.source}</pre>
            
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {((submission.caseResults as any[]) || []).map((result: any, i: number) => (
                <div key={i} className={`rounded-lg border p-2 text-xs ${result.pass ? 'border-emerald-200 bg-emerald-50/50' : 'border-destructive/20 bg-destructive/5'}`}>
                  <p className="font-medium truncate">{result.input}</p>
                  <p className="mt-1 font-mono truncate">Expected: {result.expected}</p>
                  <p className="font-mono truncate">Actual: {result.actual}</p>
                </div>
              ))}
            </div>

            {submission.stderr ? <p className="text-sm text-destructive">{submission.stderr}</p> : null}
            <ActionForm action={reviewPracticalAction} className="grid gap-2">
              <input type="hidden" name="submissionId" value={submission.id} />
              <Field label="Note for the student" hint="At least 8 characters.">
                <Textarea name="note" required minLength={8} defaultValue={submission.reviewerNote} className="min-h-16" />
              </Field>
              <SubmitButton variant="outline" pendingLabel="Saving…">
                Save review
              </SubmitButton>
            </ActionForm>
          </article>
        ))
      )}
    </div>
  )
}
