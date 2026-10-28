import { Suspense } from "react"
import { createSchoolAction } from "@/app/actions"
import { ActionForm, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export const metadata = { title: "New school" }

export default function NewSchoolPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <div className="max-w-xl space-y-4">
        <h1 className="font-heading text-3xl">Create a school</h1>
        <p className="text-sm text-muted-foreground">
          The school starts in pending setup. Its admin can arrange classes before you activate exams.
        </p>
        <ActionForm action={createSchoolAction} className="space-y-3">
          <Field name="name" label="School name" />
          <Field name="slug" label="Slug" placeholder="riverside" />
          <Field name="code" label="School code" placeholder="RPS" />
          <Field name="city" label="City" />
          <Field name="board" label="Board" placeholder="CBSE" />
          <Field name="adminName" label="First school admin" />
          <Field name="adminEmail" label="Admin email" type="email" />
          <Field name="adminPassword" label="Temporary password" type="password" />
          <p className="text-xs text-muted-foreground">
            Share this password directly. Pariksha does not email it, and there is no shared default password.
          </p>
          <SubmitButton>Create school</SubmitButton>
        </ActionForm>
      </div>
    </Suspense>
  )
}

function Field({
  name,
  label,
  type = "text",
  placeholder,
}: {
  name: string
  label: string
  type?: string
  placeholder?: string
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} required={name !== "city"} placeholder={placeholder} className="h-10" />
    </div>
  )
}
