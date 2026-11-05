import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { PersonForm } from "@/components/person-form"
import { classLabel } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { getWorkspace } from "@/server/services/academic"

export const metadata = { title: "Add a person" }

export default function NewPersonPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <NewPerson />
    </Suspense>
  )
}

async function NewPerson() {
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  const workspace = await getWorkspace(actor)
  return (
    <div className="space-y-5">
      <div>
        <BackLink href="/school/people">Back to people</BackLink>
        <h1 className="mt-2 font-heading text-3xl">Add a person</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          For a student, choose Student, then the class and a roll number. That creates the sign-in and places them in the class. They receive a paper when the examination controller opens it for that class.
        </p>
      </div>
      {workspace.canManagePeople ? (
        <PersonForm
          classes={workspace.classes.map((item) => ({
            id: item.id,
            label: `${classLabel(item.gradeLabel, item.division)} · ${item.academicYear.name}`,
          }))}
          students={workspace.students.map((student) => ({ id: student.id, name: student.name }))}
        />
      ) : (
        <p className="text-sm text-muted-foreground">Your role can see people, and only a school admin can add them.</p>
      )}
    </div>
  )
}
