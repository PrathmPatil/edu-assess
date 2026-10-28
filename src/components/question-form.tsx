"use client"

import { useMemo, useState } from "react"
import { createQuestionAction } from "@/app/actions"
import { ActionForm, Field, Select, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

type Subject = { id: string; name: string }
type Topic = { id: string; subjectId: string; chapter: string; title: string }

const MARKS = { MCQ: "1", SHORT: "3", DESCRIPTIVE: "5" }

export function QuestionForm({ subjects, topics }: { subjects: Subject[]; topics: Topic[] }) {
  const [type, setType] = useState<"MCQ" | "SHORT" | "DESCRIPTIVE">("MCQ")
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "")
  const [marks, setMarks] = useState(MARKS.MCQ)
  const visibleTopics = useMemo(
    () => topics.filter((topic) => topic.subjectId === subjectId),
    [topics, subjectId],
  )

  return (
    <ActionForm action={createQuestionAction} className="grid max-w-2xl gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject">
          <Select
            name="subjectId"
            value={subjectId}
            onChange={(event) => setSubjectId(event.target.value)}
          >
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Chapter">
          <Select name="topicId" defaultValue="">
            <option value="">No chapter yet</option>
            {visibleTopics.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.chapter} · {topic.title}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Type">
          <Select
            name="type"
            value={type}
            onChange={(event) => {
              const next = event.target.value as typeof type
              setType(next)
              setMarks(MARKS[next])
            }}
          >
            <option value="MCQ">Objective, 4 options</option>
            <option value="SHORT">Short answer</option>
            <option value="DESCRIPTIVE">Long answer</option>
          </Select>
        </Field>
        <Field label="Difficulty">
          <Select name="difficulty" defaultValue="moderate">
            <option value="easy">Easy</option>
            <option value="moderate">Moderate</option>
            <option value="hard">Hard</option>
          </Select>
        </Field>
      </div>
      <Field label="Question">
        <Textarea name="stem" required minLength={8} className="min-h-28" />
      </Field>
      <Field label="Marks">
        <Input
          name="marks"
          type="number"
          min={1}
          max={20}
          required
          value={marks}
          onChange={(event) => setMarks(event.target.value)}
          className="h-10 max-w-28"
        />
      </Field>
      {type === "MCQ" ? (
        <fieldset className="grid gap-3">
          <legend className="text-sm font-medium">Options, and the correct one</legend>
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="radio"
                name="correct"
                value={String(index)}
                defaultChecked={index === 0}
                aria-label={`Option ${String.fromCharCode(65 + index)} is correct`}
              />
              <span className="w-5 text-sm font-medium">{String.fromCharCode(65 + index)}</span>
              <Input name={`option${index}`} required className="h-10" />
            </div>
          ))}
        </fieldset>
      ) : (
        <Field
          label="Answer key"
          hint="Students never see this until results are published, and only if the school allows it."
        >
          <Textarea name="answerKey" required minLength={3} className="min-h-24" />
        </Field>
      )}
      <Field label="Explanation" hint="Optional. Shown to teachers while they mark.">
        <Textarea name="explanation" className="min-h-20" />
      </Field>
      <SubmitButton pendingLabel="Saving…">Save to the bank</SubmitButton>
    </ActionForm>
  )
}
