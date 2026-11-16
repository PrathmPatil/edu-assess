import Link from "next/link"
import { Suspense } from "react"
import { createVivaAction } from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { OfferingPicker } from "@/components/offering-picker"
import { RecordFilters } from "@/components/record-filters"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { classLabel } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { teacherOfferings } from "@/server/services/academic"
import { listTeacherVivas } from "@/server/services/viva"

export const metadata = { title: "Viva" }

export default function TeachVivaPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading vivas…</p>}>
      <Vivas />
    </Suspense>
  )
}

async function Vivas() {
  const actor = await requireActor(["TEACHER"])
  let blocked = false
  let templates: Awaited<ReturnType<typeof listTeacherVivas>> = []
  try {
    templates = await listTeacherVivas(actor)
  } catch (error) {
    if (error instanceof AppError && error.code === "FORBIDDEN") blocked = true
    else throw error
  }
  if (blocked) {
    return (
      <div className="max-w-lg">
        <h1 className="font-heading text-3xl">Viva</h1>
        <p className="mt-3 text-sm text-muted-foreground">The school has not turned viva on.</p>
      </div>
    )
  }
  const offerings = await teacherOfferings(actor)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl">Viva</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          A student can leave and resume. Short or off-topic answers are marked uncertain until you approve a score.
        </p>
      </div>
      {templates.length === 0 ? (
        <p className="text-sm text-muted-foreground">No viva is scheduled.</p>
      ) : (
        <RecordFilters
          groupLabel="Subject"
          placeholder="Viva or class"
          columns={["Viva", "Subject", "Class", "Waiting", "Transcript"]}
          items={templates.map((template) => {
            const waiting = template.sessions.filter((session) => session.status === "SUBMITTED").length
            const label = classLabel(template.classSection.gradeLabel, template.classSection.division)
            return {
              id: template.id,
              text: `${template.title} ${template.subject.name} ${label}`,
              group: template.subject.name,
              status: waiting > 0 ? "Waiting for a score" : "No score waiting",
              content: (
                <tr className="border-b border-border/70 last:border-0">
                  <td className="whitespace-nowrap px-3 py-3 font-medium">{template.title}</td>
                  <td className="whitespace-nowrap px-3 py-3">{template.subject.name}</td>
                  <td className="whitespace-nowrap px-3 py-3">{label}</td>
                  <td className="whitespace-nowrap px-3 py-3">{waiting}</td>
                  <td className="px-3 py-3">
                    {template.sessions.length === 0
                      ? "—"
                      : template.sessions.map((session) => (
                          <Link key={session.id} href={`/teach/viva/${session.id}`} className="mr-3 text-primary">
                            {session.status.toLowerCase().replaceAll("_", " ")}
                          </Link>
                        ))}
                  </td>
                </tr>
              ),
            }
          })}
        />
      )}
      <ActionForm action={createVivaAction} className="grid max-w-xl gap-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-heading text-xl">Schedule a viva</h2>
        <OfferingPicker
          offerings={offerings.map((row) => ({
            id: row.id,
            classSectionId: row.classSubject.classSectionId,
            subjectId: row.classSubject.subjectId,
            label: `${classLabel(row.classSubject.classSection.gradeLabel, row.classSubject.classSection.division)} · ${row.classSubject.subject.name}`,
          }))}
        />
        <Field label="Title">
          <Input name="title" required minLength={3} className="h-10" placeholder="Motion oral" />
        </Field>
        <Field label="Prompts" hint="One per line: prompt | marks | expected points">
          <Textarea
            name="prompts"
            required
            className="min-h-28"
            placeholder="State the three equations of motion. | 2 | velocity acceleration displacement"
          />
        </Field>
        <SubmitButton pendingLabel="Scheduling…">Schedule</SubmitButton>
      </ActionForm>
    </div>
  )
}
