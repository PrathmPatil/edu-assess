import Link from "next/link"
import { Suspense } from "react"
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
        <ul className="space-y-2">
          {tasks.map((task) => {
            const submission = task.submissions[0]
            return (
              <li key={task.id} className="rounded-xl border border-border bg-card p-4">
                <Link href={`/learn/practicals/${task.id}`} className="font-medium">
                  {task.title}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {task.subject.name}
                  {submission ? ` · ${submission.passed ? "output matches" : "output differs"}` : " · not submitted"}
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
