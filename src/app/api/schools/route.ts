import { NextResponse } from "next/server"
import { getActor } from "@/server/auth"
import { recordAccess, statusForError } from "@/server/access-log"
import { AppError } from "@/server/errors"
import { createSchool, type CreateSchoolInput } from "@/server/services/platform"

function schoolInput(value: unknown): CreateSchoolInput {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {}
  const text = (key: string) => (typeof source[key] === "string" ? source[key] : "")
  return {
    name: text("name"),
    slug: text("slug"),
    code: text("code"),
    city: text("city"),
    board: text("board"),
    adminName: text("adminName"),
    adminEmail: text("adminEmail"),
    adminPassword: text("adminPassword"),
  }
}

export async function POST(request: Request) {
  const started = Date.now()
  const actor = await getActor()
  if (!actor) {
    await recordAccess({
      action: "createSchool",
      statusCode: 401,
      status: "UNAUTHENTICATED",
      message: "Sign in again.",
      durationMs: Date.now() - started,
    })
    return NextResponse.json({ error: "Sign in again." }, { status: 401 })
  }
  if (actor.role !== "SUPERADMIN") {
    await recordAccess({
      action: "createSchool",
      statusCode: 403,
      status: "FORBIDDEN",
      message: "Only the platform superadmin can create a school.",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return NextResponse.json(
      { error: "Only the platform superadmin can create a school." },
      { status: 403 },
    )
  }
  let input: CreateSchoolInput
  try {
    input = schoolInput(await request.json())
  } catch {
    await recordAccess({
      action: "createSchool",
      statusCode: 400,
      status: "VALIDATION",
      message: "Send the school as JSON.",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return NextResponse.json({ error: "Send the school as JSON." }, { status: 400 })
  }
  try {
    const created = await createSchool(actor, input)
    await recordAccess({
      action: "createSchool",
      statusCode: 201,
      status: "OK",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return NextResponse.json({ organizationId: created.organizationId }, { status: 201 })
  } catch (error) {
    const failure = statusForError(error)
    await recordAccess({
      action: "createSchool",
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
