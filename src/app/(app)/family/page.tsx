import Link from "next/link"
import { Suspense } from "react"
import { RecordFilters } from "@/components/record-filters"
import { formatWhen } from "@/lib/format"
import { requireActor } from "@/server/auth"
import { listFamilyResults } from "@/server/services/family"

export const metadata = { title: "Family results" }

export default function FamilyPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading published results…</p>}>
      <Family />
    </Suspense>
  )
}

async function Family() {
  const actor = await requireActor(["PARENT"])
  let board: Awaited<ReturnType<typeof listFamilyResults>> | null = null
  let blocked = false
  try {
    board = await listFamilyResults(actor)
  } catch (error) {
    const { AppError } = await import("@/server/errors")
    if (error instanceof AppError && error.code === "FORBIDDEN") blocked = true
    else throw error
  }
  if (blocked || !board) {
    return (
      <div className="max-w-lg">
        <h1 className="font-heading text-3xl">Results</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          The school has not turned on the parent portal. Published marks stay hidden until it does.
        </p>
      </div>
    )
  }
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-3xl">Results</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          You see published marks for {board.children.map((child) => child.name).join(", ") || "no linked child"}. Unreleased papers are not listed.
        </p>
      </div>
      {board.results.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          Nothing has been published yet.
        </p>
      ) : (
        <RecordFilters
          groupLabel="Child"
          statusLabel="Subject"
          placeholder="Paper, subject, or child"
          items={board.results.map((result) => {
            const detail = `${result.studentName} · ${result.subjectName} · ${result.classLabel}`
            const when = formatWhen(result.publishedAt)
            return {
              id: `${result.examId}-${result.studentId}`,
              text: `${result.title} ${detail} ${when}`,
              group: result.studentName,
              status: result.subjectName,
              content: (
                <li className="rounded-xl border border-border bg-card p-4">
                  <Link href={`/family/results/${result.examId}?student=${result.studentId}`} className="block">
                    <p className="font-heading text-xl">{result.title}</p>
                    <p className="text-sm text-muted-foreground">{detail}</p>
                    <p className="mt-2 text-sm">
                      {result.total} / {result.maximum} · {when}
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
