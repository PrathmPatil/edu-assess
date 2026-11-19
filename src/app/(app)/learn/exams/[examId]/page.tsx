import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { CodingWorkspace } from "@/components/coding-workspace"
import { ExamPlayer } from "@/components/exam-player"
import { ExamStart } from "@/components/exam-start"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { getPlayer } from "@/server/services/attempts"
import { loadProgrammingWorkspace } from "@/server/services/programming-workspace"

export const metadata = { title: "Exam" }

export default function ExamPlayerPage({ params }: { params: Promise<{ examId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the exam…</p>}>
      <Player params={params} />
    </Suspense>
  )
}

async function Player({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params
  const actor = await requireActor(["STUDENT"])
  let player
  try {
    player = await getPlayer(actor, examId)
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound()
    throw error
  }
  if (player.phase === "submitted") {
    return (
      <div className="space-y-5">
        <BackLink href="/learn">Back to assessments</BackLink>
        <div className="max-w-lg space-y-2">
          <h1 className="font-heading text-3xl">{player.title}</h1>
          <p className="text-sm leading-6 text-muted-foreground">
            This paper is submitted. It cannot be opened again.
            {player.examStatus === "PUBLISHED"
              ? " The released result is ready."
              : " Results appear after the school publishes them."}
          </p>
          {player.examStatus === "PUBLISHED" ? (
            <Link href={`/learn/results/${player.examId}`} className="text-sm text-primary">
              View the released result
            </Link>
          ) : null}
        </div>
      </div>
    )
  }
  let workspace = null
  try {
    workspace = await loadProgrammingWorkspace(actor, examId)
  } catch (error) {
    if (!(error instanceof AppError && error.code === "NOT_FOUND")) throw error
  }
  if (workspace && player.phase === "writing") {
    return <CodingWorkspace data={workspace} exitHref="/learn" />
  }
  return (
    <div className="space-y-5">
      {player.phase !== "writing" ? <BackLink href="/learn">Back to assessments</BackLink> : null}
      {player.examStatus === "PUBLISHED" ? (
        <Link href={`/learn/results/${player.examId}`} className="text-sm text-primary">
          View the released result
        </Link>
      ) : null}
      {player.phase === "ready" ? (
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
      ) : null}
      {player.phase === "closed" ? (
        <div className="max-w-lg">
          <h1 className="font-heading text-3xl">{player.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">This exam is not open.</p>
        </div>
      ) : null}
      {player.phase === "writing" ? (
        <ExamPlayer
          examId={player.examId}
          attemptId={player.attemptId ?? ""}
          title={player.title}
          expiresAt={player.expiresAt}
          serverNow={player.serverNow}
          locked={false}
          questions={player.questions}
          initialAnswers={player.answers}
          sitting={player.sitting}
        />
      ) : null}
    </div>
  )
}
