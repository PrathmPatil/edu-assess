"use client"

import { useCallback, useMemo, useState } from "react"
import { useActionState } from "react"
import { createQuestionAction, createTopicAction } from "@/app/actions"
import { ActionForm, Field, Select, SubmitButton } from "@/components/forms"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { byChapter } from "@/lib/chapters"
import type { ActionState } from "@/server/action"

type Subject = { id: string; name: string; code: string }
type Topic = { id: string; subjectId: string; chapter: string; title: string }
type WrittenType = "MCQ" | "SHORT" | "DESCRIPTIVE"

const MARKS: Record<WrittenType, string> = { MCQ: "1", SHORT: "3", DESCRIPTIVE: "5" }
const MAX_QUESTIONS = 20

export function QuestionForm({ subjects, topics }: { subjects: Subject[]; topics: Topic[] }) {
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "")
  const [added, setAdded] = useState<Topic[]>([])
  const [focusTopicId, setFocusTopicId] = useState("")
  const addTopic = useCallback((topic: Topic) => {
    setAdded((current) => (current.some((item) => item.id === topic.id) ? current : [...current, topic]))
    setFocusTopicId(topic.id)
  }, [])
  const programming = subjects.find((subject) => subject.id === subjectId)?.code === "PROG"
  const visibleTopics = useMemo(() => {
    const base = topics.filter((topic) => topic.subjectId === subjectId)
    const extra = added.filter((topic) => topic.subjectId === subjectId && !base.some((item) => item.id === topic.id))
    return byChapter([...base, ...extra])
  }, [topics, added, subjectId])

  return (
    <div className="grid max-w-2xl gap-4">
      <Field label="Subject">
        <Select value={subjectId} onChange={(event) => setSubjectId(event.target.value)}>
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
            </option>
          ))}
        </Select>
      </Field>
      {programming ? (
        <NewChapterForm
          subjectId={subjectId}
          onCreated={addTopic}
        />
      ) : null}
      <ActionForm action={createQuestionAction} className="grid gap-4">
        <input type="hidden" name="subjectId" value={subjectId} />
        {programming ? (
          <ProgramQuestions topics={visibleTopics} focusTopicId={focusTopicId} />
        ) : (
          <WrittenQuestions topics={visibleTopics} />
        )}
      </ActionForm>
    </div>
  )
}

function NewChapterForm({
  subjectId,
  onCreated,
}: {
  subjectId: string
  onCreated: (topic: Topic) => void
}) {
  const [open, setOpen] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const action = useCallback(async (state: ActionState, formData: FormData) => {
    const result = await createTopicAction(state, formData)
    if (result?.topic) {
      onCreated(result.topic)
      setFormKey((key) => key + 1)
      setOpen(false)
    }
    return result
  }, [onCreated])
  const [state, formAction] = useActionState(action, null)

  return (
    <div className="grid gap-3 rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">
        Chapters 1 to 10 are the practice programs. For a different question, add a chapter. It is selected on the cards below, and a paper includes it when that chapter is ticked. Use a name other than 1–10 so the paper keeps this question on its own.
      </p>
      {open ? (
        <form key={formKey} action={formAction} className="grid gap-3">
          <input type="hidden" name="subjectId" value={subjectId} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Chapter" hint="For example, Strings.">
              <Input name="chapter" required className="h-10" />
            </Field>
            <Field label="Topic" hint="For example, Counting.">
              <Input name="title" required minLength={2} className="h-10" />
            </Field>
          </div>
          <Field label="Learning outcome" hint="What the student should be able to do.">
            <Textarea name="learningOutcome" required minLength={8} className="min-h-20" />
          </Field>
          <div className="flex flex-wrap gap-3">
            <SubmitButton pendingLabel="Adding…">Add chapter</SubmitButton>
            <Button type="button" variant="outline" className="h-10" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
          {state?.error ? (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          ) : null}
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" className="h-10" onClick={() => setOpen(true)}>
            New chapter
          </Button>
          {state?.notice ? (
            <p role="status" className="text-sm text-primary">
              {state.notice} The program cards use it.
            </p>
          ) : null}
        </div>
      )}
    </div>
  )
}

