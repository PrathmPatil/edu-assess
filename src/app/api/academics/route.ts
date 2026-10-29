import { NextResponse } from "next/server"
import { recordAccess, statusForError } from "@/server/access-log"
import { getActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import {
  assignTeacher,
  createAcademicYear,
  createClassSection,
  createClassSubject,
  createSubject,
  createPerson,
  createTopic,
  enrollStudent,
} from "@/server/services/academic"
import { importSyllabus } from "@/server/services/syllabus"

function text(source: Record<string, unknown>, key: string) {
  return typeof source[key] === "string" ? source[key] : ""
}

const actions: Record<string, (actor: NonNullable<Awaited<ReturnType<typeof getActor>>>, body: Record<string, unknown>) => Promise<string>> = {
  year: async (actor, body) => {
    await createAcademicYear(actor, {
      name: text(body, "name"),
      startsOn: text(body, "startsOn"),
      endsOn: text(body, "endsOn"),
    })
    return "Academic year added."
  },
  class: async (actor, body) => {
    await createClassSection(actor, {
      academicYearId: text(body, "academicYearId"),
      gradeLabel: text(body, "gradeLabel"),
      division: text(body, "division"),
    })
    return "Class added."
  },
  subject: async (actor, body) => {
    await createSubject(actor, { name: text(body, "name"), code: text(body, "code") })
    return "Subject added."
  },
  offering: async (actor, body) => {
    await createClassSubject(actor, text(body, "classSectionId"), text(body, "subjectId"))
    return "Subject offered to that class."
  },
  teacher: async (actor, body) => {
    await assignTeacher(actor, text(body, "classSubjectId"), text(body, "teacherId"))
    return "Teacher assigned."
  },
  newTeacher: async (actor, body) => {
    await createPerson(actor, {
      name: text(body, "name"),
      email: text(body, "email"),
      role: "TEACHER",
      password: text(body, "password"),
    })
    return "Teacher added. Assign them to a class subject below."
  },
  enrolment: async (actor, body) => {
    await enrollStudent(actor, {
      classSectionId: text(body, "classSectionId"),
      studentId: text(body, "studentId"),
      rollNumber: text(body, "rollNumber"),
    })
    return "Student enrolled."
  },
  topic: async (actor, body) => {
    await createTopic(actor, {
      subjectId: text(body, "subjectId"),
      chapter: text(body, "chapter"),
      title: text(body, "title"),
      learningOutcome: text(body, "learningOutcome"),
    })
    return "Chapter added."
  },
  syllabus: async (actor, body) => {
    await importSyllabus(actor, {
      subjectId: text(body, "subjectId"),
      title: text(body, "title"),
      body: text(body, "body"),
    })
    return "Syllabus chapters added."
  },
}

export async function POST(request: Request) {
  const started = Date.now()
  const actor = await getActor()
  if (!actor) {
    await recordAccess({
      action: "academics",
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
  const kind = text(body, "kind")
  const run = actions[kind]
  const action = `academics.${kind || "unknown"}`
  if (!run) {
    await recordAccess({
      action,
      statusCode: 400,
      status: "VALIDATION",
      message: "That academic action is not available.",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return NextResponse.json({ error: "That academic action is not available." }, { status: 400 })
  }

  try {
    const notice = await run(actor, body)
    await recordAccess({
      action,
      statusCode: 201,
      status: "OK",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return NextResponse.json({ notice }, { status: 201 })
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
      {
        error: failure.message,
        fieldErrors: error instanceof AppError ? error.fields : undefined,
      },
      { status: failure.statusCode },
    )
  }
}
