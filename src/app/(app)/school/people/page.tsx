import Link from "next/link"
import { Suspense } from "react"
import { deactivateAction } from "@/app/actions"
import { ActionForm, SubmitButton } from "@/components/forms"
import { Button } from "@/components/ui/button"
import { RecordFilters } from "@/components/record-filters"
import { StudentPath } from "@/components/student-path"
import { ROLE_LABEL, classLabel } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { getWorkspace, listPeople } from "@/server/services/academic"

export const metadata = { title: "People" }

export default function PeoplePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading people…</p>}>
      <People />
    </Suspense>
  )
}

async function People() {
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  const [people, workspace] = await Promise.all([listPeople(actor), getWorkspace(actor)])
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl">People</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            A school admin adds a student here, into a class. That class is who receives a paper when the examination controller opens it. Deactivating someone stops their sign-in.
          </p>
        </div>
        {workspace.canManagePeople ? (
          <Button nativeButton={false} render={<Link href="/school/people/new" />} className="h-10 px-4">
            Add person
          </Button>
        ) : null}
      </div>
      <StudentPath audience="school" />
      {people.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          No one else is in this school yet.
        </p>
      ) : (
        <RecordFilters
          groupLabel="Role"
          placeholder="Name, email, or class"
          listClassName="space-y-2"
          items={people.map((row) => {
            const role = ROLE_LABEL[row.role] ?? row.role
            const active = row.user.status === "ACTIVE"
            const seat = workspace.enrollments.find((enrollment) => enrollment.studentId === row.userId)
            const placed = seat
              ? `${classLabel(seat.classSection.gradeLabel, seat.classSection.division)} · roll ${seat.rollNumber}`
              : row.role === "STUDENT"
                ? "Not in a class yet"
                : ""
            return {
              id: row.id,
              text: `${row.user.name} ${row.user.email} ${role} ${placed}`,
              group: role,
              status: active ? "Active" : "Deactivated",
              content: (
                <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
                  <div>
                    <p className="font-medium">{row.user.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {row.user.email} · {role}
                      {placed ? ` · ${placed}` : ""}
                      {active ? "" : " · Deactivated"}
                    </p>
                  </div>
                  {workspace.canManagePeople && active && row.userId !== actor.userId ? (
                    <ActionForm action={deactivateAction} confirm={`Deactivate ${row.user.name}? They will not be able to sign in.`}>
                      <input type="hidden" name="userId" value={row.userId} />
                      <SubmitButton variant="outline" pendingLabel="Deactivating…">
                        Deactivate
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                </li>
              ),
            }
          })}
        />
      )}
    </div>
  )
}
