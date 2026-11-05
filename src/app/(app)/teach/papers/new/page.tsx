import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { PaperFlow } from "@/components/paper-flow"
import { PaperForm } from "@/components/paper-form"
import { classLabel } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { roleHas } from "@/server/permissions"
import { teacherOfferings, topicsForSubjects } from "@/server/services/academic"

export const metadata = { title: "New paper" }

export default function NewPaperPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <NewPaper />
    </Suspense>
  )
}

async function NewPaper() {
  const actor = await requireActor(["TEACHER", "LAB_INSTRUCTOR"])
  const offerings = await teacherOfferings(actor)
  const subjectIds = [...new Set(offerings.map((row) => row.classSubject.subjectId))]
  const topics = await topicsForSubjects(actor, subjectIds)
  return (
    <div className="space-y-5">
      <div>
        <BackLink href="/teach">Back to today</BackLink>
        <h1 className="mt-2 font-heading text-3xl">New paper</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Generate the draft, then submit it. The examination controller approves it and opens it for the class on the scheduled sitting.
        </p>
      </div>
      <PaperFlow status="NEW" />
      {roleHas(actor.role, "paper.generate") ? (
        <PaperForm
          offerings={offerings.map((row) => ({
            classSectionId: row.classSubject.classSectionId,
            subjectId: row.classSubject.subjectId,
            label: `${classLabel(row.classSubject.classSection.gradeLabel, row.classSubject.classSection.division)} · ${row.classSubject.subject.name}`,
            subjectCode: row.classSubject.subject.code,
          }))}
          topics={topics.map((topic) => ({
            id: topic.id,
            subjectId: topic.subjectId,
            chapter: topic.chapter,
            title: topic.title,
          }))}
        />
      ) : (
        <p className="text-sm text-muted-foreground">Paper generation stays with the subject teacher.</p>
      )}
    </div>
  )
}
