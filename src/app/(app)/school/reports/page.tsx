import { Suspense } from "react"
import { requireActor } from "@/server/auth"
import { schoolOverviewReport } from "@/server/services/reports"
import { formatWhen } from "@/lib/format"

export const metadata = { title: "School reports" }

export default function SchoolReportsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading reports…</p>}>
      <SchoolReports />
    </Suspense>
  )
}

async function SchoolReports() {
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR", "EXAM_CONTROLLER"])
  const report = await schoolOverviewReport(actor)

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-3xl">School reports</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Academic performance summary for the whole school.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium text-muted-foreground">Total students</p>
          <p className="mt-2 text-3xl font-bold">{report.totalStudents}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium text-muted-foreground">Total exams</p>
          <p className="mt-2 text-3xl font-bold">{report.totalExams}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium text-muted-foreground">Average score</p>
          <p className="mt-2 text-3xl font-bold">{report.averageScore.toFixed(1)}%</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium text-muted-foreground">Pass percentage</p>
          <p className="mt-2 text-3xl font-bold">{report.passPercentage.toFixed(1)}%</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.5fr]">
        <div className="space-y-4">
          <h2 className="font-heading text-xl">Top Performers</h2>
          <div className="overflow-hidden rounded-xl border border-border bg-card text-sm">
            {report.topPerformers.map((student, index) => (
              <div key={student.studentId} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-0">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{student.name}</p>
                  <p className="text-xs text-muted-foreground">{student.examsTaken} exams taken</p>
                </div>
                <p className="font-bold">{student.averageScore.toFixed(1)}%</p>
              </div>
            ))}
            {report.topPerformers.length === 0 ? (
              <p className="px-4 py-8 text-center text-muted-foreground">No records yet.</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="font-heading text-xl">Recent Exams</h2>
          <div className="overflow-hidden rounded-xl border border-border bg-card text-sm">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-xs font-medium text-muted-foreground uppercase">
                  <th className="px-4 py-2">Exam</th>
                  <th className="px-4 py-2">Avg. Score</th>
                  <th className="px-4 py-2 text-right">Published</th>
                </tr>
              </thead>
              <tbody>
                {report.recentExams.map((exam) => (
                  <tr key={exam.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-medium">{exam.title}</p>
                      <p className="text-xs text-muted-foreground">{exam.subjectName} · {exam.classLabel}</p>
                    </td>
                    <td className="px-4 py-3 font-medium">{exam.averageScore.toFixed(1)}%</td>
                    <td className="px-4 py-3 text-right text-muted-foreground">{formatWhen(exam.publishedAt)}</td>
                  </tr>
                ))}
                {report.recentExams.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">No exams published yet.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Class-wise performance</h2>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-xs font-medium text-muted-foreground uppercase">
                  <th className="px-3 py-2">Class</th>
                  <th className="px-3 py-2">Avg. Score</th>
                  <th className="px-3 py-2">Pass %</th>
                </tr>
              </thead>
              <tbody>
                {report.classSummaries.map((row) => (
                  <tr key={row.classSectionId} className="border-b border-border last:border-0">
                    <td className="px-3 py-3 font-medium">
                      Class {row.gradeLabel} {row.division}
                    </td>
                    <td className="px-3 py-3">{row.averageScore.toFixed(1)}%</td>
                    <td className="px-3 py-3">{row.passPercentage.toFixed(1)}%</td>
                  </tr>
                ))}
                {report.classSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-8 text-center text-muted-foreground">
                      No results published yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="font-heading text-xl">Subject-wise performance</h2>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-xs font-medium text-muted-foreground uppercase">
                  <th className="px-3 py-2">Subject</th>
                  <th className="px-3 py-2">Avg. Score</th>
                  <th className="px-3 py-2">Pass %</th>
                </tr>
              </thead>
              <tbody>
                {report.subjectSummaries.map((row) => (
                  <tr key={row.subjectId} className="border-b border-border last:border-0">
                    <td className="px-3 py-3 font-medium">{row.name}</td>
                    <td className="px-3 py-3">{row.averageScore.toFixed(1)}%</td>
                    <td className="px-3 py-3">{row.passPercentage.toFixed(1)}%</td>
                  </tr>
                ))}
                {report.subjectSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-8 text-center text-muted-foreground">
                      No results published yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        <h2 className="font-heading text-xl">Detailed student performance</h2>
        {report.classPerformance.map((cls) => (
          <div key={cls.classSectionId} className="space-y-3">
            <h3 className="text-sm font-medium text-muted-foreground">Class {cls.gradeLabel} {cls.division}</h3>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground uppercase">
                    <th className="px-3 py-2 w-16">Roll</th>
                    <th className="px-3 py-2">Student</th>
                    <th className="px-3 py-2 text-right">Avg. Score</th>
                    <th className="px-3 py-2 text-right">Exams</th>
                  </tr>
                </thead>
                <tbody>
                  {cls.students.map((student) => (
                    <tr key={student.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                      <td className="px-3 py-2.5">{student.rollNumber}</td>
                      <td className="px-3 py-2.5 font-medium">{student.name}</td>
                      <td className="px-3 py-2.5 text-right">{student.averageScore.toFixed(1)}%</td>
                      <td className="px-3 py-2.5 text-right">{student.examsTaken}</td>
                    </tr>
                  ))}
                  {cls.students.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-muted-foreground">No students enrolled.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
