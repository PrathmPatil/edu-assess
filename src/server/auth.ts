import "server-only"
import { cache } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import type { Role } from "@prisma/client"
import type { Actor } from "@/server/actor"
import {
  actorFromToken,
  authenticate,
  createSession,
  destroySession,
  SESSION_COOKIE,
  switchSessionRole,
} from "@/server/session"
import { homeForRole } from "@/lib/labels"
import { readClientSystem } from "@/server/client-system"

export { SESSION_COOKIE }

async function readToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null
}

export const getActor = cache(async (): Promise<Actor | null> => {
  const token = await readToken()
  if (!token) return null
  return actorFromToken(token)
})

export async function requireActor(roles?: Role[]) {
  const actor = await getActor()
  if (!actor) redirect("/login")
  if (roles && !roles.includes(actor.role)) redirect(homeForRole(actor.role))
  return actor
}

export async function login(email: string, password: string) {
  const actor = await authenticate(email, password)
  const system = await readClientSystem()
  const token = await createSession(actor, system)
  const jar = await cookies()
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  })
  return actor
}

export async function logout() {
  const token = await readToken()
  if (token) await destroySession(token)
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
}

export async function switchRole(assignmentId: string) {
  const token = await readToken()
  if (!token) redirect("/login")
  return switchSessionRole(token, assignmentId)
}
