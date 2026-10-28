import { Suspense } from "react"
import { GradeReview } from "@/components/grade-review"

export const metadata = { title: "Script" }

export default function ControlGradePage({ params }: { params: Promise<{ attemptId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the script…</p>}>
      <Review params={params} />
    </Suspense>
  )
}

async function Review({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params
  return <GradeReview attemptId={attemptId} backHref="/control/grading" />
}
