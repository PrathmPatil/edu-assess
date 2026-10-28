import { Suspense } from "react"
import { AuditList } from "@/components/audit-list"

export const metadata = { title: "School audit" }

export default function SchoolAuditPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading audit…</p>}>
      <div className="space-y-4">
        <h1 className="font-heading text-3xl">School audit</h1>
        <AuditList />
      </div>
    </Suspense>
  )
}
