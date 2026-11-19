"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { SittingRules } from "@/lib/sitting"

const OPTIONS: { key: keyof SittingRules; title: string; detail: string }[] = [
  {
    key: "restrictCopyPaste",
    title: "Restrict copy and paste",
    detail: "Students can type. They cannot copy the question or paste an answer.",
  },
  {
    key: "requireCamera",
    title: "Require the camera",
    detail: "After the exam starts, the preview is hidden and the school records the video.",
  },
  {
    key: "requireMicrophone",
    title: "Require the microphone",
    detail: "With the camera on, the microphone is included in that recording. On its own, audio is not stored.",
  },
  {
    key: "restrictTabChange",
    title: "Restrict leaving the tab",
    detail: "Leaving this tab pauses the paper until the student returns. The sitting desk records it.",
  },
  {
    key: "requireScreenShare",
    title: "Require the entire screen",
    detail: "Students share the whole screen. You can watch every preview on the live exam. Leaving the tab pauses the paper until they return.",
  },
]

export function SittingOpenPanel({
  examId,
  initial,
  reviewMode = false,
}: {
  examId: string
  initial: SittingRules
  reviewMode?: boolean
}) {
  const router = useRouter()
  const [rules, setRules] = useState<SittingRules>(initial)
  const [openAt, setOpenAt] = useState("")
  const [closeAt, setCloseAt] = useState("")
  const [pending, setPending] = useState<"open" | "schedule" | "save" | null>(null)
  const [error, setError] = useState("")
  const [errorFor, setErrorFor] = useState<"open" | "schedule" | "save" | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState("")

  async function send(path: string, mode: "open" | "schedule" | "save") {
    setPending(mode)
    setError("")
    setErrorFor(mode)
    setFieldErrors({})
    setNotice("")
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ examId, ...rules, openAt, closeAt }),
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
      setNotice(data?.notice || "Saved.")
      router.refresh()
    } catch {
      setError("The server did not receive that request. Try again.")
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="grid gap-4">
      <div>
        <h3 className="font-medium">Sitting access</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {reviewMode
            ? "Set the sitting restrictions while reviewing the paper. These checks stay fixed once the exam is live."
            : "Open the exam now, or set when the class can sit it. The subject teacher and the students in that class are notified either way. These checks stay fixed once the exam is live."}
        </p>
      </div>
      <div className="grid gap-2">
        {OPTIONS.map((option) => (
          <label key={option.key} className="flex items-start gap-3 rounded-lg border border-border px-3 py-3">
            <input
              type="checkbox"
              className="mt-1 size-4 accent-primary"
              checked={rules[option.key]}
              onChange={(event) => setRules((current) => ({ ...current, [option.key]: event.target.checked }))}
            />
            <span>
              <span className="font-medium">{option.title}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{option.detail}</span>
            </span>
          </label>
        ))}
      </div>
      {reviewMode ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            className="h-10"
            disabled={pending !== null}
            onClick={() => void send("/api/exams/sitting", "save")}
          >
            {pending === "save" ? "Saving…" : "Save restrictions"}
          </Button>
          {error && errorFor === "save" ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              className="h-10"
              disabled={pending !== null}
              onClick={() => void send("/api/exams/open", "open")}
            >
              {pending === "open" ? "Opening…" : "Open exam"}
            </Button>
          </div>
          {error && errorFor === "open" ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="grid gap-3 border-t border-border pt-4 md:grid-cols-2">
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
              <span className="text-muted-foreground">Anyone still writing is submitted at this time.</span>
              {fieldErrors.closeAt ? <span className="text-destructive">{fieldErrors.closeAt}</span> : null}
            </label>
            <div>
              <Button
                type="button"
                variant="outline"
                className="h-10"
                disabled={pending !== null}
                onClick={() => void send("/api/exams/schedule", "schedule")}
              >
                {pending === "schedule" ? "Saving…" : "Schedule sitting"}
              </Button>
              {error && errorFor === "schedule" ? (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
          </div>
        </>
      )}
      {notice ? (
        <p role="status" className="text-sm text-primary">
          {notice}
        </p>
      ) : null}
    </div>
  )
}
