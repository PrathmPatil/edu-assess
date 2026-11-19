import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { submitPracticalAction } from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { Textarea } from "@/components/ui/textarea"
import { orNotFound } from "@/lib/load"
import { requireActor } from "@/server/auth"
import { getStudentPractical } from "@/server/services/practicals"

export const metadata = { title: "Practical" }

export default function Page({ params }: { params: Promise<{ taskId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the practical…</p>}>
      <Task params={params} />
    </Suspense>
  )
}

async function Task({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params
  const actor = await requireActor(["STUDENT"])
  const { task, submission } = await orNotFound(() => getStudentPractical(actor, taskId))
  return (
    <div className="space-y-5">
      <BackLink href="/learn/practicals">Back to practicals</BackLink>
      <header>
        <h1 className="font-heading text-3xl">{task.title}</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{task.brief}</p>
      </header>
      <ActionForm action={submitPracticalAction} className="grid gap-3">
        <input type="hidden" name="taskId" value={task.id} />
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Program</p>
          <button
            type="button"
            className="text-xs text-muted-foreground hover:text-primary hover:underline"
            onClick={() => {
              const el = document.querySelector('textarea[name="source"]') as HTMLTextAreaElement
              if (el) el.value = task.starterCode
            }}
          >
            Reset to starter code
          </button>
        </div>
        <Field label="" hint="Use names, numbers, and print. Example: distance = 2 * 3">
          <Textarea name="source" required className="min-h-40 font-mono text-sm" defaultValue={submission?.source || task.starterCode} />
        </Field>
        <SubmitButton pendingLabel="Checking…">Check program</SubmitButton>
      </ActionForm>
      {submission ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4 text-sm">
            <h2 className="font-medium">Run summary</h2>
            <p className="mt-1">
              {submission.passed ? (
                <span className="text-emerald-700">All test cases passed.</span>
              ) : (
                <span className="text-destructive">Some test cases failed.</span>
              )}
            </p>
            {submission.reviewerNote ? <p className="mt-2 font-medium">Teacher note: {submission.reviewerNote}</p> : null}
          </div>

          <div className="space-y-3">
            <h2 className="font-medium">Test results</h2>
            {((submission.caseResults as any[]) || []).map((result: any, i: number) => (
              <div key={i} className="rounded-lg border border-border bg-accent/30 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">Case {i + 1}: {result.input}</p>
                  <span className={result.pass ? "text-emerald-700" : "text-destructive"}>
                    {result.pass ? "Passed" : "Failed"}
                  </span>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div>
                    <p className="text-muted-foreground uppercase tracking-wide font-medium" style={{ fontSize: '10px' }}>Expected</p>
                    <pre className="mt-1 font-mono">{result.expected}</pre>
                  </div>
                  <div>
                    <p className="text-muted-foreground uppercase tracking-wide font-medium" style={{ fontSize: '10px' }}>Actual</p>
                    <pre className="mt-1 font-mono">{result.actual || "No output"}</pre>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
