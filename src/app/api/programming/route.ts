import { NextResponse } from "next/server"
import { recordAccess, statusForError } from "@/server/access-log"
import { getActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { setProgrammingPaper } from "@/server/services/programming"

export async function POST(request: Request) {
  const started = Date.now()
  const actor = await getActor()
  if (!actor) {
    await recordAccess({
      action: "programming.set",
      statusCode: 401,
      status: "UNAUTHENTICATED",
      message: "Sign in again.",
      durationMs: Date.now() - started,
    })
    return NextResponse.json({ error: "Sign in again." }, { status: 401 })
  }

  let teacherId = ""
  try {
    const parsed = await request.json()
    if (parsed && typeof parsed === "object" && typeof (parsed as { teacherId?: unknown }).teacherId === "string") {
      teacherId = (parsed as { teacherId: string }).teacherId
    }
  } catch {
    teacherId = ""
  }

  try {
    const result = await setProgrammingPaper(actor, { teacherId })
    await recordAccess({
      action: "programming.set",
      statusCode: 201,
      status: "OK",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    const failure = statusForError(error)
    await recordAccess({
      action: "programming.set",
      ...failure,
      durationMs: Date.now() - started,
      email: actor.email,
    })
    if (failure.statusCode === 500) console.error(error)
    return NextResponse.json(
      {
        error: failure.message,
        fieldErrors: error instanceof AppError ? error.fields : undefined,
      },
      { status: failure.statusCode },
    )
  }
}
