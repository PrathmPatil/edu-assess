import { appendFile, mkdir, stat } from "node:fs/promises"
import path from "node:path"
import type { Actor } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { assertPermission } from "@/server/permissions"

const MAX_BYTES = 48 * 1024 * 1024
const MAX_CHUNK = 1_500_000
const writes = new Map<string, Promise<void>>()

function recordingFile(attemptId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(attemptId)) {
    throw new AppError("VALIDATION", "Recording not found.")
  }
  return path.join(process.cwd(), "data", "recordings", `${attemptId}.webm`)
}

function afterPrevious<T>(attemptId: string, work: () => Promise<T>) {
  const previous = writes.get(attemptId) ?? Promise.resolve()
  const next = previous.then(work, work)
  writes.set(
    attemptId,
    next.then(
      () => undefined,
      () => undefined,
    ),
  )
  return next
}

export async function appendExamRecording(actor: Actor, examId: string, chunk: Buffer) {
  assertPermission(actor.role, "attempt.answer")
  if (actor.role !== "STUDENT") {
    throw new AppError("FORBIDDEN", "Only the student sitting the paper can send a recording.")
  }
  if (chunk.length === 0) return { stored: false }
  if (chunk.length > MAX_CHUNK) {
    throw new AppError("VALIDATION", "That recording piece is too large.")
  }
  const organizationId = requireOrg(actor)
  const attempt = await getDb().examAttempt.findFirst({
    where: { examId, organizationId, studentId: actor.userId },
    include: { exam: true },
  })
  if (!attempt) throw new AppError("NOT_FOUND", "Exam not found.")
  if (attempt.status !== "IN_PROGRESS") {
    throw new AppError("VALIDATION", "Start the exam before recording.")
  }
  if (attempt.expiresAt && attempt.expiresAt < new Date()) {
    throw new AppError("VALIDATION", "Time is up.")
  }
  if (!attempt.exam.requireCamera) {
    throw new AppError("VALIDATION", "This paper does not record the camera.")
  }

  return afterPrevious(attempt.id, async () => {
    const file = recordingFile(attempt.id)
    await mkdir(path.dirname(file), { recursive: true })
    let current = 0
    try {
      current = (await stat(file)).size
    } catch {
      current = 0
    }
    if (current >= MAX_BYTES) return { stored: false }
    const piece = current + chunk.length > MAX_BYTES ? chunk.subarray(0, MAX_BYTES - current) : chunk
    if (piece.length === 0) return { stored: false }
    await appendFile(file, piece)
    const bytes = current + piece.length
    await getDb().examRecording.upsert({
      where: { attemptId: attempt.id },
      create: {
        organizationId,
        examId: attempt.examId,
        attemptId: attempt.id,
        bytes,
      },
      update: { bytes },
    })
    return { stored: true, bytes }
  })
}

export async function openExamRecording(actor: Actor, attemptId: string) {
  assertPermission(actor.role, "attempt.monitor")
  const organizationId = requireOrg(actor)
  const row = await getDb().examRecording.findFirst({
    where: { attemptId, organizationId },
  })
  if (!row || row.bytes === 0) throw new AppError("NOT_FOUND", "Recording not found.")
  const file = recordingFile(attemptId)
  try {
    await stat(file)
  } catch {
    throw new AppError("NOT_FOUND", "Recording not found.")
  }
  return { file, bytes: row.bytes }
}
