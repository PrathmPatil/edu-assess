import { Suspense } from "react"
import { ProgrammingDeskView } from "@/components/programming-desk"
import { requireActor } from "@/server/auth"
import { programmingDesk } from "@/server/services/programming"

export const metadata = { title: "Programming Language" }

export default function ControlProgrammingPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the programming paper…</p>}>
      <ControlProgramming />
    </Suspense>
  )
}

async function ControlProgramming() {
  const actor = await requireActor(["EXAM_CONTROLLER"])
  const desk = await programmingDesk(actor)
  return (
    <ProgrammingDeskView
      desk={desk}
      audience="control"
      showSamples
      linkFor={(paper) => (paper.examId ? `/control/exams/${paper.examId}` : null)}
      solveFor={(paper) => (paper.examId ? `/control/programming/solve/${paper.examId}` : null)}
    />
  )
}
