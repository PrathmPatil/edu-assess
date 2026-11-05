import Link from "next/link"
import { ProgrammingQuestionCard } from "@/components/programming-question-card"
import { RecordFilters } from "@/components/record-filters"
import { SetProgrammingForm } from "@/components/set-programming-form"
import { StatusPill } from "@/components/status-pill"
import { EXAM_STATUS_LABEL, classLabel } from "@/lib/labels"
import { PROGRAMMING_MARKS } from "@/server/programming-catalog"
import type { ProgrammingClassPaper, ProgrammingDesk } from "@/server/services/programming"

export function ProgrammingDeskView({
  desk,
  audience,
  showSamples,
  linkFor,
  solveFor,
}: {
  desk: ProgrammingDesk
  audience: "school" | "teach" | "control"
  showSamples: boolean
  linkFor?: (paper: ProgrammingClassPaper) => string | null
  solveFor?: (paper: ProgrammingClassPaper) => string | null
}) {
  const alreadySet = desk.papers.every((paper) => paper.examId)
  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-3xl">Programming Language</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          The same practice paper for Class 9 A and Class 10 A. {desk.questions.length} programs, {desk.totalMarks} marks, {desk.durationMinutes} minutes.
          {desk.yearName ? ` Academic year ${desk.yearName}.` : ""}
        </p>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          {audience === "teach"
            ? "A school admin stores this set. After you are assigned, open the draft and send it for review."
            : audience === "control"
              ? "These stay drafts until a teacher sends them for review. Approval freezes the questions. When you open the paper, you choose copy and paste, camera, microphone, and tab checks."
              : "Setting the paper stores these questions for both classes. The sample under each question is the answer key. The server does not run Python."}
        </p>
      </div>

      <RecordFilters
        groupLabel="Class"
        listClassName="grid gap-3 sm:grid-cols-2"
        placeholder="Class or teacher"
        items={desk.papers.map((paper) => {
          const href = paper.examId ? linkFor?.(paper) ?? null : null
          const solve = paper.examId ? solveFor?.(paper) ?? null : null
          const label = classLabel(paper.gradeLabel, paper.division)
          const teachers = paper.teachers.length > 0 ? paper.teachers.map((teacher) => teacher.name).join(", ") : "No teacher assigned yet"
          return {
            id: paper.gradeLabel,
            text: `${label} ${paper.title} ${teachers}`,
            group: label,
            status: paper.status ? EXAM_STATUS_LABEL[paper.status] ?? paper.status : "Not set",
            content: (
              <li>
                <article className="h-full rounded-xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-xl">{label}</h2>
                      <p className="text-sm text-muted-foreground">{paper.title}</p>
                    </div>
                    {paper.status ? <StatusPill value={paper.status} /> : <span className="text-xs text-muted-foreground">Not set yet</span>}
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {paper.teachers.length > 0 ? `Assigned to ${teachers}.` : "No teacher assigned yet."}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-3">
                    {solve ? (
                      <Link href={solve} className="text-sm text-primary">
                        Open the coding test
                      </Link>
                    ) : null}
                    {href ? (
                      <Link href={href} className="text-sm text-primary">
                        Open the {label} paper
                      </Link>
                    ) : null}
                  </div>
                </article>
              </li>
            ),
          }
        })}
      />

      {desk.canSet ? (
        <SetProgrammingForm teachers={desk.teachers} alreadySet={alreadySet} />
      ) : null}

      <section className="space-y-4">
        <h2 className="font-heading text-2xl">Questions</h2>
        <p className="text-sm text-muted-foreground">Titles only. Open one to read the prompt, cases, and sample.</p>
        <RecordFilters
          placeholder="Question title or prompt"
          listClassName="space-y-2"
          items={desk.questions.map((question, index) => ({
            id: question.chapter,
            text: `${question.title} ${question.prompt} ${question.rule}`,
            content: (
              <ProgrammingQuestionCard
                index={index + 1}
                marks={PROGRAMMING_MARKS}
                title={question.title}
                prompt={question.prompt}
                rule={question.rule}
                examples={question.examples}
                cases={question.cases}
                sample={showSamples ? question.sample : undefined}
              />
            ),
          }))}
        />
      </section>
    </div>
  )
}
