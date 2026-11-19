import Link from "next/link"
import { Suspense } from "react"
import { createPracticalAction } from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { OfferingPicker } from "@/components/offering-picker"
import { RecordFilters } from "@/components/record-filters"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { classLabel } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { teacherOfferings } from "@/server/services/academic"
import { listTeacherPracticals } from "@/server/services/practicals"

export const metadata = { title: "Practicals" }

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading practicals…</p>}>
      <Practicals />
    </Suspense>
  )
}

async function Practicals() {
  const actor = await requireActor(["TEACHER", "LAB_INSTRUCTOR"])
  let blocked = false
  let tasks: Awaited<ReturnType<typeof listTeacherPracticals>> = []
  try {
    tasks = await listTeacherPracticals(actor)
  } catch (error) {
    if (error instanceof AppError && error.code === "FORBIDDEN") blocked = true
    else throw error
  }
  if (blocked) {
    return (
      <div className="max-w-lg">
        <h1 className="font-heading text-3xl">Practicals</h1>
        <p className="mt-3 text-sm text-muted-foreground">The school has not turned practicals on.</p>
      </div>
    )
  }
  const offerings = await teacherOfferings(actor)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl">Practicals</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Students write assignments and print statements. The checker compares output. It does not run general programs.
        </p>
      </div>
      {tasks.length === 0 ? (
        <p className="text-sm text-muted-foreground">No practical is set.</p>
      ) : (
        <RecordFilters
          groupLabel="Subject"
          placeholder="Practical or class"
          columns={["Practical", "Subject", "Class", "Submissions"]}
          items={tasks.map((task) => {
            const label = classLabel(task.classSection.gradeLabel, task.classSection.division)
            return {
              id: task.id,
              text: `${task.title} ${task.subject.name} ${label}`,
              group: task.subject.name,
              status: task.submissions.length > 0 ? "Has submissions" : "No submissions",
              content: (
                <tr className="border-b border-border/70 last:border-0">
                  <td className="whitespace-nowrap px-3 py-3">
                    <Link href={`/teach/practicals/${task.id}`} className="font-medium text-primary">
                      {task.title}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">{task.subject.name}</td>
                  <td className="whitespace-nowrap px-3 py-3">{label}</td>
                  <td className="whitespace-nowrap px-3 py-3">{task.submissions.length}</td>
                </tr>
              ),
            }
          })}
        />
      )}
      <ActionForm action={createPracticalAction} className="grid max-w-xl gap-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-heading text-xl">New practical</h2>
        <OfferingPicker
          offerings={offerings.map((row) => ({
            id: row.id,
            classSectionId: row.classSubject.classSectionId,
            subjectId: row.classSubject.subjectId,
            label: `${classLabel(row.classSubject.classSection.gradeLabel, row.classSubject.classSection.division)} · ${row.classSubject.subject.name}`,
          }))}
        />
        <Field label="Title">
          <Input name="title" required minLength={3} className="h-10" />
        </Field>
        <Field label="Brief">
          <Textarea name="brief" required minLength={8} className="min-h-20" />
        </Field>
        <Field label="Starter code">
          <Textarea name="starterCode" className="min-h-20 font-mono text-xs" placeholder={"distance = 2 * 3\nprint(distance)"} />
        </Field>
        <Field label="Expected output">
          <Textarea name="expectedOutput" required className="min-h-16 font-mono text-xs" />
        </Field>
        <Field label="Test cases (Optional)" hint="One per line: input1, input2 | expected_output">
          <Textarea name="testCases" className="min-h-20 font-mono text-xs" placeholder={"10, 20 | 30\n5, 5 | 10"} />
        </Field>
        <SubmitButton pendingLabel="Saving…">Create practical</SubmitButton>
      </ActionForm>
    </div>
  )
}
