import Link from "next/link"
import { Suspense } from "react"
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
        <Link href="/school/people" className="text-sm text-primary">
          Back to people
        </Link>
        <h1 className="mt-2 font-heading text-3xl">Add a person</h1>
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
