import type { Actor } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import {
  EMPTY_SYSTEM,
  readClientSystem,
  type ClientSystem,
} from "@/server/client-system"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { logEvent } from "@/server/log"
import { assertPermission } from "@/server/permissions"
import { hashToken, SESSION_COOKIE } from "@/server/session"

export type AccessEntry = {
  action: string
  statusCode: number
  status: string
  message?: string
  durationMs?: number
  email?: string
}

export type AccessIdentity = {
  system: ClientSystem
  userId: string | null
  organizationId: string | null
  email: string
  sessionId: string | null
}

const SKIP = new Set([
  "runAction",
  "done",
  "actionNameFromStack",
  "recordAccess",
  "Object",
  "Module",
  "processTicksAndRejections",
])

export function actionNameFromStack(stack: string | undefined) {
  if (!stack) return "request"
  for (const line of stack.split("\n")) {
    const match = line.match(/at (?:async )?(?:[A-Za-z0-9_$.]+\.)?([A-Za-z0-9_]+)/)
    const name = match?.[1]
    if (!name || SKIP.has(name)) continue
    return name
  }
  return "request"
}

export function statusForError(error: unknown) {
  if (error instanceof AppError) {
    const statusCode =
      error.code === "UNAUTHENTICATED"
        ? 401
        : error.code === "FORBIDDEN"
          ? 403
          : error.code === "NOT_FOUND"
            ? 404
            : error.code === "CONFLICT"
              ? 409
              : 400
    return { statusCode, status: error.code, message: error.message }
  }
  return { statusCode: 500, status: "ERROR", message: "Something went wrong. Try again." }
}

export function isRedirectError(error: unknown) {
  if (!error || typeof error !== "object" || !("digest" in error)) return false
  return String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
}

function isIdentity(value: ClientSystem | AccessIdentity): value is AccessIdentity {
  return "sessionId" in value && "system" in value
}

export async function currentAccessIdentity(): Promise<AccessIdentity> {
  const current = await readClientSystem()
  try {
    const { cookies } = await import("next/headers")
    const token = (await cookies()).get(SESSION_COOKIE)?.value
    if (!token) {
      return { system: current, userId: null, organizationId: null, email: "", sessionId: null }
    }
    const session = await getDb().session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { email: true } } },
    })
    if (!session) {
      return { system: current, userId: null, organizationId: null, email: "", sessionId: null }
    }
    const system: ClientSystem = {
      ipAddress: session.ipAddress || current.ipAddress,
      userAgent: session.userAgent || current.userAgent,
      browser: session.browser || current.browser,
      os: session.os || current.os,
      device: session.device || current.device,
    }
    return {
      system,
      userId: session.userId,
      organizationId: session.organizationId,
      email: session.user.email,
      sessionId: session.id,
    }
  } catch {
    return { system: current, userId: null, organizationId: null, email: "", sessionId: null }
  }
}

export async function recordAccess(entry: AccessEntry, hint?: ClientSystem | AccessIdentity) {
  try {
    const preset = hint && isIdentity(hint) ? hint : null
    const systemOverride: ClientSystem | undefined = hint && !isIdentity(hint) ? hint : undefined
    const live = systemOverride
      ? {
          system: systemOverride,
          userId: null as string | null,
          organizationId: null as string | null,
          email: "",
          sessionId: null as string | null,
        }
      : preset?.sessionId
        ? preset
        : await currentAccessIdentity()
    const signedIn = live.sessionId || !preset?.sessionId ? live : preset
    let userId = signedIn.userId
    let organizationId = signedIn.organizationId
    let email = entry.email || signedIn.email
    if (!userId && email) {
      const user = await getDb().user.findUnique({
        where: { email: email.toLowerCase() },
        include: {
          roleAssignments: { where: { active: true }, orderBy: { createdAt: "asc" }, take: 1 },
        },
      })
      if (user) {
        userId = user.id
        organizationId = organizationId ?? user.roleAssignments[0]?.organizationId ?? null
        email = user.email
      }
    }
    const snapshot: ClientSystem =
      signedIn.system.ipAddress || signedIn.system.userAgent ? signedIn.system : (systemOverride ?? EMPTY_SYSTEM)
    await getDb().requestLog.create({
      data: {
        userId,
        organizationId,
        sessionId: signedIn.sessionId,
        email,
        action: entry.action,
        statusCode: entry.statusCode,
        status: entry.status,
        message: (entry.message ?? "").slice(0, 240),
        ipAddress: snapshot.ipAddress.slice(0, 80),
        userAgent: snapshot.userAgent.slice(0, 400),
        browser: snapshot.browser,
        os: snapshot.os,
        device: snapshot.device,
        durationMs: entry.durationMs ?? 0,
      },
    })
    logEvent("api", {
      action: entry.action,
      statusCode: entry.statusCode,
      status: entry.status,
      email: email || null,
      ipAddress: snapshot.ipAddress || null,
      browser: snapshot.browser,
      os: snapshot.os,
      device: snapshot.device,
      durationMs: entry.durationMs ?? 0,
    })
  } catch (error) {
    console.error("request log failed", error)
  }
}

export async function listRequestLogs(actor: Actor) {
  if (actor.role !== "SUPERADMIN" && actor.role !== "SCHOOL_ADMIN" && actor.role !== "PRINCIPAL") {
    throw new AppError("FORBIDDEN", "The technical activity log is for the school office.")
  }
  assertPermission(actor.role, "audit.view")
  const where =
    actor.role === "SUPERADMIN" ? {} : { organizationId: requireOrg(actor) }
  return getDb().requestLog.findMany({
    where,
    include: {
      user: { select: { name: true, email: true } },
      organization: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 150,
  })
}
