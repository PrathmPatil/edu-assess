import Link from "next/link"
import { Suspense } from "react"
import { RecordFilters } from "@/components/record-filters"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { listStudentPracticals } from "@/server/services/practicals"

export const metadata = { title: "Practicals" }

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading practicals…</p>}>
      <List />
    </Suspense>
  )
}

async function List() {
  const actor = await requireActor(["STUDENT"])
  let blocked = false
  let tasks: Awaited<ReturnType<typeof listStudentPracticals>> = []
  try {
    tasks = await listStudentPracticals(actor)
  } catch (error) {
    if (error instanceof AppError && error.code === "FORBIDDEN") blocked = true
    else throw error
  }
  if (blocked) return <p className="text-sm text-muted-foreground">Practicals are not turned on for your school.</p>
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-3xl">Practicals</h1>
      {tasks.length === 0 ? (
        <p className="text-sm text-muted-foreground">No practical is assigned to your class.</p>
      ) : (
        <RecordFilters
          groupLabel="Subject"
          placeholder="Practical or subject"
          columns={["Practical", "Subject", "Status"]}
          items={tasks.map((task) => {
            const submission = task.submissions[0]
            const state = submission ? (submission.passed ? "Output matches" : "Output differs") : "Not submitted"
            return {
              id: task.id,
              text: `${task.title} ${task.subject.name} ${state}`,
              group: task.subject.name,
              status: state,
              content: (
                <tr className="border-b border-border/70 last:border-0">
                  <td className="whitespace-nowrap px-3 py-3">
                    <Link href={`/learn/practicals/${task.id}`} className="font-medium text-primary">
                      {task.title}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">{task.subject.name}</td>
                  <td className="whitespace-nowrap px-3 py-3">{state}</td>
                </tr>
              ),
            }
          })}
        />
      )}
    </div>
  )
}
