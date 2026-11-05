import Link from "next/link"
import { Suspense } from "react"
import { createTopicAction } from "@/app/actions"
import { ActionForm, Field, Select, SubmitButton } from "@/components/forms"
import { RecordFilters } from "@/components/record-filters"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { requireActor } from "@/server/auth"
import { roleHas } from "@/server/permissions"
import { teacherOfferings, topicsForSubjects } from "@/server/services/academic"
import { listBank } from "@/server/services/questions"
import { questionTypeLabel } from "@/server/services/exams"

export const metadata = { title: "Question bank" }

export default function QuestionsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the question bank…</p>}>
      <Questions />
    </Suspense>
  )
}

async function Questions() {
  const actor = await requireActor(["TEACHER", "LAB_INSTRUCTOR"])
  const offerings = await teacherOfferings(actor)
  const subjects = [
    ...new Map(
      offerings.map((row) => [row.classSubject.subjectId, row.classSubject.subject]),
    ).values(),
  ]
  const [bank, topics] = await Promise.all([
    listBank(actor),
    topicsForSubjects(
      actor,
      subjects.map((subject) => subject.id),
    ),
  ])
  const canAuthor = roleHas(actor.role, "question.create")
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl">Question bank</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Questions for the subjects you teach. A paper copies them, so later edits here do not rewrite a paper already generated.
          </p>
        </div>
        {canAuthor ? (
          <Button nativeButton={false} render={<Link href="/teach/questions/new" />} className="h-10 px-4">
            New question
          </Button>
        ) : null}
      </div>
      {bank.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          The bank is empty for your subjects. Add a question, or generate a paper and rewrite the syllabus drafts.
        </p>
      ) : (
        <RecordFilters
          groupLabel="Subject"
          placeholder="Question text or chapter"
          listClassName="space-y-2"
          items={bank.map((item) => {
            const kind = questionTypeLabel(item.version.type)
            const stem = item.version.stem.length > 180 ? `${item.version.stem.slice(0, 180)}…` : item.version.stem
            const meta = `${item.subjectName}${item.topicTitle ? ` · ${item.topicTitle}` : ""} · ${kind} · ${item.version.marks} ${item.version.marks === 1 ? "mark" : "marks"} · ${item.version.source === "generated" ? "Syllabus draft" : "Bank"}`
            return {
              id: item.questionId,
              text: `${meta} ${item.version.stem}`,
              group: item.subjectName,
              status: kind,
              content: (
                <li className="rounded-xl border border-border bg-card px-4 py-3">
                  <p className="text-xs text-muted-foreground">{meta}</p>
                  <p className="mt-1 text-sm leading-6">{stem}</p>
                </li>
              ),
            }
          })}
        />
      )}
      {canAuthor && subjects.length > 0 ? (
        <ActionForm action={createTopicAction} className="grid max-w-lg gap-3 rounded-xl border border-border bg-card p-4">
          <h2 className="font-heading text-xl">Add a chapter</h2>
          <Field label="Subject">
            <Select name="subjectId" defaultValue={subjects[0]?.id}>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Chapter">
            <Input name="chapter" required className="h-10" />
          </Field>
          <Field label="Topic">
            <Input name="title" required className="h-10" />
          </Field>
          <Field label="Learning outcome">
            <Textarea name="learningOutcome" required minLength={8} className="min-h-20" />
          </Field>
          <SubmitButton pendingLabel="Adding…">Add chapter</SubmitButton>
        </ActionForm>
      ) : null}
      {topics.length > 0 ? (
        <p className="text-sm text-muted-foreground">{topics.length} chapters are available for your subjects.</p>
      ) : null}
    </div>
  )
}
