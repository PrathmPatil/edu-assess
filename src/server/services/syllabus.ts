import { z } from "zod"
import type { Actor } from "@/server/actor"
import { liveOrganization, requireOrg } from "@/server/actor"
import { writeAudit } from "@/server/audit"
import { getDb } from "@/server/db"
import { AppError, labeledFieldErrors, zodFieldErrors } from "@/server/errors"
import { assertPermission } from "@/server/permissions"

const importSchema = z.object({
  subjectId: z.uuid("Choose a subject."),
  title: z.string().trim().min(3, "Enter a title.").max(140),
  body: z.string().trim().min(20, "Paste the syllabus text.").max(20000),
})

type Chapter = { chapter: string; title: string; learningOutcome: string }

export function parseSyllabus(body: string): Chapter[] {
  const lines = body.split(/\r?\n/).map((line) => line.trim())
  const chapters: Chapter[] = []
  let current: Chapter | null = null
  const heading = /^(?:chapter\s+([0-9]+)\b[:.\-\s]*(.*)|\d+[.)]\s+(.+))$/i
  for (const line of lines) {
    if (!line) continue
    const match = line.match(heading)
    if (match) {
      if (current) chapters.push(current)
      const number = match[1] || String(chapters.length + 1)
      const title = (match[2] || match[3] || "Untitled").trim() || "Untitled"
      current = { chapter: `Chapter ${number}`, title: title.slice(0, 140), learningOutcome: "" }
      continue
    }
    if (!current) {
      current = { chapter: "Chapter 1", title: line.slice(0, 140), learningOutcome: "" }
      continue
    }
    current.learningOutcome = `${current.learningOutcome} ${line}`.trim().slice(0, 500)
  }
  if (current) chapters.push(current)
  return chapters.filter((chapter) => chapter.title.length > 0)
}

export async function importSyllabus(actor: Actor, input: z.input<typeof importSchema>) {
  assertPermission(actor.role, "subject.manage")
  const organization = await liveOrganization(actor)
  const parsed = importSchema.safeParse(input)
  if (!parsed.success) {
    const fields = zodFieldErrors(parsed.error)
    throw new AppError(
      "VALIDATION",
      labeledFieldErrors(fields, { subjectId: "Subject", title: "Title", body: "Text" }),
      fields,
    )
  }
  const subject = await getDb().subject.findFirst({
    where: { id: parsed.data.subjectId, organizationId: organization.id },
  })
  if (!subject) throw new AppError("NOT_FOUND", "Subject not found.")
  const chapters = parseSyllabus(parsed.data.body)
  if (chapters.length === 0) {
    throw new AppError("VALIDATION", "Text: No chapters were found in that text.", {
      body: "No chapters were found in that text.",
    })
  }
  const existing = await getDb().syllabusTopic.count({ where: { subjectId: subject.id } })
  await getDb().$transaction(async (tx) => {
    const document = await tx.syllabusDocument.create({
      data: {
        organizationId: organization.id,
        subjectId: subject.id,
        title: parsed.data.title,
        body: parsed.data.body,
        uploadedById: actor.userId,
      },
    })
    for (const [index, chapter] of chapters.entries()) {
      await tx.syllabusTopic.create({
        data: {
          organizationId: organization.id,
          subjectId: subject.id,
          chapter: chapter.chapter,
          title: chapter.title,
          learningOutcome: chapter.learningOutcome || chapter.title,
          sortOrder: existing + index + 1,
        },
      })
    }
    await writeAudit(tx, {
      organizationId: organization.id,
      actorId: actor.userId,
      action: "curriculum.import",
      targetType: "syllabus_document",
      targetId: document.id,
      metadata: { chapters: chapters.length, subjectId: subject.id },
    })
  })
  return { chapters: chapters.length }
}

export async function listSyllabusDocuments(actor: Actor) {
  const organizationId = requireOrg(actor)
  return getDb().syllabusDocument.findMany({
    where: { organizationId },
    include: { subject: true },
    orderBy: { createdAt: "desc" },
  })
}
