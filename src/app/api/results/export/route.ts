import { NextResponse } from "next/server"
import { statusForError } from "@/server/access-log"
import { getActor } from "@/server/auth"
import { resultFile } from "@/server/services/result-release"

export async function GET(request: Request) {
  const actor = await getActor()
  if (!actor) return NextResponse.json({ error: "Sign in again." }, { status: 401 })
  const url = new URL(request.url)
  try {
    const file = await resultFile(actor, url.searchParams.get("examId") ?? "", url.searchParams.get("template") ?? "")
    return new NextResponse(file.body, {
      headers: {
        "content-type": file.contentType,
        "content-disposition": `attachment; filename="${file.filename}"`,
      },
    })
  } catch (error) {
    const failure = statusForError(error)
    return NextResponse.json({ error: failure.message }, { status: failure.statusCode })
  }
}
