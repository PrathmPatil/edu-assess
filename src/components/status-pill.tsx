import { EXAM_STATUS_LABEL, ORG_STATUS_LABEL, ATTEMPT_STATUS_LABEL } from "@/lib/labels"

const PATTERN: Record<string, string> = {
  DRAFT: "border-dashed",
  IN_REVIEW: "border-double border-2",
  APPROVED: "border-solid",
  LIVE: "border-solid bg-primary/10",
  CLOSED: "border-dotted",
  PUBLISHED: "border-solid bg-secondary",
  CANCELLED: "border-dashed line-through",
  PENDING_SETUP: "border-dashed",
  ACTIVE: "border-solid bg-primary/10",
  SUSPENDED: "border-dotted",
  ARCHIVED: "border-dashed",
  NOT_STARTED: "border-dashed",
  IN_PROGRESS: "border-solid bg-primary/10",
  SUBMITTED: "border-dotted",
  GRADED: "border-solid",
  AI_SUGGESTED: "border-double border-2",
}

const EXTRA: Record<string, string> = {
  AI_SUGGESTED: "Suggestion",
}

export function StatusPill({ value }: { value: string }) {
  const label =
    EXTRA[value] ??
    EXAM_STATUS_LABEL[value] ??
    ORG_STATUS_LABEL[value] ??
    ATTEMPT_STATUS_LABEL[value] ??
    value
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-foreground/30 px-2 py-0.5 text-xs font-medium tracking-wide ${PATTERN[value] ?? "border-solid"}`}
    >
      <span aria-hidden className="size-1.5 rounded-sm bg-current" />
      {label}
    </span>
  )
}
