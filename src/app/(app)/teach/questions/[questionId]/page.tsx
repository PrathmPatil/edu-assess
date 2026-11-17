import { notFound } from "next/navigation"
import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { BankEditForm } from "@/components/bank-edit-form"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { roleHas } from "@/server/permissions"
import { topicsForSubjects } from "@/server/services/academic"
import { getBankQuestion } from "@/server/services/questions"

export const metadata = { title: "Edit question" }

export default function EditQuestionPage({ params }: { params: Promise<{ questionId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the question…</p>}>
      <EditQuestion params={params} />
    </Suspense>
  )
}

async function EditQuestion({ params }: { params: Promise<{ questionId: string }> }) {
  const { questionId } = await params
  const actor = await requireActor(["TEACHER"])
  if (!roleHas(actor.role, "question.edit")) {
    return <p className="text-sm text-muted-foreground">The subject teacher edits questions.</p>
  }
  let question: Awaited<ReturnType<typeof getBankQuestion>> | null = null
  try {
    question = await getBankQuestion(actor, questionId)
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound()
    throw error
  }
  const topics = await topicsForSubjects(actor, [question.subjectId])
  const version = question.version
  return (
    <div className="space-y-5">
      <div>
        <BackLink href="/teach/questions">Back to the bank</BackLink>
        <h1 className="mt-2 font-heading text-3xl">Edit question</h1>
      </div>
      <BankEditForm
        questionId={question.questionId}
        subjectId={question.subjectId}
        subjectName={question.subjectName}
        topicId={question.topicId}
        topics={topics
          .filter((topic) => topic.subjectId === question.subjectId)
          .map((topic) => ({ id: topic.id, chapter: topic.chapter, title: topic.title }))}
        type={version.type}
        difficulty={version.difficulty}
        stem={version.stem}
        marks={version.marks}
        answerKey={version.answerKey}
        explanation={version.explanation}
        options={version.options.map((option) => ({ text: option.text, isCorrect: option.isCorrect }))}
        program={question.program}
      />
    </div>
  )
}
