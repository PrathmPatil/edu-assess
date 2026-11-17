"use client"

import { useEffect, useState } from "react"
import { ATTEMPT_STATUS_LABEL } from "@/lib/labels"

export type PreviewStudent = {
  attemptId: string
  name: string
  status: string
  notes: string[]
}

export function StudentPreviews({
  requireScreen,
  requireCamera,
  students,
}: {
  requireScreen: boolean
  requireCamera: boolean
  students: PreviewStudent[]
}) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 3000)
    return () => window.clearInterval(timer)
  }, [])
  const watching = requireScreen || requireCamera

  return (
    <section className="space-y-3">
      <div>
        <h3 className="font-medium">Student previews</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {watching
            ? "Live pictures from students who are writing. Each picture refreshes every few seconds."
            : "This paper was opened without a screen share or a camera, so there is no live picture."}
        </p>
      </div>
      {students.length === 0 ? (
        <p className="text-sm text-muted-foreground">No one is assigned to this paper.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {students.map((student) => (
            <article key={student.attemptId} className="rounded-xl border border-border bg-background p-3">
              <p className="font-medium">{student.name}</p>
              <p className="text-xs text-muted-foreground">{ATTEMPT_STATUS_LABEL[student.status] ?? student.status}</p>
              {student.notes.length > 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">{student.notes.join(" · ")}</p>
              ) : null}
              {student.status === "IN_PROGRESS" && watching ? (
                <div className="mt-2 grid gap-2">
                  {requireScreen ? (
                    <PreviewFrame
                      key={`${student.attemptId}-screen-${tick}`}
                      attemptId={student.attemptId}
                      kind="screen"
                      label={student.notes.includes("Exam page preview") ? "Exam page" : "Screen"}
                      tick={tick}
                    />
                  ) : null}
                  {requireCamera ? (
                    <PreviewFrame key={`${student.attemptId}-camera-${tick}`} attemptId={student.attemptId} kind="camera" label="Camera" tick={tick} />
                  ) : null}
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  {student.status === "IN_PROGRESS" ? "No live picture for this paper." : "Not writing right now."}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function PreviewFrame({
  attemptId,
  kind,
  label,
  tick,
}: {
  attemptId: string
  kind: "screen" | "camera"
  label: string
  tick: number
}) {
  const [missing, setMissing] = useState(false)
  return (
    <figure className="space-y-1">
      <figcaption className="text-xs text-muted-foreground">{label}</figcaption>
      {missing ? (
        <p className="flex h-28 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
          Waiting for the {label.toLowerCase()}
        </p>
      ) : (
        // The address changes every few seconds so the browser fetches the latest frame.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/exams/preview?attemptId=${attemptId}&kind=${kind}&t=${tick}`}
          alt={`${label} preview`}
          className="h-28 w-full rounded-lg border border-border bg-black object-contain"
          onError={() => setMissing(true)}
        />
      )}
    </figure>
  )
}
