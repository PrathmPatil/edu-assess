import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { PaperSheet } from "@/components/paper-sheet"
import { orNotFound } from "@/lib/load"
import { requireActor } from "@/server/auth"
import { getExamAuthoring } from "@/server/services/exams"

export const metadata = { title: "Student sheet" }

export function PrintPaper({
  params,
  roles,
  backBase,
}: {
  params: Promise<{ id: string }>
  roles: ("TEACHER" | "LAB_INSTRUCTOR" | "EXAM_CONTROLLER")[]
  backBase: string
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Preparing the sheet…</p>}>
      <Sheet params={params} roles={roles} backBase={backBase} />
    </Suspense>
  )
}

async function Sheet({
  params,
  roles,
  backBase,
}: {
  params: Promise<{ id: string }>
  roles: ("TEACHER" | "LAB_INSTRUCTOR" | "EXAM_CONTROLLER")[]
  backBase: string
}) {
  const { id } = await params
  const actor = await requireActor(roles)
  const exam = await orNotFound(() => getExamAuthoring(actor, id))
  return (
    <div className="space-y-4">
      <BackLink href={`${backBase}/${id}`}>Back to the paper</BackLink>
      <PaperSheet exam={exam} author={false} revealKey={false} />
    </div>
  )
}
