import Link from "next/link"
import { Suspense } from "react"
import { requireActor } from "@/server/auth"
import { listLiveSittings } from "@/server/services/invigilation"
import { formatWhen } from "@/lib/format"
import { ATTEMPT_STATUS_LABEL } from "@/lib/labels"

export const metadata = { title: "Sitting" }

export default function InvigilatePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the sitting…</p>}>
      <Sitting />
    </Suspense>
  )
}

async function Sitting() {
  const actor = await requireActor(["INVIGILATOR", "EXAM_CONTROLLER"])
  const exams = await listLiveSittings(actor)
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-3xl">Sitting</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Who has started, and who has submitted. Question papers and answer keys are not on this desk.
        </p>
      </div>
      {exams.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          No exam is live.
        </p>
      ) : (
        exams.map((exam) => (
          <section key={exam.id} className="rounded-xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">{exam.title}</h2>
            <p className="text-sm text-muted-foreground">
              {exam.subjectName} · {exam.classLabel}
              {exam.scheduledCloseAt ? ` · closes ${formatWhen(exam.scheduledCloseAt)}` : ""}
            </p>
            <ul className="mt-3 space-y-1 text-sm">
              {exam.students.map((student) => (
                <li key={student.name}>
                  {student.name} · {ATTEMPT_STATUS_LABEL[student.status] ?? student.status}
                </li>
              ))}
            </ul>
            {actor.role === "EXAM_CONTROLLER" ? (
              <Link href={`/control/exams/${exam.id}`} className="mt-3 inline-block text-sm text-primary">
                Open the paper
              </Link>
            ) : null}
          </section>
        ))
      )}
    </div>
  )
}
