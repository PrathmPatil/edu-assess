import { Suspense } from "react"
import { ActivityList } from "@/components/activity-list"

export const metadata = { title: "Platform activity" }

export default function PlatformActivityPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading activity…</p>}>
      <div className="space-y-4">
        <h1 className="font-heading text-3xl">Platform activity</h1>
        <ActivityList />
      </div>
    </Suspense>
  )
}
