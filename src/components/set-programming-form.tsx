"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Field, FieldErrorContext, Select } from "@/components/forms"
import { Button } from "@/components/ui/button"

type Teacher = { id: string; name: string; email: string }

export function SetProgrammingForm({
  teachers,
  alreadySet,
}: {
  teachers: Teacher[]
  alreadySet: boolean
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState("")
  const [notice, setNotice] = useState("")

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const teacherId = String(new FormData(form).get("teacherId") ?? "")
    setPending(true)
    setFieldErrors({})
    setFormError("")
    setNotice("")
    try {
      const response = await fetch("/api/programming", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ teacherId }),
      })
      const data = (await response.json().catch(() => null)) as {
        notice?: string
        error?: string
        fieldErrors?: Record<string, string>
      } | null
      if (!response.ok) {
        const fields = data?.fieldErrors ?? {}
        setFieldErrors(fields)
        setFormError(Object.keys(fields).length > 0 ? "" : data?.error || "That did not save.")
        return
      }
      setNotice(data?.notice || "Programming paper set.")
      router.refresh()
    } catch {
      setFormError("The server did not receive that request. Try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="grid gap-3 rounded-xl border border-border bg-card p-4" noValidate onSubmit={onSubmit}>
      <FieldErrorContext.Provider value={fieldErrors}>
        <div>
          <h2 className="font-heading text-xl">Set this paper</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {alreadySet
              ? "The draft is already stored for both classes. Choosing a teacher assigns them without adding a second paper."
              : "This stores the ten questions on a draft for Class 9 A and Class 10 A."}
          </p>
        </div>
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
        {notice ? (
          <p role="status" className="text-sm text-primary">
            {notice}
          </p>
        ) : null}
        {teachers.length > 0 ? (
          <Field
            label="Teacher"
            name="teacherId"
            hint="Optional. The assigned teacher opens the draft and sends it for review."
          >
            <Select name="teacherId" defaultValue="">
              <option value="">Assign later</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <p className="text-sm text-muted-foreground">
            No teacher yet. You can still set the paper, then add a teacher on Academics and assign them here.
          </p>
        )}
        <Button type="submit" size="lg" disabled={pending} className="h-10 w-fit px-4">
          {pending ? "Setting…" : "Set paper for Class 9 and Class 10"}
        </Button>
      </FieldErrorContext.Provider>
    </form>
  )
}
