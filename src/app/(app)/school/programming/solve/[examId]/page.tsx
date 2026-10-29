import { notFound } from "next/navigation"
import { Suspense } from "react"
import { CodingWorkspace } from "@/components/coding-workspace"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { loadProgrammingWorkspace } from "@/server/services/programming-workspace"

export const metadata = { title: "Programming test" }

export default function SchoolSolvePage({ params }: { params: Promise<{ examId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the coding test…</p>}>
      <SchoolSolve params={params} />
    </Suspense>
  )
}

async function SchoolSolve({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  try {
    const data = await loadProgrammingWorkspace(actor, examId)
    return <CodingWorkspace data={data} exitHref="/school/programming" />
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) notFound()
    throw error
  }
}
