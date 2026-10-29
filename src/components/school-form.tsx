"use client"

import { useEffect } from "react"
import { createSchoolAction } from "@/app/actions"
import { ActionForm, SubmitButton, useFieldErrors } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const FIELDS = [
  {
    name: "name",
    label: "School name",
    hint: "The name families and staff will see.",
    autoComplete: "organization",
  },
  {
    name: "slug",
    label: "Slug",
    hint: "Lowercase letters, numbers, and hyphens only. Example: riverside-public.",
    placeholder: "riverside-public",
    autoComplete: "off",
  },
  {
    name: "code",
    label: "School code",
    hint: "2–12 letters or numbers, with no spaces. Example: RPS.",
    placeholder: "RPS",
    autoComplete: "off",
  },
  {
    name: "city",
    label: "City",
    hint: "Optional.",
    autoComplete: "address-level2",
  },
  {
    name: "board",
    label: "Board",
    hint: "For example, CBSE or ICSE.",
    placeholder: "CBSE",
    autoComplete: "off",
  },
  {
    name: "adminName",
    label: "First school admin",
    hint: "The person who will set up classes.",
    autoComplete: "name",
  },
  {
    name: "adminEmail",
    label: "Admin email",
    hint: "This address is how the school admin signs in.",
    type: "email",
    autoComplete: "email",
  },
  {
    name: "adminPassword",
    label: "Temporary password",
    hint: "At least 8 characters, with a letter and a number. Share it directly. Pariksha does not email it.",
    type: "password",
    autoComplete: "new-password",
  },
] as const

export function SchoolForm() {
  return (
    <ActionForm action={createSchoolAction} className="space-y-3" noValidate>
      <SchoolFields />
      <SubmitButton>Create school</SubmitButton>
    </ActionForm>
  )
}

function SchoolFields() {
  const errors = useFieldErrors()
  const first = Object.keys(errors)[0]
  useEffect(() => {
    if (!first) return
    document.getElementById(first)?.focus()
  }, [first])
  return (
    <>
      {FIELDS.map((field) => (
        <SchoolField key={field.name} {...field} error={errors[field.name]} />
      ))}
    </>
  )
}

function SchoolField({
  name,
  label,
  hint,
  error,
  type = "text",
  placeholder,
  autoComplete,
}: {
  name: string
  label: string
  hint: string
  error?: string
  type?: string
  placeholder?: string
  autoComplete?: string
}) {
  const errorId = `${name}-error`
  const hintId = `${name}-hint`
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        className="h-10"
      />
      <p id={hintId} className="text-xs text-muted-foreground">
        {hint}
      </p>
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
