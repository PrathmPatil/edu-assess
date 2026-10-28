import Link from "next/link"
import { Suspense } from "react"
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
      <Link href="/learn/practicals" className="text-sm text-primary">
        All practicals
      </Link>
      <header>
        <h1 className="font-heading text-3xl">{task.title}</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{task.brief}</p>
      </header>
      <ActionForm action={submitPracticalAction} className="grid gap-3">
        <input type="hidden" name="taskId" value={task.id} />
        <Field label="Program" hint="Use names, numbers, and print. Example: distance = 2 * 3">
          <Textarea name="source" required className="min-h-40 font-mono text-sm" defaultValue={submission?.source || task.starterCode} />
        </Field>
        <SubmitButton pendingLabel="Checking…">Check program</SubmitButton>
      </ActionForm>
      {submission ? (
        <div className="rounded-xl border border-border bg-card p-4 text-sm">
          <p>{submission.passed ? "Output matches the expected result." : "Output does not match yet."}</p>
          <pre className="mt-2 whitespace-pre-wrap font-mono text-xs">{submission.stdout || "No output"}</pre>
          {submission.stderr ? <p className="mt-2 text-destructive">{submission.stderr}</p> : null}
          {submission.reviewerNote ? <p className="mt-2">Teacher note: {submission.reviewerNote}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
