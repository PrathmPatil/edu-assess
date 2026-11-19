"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { Select } from "@/components/forms"
import { Pager, pageWindow } from "@/components/pager"
import { StatusPill } from "@/components/status-pill"
import { Input } from "@/components/ui/input"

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
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [subject, setSubject] = useState("all")
  const [group, setGroup] = useState<AssessmentGroup | "all">("all")
  const [page, setPage] = useState(0)

  useEffect(() => {
    // Poll for status updates every 30 seconds
    const interval = setInterval(() => {
      router.refresh()
    }, 30000)
    return () => clearInterval(interval)
  }, [router])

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
  const slice = pageWindow(filtered, page)
  function choose(next: { query?: string; subject?: string; group?: AssessmentGroup | "all" }) {
    if (next.query !== undefined) setQuery(next.query)
    if (next.subject !== undefined) setSubject(next.subject)
    if (next.group !== undefined) setGroup(next.group)
    setPage(0)
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-border bg-card p-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Search</span>
            <Input
              value={query}
              onChange={(event) => choose({ query: event.target.value })}
              placeholder="Title or subject"
              aria-label="Search assessments"
              className="h-10 bg-background"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Subject</span>
            <Select aria-label="Subject" value={subject} onChange={(event) => choose({ subject: event.target.value })}>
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
                  onClick={() => choose({ group: item.id })}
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
              onClick={() => choose({ query: "", subject: "all", group: "all" })}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {filtered.length === 0 ? "0 assessments" : `Showing ${slice.from}–${slice.to} of ${filtered.length}`}
      </p>
      {filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          Nothing matches these filters.
        </p>
      ) : (
        <div className="max-w-full overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-max min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                {["Paper", "Subject", "Status", "Note"].map((column) => (
                  <th key={column} className="whitespace-nowrap px-3 py-2 font-medium">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slice.rows.map((item) => (
                <tr key={item.id} className="border-b border-border/70 last:border-0">
                  <td className="px-3 py-3">
                    {item.href ? (
                      <Link href={item.href} className="font-medium text-primary">
                        {item.title}
                      </Link>
                    ) : (
                      <span className="font-medium">{item.title}</span>
                    )}
                    <span className="block text-xs text-muted-foreground">{item.detail}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">{item.subject}</td>
                  <td className="whitespace-nowrap px-3 py-3">{item.pill ? <StatusPill value={item.pill} /> : "—"}</td>
                  <td className="px-3 py-3 text-muted-foreground">{item.note}</td>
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
