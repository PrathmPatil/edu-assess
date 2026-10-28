import { Suspense } from "react"
import { AuditList } from "@/components/audit-list"

export const metadata = { title: "Platform audit" }

export default function PlatformAuditPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading audit…</p>}>
      <div className="space-y-4">
        <h1 className="font-heading text-3xl">Platform audit</h1>
        <p className="max-w-xl text-sm text-muted-foreground">
          School creation, activation, suspension, and archive. Grade changes stay in the school audit.
        </p>
        <AuditList />
      </div>
    </Suspense>
  )
}
