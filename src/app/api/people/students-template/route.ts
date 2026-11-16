import { NextResponse } from "next/server"
import { statusForError } from "@/server/access-log"
import { getActor } from "@/server/auth"
import { studentTemplate } from "@/server/services/academic"

export async function GET() {
  const actor = await getActor()
  if (!actor) return NextResponse.json({ error: "Sign in again." }, { status: 401 })
  try {
    const file = await studentTemplate(actor)
    return new NextResponse(new Uint8Array(file.body), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${file.filename}"`,
        "cache-control": "no-store",
      },
    })
  } catch (error) {
    const failure = statusForError(error)
    return NextResponse.json({ error: failure.message }, { status: failure.statusCode })
  }
}
