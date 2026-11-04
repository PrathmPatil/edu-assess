import { NextResponse } from "next/server"
import { recordAccess, statusForError } from "@/server/access-log"
import { getActor } from "@/server/auth"
import type { Actor } from "@/server/actor"
import { AppError } from "@/server/errors"

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await request.json()
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    return {}
  }
  return {}
}

export function text(source: Record<string, unknown>, key: string) {
  return typeof source[key] === "string" ? source[key].trim() : ""
}

export async function postJson(
  action: string,
  request: Request,
  handle: (actor: Actor, body: Record<string, unknown>) => Promise<unknown>,
  status = 200,
) {
  const started = Date.now()
  const actor = await getActor()
  if (!actor) {
    await recordAccess({
      action,
      statusCode: 401,
      status: "UNAUTHENTICATED",
      message: "Sign in again.",
      durationMs: Date.now() - started,
    })
    return NextResponse.json({ error: "Sign in again." }, { status: 401 })
  }
  const body = await readJson(request)
  try {
    const result = await handle(actor, body)
    await recordAccess({
      action,
      statusCode: status,
      status: "OK",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return NextResponse.json(result, { status })
  } catch (error) {
    const failure = statusForError(error)
    await recordAccess({
      action,
      ...failure,
      durationMs: Date.now() - started,
      email: actor.email,
    })
    if (failure.statusCode === 500) console.error(error)
    return NextResponse.json(
      { error: failure.message, fieldErrors: error instanceof AppError ? error.fields : undefined },
      { status: failure.statusCode },
    )
  }
}
