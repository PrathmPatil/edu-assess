import { notFound } from "next/navigation"
import { Suspense } from "react"
import { CodingWorkspace } from "@/components/coding-workspace"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { loadProgrammingWorkspace } from "@/server/services/programming-workspace"

export const metadata = { title: "Programming test" }

export default function ControlSolvePage({ params }: { params: Promise<{ examId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the coding test…</p>}>
      <ControlSolve params={params} />
    </Suspense>
  )
}

async function ControlSolve({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params
  const actor = await requireActor(["EXAM_CONTROLLER"])
  try {
    const data = await loadProgrammingWorkspace(actor, examId)
    return <CodingWorkspace data={data} exitHref="/control/programming" />
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) notFound()
    throw error
  }
}
