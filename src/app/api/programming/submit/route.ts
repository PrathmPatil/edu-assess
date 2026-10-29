import { NextResponse } from "next/server"
import { recordAccess, statusForError } from "@/server/access-log"
import { getActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { submitProgrammingPaper } from "@/server/services/programming-workspace"

export async function POST(request: Request) {
  const started = Date.now()
  const actor = await getActor()
  if (!actor) {
    await recordAccess({
      action: "programming.submit",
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
  const answers = Array.isArray(body.answers)
    ? body.answers.filter((row): row is { examQuestionId: string; files: unknown } => {
        return Boolean(row && typeof row === "object" && typeof (row as { examQuestionId?: unknown }).examQuestionId === "string")
      })
    : []
  try {
    const result = await submitProgrammingPaper(actor, {
      examId: typeof body.examId === "string" ? body.examId : "",
      language: typeof body.language === "string" ? body.language : "",
      answers,
    })
    await recordAccess({
      action: "programming.submit",
      statusCode: 201,
      status: "OK",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    const failure = statusForError(error)
    await recordAccess({
      action: "programming.submit",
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
