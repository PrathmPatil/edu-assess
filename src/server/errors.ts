import { Prisma } from "@prisma/client"

export type ErrorCode =
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "VALIDATION"
  | "CONFLICT"
  | "UNAUTHENTICATED"

export class AppError extends Error {
  readonly fields?: Record<string, string>

  constructor(
    code: ErrorCode,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message)
    this.name = "AppError"
    this.code = code
    this.fields = fields
  }

  readonly code: ErrorCode
}

export function zodMessage(error: { issues: { message: string }[] }) {
  return error.issues[0]?.message ?? "Check the form and try again."
}

export function zodFieldErrors(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "")
    if (!key) continue
    const current = fields[key]
    if (!current) fields[key] = issue.message
    else if (!current.includes(issue.message)) fields[key] = `${current} ${issue.message}`
  }
  return fields
}

export function labeledFieldErrors(
  fields: Record<string, string>,
  labels: Record<string, string>,
) {
  const text = Object.entries(fields)
    .map(([key, message]) => `${labels[key] ?? key}: ${message}`)
    .join(" ")
  return text || "Check the form and try again."
}

export function rethrowKnown(error: unknown, conflict: string): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    throw new AppError("CONFLICT", conflict)
  }
  throw error
}

export function rethrowFieldConflict(error: unknown, field: string, message: string): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    throw new AppError("CONFLICT", message, { [field]: message })
  }
  throw error
}
