import { notFound } from "next/navigation"
import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { activateSchoolAction, archiveSchoolAction, suspendSchoolAction } from "@/app/actions"
import { ActionForm, SubmitButton } from "@/components/forms"
import { StatusPill } from "@/components/status-pill"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { formatWhen } from "@/lib/format"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { getSchool } from "@/server/services/platform"

export default function SchoolDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading school…</p>}>
      <SchoolDetail params={params} />
    </Suspense>
  )
}

async function SchoolDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const actor = await requireActor(["SUPERADMIN"])
  let school: Awaited<ReturnType<typeof getSchool>>
  try {
    school = await getSchool(actor, id)
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound()
    throw error
  }
  return (
      <div className="space-y-6">
        <BackLink href="/platform">Back to schools</BackLink>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-heading text-3xl">{school.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {school.code} · {school.slug} · {school.city || "City not set"} · {school.board}
            </p>
          </div>
          <StatusPill value={school.status} />
        </div>
        <dl className="grid grid-cols-3 gap-3">
          {[
            ["Staff", school.staffCount],
            ["Students", school.studentCount],
            ["Papers", school.examCount],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-xl border border-border bg-card p-4">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-heading text-3xl">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">
          Created {formatWhen(school.createdAt, school.timezone)}. Names of students are not shown on the platform.
        </p>
        {school.status !== "ACTIVE" && school.status !== "ARCHIVED" ? (
          <ActionForm action={activateSchoolAction}>
            <input type="hidden" name="schoolId" value={school.id} />
            <SubmitButton>Activate school</SubmitButton>
          </ActionForm>
        ) : null}
        {school.status === "ACTIVE" || school.status === "PENDING_SETUP" ? (
          <ActionForm action={suspendSchoolAction} className="max-w-lg space-y-2">
            <input type="hidden" name="schoolId" value={school.id} />
            <Label htmlFor="suspend-reason">Suspend the school</Label>
            <Textarea id="suspend-reason" name="reason" required minLength={8} placeholder="Why is access being stopped?" />
            <SubmitButton variant="destructive" pendingLabel="Suspending…">
              Suspend school
            </SubmitButton>
          </ActionForm>
        ) : null}
        {school.status !== "ARCHIVED" ? (
          <ActionForm action={archiveSchoolAction} className="max-w-lg space-y-2">
            <input type="hidden" name="schoolId" value={school.id} />
            <Label htmlFor="archive-reason">Archive the school</Label>
            <Textarea id="archive-reason" name="reason" required minLength={8} placeholder="Why is this school being archived?" />
            <SubmitButton variant="outline">Archive</SubmitButton>
          </ActionForm>
        ) : null}
      </div>
  )
}
