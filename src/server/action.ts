import { unstable_rethrow } from "next/navigation"
import { AppError } from "@/server/errors"

export type ActionState = { error?: string; notice?: string } | null

export async function runAction(work: () => Promise<void>): Promise<ActionState> {
  try {
    await work()
    return null
  } catch (error) {
    unstable_rethrow(error)
    if (error instanceof AppError) return { error: error.message }
    console.error(error)
    return { error: "Something went wrong. Try again." }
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
