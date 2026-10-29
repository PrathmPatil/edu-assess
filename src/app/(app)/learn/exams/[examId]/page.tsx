import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { startExamAction } from "@/app/actions"
import { CodingWorkspace } from "@/components/coding-workspace"
import { ExamPlayer } from "@/components/exam-player"
import { ActionForm, SubmitButton } from "@/components/forms"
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
  let workspace = null
  try {
    workspace = await loadProgrammingWorkspace(actor, examId)
  } catch (error) {
    if (!(error instanceof AppError && error.code === "NOT_FOUND")) throw error
  }
  if (workspace && (player.phase === "writing" || player.phase === "locked" || player.phase === "closed")) {
    return <CodingWorkspace data={workspace} exitHref="/learn" />
  }
  return (
    <div className="space-y-5">
      {player.examStatus === "PUBLISHED" ? (
        <Link href={`/learn/results/${player.examId}`} className="text-sm text-primary">
          View the released result
        </Link>
      ) : null}
      {player.phase === "ready" ? (
        <div className="max-w-lg space-y-4">
          <h1 className="font-heading text-3xl">{player.title}</h1>
          <p className="text-sm text-muted-foreground">
            {player.subjectName} · {player.classLabel} · {player.totalMarks} marks · {player.durationMinutes} minutes
          </p>
          {player.instructions ? <p className="text-sm leading-6">{player.instructions}</p> : null}
          <p className="text-sm leading-6">
            The clock starts when you begin, and it is kept on the server. Answers save as you go. You cannot change the script after you submit.
          </p>
          <ActionForm action={startExamAction}>
            <input type="hidden" name="examId" value={player.examId} />
            <SubmitButton pendingLabel="Starting…">Start exam</SubmitButton>
          </ActionForm>
        </div>
      ) : null}
      {player.phase === "closed" ? (
        <div className="max-w-lg">
          <h1 className="font-heading text-3xl">{player.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">This exam is not open.</p>
        </div>
      ) : null}
      {player.phase === "writing" || player.phase === "locked" ? (
        <ExamPlayer
          examId={player.examId}
          attemptId={player.attemptId ?? ""}
          title={player.title}
          expiresAt={player.expiresAt}
          serverNow={player.serverNow}
          locked={player.phase === "locked"}
          timedOut={"timedOut" in player ? player.timedOut : false}
          questions={player.questions}
          initialAnswers={player.answers}
        />
      ) : null}
    </div>
  )
}
