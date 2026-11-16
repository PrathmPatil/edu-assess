import { mkdir, readFile, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import type { Actor } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { assertPermission } from "@/server/permissions"

const MAX_FRAME = 250_000
const KINDS = ["screen", "camera"] as const
export type PreviewKind = (typeof KINDS)[number]

function isPreviewKind(value: string): value is PreviewKind {
  return (KINDS as readonly string[]).includes(value)
}

function previewFile(attemptId: string, kind: PreviewKind) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(attemptId)) {
    throw new AppError("VALIDATION", "Preview not found.")
  }
  return path.join(process.cwd(), "data", "previews", `${attemptId}-${kind}.jpg`)
}

function jpeg(bytes: Buffer) {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
}

export async function saveExamPreview(actor: Actor, examId: string, kind: string, frame: Buffer) {
  assertPermission(actor.role, "attempt.answer")
  if (actor.role !== "STUDENT") {
    throw new AppError("FORBIDDEN", "Only the student sitting the paper can send a preview.")
  }
  if (!isPreviewKind(kind)) throw new AppError("VALIDATION", "That preview is not recognised.")
  if (!jpeg(frame) || frame.length > MAX_FRAME) {
    throw new AppError("VALIDATION", "That preview could not be saved.")
  }
  const organizationId = requireOrg(actor)
  const attempt = await getDb().examAttempt.findFirst({
    where: { examId, organizationId, studentId: actor.userId },
    include: { exam: true },
  })
  if (!attempt) throw new AppError("NOT_FOUND", "Exam not found.")
  if (attempt.status !== "IN_PROGRESS") {
    throw new AppError("VALIDATION", "Start the exam before sending a preview.")
  }
  if (attempt.expiresAt && attempt.expiresAt < new Date()) {
    throw new AppError("VALIDATION", "Time is up.")
  }
  if (kind === "screen" && !attempt.exam.requireScreenShare) {
    throw new AppError("VALIDATION", "This paper does not share the screen.")
  }
  if (kind === "camera" && !attempt.exam.requireCamera) {
    throw new AppError("VALIDATION", "This paper does not use the camera.")
  }
  const file = previewFile(attempt.id, kind)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, frame)
  await getDb().examPreview.upsert({
    where: { attemptId_kind: { attemptId: attempt.id, kind } },
    create: {
      organizationId,
      examId: attempt.examId,
      attemptId: attempt.id,
      kind,
      bytes: frame.length,
    },
    update: { bytes: frame.length },
  })
  return { stored: true }
}

export async function openExamPreview(actor: Actor, attemptId: string, kind: string) {
  assertPermission(actor.role, "attempt.monitor")
  if (!isPreviewKind(kind)) throw new AppError("NOT_FOUND", "Preview not found.")
  const organizationId = requireOrg(actor)
  const row = await getDb().examPreview.findFirst({
    where: { attemptId, kind, organizationId },
  })
  if (!row || row.bytes === 0) throw new AppError("NOT_FOUND", "Preview not found.")
  const file = previewFile(attemptId, kind)
  try {
    await stat(file)
  } catch {
    throw new AppError("NOT_FOUND", "Preview not found.")
  }
  return { file, bytes: row.bytes, updatedAt: row.updatedAt }
}

export async function readPreviewFile(file: string) {
  return readFile(file)
}
