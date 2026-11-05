import Link from "next/link"
import {
  regenerateAction,
  submitReviewAction,
  updateQuestionAction,
  withdrawAction,
} from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { PrintButton } from "@/components/print-button"
import { StatusPill } from "@/components/status-pill"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { classLabel } from "@/lib/labels"
import { PaperFlow } from "@/components/paper-flow"
import { questionTypeLabel, type AuthoringExam } from "@/server/services/exams"

function engineName(meta: unknown) {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return null
  if (!("engine" in meta)) return null
  return String(meta.engine)
}

export function PaperSheet({
  exam,
  author,
  revealKey = true,
  sheetHref,
  resultsHref,
}: {
  exam: AuthoringExam
  author: boolean
  revealKey?: boolean
  sheetHref?: string
  resultsHref?: string
}) {
  const drafting = author && exam.status === "DRAFT"
  const programming = exam.subject.code === "PROG"
  const numbers = new Map(exam.items.map((item, index) => [item.id, index + 1]))
  const engine = engineName(exam.generationMeta)
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl">{exam.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {exam.subject.name} · {classLabel(exam.classSection.gradeLabel, exam.classSection.division)} · {exam.totalMarks} marks · {exam.durationMinutes} min
          </p>
          {engine ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Assembled by {engine}. A person still has to approve it before anyone can sit it.
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <StatusPill value={exam.status} />
          {sheetHref ? (
            <Link href={sheetHref} className="text-sm text-primary">
              Student sheet
            </Link>
          ) : null}
          {resultsHref ? (
            <Link href={resultsHref} className="text-sm text-primary">
              Class results
            </Link>
          ) : null}
          <PrintButton />
        </div>
      </div>

      {exam.validation.errors.length > 0 ? (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-card p-4 text-sm text-destructive print:hidden">
          <p className="font-medium">This paper cannot go for review yet.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {exam.validation.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {exam.validation.warnings.length > 0 ? (
        <div className="rounded-xl border border-border bg-accent p-4 text-sm print:hidden">
          <p className="font-medium">Check these before you treat the draft as final.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {exam.validation.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <PaperFlow status={exam.status} scheduled={Boolean(exam.scheduledOpenAt)} />

      {exam.instructions ? (
        <p className="text-sm leading-6 text-muted-foreground">{exam.instructions}</p>
      ) : null}

      {exam.sections.map((section) => {
        const items = exam.items.filter((item) => item.sectionId === section.id)
        if (items.length === 0) return null
        return (
          <section key={section.id} className="space-y-4">
            <header>
              <h2 className="font-heading text-2xl">{section.title}</h2>
              {section.instructions ? (
                <p className="text-sm text-muted-foreground">{section.instructions}</p>
              ) : null}
            </header>
            {items.map((item) => {
              const version = item.questionVersion
              const number = numbers.get(item.id) ?? item.sortOrder
              return (
                <article key={item.id} className="rounded-xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      Question {number} · {programming ? "Program" : questionTypeLabel(version.type)} · {item.marks}{" "}
                      {item.marks === 1 ? "mark" : "marks"}
                    </span>
                    <span>{version.source === "generated" ? "Syllabus draft" : "Question bank"}</span>
                  </div>
                  {drafting ? (
                    <ActionForm action={updateQuestionAction} className="mt-3 grid gap-3">
                      <input type="hidden" name="examQuestionId" value={item.id} />
                      <input type="hidden" name="type" value={version.type} />
                      <Field label={`Stem for question ${number}`}>
                        <Textarea name="stem" required minLength={8} defaultValue={version.stem} className="min-h-24" />
                      </Field>
                      <Field label="Marks">
                        <Input
                          name="marks"
                          type="number"
                          min={1}
                          max={20}
                          required
                          defaultValue={item.marks}
                          className="h-10 max-w-28"
                        />
                      </Field>
                      {version.type === "MCQ" ? (
                        <fieldset className="grid gap-2">
                          <legend className="text-sm font-medium">Options</legend>
                          {version.options.map((option, index) => (
                            <div key={option.id} className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="correct"
                                value={String(index)}
                                defaultChecked={option.isCorrect}
                                aria-label={`Option ${option.label} is correct`}
                              />
                              <span className="w-5 text-sm">{option.label}</span>
                              <Input name={`option${index}`} required defaultValue={option.text} className="h-10" />
                            </div>
                          ))}
                        </fieldset>
                      ) : (
                        <Field label="Answer key">
                          <Textarea name="answerKey" required minLength={3} defaultValue={version.answerKey} className="min-h-20" />
                        </Field>
                      )}
                      <Field label="Explanation">
                        <Textarea name="explanation" defaultValue={version.explanation} className="min-h-16" />
                      </Field>
                      <div className="print:hidden">
                        <SubmitButton variant="secondary" pendingLabel="Saving…">
                          Save question
                        </SubmitButton>
                      </div>
                    </ActionForm>
                  ) : (
                    <div className="mt-3 space-y-3">
                      <p className="whitespace-pre-wrap leading-7">{version.stem}</p>
                      {version.type === "MCQ" ? (
                        <ul className="space-y-1 text-sm">
                          {version.options.map((option) => (
                            <li key={option.id}>
                              <span className="font-medium">{option.label}. </span>
                              {option.text}
                              {revealKey && option.isCorrect ? (
                                <span className="ml-2 text-xs text-primary">Correct</span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {revealKey ? (
                        <div className="rounded-lg border border-dashed border-border bg-background px-3 py-2 text-sm">
                          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Answer key</p>
                          <p className="mt-1 whitespace-pre-wrap">{version.answerKey || "No answer key"}</p>
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">Answer space</p>
                      )}
                    </div>
                  )}
                  {drafting ? (
                    <ActionForm
                      action={regenerateAction}
                      className="mt-3 print:hidden"
                      confirm="Replace this question with another from the bank, or a new syllabus draft?"
                    >
                      <input type="hidden" name="examQuestionId" value={item.id} />
                      <SubmitButton variant="outline" pendingLabel="Replacing…">
                        Replace question
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                </article>
              )
            })}
          </section>
        )
      })}

      {drafting ? (
        <ActionForm action={submitReviewAction} className="print:hidden">
          <input type="hidden" name="examId" value={exam.id} />
          <SubmitButton pendingLabel="Sending…">Submit for review</SubmitButton>
        </ActionForm>
      ) : null}
      {author && exam.status === "IN_REVIEW" ? (
        <ActionForm action={withdrawAction} className="print:hidden">
          <input type="hidden" name="examId" value={exam.id} />
          <SubmitButton variant="outline" pendingLabel="Withdrawing…">
            Withdraw to draft
          </SubmitButton>
        </ActionForm>
      ) : null}
    </div>
  )
}
