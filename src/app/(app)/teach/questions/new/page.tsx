import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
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
        <BackLink href="/teach/questions">Back to the bank</BackLink>
        <h1 className="mt-2 font-heading text-3xl">New question</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Save one question, or add several before you save. For Programming Language, the numbered chapters are the ten practice programs. Add a chapter on this page when the question is a different one.
        </p>
      </div>
      {roleHas(actor.role, "question.create") && subjects.length > 0 ? (
        <QuestionForm
          subjects={subjects.map((subject) => ({ id: subject.id, name: subject.name, code: subject.code }))}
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
