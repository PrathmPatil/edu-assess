import { z } from "zod"
import type { Actor } from "@/server/actor"
import { liveOrganization, requireOrg } from "@/server/actor"
import { writeAudit } from "@/server/audit"
import { getDb } from "@/server/db"
import { AppError, zodMessage } from "@/server/errors"
import { assertPermission } from "@/server/permissions"
import { suggestVivaMarks } from "@/server/ai/provider"
import { requireModule } from "@/server/flags"
import { tokenize } from "@/server/score"

const createSchema = z.object({
  classSectionId: z.uuid(),
  subjectId: z.uuid(),
  title: z.string().trim().min(3).max(140),
  prompts: z.string().trim().min(3),
})

type PromptDraft = { prompt: string; maximumMarks: number; expectedPoints: string }

export function parsePrompts(value: string): PromptDraft[] {
  const rows: PromptDraft[] = []
  for (const line of value.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const [prompt, marksRaw, expected] = trimmed.split("|").map((part) => part.trim())
    const maximumMarks = Number(marksRaw)
    if (!prompt || prompt.length < 8 || !Number.isInteger(maximumMarks) || maximumMarks < 1 || maximumMarks > 10) {
      throw new AppError(
        "VALIDATION",
        "Each line needs a prompt, whole marks from 1 to 10, and the points you expect. Separate them with |.",
      )
    }
    rows.push({ prompt, maximumMarks, expectedPoints: expected ?? "" })
  }
  if (rows.length === 0) {
    throw new AppError("VALIDATION", "Add at least one prompt.")
  }
  return rows
}

async function assertTeacher(actor: Actor, classSectionId: string, subjectId: string) {
  const organizationId = requireOrg(actor)
  const offering = await getDb().classSubject.findFirst({
    where: { organizationId, classSectionId, subjectId },
  })
  if (!offering) throw new AppError("NOT_FOUND", "Class subject not found.")
  const assigned = await getDb().teacherAssignment.findFirst({
    where: { organizationId, userId: actor.userId, classSubjectId: offering.id },
  })
  if (!assigned) throw new AppError("FORBIDDEN", "You are not assigned to this class and subject.")
}

export function responseIsUncertain(response: string, expectedPoints: string) {
  if (response.trim().length < 12) return true
  const expected = tokenize(expectedPoints)
  if (expected.size === 0) return false
  let hits = 0
  const given = tokenize(response)
  for (const token of expected) if (given.has(token)) hits += 1
  return hits / expected.size < 0.34
}

export async function createViva(actor: Actor, input: z.input<typeof createSchema>) {
  assertPermission(actor.role, "viva.manage")
  await requireModule(actor, "vivaEnabled")
  const organization = await liveOrganization(actor)
  const parsed = createSchema.safeParse(input)
  if (!parsed.success) throw new AppError("VALIDATION", zodMessage(parsed.error))
  await assertTeacher(actor, parsed.data.classSectionId, parsed.data.subjectId)
  const prompts = parsePrompts(parsed.data.prompts)
  const classSection = await getDb().classSection.findFirst({
    where: { id: parsed.data.classSectionId, organizationId: organization.id },
  })
  if (!classSection) throw new AppError("NOT_FOUND", "Class not found.")
  const enrollments = await getDb().enrollment.findMany({
    where: { organizationId: organization.id, classSectionId: classSection.id },
  })
  if (enrollments.length === 0) {
    throw new AppError("VALIDATION", "Enrol at least one student before scheduling a viva.")
  }
  const maximumMarks = prompts.reduce((sum, prompt) => sum + prompt.maximumMarks, 0)
  return getDb().$transaction(async (tx) => {
    const template = await tx.vivaTemplate.create({
      data: {
        organizationId: organization.id,
        subjectId: parsed.data.subjectId,
        classSectionId: classSection.id,
        title: parsed.data.title,
        createdById: actor.userId,
        prompts: {
          create: prompts.map((prompt, index) => ({
            sortOrder: index,
            prompt: prompt.prompt,
            maximumMarks: prompt.maximumMarks,
            expectedPoints: prompt.expectedPoints,
          })),
        },
      },
    })
    await tx.vivaSession.createMany({
      data: enrollments.map((enrollment) => ({
        organizationId: organization.id,
        templateId: template.id,
        studentId: enrollment.studentId,
        maximumMarks,
      })),
    })
    await writeAudit(tx, {
      organizationId: organization.id,
      actorId: actor.userId,
      action: "viva.schedule",
      targetType: "viva_template",
      targetId: template.id,
      metadata: { students: enrollments.length },
    })
    return { templateId: template.id }
  })
}

export async function listTeacherVivas(actor: Actor) {
  assertPermission(actor.role, "viva.manage")
  await requireModule(actor, "vivaEnabled")
  const organizationId = requireOrg(actor)
  return getDb().vivaTemplate.findMany({
    where: { organizationId, createdById: actor.userId },
    include: {
      subject: true,
      classSection: true,
      sessions: true,
    },
    orderBy: { createdAt: "desc" },
  })
}

export async function listStudentVivas(actor: Actor) {
  assertPermission(actor.role, "viva.conduct")
  await requireModule(actor, "vivaEnabled")
  const organizationId = requireOrg(actor)
  return getDb().vivaSession.findMany({
    where: { organizationId, studentId: actor.userId },
    include: { template: { include: { subject: true } } },
    orderBy: { createdAt: "desc" },
  })
}

