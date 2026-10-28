import Link from "next/link"
import { Suspense } from "react"
import { approveVivaAction } from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { orNotFound } from "@/lib/load"
import { requireActor } from "@/server/auth"
import { getVivaReview } from "@/server/services/viva"

export const metadata = { title: "Viva transcript" }

export default function Page({ params }: { params: Promise<{ sessionId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the transcript…</p>}>
      <Review params={params} />
    </Suspense>
  )
}

async function Review({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  const actor = await requireActor(["TEACHER"])
  const session = await orNotFound(() => getVivaReview(actor, sessionId))
  return (
    <div className="space-y-5">
      <Link href="/teach/viva" className="text-sm text-primary">
        All vivas
      </Link>
      <header>
        <h1 className="font-heading text-3xl">{session.template.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {session.student.name} · {session.status.toLowerCase().replaceAll("_", " ")}
          {session.uncertain ? " · uncertain answers need a written reason" : ""}
        </p>
      </header>
      <ol className="space-y-3">
        {session.template.prompts.map((prompt, index) => {
          const turn = session.turns.find((row) => row.promptId === prompt.id)
          return (
            <li key={prompt.id} className="rounded-xl border border-border bg-card p-4">
              <p className="text-sm font-medium">
                {index + 1}. {prompt.prompt} · {prompt.maximumMarks} marks
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{turn?.responseText || "No answer yet."}</p>
              {turn?.uncertain ? <p className="mt-2 text-sm text-destructive">Uncertain. Review this answer.</p> : null}
            </li>
          )
        })}
      </ol>
      {session.status === "SUBMITTED" || session.status === "APPROVED" ? (
        <ActionForm action={approveVivaAction} className="grid max-w-lg gap-3">
          <input type="hidden" name="sessionId" value={session.id} />
          <Field label={`Score out of ${session.maximumMarks}`}>
            <Input name="score" type="number" min={0} max={session.maximumMarks} step="0.5" required className="h-10 max-w-32" defaultValue={session.score ?? ""} />
          </Field>
          <Field label="Note" hint={session.uncertain ? "Required when an answer is uncertain." : "Optional unless you are explaining an uncertain answer."}>
            <Textarea name="note" className="min-h-20" defaultValue={session.reviewerNote} />
          </Field>
          <SubmitButton pendingLabel="Saving…">Approve score</SubmitButton>
        </ActionForm>
      ) : (
        <p className="text-sm text-muted-foreground">The student has not submitted this viva. Saved answers stay here if they leave.</p>
      )}
    </div>
  )
}
