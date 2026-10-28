import { Suspense } from "react"
import { GradingQueue } from "@/components/grading-queue"

export const metadata = { title: "Marking" }

export default function ControlGradingPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the queue…</p>}>
      <GradingQueue basePath="/control/grading" />
    </Suspense>
  )
}
