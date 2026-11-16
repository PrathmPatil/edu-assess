import Link from "next/link"
import { Suspense } from "react"
import { importStudentsAction } from "@/app/actions"
import { BackLink } from "@/components/back-link"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { requireActor } from "@/server/auth"
import { getWorkspace } from "@/server/services/academic"

export const metadata = { title: "Add students in Excel" }

const COLUMNS = [
  ["Name", "The student’s name."],
  ["Email", "The sign-in address. It cannot already belong to an account."],
  ["Password", "At least 8 characters, with a letter and a number. It is not emailed."],
  ["Class", "The class that receives a paper. Copy it from the Classes sheet in the sample."],
  ["Roll number", "Unique inside that class."],
]

export default function ImportStudentsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <ImportStudents />
    </Suspense>
  )
}

async function ImportStudents() {
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  const workspace = await getWorkspace(actor)
  return (
    <div className="space-y-5">
      <div>
        <BackLink href="/school/people">Back to people</BackLink>
        <h1 className="mt-2 font-heading text-3xl">Add students in Excel</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Download the sample, replace the example row, and upload it. Every row becomes a student in the class on that row. If any row is wrong, no student from the file is added.
        </p>
      </div>
      {workspace.canManagePeople ? (
        <div className="grid max-w-2xl gap-6">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              nativeButton={false}
              render={<Link href="/api/people/students-template" />}
              variant="outline"
              className="h-10 px-4"
            >
              Download the sample
            </Button>
            <p className="text-sm text-muted-foreground">
              {workspace.classes.length === 0
                ? "Add a class in Academics before the Class column can match."
                : `The Classes sheet lists ${workspace.classes.length} ${workspace.classes.length === 1 ? "class" : "classes"}.`}
            </p>
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/40 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Column</th>
                  <th className="px-3 py-2 font-medium">What to enter</th>
                </tr>
              </thead>
              <tbody>
                {COLUMNS.map(([column, detail]) => (
                  <tr key={column} className="border-b border-border/70 last:border-0">
                    <td className="whitespace-nowrap px-3 py-2 font-medium">{column}</td>
                    <td className="px-3 py-2 text-muted-foreground">{detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ActionForm action={importStudentsAction} className="grid max-w-lg gap-4">
            <Field label="Filled sheet" hint="Use the sample as .xlsx, or a .csv with the same headings. Up to 300 students.">
              <Input name="file" type="file" accept=".xlsx,.csv,text/csv" required className="h-10" />
            </Field>
            <SubmitButton pendingLabel="Adding students…">Add students</SubmitButton>
          </ActionForm>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Your role can see people, and only a school admin can add them.</p>
      )}
    </div>
  )
}
