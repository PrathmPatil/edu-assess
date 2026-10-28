import { Suspense } from "react"
import { ExamList } from "@/components/exam-list"
import { requireActor } from "@/server/auth"
import { listExams } from "@/server/services/exams"

export const metadata = { title: "Exams" }

export default function SchoolExamsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading exams…</p>}>
      <SchoolExams />
    </Suspense>
  )
}

async function SchoolExams() {
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  const exams = await listExams(actor)
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-3xl">Exams</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Status and counts only. Answer keys stay with the teacher and the examination controller.
        </p>
      </div>
      <ExamList exams={exams} />
    </div>
  )
}
