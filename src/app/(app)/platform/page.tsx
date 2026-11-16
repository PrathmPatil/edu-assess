import Link from "next/link"
import { Suspense } from "react"
import { RecordFilters } from "@/components/record-filters"
import { StatusPill } from "@/components/status-pill"
import { Button } from "@/components/ui/button"
import { ORG_STATUS_LABEL } from "@/lib/labels"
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
      <RecordFilters
        groupLabel="Board"
        placeholder="School, city, or code"
        columns={["School", "Place", "Board", "People", "Papers", "Status"]}
        items={schools.map((school) => {
          const place = `${school.code} · ${school.city || "City not set"}`
          return {
            id: school.id,
            text: `${school.name} ${place} ${school.board} ${school.staffCount} ${school.studentCount}`,
            group: school.board,
            status: ORG_STATUS_LABEL[school.status] ?? school.status,
            content: (
              <tr className="border-b border-border/70 last:border-0">
                <td className="whitespace-nowrap px-3 py-3">
                  <Link href={`/platform/schools/${school.id}`} className="font-medium text-primary">
                    {school.name}
                  </Link>
                </td>
                <td className="whitespace-nowrap px-3 py-3">{place}</td>
                <td className="whitespace-nowrap px-3 py-3">{school.board}</td>
                <td className="whitespace-nowrap px-3 py-3">
                  {school.staffCount} staff · {school.studentCount} students
                </td>
                <td className="whitespace-nowrap px-3 py-3">{school.examCount}</td>
                <td className="whitespace-nowrap px-3 py-3">
                  <StatusPill value={school.status} />
                </td>
              </tr>
            ),
          }
        })}
      />
    </div>
  )
}
