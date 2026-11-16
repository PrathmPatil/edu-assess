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
              ? "These stay drafts until a teacher sends them for review. Approval freezes the questions. When you open the paper, you choose copy and paste, camera, microphone, a tab note, and whole-screen share."
              : "Setting the paper stores these questions for both classes. The sample under each question is the answer key. The server does not run Python."}
        </p>
      </div>

      <RecordFilters
        groupLabel="Class"
        placeholder="Class or teacher"
        columns={["Class", "Paper", "Teacher", "Status", "Open"]}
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
              <tr className="border-b border-border/70 last:border-0">
                <td className="whitespace-nowrap px-3 py-3 font-medium">{label}</td>
                <td className="whitespace-nowrap px-3 py-3">{paper.title}</td>
                <td className="px-3 py-3">{teachers}</td>
                <td className="whitespace-nowrap px-3 py-3">
                  {paper.status ? <StatusPill value={paper.status} /> : "Not set"}
                </td>
                <td className="whitespace-nowrap px-3 py-3">
                  {solve ? (
                    <Link href={solve} className="mr-3 text-primary">
                      Coding test
                    </Link>
                  ) : null}
                  {href ? (
                    <Link href={href} className="text-primary">
                      Paper
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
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
