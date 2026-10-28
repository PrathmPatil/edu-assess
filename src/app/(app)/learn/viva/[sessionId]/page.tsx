import Link from "next/link"
import { Suspense } from "react"
import { saveVivaAction, submitVivaAction } from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { Textarea } from "@/components/ui/textarea"
import { orNotFound } from "@/lib/load"
import { requireActor } from "@/server/auth"
import { getStudentViva } from "@/server/services/viva"

export const metadata = { title: "Viva" }

export default function Page({ params }: { params: Promise<{ sessionId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the viva…</p>}>
      <Session params={params} />
    </Suspense>
  )
}

async function Session({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  const actor = await requireActor(["STUDENT"])
  const session = await orNotFound(() => getStudentViva(actor, sessionId))
  const locked = session.status === "SUBMITTED" || session.status === "APPROVED"
  return (
    <div className="space-y-5">
      <Link href="/learn/viva" className="text-sm text-primary">
        Your vivas
      </Link>
      <header>
        <h1 className="font-heading text-3xl">{session.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {session.subjectName}. Answers save on the server, so you can close this page and continue later.
          {session.status === "APPROVED" ? ` Score ${session.score} / ${session.maximumMarks}.` : ""}
        </p>
      </header>
      {session.prompts.map((prompt, index) => (
        <ActionForm key={prompt.id} action={saveVivaAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
          <input type="hidden" name="sessionId" value={session.id} />
          <input type="hidden" name="promptId" value={prompt.id} />
          <Field label={`${index + 1}. ${prompt.prompt}`}>
            <Textarea name="responseText" defaultValue={prompt.response} disabled={locked} className="min-h-24" />
          </Field>
          {locked ? null : <SubmitButton variant="outline" pendingLabel="Saving…">Save answer</SubmitButton>}
        </ActionForm>
      ))}
      {locked ? (
        session.reviewerNote ? <p className="text-sm">Teacher note: {session.reviewerNote}</p> : null
      ) : (
        <ActionForm action={submitVivaAction}>
          <input type="hidden" name="sessionId" value={session.id} />
          <SubmitButton pendingLabel="Submitting…">Submit viva</SubmitButton>
        </ActionForm>
      )}
    </div>
  )
}
