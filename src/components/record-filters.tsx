"use client"

import { Fragment, useMemo, useState, type ReactNode } from "react"
import { Select } from "@/components/forms"
import { Pager, pageWindow } from "@/components/pager"
import { Input } from "@/components/ui/input"

export type FilterRecord = {
  id: string
  text: string
  group?: string
  status?: string
  content: ReactNode
}

export function RecordFilters({
  items,
  groupLabel = "Category",
  statusLabel = "Status",
  placeholder = "Search this list",
  listClassName = "space-y-3",
  listTag = "ul",
  empty = "Nothing matches these filters.",
  columns,
}: {
  items: FilterRecord[]
  groupLabel?: string
  statusLabel?: string
  placeholder?: string
  listClassName?: string
  listTag?: "ul" | "ol"
  empty?: string
  columns?: string[]
}) {
  const [query, setQuery] = useState("")
  const [group, setGroup] = useState("all")
  const [status, setStatus] = useState("all")
  const [page, setPage] = useState(0)
  const groups = useMemo(
    () => [...new Set(items.map((item) => item.group).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b)),
    [items],
  )
  const statuses = useMemo(
    () => [...new Set(items.map((item) => item.status).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b)),
    [items],
  )
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return items.filter((item) => {
      if (group !== "all" && item.group !== group) return false
      if (status !== "all" && item.status !== status) return false
      if (!needle) return true
      return item.text.toLowerCase().includes(needle)
    })
  }, [group, items, query, status])
  const slice = pageWindow(filtered, page)
  const filtering = query.trim() !== "" || group !== "all" || status !== "all"
  function choose(next: { query?: string; group?: string; status?: string }) {
    if (next.query !== undefined) setQuery(next.query)
    if (next.group !== undefined) setGroup(next.group)
    if (next.status !== undefined) setStatus(next.status)
    setPage(0)
  }
  const ListTag = listTag
  const statusAsChips = statuses.length > 1 && statuses.length <= 6

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-border bg-card p-3">
        <div className={`grid gap-3 ${groups.length > 1 && !statusAsChips && statuses.length > 1 ? "sm:grid-cols-3" : groups.length > 1 || (!statusAsChips && statuses.length > 1) ? "sm:grid-cols-[minmax(0,1fr)_14rem]" : ""}`}>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Search</span>
            <Input
              value={query}
              onChange={(event) => choose({ query: event.target.value })}
              placeholder={placeholder}
              aria-label="Search this list"
              className="h-10 bg-background"
            />
          </label>
          {groups.length > 1 ? (
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">{groupLabel}</span>
              <Select aria-label={groupLabel} value={group} onChange={(event) => choose({ group: event.target.value })}>
                <option value="all">All</option>
                {groups.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
          {!statusAsChips && statuses.length > 1 ? (
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">{statusLabel}</span>
              <Select aria-label={statusLabel} value={status} onChange={(event) => choose({ status: event.target.value })}>
                <option value="all">All</option>
                {statuses.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
        </div>
        {statusAsChips || filtering ? (
          <div className="flex flex-wrap items-center gap-2">
            {statusAsChips ? (
              <div role="group" aria-label={statusLabel} className="flex flex-wrap gap-2">
                <StatusChip label="All" count={items.length} selected={status === "all"} onClick={() => choose({ status: "all" })} />
                {statuses.map((name) => (
                  <StatusChip
                    key={name}
                    label={name}
                    count={items.filter((item) => item.status === name).length}
                    selected={status === name}
                    onClick={() => choose({ status: name })}
                  />
                ))}
              </div>
            ) : null}
            {filtering ? (
              <button
                type="button"
                className="text-sm text-primary underline-offset-2 hover:underline"
                onClick={() => choose({ query: "", group: "all", status: "all" })}
              >
                Clear filters
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {filtered.length === 0
          ? "0 rows"
          : `Showing ${slice.from}–${slice.to} of ${filtered.length}`}
      </p>
      {filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">{empty}</p>
      ) : columns ? (
        <div className="max-w-full overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-max min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                {columns.map((column) => (
                  <th key={column} className="whitespace-nowrap px-3 py-2 font-medium">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slice.rows.map((item) => (
                <Fragment key={item.id}>{item.content}</Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ListTag className={listClassName}>
          {slice.rows.map((item) => (
            <Fragment key={item.id}>{item.content}</Fragment>
          ))}
        </ListTag>
      )}
      <Pager page={slice.current} pages={slice.pages} onPage={setPage} />
    </div>
  )
}

function StatusChip({
  label,
  count,
  selected,
  onClick,
}: {
  label: string
  count: number
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-sm ${
        selected ? "border-[#b7d7a4] bg-[#e7f6df] text-[#243024]" : "border-[#e4e4e4] bg-white text-[#4b4b4b]"
      }`}
    >
      {label}
      <span className="ml-1 text-xs text-[#6d6d6d]">{count}</span>
    </button>
  )
}
