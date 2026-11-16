"use client"

import { useMemo, useState } from "react"
import { generatePaperAction } from "@/app/actions"
import { byChapter } from "@/lib/chapters"
import { ActionForm, Field, Select, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"

type Offering = { classSectionId: string; subjectId: string; label: string; subjectCode: string }
type Topic = { id: string; subjectId: string; chapter: string; title: string }

export function PaperForm({ offerings, topics }: { offerings: Offering[]; topics: Topic[] }) {
  const first = offerings[0]
  const [key, setKey] = useState(first ? `${first.classSectionId}|${first.subjectId}` : "")
  const [classSectionId, subjectId] = key.split("|")
  const programming = offerings.find((offering) => offering.subjectId === subjectId)?.subjectCode === "PROG"
  const visible = useMemo(
    () => byChapter(topics.filter((topic) => topic.subjectId === subjectId)),
    [topics, subjectId],
  )

  if (!first) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
        You are not assigned to a class. Ask the school admin to assign you before generating a paper.
      </p>
    )
  }

  return (
    <ActionForm action={generatePaperAction} className="grid max-w-2xl gap-4">
      <input type="hidden" name="classSectionId" value={classSectionId} />
      <input type="hidden" name="subjectId" value={subjectId} />
      <Field label="Class and subject">
        <Select name="offering" value={key} onChange={(event) => setKey(event.target.value)}>
          {offerings.map((offering) => {
            const value = `${offering.classSectionId}|${offering.subjectId}`
            return (
              <option key={value} value={value}>
                {offering.label}
              </option>
            )
          })}
        </Select>
      </Field>
      <Field label="Title">
        <Input name="title" required minLength={3} className="h-10" placeholder="Motion — unit test" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Total marks">
          {programming ? (
            <>
              <input type="hidden" name="totalMarks" value="50" />
              <p className="flex h-10 items-center text-sm text-muted-foreground">Added up from the programs</p>
            </>
          ) : (
            <Input name="totalMarks" type="number" min={1} max={100} required defaultValue={20} className="h-10" />
          )}
        </Field>
        <Field label="Minutes">
          <Input name="durationMinutes" type="number" min={5} max={240} required defaultValue={30} className="h-10" />
        </Field>
        <Field label="Difficulty">
          <Select name="difficulty" defaultValue="moderate">
            <option value="easy">Easy</option>
            <option value="moderate">Moderate</option>
            <option value="hard">Hard</option>
          </Select>
        </Field>
      </div>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Chapters on this paper</legend>
        <p className="text-xs text-muted-foreground">
          {programming
            ? "Each ticked chapter adds its practice program when that chapter is one of the ten beginner programs, and every program you saved for that chapter."
            : "The draft pulls matching questions from your bank. If the bank is short, it leaves a syllabus draft for you to rewrite."}
        </p>
        {visible.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add a chapter in the question bank first.</p>
        ) : (
          visible.map((topic) => (
            <label key={topic.id} className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="topicIds" value={topic.id} className="mt-1" />
              <span>
                {topic.chapter}
                <span className="text-muted-foreground"> · {topic.title}</span>
              </span>
            </label>
          ))
        )}
      </fieldset>
      <SubmitButton pendingLabel="Drafting…">Generate draft</SubmitButton>
    </ActionForm>
  )
}
