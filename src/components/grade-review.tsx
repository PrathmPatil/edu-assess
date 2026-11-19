import { notFound } from "next/navigation"
import { BackLink } from "@/components/back-link"
import { reviewGradeAction } from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { StatusPill } from "@/components/status-pill"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { questionTypeLabel } from "@/server/services/exams"
import { getGradeReview } from "@/server/services/grading"

function criteriaRows(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return []
    const row = item as Record<string, unknown>
    return [
      {
        name: typeof row.name === "string" ? row.name : "Criterion",
        suggested: typeof row.suggestedMarks === "number" ? row.suggestedMarks : null,
        maximum: typeof row.maximumMarks === "number" ? row.maximumMarks : null,
        evidence: typeof row.evidence === "string" ? row.evidence : "",
      },
    ]
  })
}

export async function GradeReview({
  attemptId,
  backHref,
}: {
  attemptId: string
  backHref: string
}) {
  const actor = await requireActor()
  const attempt = await getGradeReview(actor, attemptId).catch((error: unknown) => {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound()
    throw error
  })
  const published = attempt.exam.status === "PUBLISHED"
  return (
    <div className="space-y-5">
      <div>
        <BackLink href={backHref}>Back to marking</BackLink>
        <h1 className="mt-2 font-heading text-3xl">{attempt.student.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {attempt.exam.title} · {attempt.exam.subject.name} · Class {attempt.exam.classSection.gradeLabel}{" "}
          {attempt.exam.classSection.division}
        </p>
      </div>
      <p className="rounded-xl border border-border bg-accent px-4 py-3 text-sm">
        This suggestion is not the official mark. The mark you save is what can be published.
      </p>
      {attempt.exam.items.map((item, index) => {
        const grade = attempt.grades.find((row) => row.examQuestionId === item.id)
        const answer = attempt.answers.find((row) => row.examQuestionId === item.id)
        const selected = item.questionVersion.options.find((option) => option.id === answer?.selectedOptionId)
        const response = selected
          ? `${selected.label}. ${selected.text}`
          : answer?.responseText || "No answer"
        const criteria = criteriaRows(grade?.criteria)
        if (!grade) return null
        const locked = published || grade.status !== "AI_SUGGESTED"
        return (
          <article key={item.id} className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Question {index + 1} · {questionTypeLabel(item.questionVersion.type)} · {item.marks} marks
              </p>
              <StatusPill value={grade.status} />
            </div>
            <p className="whitespace-pre-wrap leading-7">{item.questionVersion.stem}</p>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-lg bg-background px-3 py-2 text-sm">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Student response</p>
                {item.questionVersion.answerKey.startsWith("Function:") ? (
                  <pre className="mt-2 max-h-80 overflow-auto rounded bg-accent/50 p-2 font-mono text-xs whitespace-pre-wrap">
                    {response}
                  </pre>
                ) : (
                  <p className="mt-1 whitespace-pre-wrap">{response}</p>
                )}
              </div>
              <div className="rounded-lg border border-dashed border-border px-3 py-2 text-sm">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Answer key</p>
                {item.questionVersion.answerKey.startsWith("Function:") ? (
                  <pre className="mt-2 max-h-80 overflow-auto rounded bg-accent/50 p-2 font-mono text-xs whitespace-pre-wrap">
                    {item.questionVersion.answerKey.replace(/^Function:\s*/, "")}
                  </pre>
                ) : (
                  <p className="mt-1 whitespace-pre-wrap">{item.questionVersion.answerKey || "No written key"}</p>
                )}
              </div>
            </div>
            <p className="text-sm">
              Suggestion: <span className="font-medium">{grade.suggestedMarks}</span> / {grade.maximumMarks}
              {grade.modelVersion ? (
                <span className="text-muted-foreground"> · {grade.modelVersion}</span>
              ) : null}
            </p>
            {grade.evidence ? <p className="text-sm text-muted-foreground">{grade.evidence}</p> : null}
            {criteria.length > 0 ? (
              <ul className="space-y-1 text-sm">
                {criteria.map((criterion) => (
                  <li key={criterion.name}>
                    {criterion.name}
                    {criterion.suggested !== null ? `: ${criterion.suggested}` : ""}
                    {criterion.maximum !== null ? ` / ${criterion.maximum}` : ""}
                    {criterion.evidence ? ` — ${criterion.evidence}` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
            {locked ? (
              <p className="text-sm">
                Official mark: <span className="font-medium">{grade.finalMarks ?? "—"}</span>
                {grade.overrideReason ? ` · ${grade.overrideReason}` : ""}
              </p>
            ) : (
              <ActionForm action={reviewGradeAction} className="grid gap-3">
                <input type="hidden" name="gradeId" value={grade.id} />
                <Field label="Official mark" hint="Whole or half marks. Changing the suggestion needs a reason.">
                  <Input
                    name="finalMarks"
                    type="number"
                    min={0}
                    max={grade.maximumMarks}
                    step={0.5}
                    required
                    defaultValue={grade.suggestedMarks}
                    className="h-10 max-w-32"
                  />
                </Field>
                <Field label="Reason">
                  <Textarea name="reason" className="min-h-16" placeholder="Why this is the official mark" />
                </Field>
                <SubmitButton pendingLabel="Saving…">Save official mark</SubmitButton>
              </ActionForm>
            )}
          </article>
        )
      })}
    </div>
  )
}
