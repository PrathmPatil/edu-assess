import Link from "next/link"
import { Suspense } from "react"
import { RecordFilters } from "@/components/record-filters"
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
        <RecordFilters
          groupLabel="Subject"
          placeholder="Viva or subject"
          columns={["Viva", "Subject", "Status", "Score"]}
          items={sessions.map((session) => {
            const state = session.status.toLowerCase().replaceAll("_", " ")
            return {
              id: session.id,
              text: `${session.template.title} ${session.template.subject.name} ${state}`,
              group: session.template.subject.name,
              status: state,
              content: (
                <tr className="border-b border-border/70 last:border-0">
                  <td className="whitespace-nowrap px-3 py-3">
                    <Link href={`/learn/viva/${session.id}`} className="font-medium text-primary">
                      {session.template.title}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">{session.template.subject.name}</td>
                  <td className="whitespace-nowrap px-3 py-3 capitalize">{state}</td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {session.status === "APPROVED" ? `${session.score} / ${session.maximumMarks}` : "—"}
                  </td>
                </tr>
              ),
            }
          })}
        />
      )}
    </div>
  )
}
