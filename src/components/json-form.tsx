"use client"

import { useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { FieldErrorContext } from "@/components/forms"

type ApiResponse = {
  notice?: string
  error?: string
  fieldErrors?: Record<string, string>
}

export function JsonForm({
  kind,
  children,
  className,
  submitLabel,
  pendingLabel,
}: {
  kind: string
  children: ReactNode
  className?: string
  submitLabel: string
  pendingLabel: string
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState("")
  const [notice, setNotice] = useState("")

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const entries = Object.fromEntries(new FormData(form).entries())
    setPending(true)
    setFieldErrors({})
    setFormError("")
    setNotice("")
    try {
      const response = await fetch("/api/academics", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ kind, ...entries }),
      })
      const data = (await response.json().catch(() => null)) as ApiResponse | null
      if (!response.ok) {
        const fields = data?.fieldErrors ?? {}
        setFieldErrors(fields)
        setFormError(Object.keys(fields).length > 0 ? "" : data?.error || "That did not save.")
        return
      }
      setNotice(data?.notice || "Saved.")
      form.reset()
      router.refresh()
    } catch {
      setFormError("The server did not receive that request. Try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <form className={className} noValidate onSubmit={onSubmit}>
      <FieldErrorContext.Provider value={fieldErrors}>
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
        {children}
        <Button type="submit" size="lg" disabled={pending} className="h-10 px-4">
          {pending ? pendingLabel : submitLabel}
        </Button>
        {notice ? (
          <p role="status" className="text-sm text-primary">
            {notice}
          </p>
        ) : null}
      </FieldErrorContext.Provider>
    </form>
  )
}
