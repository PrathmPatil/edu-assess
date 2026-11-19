"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import { saveAnswerAction, submitAttemptAction } from "@/app/actions"
import { useSittingGuard } from "@/components/sitting-guard"
import { Button } from "@/components/ui/button"
import { OPEN_SITTING, type SittingRules } from "@/lib/sitting"

type Question = {
  examQuestionId: string
  number: number
  marks: number
  type: "MCQ" | "SHORT" | "DESCRIPTIVE"
  stem: string
  sectionTitle: string
  options: { id: string; label: string; text: string }[]
}

type Answer = {
  examQuestionId: string
  responseText: string
  selectedOptionId: string | null
}

export function ExamPlayer({
  examId,
  attemptId,
  title,
  expiresAt,
  serverNow,
  locked,
  timedOut,
  questions,
  initialAnswers,
  sitting = OPEN_SITTING,
}: {
  examId: string
  attemptId: string
  title: string
  expiresAt: string | null
  serverNow: string
  locked: boolean
  timedOut?: boolean
  questions: Question[]
  initialAnswers: Answer[]
  sitting?: SittingRules
}) {
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => {
    const map: Record<string, Answer> = {}
    for (const question of questions) {
      map[question.examQuestionId] = initialAnswers.find(
        (answer) => answer.examQuestionId === question.examQuestionId,
      ) ?? {
        examQuestionId: question.examQuestionId,
        responseText: "",
        selectedOptionId: null,
      }
    }
    return map
  })
  const [saveLabel, setSaveLabel] = useState("Saved")
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [confirmingExit, setConfirmingExit] = useState<{ href: string } | null>(null)
  const [remaining, setRemaining] = useState<number | null>(null)
  const offset = useRef(0)
  useEffect(() => {
    offset.current = new Date(serverNow).getTime() - Date.now()
  }, [serverNow])
  const queued = useRef<Record<string, Answer>>({})
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const autoSubmitted = useRef(false)
  const [submitting, startSubmit] = useTransition()

  useEffect(() => {
    if (!expiresAt || locked) return
    const tick = () => {
      const left = Math.max(
        0,
        Math.floor((new Date(expiresAt).getTime() - (Date.now() + offset.current)) / 1000),
      )
      setRemaining(left)
      if (left === 0 && !autoSubmitted.current) {
        autoSubmitted.current = true
        startSubmit(async () => {
          const result = await submitAttemptAction(attemptId)
          if (result?.error) setError(result.error)
        })
      }
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [attemptId, examId, expiresAt, locked])

  function update(next: Answer) {
    setAnswers((current) => ({ ...current, [next.examQuestionId]: next }))
    if (locked) return
    queued.current[next.examQuestionId] = next
    setSaveLabel("Saving…")
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      const batch = Object.values(queued.current)
      queued.current = {}
      for (const answer of batch) {
        const result = await saveAnswerAction({
          attemptId,
          examQuestionId: answer.examQuestionId,
          responseText: answer.responseText,
          selectedOptionId: answer.selectedOptionId,
        })
        if ("error" in result && result.error) {
          setSaveLabel("Not saved")
          setError(result.error)
          return
        }
      }
      setSaveLabel("Saved")
      setError(null)
    }, 450)
  }

  const groups = useMemo(() => {
    const map = new Map<string, Question[]>()
    for (const question of questions) {
      const list = map.get(question.sectionTitle) ?? []
      list.push(question)
      map.set(question.sectionTitle, list)
    }
    return [...map.entries()]
  }, [questions])

  const blank = questions.filter((question) => {
    const answer = answers[question.examQuestionId]
    if (!answer) return true
    if (question.type === "MCQ") return !answer.selectedOptionId
    return !answer.responseText.trim()
  }).length

  const clock =
    remaining === null
      ? null
      : `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`
  const guard = useSittingGuard(examId, sitting, !locked, attemptId)

  return (
    <div className="space-y-5" data-sitting-page {...guard.handlers}>
      {guard.cover}
      {guard.notice}
      {guard.preview}
      {guard.tabWarning ? (
        <p role="alert" className="rounded-xl border border-border bg-accent px-4 py-3 text-sm">
          {guard.tabWarning}{" "}
          <button type="button" className="font-medium text-primary" onClick={guard.dismissTab}>
            Continue
          </button>
        </p>
      ) : null}
      {guard.titles.length > 0 && !locked ? (
        <p className="text-sm text-muted-foreground">{guard.titles.join(" · ")}</p>
      ) : null}
      {guard.microphoneOn ? (
        <p className="text-sm text-primary">
          {sitting.requireCamera
            ? "Microphone is on and included in the camera recording."
            : "Microphone is on. Audio is not recorded."}
        </p>
      ) : null}
      <div className="sticky top-16 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div>
          <p className="font-heading text-xl">{title}</p>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              className="h-8 print:hidden"
              onClick={() => {
                if (!locked) {
                  guard.confirmExit("/learn")
                } else {
                  window.location.href = "/learn"
                }
              }}
            >
              Back
            </Button>
            <p className="text-sm text-muted-foreground">
              {locked
                ? timedOut
                  ? "Submitted · time ran out"
                  : "Submitted · answers are locked"
                : saveLabel}
            </p>
          </div>
        </div>
        {clock && !locked ? (
          <p className="font-mono text-lg tabular-nums" aria-live="polite">
            Time left {clock}
          </p>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {groups.map(([section, items]) => (
        <section key={section} className="space-y-4">
          <h2 className="font-heading text-lg">{section}</h2>
          {items.map((question) => {
            const answer = answers[question.examQuestionId]
            return (
              <article key={question.examQuestionId} data-sitting-card className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">
                  Question {question.number} · {question.marks}{" "}
                  {question.marks === 1 ? "mark" : "marks"}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-base leading-7">{question.stem}</p>
                {question.type === "MCQ" ? (
                  <fieldset className="mt-3 space-y-2" disabled={locked}>
                    <legend className="sr-only">Options for question {question.number}</legend>
                    {question.options.map((option) => (
                      <label
                        key={option.id}
                        className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2 has-checked:border-primary has-checked:bg-primary/5"
                      >
                        <input
                          type="radio"
                          className="mt-1"
                          name={question.examQuestionId}
                          checked={answer?.selectedOptionId === option.id}
                          onChange={() =>
                            update({
                              examQuestionId: question.examQuestionId,
                              responseText: "",
                              selectedOptionId: option.id,
                            })
                          }
                        />
                        <span>
                          <span className="font-medium">{option.label}. </span>
                          {option.text}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  <textarea
                    className="mt-3 min-h-28 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    disabled={locked}
                    value={answer?.responseText ?? ""}
                    aria-label={`Answer for question ${question.number}`}
                    onChange={(event) =>
                      update({
                        examQuestionId: question.examQuestionId,
                        responseText: event.target.value,
                        selectedOptionId: null,
                      })
                    }
                  />
                )}
              </article>
            )
          })}
        </section>
      ))}
      {!locked && !confirming ? (
        <Button type="button" className="h-10" onClick={() => setConfirming(true)}>
          Review and submit
        </Button>
      ) : null}
      {confirming && !locked ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-background/80 p-4" role="dialog" aria-modal="true" aria-labelledby="submit-title">
          <div className="w-full max-w-md space-y-3 rounded-xl border border-border bg-card p-5">
            <h2 id="submit-title" className="font-heading text-2xl">Submit this paper?</h2>
            <p className="text-sm leading-6 text-muted-foreground">
              {blank === 0
                ? "Every question has an answer. You cannot change the script after this, and you leave this page."
                : `${blank} ${blank === 1 ? "question is" : "questions are"} still blank. You cannot change the script after this, and you leave this page.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="h-10" disabled={submitting} onClick={() => setConfirming(false)}>
                Go back
              </Button>
              <Button type="button" className="h-10" disabled={submitting} onClick={() => {
                startSubmit(async () => {
                  const result = await submitAttemptAction(attemptId)
                  if (result?.error) {
                    setError(result.error)
                  } else {
                    if (document.fullscreenElement) {
                      void document.exitFullscreen().catch(() => undefined)
                    }
                  }
                })
              }}>
                {submitting ? "Submitting…" : "Submit paper"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmingExit && !locked ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-background/80 p-4" role="dialog" aria-modal="true" aria-labelledby="exit-title">
          <div className="w-full max-w-md space-y-3 rounded-xl border border-border bg-card p-5">
            <h2 id="exit-title" className="font-heading text-2xl text-destructive">Close the exam?</h2>
            <p className="text-sm leading-6 text-muted-foreground font-medium">
              Are you sure you want to close the exam? You will not be able to re-attend the exam.
            </p>
            <p className="text-sm leading-6 text-muted-foreground">
              Your current progress is saved, but you cannot come back to this paper once you leave.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="button" variant="outline" className="h-10" onClick={() => setConfirmingExit(null)}>
                Stay and finish
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="h-10"
                onClick={() => {
                  window.location.href = confirmingExit.href
                }}
              >
                Close exam
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
