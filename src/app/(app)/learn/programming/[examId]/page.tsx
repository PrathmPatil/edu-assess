import { notFound } from "next/navigation"
import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { CodingWorkspace } from "@/components/coding-workspace"
import { ExamStart } from "@/components/exam-start"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { getPlayer } from "@/server/services/attempts"
import { loadProgrammingWorkspace } from "@/server/services/programming-workspace"

export const metadata = { title: "Programming test" }

export default function LearnSolvePage({ params }: { params: Promise<{ examId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the coding test…</p>}>
      <LearnSolve params={params} />
    </Suspense>
  )
}

async function LearnSolve({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params
  const actor = await requireActor(["STUDENT"])
  let player
  try {
    player = await getPlayer(actor, examId)
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound()
    throw error
  }
  if (player.phase === "ready") {
    return (
      <div className="space-y-5">
        <BackLink href="/learn/programming">Back to programming</BackLink>
        <ExamStart
          examId={player.examId}
          title={player.title}
          subjectName={player.subjectName}
          classLabel={player.classLabel}
          totalMarks={player.totalMarks}
          durationMinutes={player.durationMinutes}
          instructions={player.instructions}
          rules={player.sitting}
        />
      </div>
    )
  }
  let workspace = null
  try {
    workspace = await loadProgrammingWorkspace(actor, examId)
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound()
    throw error
  }
  return <CodingWorkspace data={workspace} exitHref="/learn/programming" />
}
