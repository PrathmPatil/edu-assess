const STEPS = [
  { label: "Generate", detail: "The teacher builds the paper." },
  { label: "Submit", detail: "The teacher sends it for approval." },
  { label: "Approve", detail: "The examination controller freezes it." },
  { label: "Open", detail: "The controller opens it now, or on a schedule." },
  { label: "Sit", detail: "The class is notified when the sitting opens." },
]

export function paperStep(status: string, scheduled = false) {
  switch (status) {
    case "NEW":
      return 0
    case "DRAFT":
      return 1
    case "IN_REVIEW":
      return 2
    case "APPROVED":
      return scheduled ? 4 : 3
    case "LIVE":
      return 4
    case "CLOSED":
    case "PUBLISHED":
      return 5
    default:
      return 0
  }
}

export function PaperFlow({ status, scheduled = false }: { status: string; scheduled?: boolean }) {
  if (status === "CANCELLED") {
    return (
      <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
        This paper was cancelled before students could sit it.
      </p>
    )
  }
  const current = paperStep(status, scheduled)
  return (
    <ol className="grid gap-2 sm:grid-cols-5">
      {STEPS.map((step, index) => {
        const state = index < current ? "done" : index === current ? "current" : "later"
        return (
          <li
            key={step.label}
            aria-current={state === "current" ? "step" : undefined}
            className={`rounded-xl border px-3 py-3 ${state === "current" ? "border-primary bg-card" : "border-border bg-card"}`}
          >
            <p className={`text-xs ${state === "later" ? "text-muted-foreground" : "text-primary"}`}>
              {index + 1}. {state === "done" ? "Done" : state === "current" ? "Now" : "Later"}
            </p>
            <p className={`mt-1 font-medium ${state === "later" ? "text-muted-foreground" : ""}`}>{step.label}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{step.detail}</p>
          </li>
        )
      })}
    </ol>
  )
}
