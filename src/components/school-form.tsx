"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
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

type SchoolResponse = {
  organizationId?: string
  error?: string
  fieldErrors?: Record<string, string>
}

export function SchoolForm() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState("")
  const first = Object.keys(fieldErrors)[0]

  useEffect(() => {
    if (!first) return
    document.getElementById(first)?.focus()
  }, [first])

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget).entries())
    setPending(true)
    setFieldErrors({})
    setFormError("")
    try {
      const response = await fetch("/api/schools", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = (await response.json().catch(() => null)) as SchoolResponse | null
      if (!response.ok || !data?.organizationId) {
        setFieldErrors(data?.fieldErrors ?? {})
        setFormError(
          data?.fieldErrors && Object.keys(data.fieldErrors).length > 0
            ? ""
            : data?.error || "Could not create the school.",
        )
        setPending(false)
        return
      }
      router.push(`/platform/schools/${data.organizationId}`)
    } catch {
      setFormError("The server did not receive that request. Try again.")
      setPending(false)
    }
  }

  return (
    <form className="space-y-3" noValidate onSubmit={onSubmit}>
      {Object.keys(fieldErrors).length > 0 ? (
        <p role="alert" className="text-sm text-destructive">
          Check the fields marked below.
        </p>
      ) : null}
      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      {FIELDS.map((field) => (
        <SchoolField key={field.name} {...field} error={fieldErrors[field.name]} />
      ))}
      <Button type="submit" size="lg" disabled={pending} className="h-10 px-4">
        {pending ? "Saving…" : "Create school"}
      </Button>
    </form>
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
