"use client"

import { useState } from "react"
import { updateBankQuestionAction } from "@/app/actions"
import { ActionForm, Field, Select, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

type Topic = { id: string; chapter: string; title: string }
type Option = { text: string; isCorrect: boolean }
type Program = {
  title: string
  prompt: string
  functionName: string
  samples: { input: string; expected: string }[]
  hidden: { input: string; expected: string }[]
  sample: string
}

function casesText(rows: { input: string; expected: string }[]) {
  return rows.map((row) => `${row.input} | ${row.expected}`).join("\n")
}

export function BankEditForm({
  questionId,
  subjectId,
  subjectName,
  topicId,
  topics,
  type,
  difficulty,
  stem,
  marks,
  answerKey,
  explanation,
  options,
  program,
}: {
  questionId: string
  subjectId: string
  subjectName: string
  topicId: string
  topics: Topic[]
  type: "MCQ" | "SHORT" | "DESCRIPTIVE"
  difficulty: string
  stem: string
  marks: number
  answerKey: string
  explanation: string
  options: Option[]
  program: Program | null
}) {
  return (
    <ActionForm action={updateBankQuestionAction} className="grid max-w-2xl gap-4">
      <input type="hidden" name="questionId" value={questionId} />
      <input type="hidden" name="subjectId" value={subjectId} />
      <input type="hidden" name="kind" value={program ? "program" : "written"} />
      <p className="text-sm text-muted-foreground">
        {subjectName}. Saving here updates the bank. A paper that already copied this question keeps that copy.
      </p>
      {program ? (
        <ProgramFields topicId={topicId} topics={topics} marks={marks} program={program} />
      ) : (
        <WrittenFields
          topicId={topicId}
          topics={topics}
          type={type}
          difficulty={difficulty}
          stem={stem}
          marks={marks}
          answerKey={answerKey}
          explanation={explanation}
          options={options}
        />
      )}
      <SubmitButton pendingLabel="Saving…">Save question</SubmitButton>
    </ActionForm>
  )
}

function ProgramFields({
  topicId,
  topics,
  marks,
  program,
}: {
  topicId: string
  topics: Topic[]
  marks: number
  program: Program
}) {
  return (
    <>
      <Field label="Chapter">
        <Select name="topicId" required defaultValue={topicId || topics[0]?.id || ""}>
          {topics.map((topic) => (
            <option key={topic.id} value={topic.id}>
              {topic.chapter} · {topic.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Title">
        <Input name="title" required minLength={2} defaultValue={program.title} className="h-10" />
      </Field>
      <Field label="Question">
        <Textarea name="prompt" required minLength={8} defaultValue={program.prompt} className="min-h-24" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Function name">
          <Input name="function" required defaultValue={program.functionName} className="h-10 font-mono" />
        </Field>
        <Field label="Marks">
          <Input name="marks" type="number" min={1} max={20} required defaultValue={marks} className="h-10 max-w-28" />
        </Field>
      </div>
      <Field label="Sample cases" hint="One case per line: input, a vertical bar, then the expected result.">
        <Textarea name="samples" required defaultValue={casesText(program.samples)} className="min-h-24 font-mono" />
      </Field>
      <Field label="Hidden cases" hint="Optional. Students do not see these.">
        <Textarea name="hidden" defaultValue={casesText(program.hidden)} className="min-h-20 font-mono" />
      </Field>
      <Field label="Sample answer">
        <Textarea name="sample" required minLength={3} defaultValue={program.sample} className="min-h-28 font-mono" />
      </Field>
    </>
  )
}

function WrittenFields({
  topicId,
  topics,
  type,
  difficulty,
  stem,
  marks,
  answerKey,
  explanation,
  options,
}: {
  topicId: string
  topics: Topic[]
  type: "MCQ" | "SHORT" | "DESCRIPTIVE"
  difficulty: string
  stem: string
  marks: number
  answerKey: string
  explanation: string
  options: Option[]
}) {
  const [kind, setKind] = useState(type)
  const [markValue, setMarkValue] = useState(String(marks))
  const padded = [0, 1, 2, 3].map((index) => options[index]?.text ?? "")
  const correct = Math.max(0, options.findIndex((option) => option.isCorrect))
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Chapter">
          <Select name="topicId" defaultValue={topicId}>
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
            name="type"
            value={kind}
            onChange={(event) => setKind(event.target.value as typeof kind)}
          >
            <option value="MCQ">Objective, 4 options</option>
            <option value="SHORT">Short answer</option>
            <option value="DESCRIPTIVE">Long answer</option>
          </Select>
        </Field>
        <Field label="Difficulty">
          <Select name="difficulty" defaultValue={difficulty || "moderate"}>
            <option value="easy">Easy</option>
            <option value="moderate">Moderate</option>
            <option value="hard">Hard</option>
          </Select>
        </Field>
        <Field label="Marks">
          <Input
            name="marks"
            type="number"
            min={1}
            max={20}
            required
            value={markValue}
            onChange={(event) => setMarkValue(event.target.value)}
            className="h-10 max-w-28"
          />
        </Field>
      </div>
      <Field label="Question">
        <Textarea name="stem" required minLength={8} defaultValue={stem} className="min-h-28" />
      </Field>
      {kind === "MCQ" ? (
        <fieldset className="grid gap-3">
          <legend className="text-sm font-medium">Options, and the correct one</legend>
          {padded.map((text, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="radio"
                name="correct"
                value={String(index)}
                defaultChecked={index === correct}
                aria-label={`Option ${String.fromCharCode(65 + index)} is correct`}
              />
              <span className="w-5 text-sm font-medium">{String.fromCharCode(65 + index)}</span>
              <Input name={`option${index}`} required defaultValue={text} className="h-10" />
            </div>
          ))}
        </fieldset>
      ) : (
        <Field label="Answer key">
          <Textarea name="answerKey" required minLength={3} defaultValue={answerKey} className="min-h-24" />
        </Field>
      )}
      <Field label="Explanation" hint="Optional. Shown to teachers while they mark.">
        <Textarea name="explanation" defaultValue={explanation} className="min-h-20" />
      </Field>
    </>
  )
}
