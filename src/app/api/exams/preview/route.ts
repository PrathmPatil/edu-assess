import { readFile } from "node:fs/promises"
import { NextResponse } from "next/server"
import { recordAccess, statusForError } from "@/server/access-log"
import { getActor } from "@/server/auth"
import { openExamPreview, saveExamPreview } from "@/server/services/preview"

export async function POST(request: Request) {
  const started = Date.now()
  const actor = await getActor()
  if (!actor) {
    await recordAccess({
      action: "exam.preview",
      statusCode: 401,
      status: "UNAUTHENTICATED",
      message: "Sign in again.",
      durationMs: Date.now() - started,
    })
    return NextResponse.json({ error: "Sign in again." }, { status: 401 })
  }
  try {
    const form = await request.formData()
    const examId = String(form.get("examId") ?? "").trim()
    const kind = String(form.get("kind") ?? "").trim()
    const frame = form.get("frame")
    if (!(frame instanceof Blob)) throw new Error("missing-frame")
    const bytes = Buffer.from(await frame.arrayBuffer())
    const result = await saveExamPreview(actor, examId, kind, bytes)
    await recordAccess({
      action: "exam.preview",
      statusCode: 200,
      status: "OK",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return NextResponse.json(result)
  } catch (error) {
    const failure =
      error instanceof Error && error.message === "missing-frame"
        ? { statusCode: 400, status: "VALIDATION", message: "Missing preview." }
        : statusForError(error)
    await recordAccess({
      action: "exam.preview",
      ...failure,
      durationMs: Date.now() - started,
      email: actor.email,
    })
    if (failure.statusCode === 500) console.error(error)
    return NextResponse.json({ error: failure.message }, { status: failure.statusCode })
  }
}

export async function GET(request: Request) {
  const started = Date.now()
  const actor = await getActor()
  if (!actor) {
    await recordAccess({
      action: "exam.preview.watch",
      statusCode: 401,
      status: "UNAUTHENTICATED",
      message: "Sign in again.",
      durationMs: Date.now() - started,
    })
    return NextResponse.json({ error: "Sign in again." }, { status: 401 })
  }
  const url = new URL(request.url)
  const attemptId = url.searchParams.get("attemptId") ?? ""
  const kind = url.searchParams.get("kind") ?? ""
  try {
    const preview = await openExamPreview(actor, attemptId, kind)
    const bytes = await readFile(preview.file)
    await recordAccess({
      action: "exam.preview.watch",
      statusCode: 200,
      status: "OK",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(bytes.length),
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    const failure = statusForError(error)
    await recordAccess({
      action: "exam.preview.watch",
      ...failure,
      durationMs: Date.now() - started,
      email: actor.email,
    })
    if (failure.statusCode === 500) console.error(error)
    return NextResponse.json({ error: failure.message }, { status: failure.statusCode })
  }
}
