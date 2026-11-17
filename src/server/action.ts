import { unstable_rethrow } from "next/navigation"
import { AppError } from "@/server/errors"
import {
  actionNameFromStack,
  currentAccessIdentity,
  isRedirectError,
  recordAccess,
  statusForError,
  type AccessEntry,
} from "@/server/access-log"

export type ActionState = {
  error?: string
  notice?: string
  fieldErrors?: Record<string, string>
  topic?: { id: string; subjectId: string; chapter: string; title: string }
} | null

export async function runAction(
  work: () => Promise<void>,
  context?: { action?: string; email?: string },
): Promise<ActionState> {
  const started = Date.now()
  const action = context?.action ?? actionNameFromStack(new Error().stack)
  const captured = await currentAccessIdentity()
  const finish = (entry: Omit<AccessEntry, "action" | "durationMs">) =>
    recordAccess(
      {
        action,
        durationMs: Date.now() - started,
        email: context?.email,
        ...entry,
      },
      captured,
    )
  try {
    await work()
    await finish({ statusCode: 200, status: "OK" })
    return null
  } catch (error) {
    if (isRedirectError(error)) {
      void finish({ statusCode: 303, status: "REDIRECT" })
      unstable_rethrow(error)
    }
    unstable_rethrow(error)
    const failure = statusForError(error)
    await finish(failure)
    if (failure.statusCode === 500) console.error(error)
    const fieldErrors = error instanceof AppError ? error.fields : undefined
    return fieldErrors ? { error: failure.message, fieldErrors } : { error: failure.message }
  }
}

export function field(formData: FormData, key: string) {
  const value = formData.get(key)
  return typeof value === "string" ? value.trim() : ""
}

export function fields(formData: FormData, key: string) {
  return formData
    .getAll(key)
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean)
}
