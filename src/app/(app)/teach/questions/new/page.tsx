import Link from "next/link"
import { Suspense } from "react"
import { QuestionForm } from "@/components/question-form"
import { requireActor } from "@/server/auth"
import { roleHas } from "@/server/permissions"
import { teacherOfferings, topicsForSubjects } from "@/server/services/academic"

export const metadata = { title: "New question" }

export default function NewQuestionPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <NewQuestion />
    </Suspense>
  )
}

async function NewQuestion() {
  const actor = await requireActor(["TEACHER", "LAB_INSTRUCTOR"])
  const offerings = await teacherOfferings(actor)
  const subjects = [
    ...new Map(offerings.map((row) => [row.classSubject.subjectId, row.classSubject.subject])).values(),
  ]
  const topics = await topicsForSubjects(
    actor,
    subjects.map((subject) => subject.id),
  )
  return (
    <div className="space-y-5">
      <div>
        <Link href="/teach/questions" className="text-sm text-primary">
          Back to the bank
        </Link>
        <h1 className="mt-2 font-heading text-3xl">New question</h1>
      </div>
      {roleHas(actor.role, "question.create") && subjects.length > 0 ? (
        <QuestionForm
          subjects={subjects.map((subject) => ({ id: subject.id, name: subject.name }))}
          topics={topics.map((topic) => ({
            id: topic.id,
            subjectId: topic.subjectId,
            chapter: topic.chapter,
            title: topic.title,
          }))}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          {subjects.length === 0
            ? "You need a class assignment before you can add questions."
            : "Lab instructors can read the bank. The subject teacher adds questions."}
        </p>
      )}
    </div>
  )
}
