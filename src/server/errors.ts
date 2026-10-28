import { Prisma } from "@prisma/client"

export type ErrorCode =
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "VALIDATION"
  | "CONFLICT"
  | "UNAUTHENTICATED"

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message)
    this.name = "AppError"
  }
}

export function zodMessage(error: { issues: { message: string }[] }) {
  return error.issues[0]?.message ?? "Check the form and try again."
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