function WrittenQuestions({ topics }: { topics: Topic[] }) {
  const [blocks, setBlocks] = useState<{ key: number; type: WrittenType; marks: string }[]>([
    { key: 1, type: "MCQ", marks: MARKS.MCQ },
  ])
  const [nextKey, setNextKey] = useState(2)

  return (
    <>
      <input type="hidden" name="kind" value="written" />
      <input type="hidden" name="count" value={blocks.length} />
      <Field label="Difficulty">
        <Select name="difficulty" defaultValue="moderate">
          <option value="easy">Easy</option>
          <option value="moderate">Moderate</option>
          <option value="hard">Hard</option>
        </Select>
      </Field>
      {blocks.map((block, index) => (
        <section key={block.key} className="grid gap-4 rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-heading text-lg">Question {index + 1}</h2>
            {blocks.length > 1 ? (
              <Button
                type="button"
                variant="outline"
                className="h-9"
                onClick={() => setBlocks((current) => current.filter((item) => item.key !== block.key))}
              >
                Remove
              </Button>
            ) : null}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Chapter">
              <Select name={`q${index}_topicId`} defaultValue="">
                <option value="">No chapter yet</option>
                {topics.map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.chapter} · {topic.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Type">
              <Select
                name={`q${index}_type`}
                value={block.type}
                onChange={(event) => {
                  const type = event.target.value as WrittenType
                  setBlocks((current) =>
                    current.map((item) => (item.key === block.key ? { ...item, type, marks: MARKS[type] } : item)),
                  )
                }}
              >
                <option value="MCQ">Objective, 4 options</option>
                <option value="SHORT">Short answer</option>
                <option value="DESCRIPTIVE">Long answer</option>
              </Select>
            </Field>
          </div>
          <Field label="Question">
            <Textarea name={`q${index}_stem`} required minLength={8} className="min-h-28" />
          </Field>
          <Field label="Marks">
            <Input
              name={`q${index}_marks`}
              type="number"
              min={1}
              max={20}
              required
              value={block.marks}
              onChange={(event) =>
                setBlocks((current) =>
                  current.map((item) => (item.key === block.key ? { ...item, marks: event.target.value } : item)),
                )
              }
              className="h-10 max-w-28"
            />
          </Field>
          {block.type === "MCQ" ? (
            <fieldset className="grid gap-3">
              <legend className="text-sm font-medium">Options, and the correct one</legend>
              {[0, 1, 2, 3].map((option) => (
                <div key={option} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`q${index}_correct`}
                    value={String(option)}
                    defaultChecked={option === 0}
                    aria-label={`Option ${String.fromCharCode(65 + option)} is correct`}
                  />
                  <span className="w-5 text-sm font-medium">{String.fromCharCode(65 + option)}</span>
                  <Input name={`q${index}_option${option}`} required className="h-10" />
                </div>
              ))}
            </fieldset>
          ) : (
            <Field
              label="Answer key"
              hint="Students never see this until results are published, and only if the school allows it."
            >
              <Textarea name={`q${index}_answerKey`} required minLength={3} className="min-h-24" />
            </Field>
          )}
          <Field label="Explanation" hint="Optional. Shown to teachers while they mark.">
            <Textarea name={`q${index}_explanation`} className="min-h-20" />
          </Field>
        </section>
      ))}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-10"
          disabled={blocks.length >= MAX_QUESTIONS}
          onClick={() => {
            setBlocks((current) => [...current, { key: nextKey, type: "MCQ", marks: MARKS.MCQ }])
            setNextKey((current) => current + 1)
          }}
        >
          Add another question
        </Button>
        <SubmitButton pendingLabel="Saving…">Save to the bank</SubmitButton>
      </div>
      {blocks.length >= MAX_QUESTIONS ? (
        <p className="text-sm text-muted-foreground">20 is the most you can save at once.</p>
      ) : null}
    </>
  )
}

