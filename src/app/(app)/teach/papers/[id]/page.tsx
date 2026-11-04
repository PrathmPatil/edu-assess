import { notFound } from "next/navigation"
import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { PaperSheet } from "@/components/paper-sheet"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { getExamAuthoring, type AuthoringExam } from "@/server/services/exams"

export const metadata = { title: "Paper" }

export default function PaperPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the paper…</p>}>
      <Paper params={params} />
    </Suspense>
  )
}

async function Paper({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const actor = await requireActor(["TEACHER", "LAB_INSTRUCTOR"])
  let exam: AuthoringExam | null = null
  let blocked = false
  try {
    exam = await getExamAuthoring(actor, id)
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound()
    if (error instanceof AppError && error.code === "FORBIDDEN") blocked = true
    else throw error
  }
  if (blocked || !exam) {
    return (
      <div className="space-y-4">
        <BackLink href="/teach">Back to today</BackLink>
        <p className="max-w-lg text-sm text-muted-foreground">
          You can mark scripts for this class. The paper and its answer key stay with the subject teacher and the examination controller.
        </p>
      </div>
    )
  }
  return (
    <div className="space-y-4">
      <BackLink href="/teach">Back to today</BackLink>
      <PaperSheet exam={exam} author={actor.role === "TEACHER"} sheetHref={`/teach/papers/${exam.id}/print`} resultsHref={exam.status === "PUBLISHED" ? `/teach/papers/${exam.id}/results` : undefined} />
    </div>
  )
}
