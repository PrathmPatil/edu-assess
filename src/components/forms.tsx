"use client"

import { createContext, useActionState, useContext, useRef, useState, type ReactNode } from "react"
import { useFormStatus } from "react-dom"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { ActionState } from "@/server/action"

function confirmCopy(message: string) {
  const mark = message.indexOf("?")
  if (mark === -1) return { title: "Please confirm", detail: message }
  return {
    title: message.slice(0, mark + 1).trim(),
    detail: message.slice(mark + 1).trim(),
  }
}

function confirmLabel(title: string) {
  if (/^activate/i.test(title)) return "Activate"
  if (/^deactivate/i.test(title)) return "Deactivate"
  if (/^delete/i.test(title)) return "Delete"
  if (/^close/i.test(title)) return "Close exam"
  if (/^send/i.test(title)) return "Send results"
  if (/^publish/i.test(title)) return "Publish results"
  if (/^replace/i.test(title)) return "Replace question"
  return "Confirm"
}

export const FieldErrorContext = createContext<Record<string, string>>({})
const EMPTY_FIELD_ERRORS: Record<string, string> = {}

export function useFieldErrors() {
  return useContext(FieldErrorContext)
}

export function ActionForm({
  action,
  children,
  className,
  confirm,
  noValidate,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>
  children: ReactNode
  className?: string
  confirm?: string
  noValidate?: boolean
}) {
  const [state, formAction] = useActionState(action, null)
  const [confirming, setConfirming] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const skipConfirm = useRef(false)
  const fieldErrors = state?.fieldErrors ?? EMPTY_FIELD_ERRORS
  const hasFieldErrors = Object.keys(fieldErrors).length > 0
  const prompt = confirm ? confirmCopy(confirm) : null
  const destructive = prompt ? /^(deactivate|delete|close|cancel)/i.test(prompt.title) : false
  return (
    <form
      ref={formRef}
      action={formAction}
      className={className}
      noValidate={noValidate}
      onSubmit={(event) => {
        if (!confirm || skipConfirm.current) {
          skipConfirm.current = false
          return
        }
        event.preventDefault()
        setConfirming(true)
      }}
    >
      <FieldErrorContext.Provider value={fieldErrors}>
        {hasFieldErrors ? (
          <p role="alert" className="text-sm text-destructive">
            Check the fields marked below.
          </p>
        ) : null}
        {children}
      </FieldErrorContext.Provider>
      {state?.error && !hasFieldErrors ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {state?.notice ? (
        <p role="status" className="text-sm text-primary">
          {state.notice}
        </p>
      ) : null}
      {prompt ? (
        <Dialog open={confirming} onOpenChange={setConfirming}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{prompt.title}</DialogTitle>
              {prompt.detail ? <DialogDescription>{prompt.detail}</DialogDescription> : null}
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" className="h-10" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant={destructive ? "destructive" : "default"}
                className="h-10"
                onClick={() => {
                  skipConfirm.current = true
                  setConfirming(false)
                  formRef.current?.requestSubmit()
                }}
              >
                {confirmLabel(prompt.title)}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </form>
  )
}

export function Field({
  label,
  children,
  hint,
  name,
}: {
  label: string
  children: ReactNode
  hint?: string
  name?: string
}) {
  const errors = useFieldErrors()
  const message = name ? errors[name] : undefined
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      {message ? (
        <span role="alert" className="text-sm text-destructive">
          {message}
        </span>
      ) : null}
    </label>
  )
}

export function SubmitButton({
  children,
  variant = "default",
  pendingLabel = "Saving…",
}: {
  children: ReactNode
  variant?: "default" | "outline" | "destructive" | "secondary" | "ghost"
  pendingLabel?: string
}) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" size="lg" variant={variant} disabled={pending} className="h-10 px-4">
      {pending ? pendingLabel : children}
    </Button>
  )
}

export function Select(props: React.ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={`h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 ${props.className ?? ""}`}
    />
  )
}
