import Link from "next/link"
import { Suspense } from "react"
import { StatusPill } from "@/components/status-pill"
import { requireActor } from "@/server/auth"
import { getWorkspace } from "@/server/services/academic"
import { listExams } from "@/server/services/exams"

export const metadata = { title: "School setup" }

export default function SchoolHomePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the school…</p>}>
      <SchoolHome />
    </Suspense>
  )
}

async function SchoolHome() {
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  const [workspace, exams] = await Promise.all([getWorkspace(actor), listExams(actor)])
  const { organization, years, classes, offerings, enrollments } = workspace
  const checks = [
    { label: "Academic year", done: years.length > 0, href: "/school/academics" },
    { label: "Class", done: classes.length > 0, href: "/school/academics" },
    { label: "Subject offered", done: offerings.length > 0, href: "/school/academics" },
    {
      label: "Teacher assigned",
      done: offerings.some((offering) => offering.teacherAssignments.length > 0),
      href: "/school/academics",
    },
    { label: "Student enrolled", done: enrollments.length > 0, href: "/school/people" },
    { label: "Paper in the school", done: exams.length > 0, href: "/school/exams" },
  ]
  const ready = checks.filter((item) => item.done).length
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl">{organization.name}</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            {organization.board}
            {organization.city ? ` · ${organization.city}` : ""}. Setup can continue while the school is pending. An exam can open only after the school is active.
          </p>
        </div>
        <StatusPill value={organization.status} />
      </div>
      <p className="text-sm text-muted-foreground">
        {ready} of {checks.length} setup steps are in place.
      </p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {checks.map((item) => (
          <li key={item.label}>
            <Link href={item.href} className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 hover:bg-accent">
              <span>{item.label}</span>
              <span className="text-sm text-muted-foreground">{item.done ? "Done" : "Needed"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
