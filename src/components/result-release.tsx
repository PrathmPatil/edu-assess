import { sendResultsAction } from "@/app/actions"
import { ActionForm, SubmitButton } from "@/components/forms"
import { buttonVariants } from "@/components/ui/button"
import { formatWhen } from "@/lib/format"
import { cn } from "cn"
import { mailConfigured } from "@/server/mail"
import { roleHas } from "@/server/permissions"
import type { Actor } from "@/server/actor"
import { latestResultDispatch } from "@/server/services/result-release"

export async function ResultRelease({ actor, examId }: { actor: Actor; examId: string }) {
  const latest = actor.organizationId ? await latestResultDispatch(actor.organizationId, examId) : null
  const canSend = roleHas(actor.role, "result.publish")
  const mailReady = mailConfigured()
  const downloads = [
    ["marksheet", "Class marksheet"],
    ["register", "CSV register"],
    ["cards", "Result cards"],
  ] as const
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4 print:hidden">
      <div>
        <h2 className="font-heading text-xl">Whole result</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          See every mark on the class sheet. Download a template, or send it. Students and parents receive only their own marks. Teachers and the school office receive the whole sheet.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {downloads.map(([template, label]) => (
          <a
            key={template}
            className={cn(buttonVariants({ variant: "outline" }), "h-10")}
            href={`/api/results/export?examId=${examId}&template=${template}`}
          >
            {label}
          </a>
        ))}
      </div>
      {canSend ? (
        <ActionForm
          action={sendResultsAction}
          confirm="Send these results? Students and parents receive only their own marks. Teachers and the school office receive the whole class sheet."
        >
          <input type="hidden" name="examId" value={examId} />
          <SubmitButton pendingLabel="Sending…">Send results</SubmitButton>
        </ActionForm>
      ) : null}
      <p className="text-sm text-muted-foreground">
        {mailReady
          ? "Messages land in Notifications. Email uses Brevo’s free plan, 300 messages a day."
          : "Messages land in Notifications. Email stays held until a free Brevo key and sender address are set."}
      </p>
      {latest ? (
        <p className="text-sm text-muted-foreground">
          Last send {formatWhen(latest.createdAt)}: {latest.messages} messages, {latest.sent} emails delivered
          {latest.held ? `, ${latest.held} held` : ""}
          {latest.failed ? `, ${latest.failed} failed` : ""}.
        </p>
      ) : null}
    </div>
  )
}
