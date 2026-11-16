import Link from "next/link"
import { Suspense } from "react"
import { ExamList } from "@/components/exam-list"
import { RecordFilters } from "@/components/record-filters"
import { classLabel } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { teacherOfferings } from "@/server/services/academic"
import { listExams } from "@/server/services/exams"
import { listGradingQueue } from "@/server/services/grading"

export const metadata = { title: "Today" }

export default function TeachHomePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading your classes…</p>}>
      <TeachHome />
    </Suspense>
  )
}

async function TeachHome() {
  const actor = await requireActor(["TEACHER", "LAB_INSTRUCTOR"])
  const [offerings, exams, queue] = await Promise.all([
    teacherOfferings(actor),
    listExams(actor),
    listGradingQueue(actor),
  ])
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl">Today</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Generate a paper, submit it for approval, and the examination controller opens it for the class. You are notified at each step.
        </p>
      </div>
      <Link href="/teach/grading" className="block rounded-xl border border-border bg-card px-4 py-3 hover:bg-accent">
        <p className="font-medium">
          {queue.length === 0 ? "Marking queue is clear" : `${queue.length} script${queue.length === 1 ? "" : "s"} to confirm`}
        </p>
        <p className="text-sm text-muted-foreground">Suggestions stay labelled until you save the official mark.</p>
      </Link>
      <section className="space-y-2">
        <h2 className="font-heading text-xl">Your classes</h2>
        {offerings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No class is assigned to you yet.</p>
        ) : (
          <RecordFilters
            groupLabel="Subject"
            placeholder="Class or subject"
            columns={["Class", "Subject"]}
            items={offerings.map((row) => {
              const label = classLabel(row.classSubject.classSection.gradeLabel, row.classSubject.classSection.division)
              return {
                id: row.id,
                text: `${label} ${row.classSubject.subject.name}`,
                group: row.classSubject.subject.name,
                content: (
                  <tr className="border-b border-border/70 last:border-0">
                    <td className="whitespace-nowrap px-3 py-3">{label}</td>
                    <td className="whitespace-nowrap px-3 py-3">{row.classSubject.subject.name}</td>
                  </tr>
                ),
              }
            })}
          />
        )}
      </section>
      <section className="space-y-3">
        <h2 className="font-heading text-xl">Papers</h2>
        <p className="text-sm">
          <Link href="/teach/programming" className="text-primary">
            Programming Language
          </Link>{" "}
          is the shared practice paper for Class 9 and Class 10.
        </p>
        <ExamList exams={exams} hrefFor={(exam) => `/teach/papers/${exam.id}`} />
      </section>
    </div>
  )
}
