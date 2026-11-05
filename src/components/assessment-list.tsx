"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { StatusPill } from "@/components/status-pill"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/forms"

export type AssessmentGroup = "open" | "submitted" | "results" | "closed"

export type AssessmentCard = {
  id: string
  href: string | null
  title: string
  subject: string
  detail: string
  note: string
  pill: string | null
  group: AssessmentGroup
}

const GROUPS: { id: AssessmentGroup | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "submitted", label: "Submitted" },
  { id: "results", label: "Results" },
  { id: "closed", label: "Not open" },
]

export function AssessmentList({ items }: { items: AssessmentCard[] }) {
  const [query, setQuery] = useState("")
  const [subject, setSubject] = useState("all")
  const [group, setGroup] = useState<AssessmentGroup | "all">("all")
  const subjects = useMemo(
    () => [...new Set(items.map((item) => item.subject))].sort((a, b) => a.localeCompare(b)),
    [items],
  )
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return items.filter((item) => {
      if (subject !== "all" && item.subject !== subject) return false
      if (group !== "all" && item.group !== group) return false
      if (!needle) return true
      return `${item.title} ${item.subject} ${item.detail}`.toLowerCase().includes(needle)
    })
  }, [group, items, query, subject])
  const filtering = query.trim() !== "" || subject !== "all" || group !== "all"

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-border bg-card p-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Search</span>
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Title or subject"
              aria-label="Search assessments"
              className="h-10 bg-background"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Subject</span>
            <Select aria-label="Subject" value={subject} onChange={(event) => setSubject(event.target.value)}>
              <option value="all">All subjects</option>
              {subjects.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
            {GROUPS.map((item) => {
              const selected = group === item.id
              const count = item.id === "all" ? items.length : items.filter((row) => row.group === item.id).length
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setGroup(item.id)}
                  className={`rounded-full border px-3 py-1 text-sm ${
                    selected
                      ? "border-[#b7d7a4] bg-[#e7f6df] text-[#243024]"
                      : "border-[#e4e4e4] bg-white text-[#4b4b4b]"
                  }`}
                >
                  {item.label}
                  <span className="ml-1 text-xs text-[#6d6d6d]">{count}</span>
                </button>
              )
            })}
          </div>
          {filtering ? (
            <button
              type="button"
              className="text-sm text-primary underline-offset-2 hover:underline"
              onClick={() => {
                setQuery("")
                setSubject("all")
                setGroup("all")
              }}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {filtered.length === items.length
          ? `${items.length} ${items.length === 1 ? "assessment" : "assessments"}`
          : `${filtered.length} of ${items.length} assessments`}
      </p>
      {filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          Nothing matches these filters.
        </p>
      ) : (
        <ul className="space-y-3">
          {filtered.map((item) => {
            const body = (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-heading text-xl">{item.title}</p>
                    <p className="text-sm text-muted-foreground">{item.detail}</p>
                  </div>
                  {item.pill ? <StatusPill value={item.pill} /> : null}
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{item.note}</p>
              </>
            )
            return (
              <li key={item.id} className="rounded-xl border border-border bg-card p-4">
                {item.href ? (
                  <Link href={item.href} className="block hover:opacity-90">
                    {body}
                  </Link>
                ) : (
                  body
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
