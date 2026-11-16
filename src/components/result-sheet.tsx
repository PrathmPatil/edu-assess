import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { notFound } from "next/navigation"
import { PrintButton } from "@/components/print-button"
import { ResultRelease } from "@/components/result-release"
import { formatWhen } from "@/lib/format"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { classResultSheet } from "@/server/services/exams"

export const metadata = { title: "Class results" }

export function ResultSheet({
  params,
  roles,
  backBase,
}: {
  params: Promise<{ id: string }>
  roles: ("TEACHER" | "LAB_INSTRUCTOR" | "EXAM_CONTROLLER" | "SCHOOL_ADMIN" | "PRINCIPAL")[]
  backBase: string
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the class sheet…</p>}>
      <Sheet params={params} roles={roles} backBase={backBase} />
    </Suspense>
  )
}

async function Sheet({
  params,
  roles,
  backBase,
}: {
  params: Promise<{ id: string }>
  roles: ("TEACHER" | "LAB_INSTRUCTOR" | "EXAM_CONTROLLER" | "SCHOOL_ADMIN" | "PRINCIPAL")[]
  backBase: string
}) {
  const { id } = await params
  const actor = await requireActor(roles)
  let sheet: Awaited<ReturnType<typeof classResultSheet>>
  try {
    sheet = await classResultSheet(actor, id)
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound()
    if (error instanceof AppError && error.code === "FORBIDDEN") {
      return <p className="text-sm text-muted-foreground">{error.message}</p>
    }
    throw error
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <BackLink href={`${backBase}/${id}`}>Back to the paper</BackLink>
        <PrintButton />
      </div>
      <ResultRelease actor={actor} examId={id} />
      <header>
        <h1 className="font-heading text-3xl">{sheet.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {sheet.subjectName} · {sheet.classLabel} · {sheet.totalMarks} marks · published {formatWhen(sheet.publishedAt)}
        </p>
      </header>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-card text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Roll</th>
              <th className="px-3 py-2 font-medium">Student</th>
              <th className="px-3 py-2 font-medium">Marks</th>
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((row) => (
              <tr key={`${row.rollNumber}-${row.studentName}`} className="border-t border-border">
                <td className="px-3 py-2">{row.rollNumber || "—"}</td>
                <td className="px-3 py-2">{row.studentName}</td>
                <td className="px-3 py-2">
                  {row.total === null ? "Absent" : `${row.total} / ${row.maximum}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
