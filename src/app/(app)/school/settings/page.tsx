import { Suspense } from "react"
import { redactScriptsAction, updateSettingsAction } from "@/app/actions"
import { ActionForm, Field, Select, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { formatWhen } from "@/lib/format"
import { requireActor } from "@/server/auth"
import { roleHas } from "@/server/permissions"
import { getWorkspace } from "@/server/services/academic"
import { listDeletionRequests } from "@/server/services/privacy"

export const metadata = { title: "School settings" }

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading settings…</p>}>
      <Settings />
    </Suspense>
  )
}

async function Settings() {
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  const workspace = await getWorkspace(actor)
  const settings = workspace.organization.settings
  const canEdit = roleHas(actor.role, "school.update")
  const canRetain = roleHas(actor.role, "retention.manage")
  const deletions = canRetain ? await listDeletionRequests(actor) : []
  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-3xl">Settings</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Turn on viva, practicals, and the parent portal per school. Answer text is removed after the retention window. Official marks stay.
        </p>
      </div>
      {canEdit ? (
        <ActionForm action={updateSettingsAction} className="grid max-w-lg gap-4">
          <Field label="City">
            <Input name="city" defaultValue={workspace.organization.city} className="h-10" />
          </Field>
          <Field label="Board">
            <Input name="board" required minLength={2} defaultValue={workspace.organization.board} className="h-10" />
          </Field>
          <Field label="Keep answer text for (days)" hint="After this, saved answers are cleared. Marks are not.">
            <Input
              name="scriptRetentionDays"
              type="number"
              min={30}
              max={3650}
              required
              defaultValue={settings?.scriptRetentionDays ?? 365}
              className="h-10 max-w-32"
            />
          </Field>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="answerKeyAfterPublish"
              defaultChecked={settings?.answerKeyAfterPublish ?? true}
              className="mt-1"
            />
            <span>Show the answer key to students after results are published.</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="vivaEnabled" defaultChecked={settings?.vivaEnabled ?? false} className="mt-1" />
            <span>Viva. Students can leave and resume. Uncertain answers wait for a teacher.</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="practicalsEnabled" defaultChecked={settings?.practicalsEnabled ?? false} className="mt-1" />
            <span>Practicals. Programs run in a small assignment-and-print lab, not on the school server as general code.</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="parentPortalEnabled" defaultChecked={settings?.parentPortalEnabled ?? false} className="mt-1" />
            <span>Parent portal. A parent sees only a linked child’s published results.</span>
          </label>
          <SubmitButton pendingLabel="Saving…">Save settings</SubmitButton>
        </ActionForm>
      ) : (
        <p className="text-sm text-muted-foreground">
          {workspace.organization.city || "City not set"} · {workspace.organization.board}
        </p>
      )}
      {canRetain ? (
        <section className="grid max-w-3xl gap-4 lg:grid-cols-2">
          <ActionForm action={redactScriptsAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">Remove a student’s answers</h2>
            <Field label="Student">
              <Select name="studentId" required defaultValue={workspace.students[0]?.id ?? ""}>
                {workspace.students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Reason" hint="At least 8 characters. This does not delete the published mark.">
              <Textarea name="reason" required minLength={8} className="min-h-20" />
            </Field>
            <SubmitButton variant="destructive" pendingLabel="Removing…">
              Remove answer text
            </SubmitButton>
          </ActionForm>
          <div className="space-y-2">
            <h2 className="font-heading text-xl">Removal record</h2>
            {deletions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No answer text has been removed on request.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {deletions.map((row) => (
                  <li key={row.id} className="rounded-lg border border-border bg-card px-3 py-2">
                    {row.student.name}
                    <span className="block text-muted-foreground">
                      {formatWhen(row.createdAt)} · {row.reason}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : null}
    </div>
  )
}
