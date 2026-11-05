import Link from "next/link"
import { RecordFilters } from "@/components/record-filters"
import { formatWhen } from "@/lib/format"
import { requireActor } from "@/server/auth"
import { listGradingQueue } from "@/server/services/grading"

export async function GradingQueue({ basePath }: { basePath: string }) {
  const actor = await requireActor()
  const rows = await listGradingQueue(actor)
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-3xl">Marking</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Objective items that match the answer key are already confirmed. Essays and partial short answers wait here. A suggestion is not the official mark.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          Nothing is waiting. When a student submits a written answer, it appears here for a person to confirm.
        </p>
      ) : (
        <RecordFilters
          groupLabel="Subject"
          placeholder="Student, paper, or class"
          items={rows.map((row) => {
            const when = row.submittedAt ? formatWhen(row.submittedAt) : ""
            const detail = `${row.examTitle} · ${row.subjectName} · ${row.classLabel}`
            return {
              id: row.attemptId,
              text: `${row.studentName} ${detail} ${when}`,
              group: row.subjectName,
              content: (
                <li>
                  <Link href={`${basePath}/${row.attemptId}`} className="block rounded-xl border border-border bg-card p-4 hover:bg-accent">
                    <p className="font-heading text-xl">{row.studentName}</p>
                    <p className="text-sm text-muted-foreground">{detail}</p>
                    <p className="mt-2 text-sm">
                      {row.pending} {row.pending === 1 ? "suggestion" : "suggestions"} to confirm
                      {when ? ` · submitted ${when}, Asia/Kolkata` : ""}
                    </p>
                  </Link>
                </li>
              ),
            }
          })}
        />
      )}
    </div>
  )
}
