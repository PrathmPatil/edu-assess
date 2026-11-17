"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function ReschedulePanel({ examId }: { examId: string }) {
  const router = useRouter()
  const [openAt, setOpenAt] = useState("")
  const [closeAt, setCloseAt] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState("")

  async function send() {
    setPending(true)
    setError("")
    setFieldErrors({})
    setNotice("")
    try {
      const response = await fetch("/api/exams/reschedule", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ examId, openAt, closeAt }),
      })
      const data = (await response.json().catch(() => null)) as {
        notice?: string
        error?: string
        fieldErrors?: Record<string, string>
      } | null
      if (!response.ok) {
        setFieldErrors(data?.fieldErrors ?? {})
        setError(data?.error || "That did not save.")
        return
      }
      setNotice(data?.notice || "Sitting rescheduled.")
      router.refresh()
    } catch {
      setError("The server did not receive that request. Try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="grid gap-4 rounded-xl border border-border bg-card p-4">
      <div>
        <p className="font-medium">Reschedule this sitting</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose a new open and close time in Asia/Kolkata. Students who have not submitted can sit in that window. A script that was already submitted stays submitted.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Open (Asia/Kolkata)</span>
          <Input
            type="datetime-local"
            value={openAt}
            onChange={(event) => setOpenAt(event.target.value)}
            className="h-10"
            aria-invalid={fieldErrors.openAt ? true : undefined}
          />
          {fieldErrors.openAt ? <span className="text-destructive">{fieldErrors.openAt}</span> : null}
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Close (Asia/Kolkata)</span>
          <Input
            type="datetime-local"
            value={closeAt}
            onChange={(event) => setCloseAt(event.target.value)}
            className="h-10"
            aria-invalid={fieldErrors.closeAt ? true : undefined}
          />
          {fieldErrors.closeAt ? <span className="text-destructive">{fieldErrors.closeAt}</span> : null}
        </label>
      </div>
      <div>
        <Button type="button" variant="outline" className="h-10" disabled={pending} onClick={() => void send()}>
          {pending ? "Saving…" : "Reschedule"}
        </Button>
        {error ? (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="mt-2 text-sm text-primary">
            {notice}
          </p>
        ) : null}
      </div>
    </div>
  )
}
