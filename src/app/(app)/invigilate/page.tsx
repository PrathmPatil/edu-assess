import Link from "next/link"
import { Suspense } from "react"
import { RecordFilters } from "@/components/record-filters"
import { StudentPreviews } from "@/components/student-previews"
import { requireActor } from "@/server/auth"
import { listLiveSittings } from "@/server/services/invigilation"
import { formatWhen } from "@/lib/format"
import { ATTEMPT_STATUS_LABEL } from "@/lib/labels"
import { sittingNotes } from "@/lib/sitting"

export const metadata = { title: "Sitting" }

export default function InvigilatePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the sitting…</p>}>
      <Sitting />
    </Suspense>
  )
}

async function Sitting() {
  const actor = await requireActor(["INVIGILATOR", "EXAM_CONTROLLER"])
  const exams = await listLiveSittings(actor)
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-3xl">Sitting</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Who has started, who has submitted, and the live screen or camera preview when the examiner required one. Question papers and answer keys are not on this desk.
        </p>
      </div>
      {exams.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          No exam is live.
        </p>
      ) : (
        <RecordFilters
          groupLabel="Subject"
          placeholder="Paper, class, or student"
          items={exams.map((exam) => {
            const checks = sittingNotes(exam.rules).length === 0
              ? "Copy and paste, the camera, the microphone, tab changes, and screen share are open."
              : sittingNotes(exam.rules).map((note) => note.title).join(" · ")
            const names = exam.students.map((student) => student.name).join(" ")
            return {
              id: exam.id,
              text: `${exam.title} ${exam.subjectName} ${exam.classLabel} ${names}`,
              group: exam.subjectName,
              content: (
                <li>
                  <section className="rounded-xl border border-border bg-card p-4">
                    <h2 className="font-heading text-xl">{exam.title}</h2>
                    <p className="text-sm text-muted-foreground">
                      {exam.subjectName} · {exam.classLabel}
                      {exam.scheduledCloseAt ? ` · closes ${formatWhen(exam.scheduledCloseAt)}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">{checks}</p>
                    <div className="mt-3">
                      <StudentPreviews
                        requireScreen={exam.rules.requireScreenShare}
                        requireCamera={exam.rules.requireCamera}
                        students={exam.students}
                      />
                    </div>
                    <div className="mt-3">
                      <RecordFilters
                        placeholder="Student name"
                        columns={["Student", "Script", "Sitting", "Camera"]}
                        items={exam.students.map((student) => {
                          const state = ATTEMPT_STATUS_LABEL[student.status] ?? student.status
                          return {
                            id: student.attemptId,
                            text: `${student.name} ${state} ${student.notes.join(" ")}`,
                            status: state,
                            content: (
                              <tr className="border-b border-border/70 last:border-0">
                                <td className="whitespace-nowrap px-3 py-3 font-medium">{student.name}</td>
                                <td className="whitespace-nowrap px-3 py-3">{state}</td>
                                <td className="px-3 py-3 text-muted-foreground">{student.notes.join(" · ") || "—"}</td>
                                <td className="whitespace-nowrap px-3 py-3">
                                  {exam.rules.requireCamera && student.recordingBytes > 0 ? (
                                    <a href={`/api/exams/recording?attemptId=${student.attemptId}`} className="text-primary">
                                      Watch
                                    </a>
                                  ) : exam.rules.requireCamera && student.status === "IN_PROGRESS" ? (
                                    "Not arrived"
                                  ) : (
                                    "—"
                                  )}
                                </td>
                              </tr>
                            ),
                          }
                        })}
                      />
                    </div>
                    {actor.role === "EXAM_CONTROLLER" ? (
                      <Link href={`/control/exams/${exam.id}`} className="mt-3 inline-block text-sm text-primary">
                        Open the paper
                      </Link>
                    ) : null}
                  </section>
                </li>
              ),
            }
          })}
        />
      )}
    </div>
  )
}
