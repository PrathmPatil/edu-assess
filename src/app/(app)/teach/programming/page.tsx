import { Suspense } from "react"
import { ProgrammingDeskView } from "@/components/programming-desk"
import { requireActor } from "@/server/auth"
import { programmingDesk } from "@/server/services/programming"

export const metadata = { title: "Programming Language" }

export default function TeachProgrammingPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the programming paper…</p>}>
      <TeachProgramming />
    </Suspense>
  )
}

async function TeachProgramming() {
  const actor = await requireActor(["TEACHER", "LAB_INSTRUCTOR"])
  const desk = await programmingDesk(actor)
  return (
    <ProgrammingDeskView
      desk={desk}
      audience="teach"
      showSamples
      linkFor={(paper) => (paper.assignedToYou && paper.examId ? `/teach/papers/${paper.examId}` : null)}
      solveFor={(paper) => (paper.assignedToYou && paper.examId ? `/teach/programming/solve/${paper.examId}` : null)}
    />
  )
}