function ProgramQuestions({ topics, focusTopicId }: { topics: Topic[]; focusTopicId: string }) {
  const [cards, setCards] = useState<{ key: number; topicId: string }[]>([
    { key: 1, topicId: topics[0]?.id ?? "" },
  ])
  const [nextKey, setNextKey] = useState(2)
  const [appliedFocus, setAppliedFocus] = useState(focusTopicId)
  if (focusTopicId !== appliedFocus) {
    setAppliedFocus(focusTopicId)
    if (focusTopicId) {
      setCards((current) => current.map((card) => ({ ...card, topicId: focusTopicId })))
    }
  }

  return (
    <>
      <input type="hidden" name="kind" value="program" />
      <input type="hidden" name="count" value={cards.length} />
      <p className="text-sm text-muted-foreground">
        Each card is one program. A programming paper includes every program you save for a ticked chapter, and the practice program when that chapter is one of the ten beginner programs.
      </p>
      {topics.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-4 text-sm text-muted-foreground">
          Add a chapter for Programming Language before you save a program. The chapter is how a paper picks these programs.
        </p>
      ) : (
        cards.map((card, index) => (
          <section key={card.key} className="grid gap-4 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-heading text-lg">Program {index + 1}</h2>
              {cards.length > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-9"
                  onClick={() => setCards((current) => current.filter((item) => item.key !== card.key))}
                >
                  Remove
                </Button>
              ) : null}
            </div>
            <Field label="Chapter" hint="Pick a practice program, or the chapter you added above.">
              <Select
                name={`q${index}_topicId`}
                required
                value={card.topicId || focusTopicId || topics[0]?.id || ""}
                onChange={(event) =>
                  setCards((current) =>
                    current.map((item) => (item.key === card.key ? { ...item, topicId: event.target.value } : item)),
                  )
                }
              >
                {topics.map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.chapter} · {topic.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Title">
              <Input name={`q${index}_title`} required minLength={2} className="h-10" placeholder="Count the vowels" />
            </Field>
            <Field label="Question">
              <Textarea
                name={`q${index}_prompt`}
                required
                minLength={8}
                className="min-h-24"
                placeholder="Given a word, return how many vowels it contains."
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Function name" hint="The name the student should define.">
                <Input name={`q${index}_function`} required className="h-10 font-mono" placeholder="count_vowels" />
              </Field>
              <Field label="Marks">
                <Input
                  name={`q${index}_marks`}
                  type="number"
                  min={1}
                  max={20}
                  required
                  defaultValue={5}
                  className="h-10 max-w-28"
                />
              </Field>
            </div>
            <Field
              label="Sample cases"
              hint="One case per line. Students see these. Write the input, a vertical bar, then the expected result."
            >
              <Textarea
                name={`q${index}_samples`}
                required
                className="min-h-24 font-mono"
                placeholder={"hello | 2\nEducation | 5"}
              />
            </Field>
            <Field label="Hidden cases" hint="Optional. Same format. Students do not see these.">
              <Textarea name={`q${index}_hidden`} className="min-h-20 font-mono" placeholder={'rhythm | 0\n"" | 0'} />
            </Field>
            <Field label="Sample answer" hint="A reference program. Students do not see it until results are published.">
              <Textarea
                name={`q${index}_sample`}
                required
                minLength={3}
                className="min-h-28 font-mono"
                placeholder={"def count_vowels(s):\n    return 0"}
              />
            </Field>
          </section>
        ))
      )}
      {topics.length > 0 ? (
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="outline"
            className="h-10"
            disabled={cards.length >= MAX_QUESTIONS}
            onClick={() => {
              setCards((current) => [
                ...current,
                {
                  key: nextKey,
                  topicId: focusTopicId || current[current.length - 1]?.topicId || topics[0]?.id || "",
                },
              ])
              setNextKey((current) => current + 1)
            }}
          >
            Add another program
          </Button>
          <SubmitButton pendingLabel="Saving…">Save programs</SubmitButton>
        </div>
      ) : null}
      {cards.length >= MAX_QUESTIONS ? (
        <p className="text-sm text-muted-foreground">20 is the most you can save at once.</p>
      ) : null}
    </>
  )
}
