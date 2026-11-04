import { createReadStream } from "node:fs"
import { Readable } from "node:stream"
import { NextResponse } from "next/server"
import { recordAccess, statusForError } from "@/server/access-log"
import { getActor } from "@/server/auth"
import { appendExamRecording, openExamRecording } from "@/server/services/recording"

export async function POST(request: Request) {
  const started = Date.now()
  const actor = await getActor()
  if (!actor) {
    await recordAccess({
      action: "exam.recording",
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
    const chunk = form.get("chunk")
    if (!(chunk instanceof Blob)) {
      throw new Error("missing-chunk")
    }
    const bytes = Buffer.from(await chunk.arrayBuffer())
    const result = await appendExamRecording(actor, examId, bytes)
    await recordAccess({
      action: "exam.recording",
      statusCode: 200,
      status: "OK",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return NextResponse.json(result)
  } catch (error) {
    const failure =
      error instanceof Error && error.message === "missing-chunk"
        ? { statusCode: 400, status: "VALIDATION", message: "Missing recording." }
        : statusForError(error)
    await recordAccess({
      action: "exam.recording",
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
      action: "exam.recording.watch",
      statusCode: 401,
      status: "UNAUTHENTICATED",
      message: "Sign in again.",
      durationMs: Date.now() - started,
    })
    return NextResponse.json({ error: "Sign in again." }, { status: 401 })
  }
  const attemptId = new URL(request.url).searchParams.get("attemptId") ?? ""
  try {
    const recording = await openExamRecording(actor, attemptId)
    await recordAccess({
      action: "exam.recording.watch",
      statusCode: 200,
      status: "OK",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    const stream = Readable.toWeb(createReadStream(recording.file)) as ReadableStream
    return new NextResponse(stream, {
      headers: {
        "Content-Type": "video/webm",
        "Content-Length": String(recording.bytes),
        "Cache-Control": "no-store",
        "Content-Disposition": "inline",
      },
    })
  } catch (error) {
    const failure = statusForError(error)
    await recordAccess({
      action: "exam.recording.watch",
      ...failure,
      durationMs: Date.now() - started,
      email: actor.email,
    })
    if (failure.statusCode === 500) console.error(error)
    return NextResponse.json({ error: failure.message }, { status: failure.statusCode })
  }
}
