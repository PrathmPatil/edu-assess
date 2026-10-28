import { Suspense } from "react"
import { updateSettingsAction } from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { requireActor } from "@/server/auth"
import { roleHas } from "@/server/permissions"
import { getWorkspace } from "@/server/services/academic"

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
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl">Settings</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Viva, practicals, and the parent portal stay off in this release.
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
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="answerKeyAfterPublish"
              defaultChecked={settings?.answerKeyAfterPublish ?? true}
              className="mt-1"
            />
            <span>Show the answer key to students after results are published.</span>
          </label>
          <SubmitButton pendingLabel="Saving…">Save settings</SubmitButton>
        </ActionForm>
      ) : (
        <dl className="grid max-w-lg gap-2 text-sm">
          <div>
            <dt className="text-muted-foreground">City</dt>
            <dd>{workspace.organization.city || "Not set"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Board</dt>
            <dd>{workspace.organization.board}</dd>
          </div>
        </dl>
      )}
      <ul className="max-w-lg space-y-2 text-sm">
        {[
          ["Viva", settings?.vivaEnabled ?? false],
          ["Practicals", settings?.practicalsEnabled ?? false],
          ["Parent portal", settings?.parentPortalEnabled ?? false],
        ].map(([label, on]) => (
          <li key={String(label)} className="flex items-center justify-between rounded-lg border border-dashed border-border px-3 py-2">
            <span>{label}</span>
            <span className="text-muted-foreground">{on ? "On" : "Off for this release"}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