async function ownSession(actor: Actor, sessionId: string) {
  const session = await getDb().vivaSession.findFirst({
    where: { id: sessionId, organizationId: requireOrg(actor), studentId: actor.userId },
    include: {
      template: { include: { prompts: { orderBy: { sortOrder: "asc" } }, subject: true } },
      turns: true,
    },
  })
  if (!session) throw new AppError("NOT_FOUND", "Viva not found.")
  return session
}

export async function getStudentViva(actor: Actor, sessionId: string) {
  assertPermission(actor.role, "viva.conduct")
  await requireModule(actor, "vivaEnabled")
  const session = await ownSession(actor, sessionId)
  return {
    id: session.id,
    title: session.template.title,
    subjectName: session.template.subject.name,
    status: session.status,
    score: session.status === "APPROVED" ? session.score : null,
    maximumMarks: session.maximumMarks,
    reviewerNote: session.status === "APPROVED" ? session.reviewerNote : "",
    prompts: session.template.prompts.map((prompt) => ({
      id: prompt.id,
      prompt: prompt.prompt,
      maximumMarks: prompt.maximumMarks,
      response:
        session.turns.find((turn) => turn.promptId === prompt.id)?.responseText ?? "",
    })),
  }
}

export async function saveVivaAnswer(
  actor: Actor,
  sessionId: string,
  promptId: string,
  responseText: string,
) {
  assertPermission(actor.role, "viva.conduct")
  await requireModule(actor, "vivaEnabled")
  if (responseText.length > 4000) throw new AppError("VALIDATION", "That answer is too long.")
  const session = await ownSession(actor, sessionId)
  if (session.status === "SUBMITTED" || session.status === "APPROVED") {
    throw new AppError("VALIDATION", "This viva has already been submitted.")
  }
  const prompt = session.template.prompts.find((row) => row.id === promptId)
  if (!prompt) throw new AppError("NOT_FOUND", "Prompt not found.")
  await getDb().$transaction(async (tx) => {
    await tx.vivaTurn.upsert({
      where: { sessionId_promptId: { sessionId: session.id, promptId } },
      create: { sessionId: session.id, promptId, responseText },
      update: { responseText },
    })
    await tx.vivaSession.update({
      where: { id: session.id },
      data: {
        status: "IN_PROGRESS",
        startedAt: session.startedAt ?? new Date(),
      },
    })
  })
}

export async function submitViva(actor: Actor, sessionId: string) {
  assertPermission(actor.role, "viva.conduct")
  await requireModule(actor, "vivaEnabled")
  const session = await ownSession(actor, sessionId)
  if (session.status === "SUBMITTED" || session.status === "APPROVED") return
  const uncertain = session.template.prompts.some((prompt) => {
    const response = session.turns.find((turn) => turn.promptId === prompt.id)?.responseText ?? ""
    return responseIsUncertain(response, prompt.expectedPoints)
  })
  await getDb().$transaction(async (tx) => {
    for (const prompt of session.template.prompts) {
      const response = session.turns.find((turn) => turn.promptId === prompt.id)?.responseText ?? ""
      await tx.vivaTurn.upsert({
        where: { sessionId_promptId: { sessionId: session.id, promptId: prompt.id } },
        create: {
          sessionId: session.id,
          promptId: prompt.id,
          responseText: response,
          uncertain: responseIsUncertain(response, prompt.expectedPoints),
        },
        update: { uncertain: responseIsUncertain(response, prompt.expectedPoints) },
      })
    }
    await tx.vivaSession.update({
      where: { id: session.id },
      data: { status: "SUBMITTED", submittedAt: new Date(), uncertain },
    })
  })
}

export async function getVivaReview(actor: Actor, sessionId: string) {
  assertPermission(actor.role, "viva.review")
  await requireModule(actor, "vivaEnabled")
  const session = await getDb().vivaSession.findFirst({
    where: { id: sessionId, organizationId: requireOrg(actor) },
    include: {
      student: true,
      turns: true,
      template: {
        include: { prompts: { orderBy: { sortOrder: "asc" } }, subject: true, classSection: true },
      },
    },
  })
  if (!session) throw new AppError("NOT_FOUND", "Viva not found.")
  await assertTeacher(actor, session.template.classSectionId, session.template.subjectId)
  await writeAudit(getDb(), {
    organizationId: session.organizationId,
    actorId: actor.userId,
    action: "viva.transcript.view",
    targetType: "viva_session",
    targetId: session.id,
  })
  return session
}

export async function approveViva(actor: Actor, sessionId: string, score: number, note: string) {
  assertPermission(actor.role, "viva.review")
  await requireModule(actor, "vivaEnabled")
  const session = await getVivaReview(actor, sessionId)
  if (session.status !== "SUBMITTED" && session.status !== "APPROVED") {
    throw new AppError("VALIDATION", "The student has not submitted this viva.")
  }
  if (!Number.isFinite(score) || score < 0 || score > session.maximumMarks || Math.round(score * 2) !== score * 2) {
    throw new AppError("VALIDATION", `Use whole or half marks from 0 to ${session.maximumMarks}.`)
  }
  if (session.uncertain && note.trim().length < 8) {
    throw new AppError("VALIDATION", "This transcript is uncertain. Write why you gave this score.")
  }
  await getDb().$transaction(async (tx) => {
    await tx.vivaSession.update({
      where: { id: session.id },
      data: { status: "APPROVED", score, reviewerNote: note.trim() },
    })
    await writeAudit(tx, {
      organizationId: session.organizationId,
      actorId: actor.userId,
      action: "viva.score.approve",
      targetType: "viva_session",
      targetId: session.id,
      reason: note.trim(),
      metadata: { score, uncertain: session.uncertain },
    })
  })
}
