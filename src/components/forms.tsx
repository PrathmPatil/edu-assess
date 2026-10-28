"use client"

import { useActionState, type ReactNode } from "react"
import { useFormStatus } from "react-dom"
import { Button } from "@/components/ui/button"
import type { ActionState } from "@/server/action"

export function ActionForm({
  action,
  children,
  className,
  confirm,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>
  children: ReactNode
  className?: string
  confirm?: string
}) {
  const [state, formAction] = useActionState(action, null)
  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault()
      }}
    >
      {children}
      {state?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {state?.notice ? (
        <p role="status" className="text-sm text-primary">
          {state.notice}
        </p>
      ) : null}
    </form>
  )
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string
  children: ReactNode
  hint?: string
}) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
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
