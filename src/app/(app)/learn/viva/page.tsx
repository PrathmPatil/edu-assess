import Link from "next/link"
import { Suspense } from "react"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { listStudentVivas } from "@/server/services/viva"

export const metadata = { title: "Viva" }

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading vivas…</p>}>
      <List />
    </Suspense>
  )
}

async function List() {
  const actor = await requireActor(["STUDENT"])
  let blocked = false
  let sessions: Awaited<ReturnType<typeof listStudentVivas>> = []
  try {
    sessions = await listStudentVivas(actor)
  } catch (error) {
    if (error instanceof AppError && error.code === "FORBIDDEN") blocked = true
    else throw error
  }
  if (blocked) {
    return <p className="text-sm text-muted-foreground">Viva is not turned on for your school.</p>
  }
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-3xl">Viva</h1>
      {sessions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No viva is assigned to you.</p>
      ) : (
        <ul className="space-y-2">
          {sessions.map((session) => (
            <li key={session.id} className="rounded-xl border border-border bg-card p-4">
              <Link href={`/learn/viva/${session.id}`} className="font-medium">
                {session.template.title}
              </Link>
              <p className="text-sm text-muted-foreground">
                {session.template.subject.name} · {session.status.toLowerCase().replaceAll("_", " ")}
                {session.status === "APPROVED" ? ` · ${session.score} / ${session.maximumMarks}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
