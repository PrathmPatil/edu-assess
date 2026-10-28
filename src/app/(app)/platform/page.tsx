import Link from "next/link"
import { Suspense } from "react"
import { StatusPill } from "@/components/status-pill"
import { Button } from "@/components/ui/button"
import { requireActor } from "@/server/auth"
import { getPlatformUsage, listSchools } from "@/server/services/platform"

export const metadata = { title: "Schools" }

export default function PlatformPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading schools…</p>}>
      <PlatformHome />
    </Suspense>
  )
}

async function PlatformHome() {
  const actor = await requireActor(["SUPERADMIN"])
  const [usage, schools] = await Promise.all([getPlatformUsage(actor), listSchools(actor)])
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl">Schools</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            You can create and suspend schools. Student scripts stay inside the school workspace.
          </p>
        </div>
        <Button nativeButton={false} render={<Link href="/platform/schools/new" />} className="h-10 px-4">
          New school
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Schools", usage.schools],
          ["Active", usage.active],
          ["Suspended", usage.suspended],
          ["Live exams", usage.liveExams],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border bg-card p-4">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-heading text-3xl">{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="space-y-3">
        {schools.map((school) => (
          <li key={school.id}>
            <Link href={`/platform/schools/${school.id}`} className="block rounded-xl border border-border bg-card p-4 hover:bg-accent">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-heading text-xl">{school.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {school.code} · {school.city || "City not set"} · {school.board}
                  </p>
                </div>
                <StatusPill value={school.status} />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {school.staffCount} staff · {school.studentCount} students · {school.examCount} papers
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
