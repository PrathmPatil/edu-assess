import Link from "next/link"
import { Suspense } from "react"
import { PeopleTable } from "@/components/people-table"
import { Button } from "@/components/ui/button"
import { StudentPath } from "@/components/student-path"
import { ROLE_LABEL, classLabel } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { getWorkspace, listPeople } from "@/server/services/academic"

export const metadata = { title: "People" }

export default function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; status?: string; q?: string; imported?: string }>
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading people…</p>}>
      <People searchParams={searchParams} />
    </Suspense>
  )
}

async function People({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; status?: string; q?: string; imported?: string }>
}) {
  const params = await searchParams
  const imported = Number(params.imported)
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  const [people, workspace] = await Promise.all([listPeople(actor), getWorkspace(actor)])
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl">People</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            A school admin adds a student here, into a class, or uploads many students from the Excel sample. That class is who receives a paper when the examination controller opens it. The status switch turns sign-in on or off. Delete removes the person from the school.
          </p>
        </div>
        {workspace.canManagePeople ? (
          <div className="flex flex-wrap gap-2">
            <Button
              nativeButton={false}
              render={<Link href="/school/people/import" />}
              variant="outline"
              className="h-10 px-4"
            >
              Add students in Excel
            </Button>
            <Button nativeButton={false} render={<Link href="/school/people/new" />} className="h-10 px-4">
              Add person
            </Button>
          </div>
        ) : null}
      </div>
      {Number.isInteger(imported) && imported > 0 ? (
        <p role="status" className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
          Added {imported} {imported === 1 ? "student" : "students"}. They can sign in with the email and password from the sheet.
        </p>
      ) : null}
      <StudentPath audience="school" />
      {people.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          No one else is in this school yet.
        </p>
      ) : (
        <PeopleTable
          initialQuery={params.q ?? ""}
          initialRole={params.role ?? "all"}
          initialStatus={params.status ?? "all"}
          canManage={workspace.canManagePeople}
          classes={workspace.classes.map((item) => ({
            id: item.id,
            label: `${classLabel(item.gradeLabel, item.division)} · ${item.academicYear.name}`,
          }))}
          rows={people.map((row) => {
            const seat = workspace.enrollments.find((enrollment) => enrollment.studentId === row.userId)
            return {
              id: row.id,
              userId: row.userId,
              name: row.user.name,
              email: row.user.email,
              role: row.role,
              roleLabel: ROLE_LABEL[row.role] ?? row.role,
              status: row.user.status === "ACTIVE" ? "Active" : "Deactivated",
              classSectionId: seat?.classSectionId ?? "",
              className: seat ? classLabel(seat.classSection.gradeLabel, seat.classSection.division) : "",
              rollNumber: seat?.rollNumber ?? "",
              self: row.userId === actor.userId,
            }
          })}
        />
      )}
    </div>
  )
}
