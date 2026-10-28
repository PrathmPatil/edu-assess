import { Suspense } from "react"
import { PaperSheet } from "@/components/paper-sheet"
import { orNotFound } from "@/lib/load"
import { requireActor } from "@/server/auth"
import { getExamAuthoring } from "@/server/services/exams"

export const metadata = { title: "Student sheet" }

export function PrintPaper({
  params,
  roles,
}: {
  params: Promise<{ id: string }>
  roles: ("TEACHER" | "LAB_INSTRUCTOR" | "EXAM_CONTROLLER")[]
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Preparing the sheet…</p>}>
      <Sheet params={params} roles={roles} />
    </Suspense>
  )
}

async function Sheet({
  params,
  roles,
}: {
  params: Promise<{ id: string }>
  roles: ("TEACHER" | "LAB_INSTRUCTOR" | "EXAM_CONTROLLER")[]
}) {
  const { id } = await params
  const actor = await requireActor(roles)
  const exam = await orNotFound(() => getExamAuthoring(actor, id))
  return <PaperSheet exam={exam} author={false} revealKey={false} />
}
