import { Suspense } from "react"
import { AuditList } from "@/components/audit-list"

export const metadata = { title: "Exam audit" }

export default function ControlAuditPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading audit…</p>}>
      <div className="space-y-4">
        <h1 className="font-heading text-3xl">Exam audit</h1>
        <AuditList />
      </div>
    </Suspense>
  )
}
