import { NextResponse } from "next/server"
import { recordAccess, statusForError } from "@/server/access-log"
import { getActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { saveProgrammingDraft } from "@/server/services/programming-workspace"

export async function POST(request: Request) {
  const started = Date.now()
  const actor = await getActor()
  if (!actor) {
    await recordAccess({
      action: "programming.save",
      statusCode: 401,
      status: "UNAUTHENTICATED",
      message: "Sign in again.",
      durationMs: Date.now() - started,
    })
    return NextResponse.json({ error: "Sign in again." }, { status: 401 })
  }
  let body: Record<string, unknown> = {}
  try {
    const parsed = await request.json()
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {}
  } catch {
    body = {}
  }
  try {
    const saved = await saveProgrammingDraft(actor, {
      examId: typeof body.examId === "string" ? body.examId : "",
      examQuestionId: typeof body.examQuestionId === "string" ? body.examQuestionId : "",
      language: typeof body.language === "string" ? body.language : "",
      files: body.files,
      handIn: body.handIn === true,
    })
    await recordAccess({
      action: "programming.save",
      statusCode: 201,
      status: "OK",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return NextResponse.json(saved, { status: 201 })
  } catch (error) {
    const failure = statusForError(error)
    await recordAccess({
      action: "programming.save",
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
