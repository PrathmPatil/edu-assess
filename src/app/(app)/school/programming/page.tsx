import { Suspense } from "react"
import { ProgrammingDeskView } from "@/components/programming-desk"
import { requireActor } from "@/server/auth"
import { programmingDesk } from "@/server/services/programming"

export const metadata = { title: "Programming Language" }

export default function SchoolProgrammingPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the programming paper…</p>}>
      <SchoolProgramming />
    </Suspense>
  )
}

async function SchoolProgramming() {
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  const desk = await programmingDesk(actor)
  return (
    <ProgrammingDeskView
      desk={desk}
      audience="school"
      showSamples={actor.role !== "PRINCIPAL"}
      solveFor={(paper) => (paper.examId ? `/school/programming/solve/${paper.examId}` : null)}
    />
  )
}
