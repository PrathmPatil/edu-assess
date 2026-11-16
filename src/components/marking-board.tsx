"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { publishClassSubjectAction } from "@/app/actions"
import { ActionForm, Select, SubmitButton } from "@/components/forms"
import { Pager, pageWindow } from "@/components/pager"
import { Input } from "@/components/ui/input"
import { formatWhen } from "@/lib/format"
import { ATTEMPT_STATUS_LABEL, EXAM_STATUS_LABEL } from "@/lib/labels"

export type MarkingRow = {
  attemptId: string
  studentName: string
  rollNumber: string
  classSectionId: string
  classLabel: string
  subjectId: string
  subjectName: string
  examTitle: string
  examStatus: string
  attemptStatus: string
  pending: number
  marks: string
  submittedAt: string | null
}

export function MarkingBoard({
  rows,
  basePath,
  canPublish,
}: {
  rows: MarkingRow[]
  basePath: string
  canPublish: boolean
}) {
  const [query, setQuery] = useState("")
  const [classId, setClassId] = useState("all")
  const [subjectId, setSubjectId] = useState("all")
  const [page, setPage] = useState(0)
  const classes = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of rows) map.set(row.classSectionId, row.classLabel)
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }))
  }, [rows])
  const subjects = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of rows) {
      if (classId !== "all" && row.classSectionId !== classId) continue
      map.set(row.subjectId, row.subjectName)
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [classId, rows])
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (classId !== "all" && row.classSectionId !== classId) return false
      if (subjectId !== "all" && row.subjectId !== subjectId) return false
      if (!needle) return true
      return `${row.studentName} ${row.rollNumber} ${row.classLabel} ${row.subjectName} ${row.examTitle}`
        .toLowerCase()
        .includes(needle)
    })
  }, [classId, query, rows, subjectId])
  const slice = pageWindow(filtered, page)
  const classLabel = classes.find(([id]) => id === classId)?.[1]
  const subjectLabel = subjects.find(([id]) => id === subjectId)?.[1]
  const ready = canPublish && classId !== "all" && subjectId !== "all"

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-3xl">Marking</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Filter by class and subject, then publish every closed paper in that pair. Open a student to see that script. Objective answers that match the key are already confirmed.
        </p>
      </div>
      <div className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Search</span>
          <Input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(0)
            }}
            placeholder="Student, roll, or paper"
            aria-label="Search students"
            className="h-10 bg-background"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Class</span>
          <Select
            aria-label="Class"
            value={classId}
            onChange={(event) => {
              setClassId(event.target.value)
              setSubjectId("all")
              setPage(0)
            }}
          >
            <option value="all">All classes</option>
            {classes.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Subject</span>
          <Select
            aria-label="Subject"
            value={subjects.some(([id]) => id === subjectId) ? subjectId : "all"}
            onChange={(event) => {
              setSubjectId(event.target.value)
              setPage(0)
            }}
          >
            <option value="all">All subjects</option>
            {subjects.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {ready ? (
        <ActionForm
          action={publishClassSubjectAction}
          className="flex flex-wrap items-center gap-3"
          confirm={`Publish results for ${classLabel} ${subjectLabel}? Every closed paper in this filter is released. A paper with an unconfirmed mark stays closed.`}
        >
          <input type="hidden" name="classSectionId" value={classId} />
          <input type="hidden" name="subjectId" value={subjectId} />
          <SubmitButton pendingLabel="Publishing…">Publish results</SubmitButton>
          <p className="text-sm text-muted-foreground">
            One release for {classLabel} · {subjectLabel}. Individual scripts stay on this table.
          </p>
        </ActionForm>
      ) : canPublish ? (
        <p className="text-sm text-muted-foreground">Choose one class and one subject to publish that result.</p>
      ) : null}
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {filtered.length === 0 ? "0 students" : `Showing ${slice.from}–${slice.to} of ${filtered.length}`}
      </p>
      {filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          {rows.length === 0
            ? "No scripts yet. Students appear here after a paper is opened for their class."
            : "Nothing matches these filters."}
        </p>
      ) : (
        <div className="max-w-full overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-max min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                {["Roll", "Student", "Class", "Subject", "Paper", "Script", "Marks", "To confirm", "Performance"].map((column) => (
                  <th key={column} className="whitespace-nowrap px-3 py-2 font-medium">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slice.rows.map((row) => (
                <tr key={row.attemptId} className="border-b border-border/70 last:border-0">
                  <td className="whitespace-nowrap px-3 py-3">{row.rollNumber || "—"}</td>
                  <td className="whitespace-nowrap px-3 py-3 font-medium">{row.studentName}</td>
                  <td className="whitespace-nowrap px-3 py-3">{row.classLabel}</td>
                  <td className="whitespace-nowrap px-3 py-3">{row.subjectName}</td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {row.examTitle}
                    <span className="block text-xs text-muted-foreground">
                      {EXAM_STATUS_LABEL[row.examStatus] ?? row.examStatus}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {ATTEMPT_STATUS_LABEL[row.attemptStatus] ?? row.attemptStatus}
                    {row.submittedAt ? (
                      <span className="block text-xs text-muted-foreground">{formatWhen(row.submittedAt)}</span>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">{row.marks}</td>
                  <td className="whitespace-nowrap px-3 py-3">{row.pending}</td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <Link href={`${basePath}/${row.attemptId}`} className="text-primary">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={slice.current} pages={slice.pages} onPage={setPage} />
    </div>
  )
}
