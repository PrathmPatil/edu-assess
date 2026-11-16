"use client"

import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import { Pager, pageWindow } from "@/components/pager"
import { useFormStatus } from "react-dom"
import { activateAction, deactivateAction, deletePersonAction, updatePersonAction } from "@/app/actions"
import { ActionForm, Field, Select, SubmitButton } from "@/components/forms"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

export type PeopleRow = {
  id: string
  userId: string
  name: string
  email: string
  role: string
  roleLabel: string
  status: "Active" | "Deactivated"
  classSectionId: string
  className: string
  rollNumber: string
  self: boolean
}

export function PeopleTable({
  rows,
  classes,
  canManage,
  initialQuery = "",
  initialRole = "all",
  initialStatus = "all",
}: {
  rows: PeopleRow[]
  classes: { id: string; label: string }[]
  canManage: boolean
  initialQuery?: string
  initialRole?: string
  initialStatus?: string
}) {
  const [query, setQuery] = useState(initialQuery)
  const [role, setRole] = useState(initialRole)
  const [status, setStatus] = useState(initialStatus)
  const [page, setPage] = useState(0)
  const roles = useMemo(
    () => [...new Set(rows.map((row) => row.roleLabel))].sort((a, b) => a.localeCompare(b)),
    [rows],
  )
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (role !== "all" && row.roleLabel !== role) return false
      if (status !== "all" && row.status !== status) return false
      if (!needle) return true
      return `${row.name} ${row.email} ${row.roleLabel} ${row.className} ${row.rollNumber}`.toLowerCase().includes(needle)
    })
  }, [query, role, rows, status])
  const filtering = query.trim() !== "" || role !== "all" || status !== "all"
  const slice = pageWindow(filtered, page)
  const router = useRouter()
  function remember(next: { query?: string; role?: string; status?: string }) {
    const nextQuery = next.query ?? query
    const nextRole = next.role ?? role
    const nextStatus = next.status ?? status
    if (next.query !== undefined) setQuery(nextQuery)
    if (next.role !== undefined) setRole(nextRole)
    if (next.status !== undefined) setStatus(nextStatus)
    setPage(0)
    const params = new URLSearchParams()
    if (nextQuery) params.set("q", nextQuery)
    if (nextRole !== "all") params.set("role", nextRole)
    if (nextStatus !== "all") params.set("status", nextStatus)
    const search = params.toString()
    router.replace(search ? `/school/people?${search}` : "/school/people", { scroll: false })
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-border bg-card p-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Search</span>
            <Input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(0)
              }}
              placeholder="Name, email, or class"
              aria-label="Search this list"
              className="h-10 bg-background"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Role</span>
            <Select aria-label="Role" value={role} onChange={(event) => remember({ role: event.target.value })}>
              <option value="all">All</option>
              {roles.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
            <StatusChip label="All" count={rows.length} selected={status === "all"} onClick={() => remember({ status: "all" })} />
            <StatusChip
              label="Active"
              count={rows.filter((row) => row.status === "Active").length}
              selected={status === "Active"}
              onClick={() => remember({ status: "Active" })}
            />
            <StatusChip
              label="Deactivated"
              count={rows.filter((row) => row.status === "Deactivated").length}
              selected={status === "Deactivated"}
              onClick={() => remember({ status: "Deactivated" })}
            />
          </div>
          {filtering ? (
            <button
              type="button"
              className="text-sm text-primary underline-offset-2 hover:underline"
              onClick={() => remember({ query: "", role: "all", status: "all" })}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {filtered.length === 0 ? "0 rows" : `Showing ${slice.from}–${slice.to} of ${filtered.length}`}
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
                <th className="whitespace-nowrap px-3 py-2 font-medium">Name</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">Email</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">Role</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">Class</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">Roll</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">Status</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">Update</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">Delete</th>
              </tr>
            </thead>
            <tbody>
              {slice.rows.map((row) => (
                <tr key={row.id} className="border-b border-border/70 last:border-0">
                  <td className="whitespace-nowrap px-3 py-3 font-medium">{row.name}</td>
                  <td className="whitespace-nowrap px-3 py-3">{row.email}</td>
                  <td className="whitespace-nowrap px-3 py-3">{row.roleLabel}</td>
                  <td className="whitespace-nowrap px-3 py-3">{row.className || "—"}</td>
                  <td className="whitespace-nowrap px-3 py-3">{row.rollNumber || "—"}</td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {canManage ? (
                      <ActionForm
                        action={row.status === "Active" ? deactivateAction : activateAction}
                        className="flex items-center gap-2"
                      >
                        <input type="hidden" name="userId" value={row.userId} />
                        <FilterFields query={query} role={role} status={status} />
                        <StatusToggle
                          active={row.status === "Active"}
                          label={
                            row.self
                              ? `${row.name} is active`
                              : row.status === "Active"
                                ? `Deactivate ${row.name}`
                                : `Activate ${row.name}`
                          }
                          disabled={row.self}
                        />
                        <span>{row.status}</span>
                      </ActionForm>
                    ) : (
                      row.status
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {canManage ? (
                      <UpdatePerson
                        key={`${row.id}-${row.name}-${row.email}-${row.classSectionId}-${row.rollNumber}-${row.status}`}
                        row={row}
                        classes={classes}
                        filters={{ query, role, status }}
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {canManage && !row.self ? (
                      <ActionForm
                        action={deletePersonAction}
                        confirm={`Delete ${row.name}? This removes them from the school and cannot be undone.`}
                      >
                        <input type="hidden" name="userId" value={row.userId} />
                        <FilterFields query={query} role={role} status={status} />
                        <SubmitButton variant="outline" pendingLabel="Deleting…">
                          Delete
                        </SubmitButton>
                      </ActionForm>
                    ) : (
                      "—"
                    )}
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

function StatusToggle({ active, label, disabled }: { active: boolean; label: string; disabled?: boolean }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={active}
      aria-label={label}
      disabled={disabled || pending}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        active ? "bg-primary" : "bg-[#d5d5d0]"
      } ${disabled || pending ? "cursor-not-allowed" : "cursor-pointer"} ${pending ? "opacity-60" : ""}`}
    >
      <span
        className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${
          active ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  )
}

function FilterFields({ query, role, status }: { query: string; role: string; status: string }) {
  return (
    <>
      <input type="hidden" name="returnQuery" value={query} />
      <input type="hidden" name="returnRole" value={role} />
      <input type="hidden" name="returnStatus" value={status} />
    </>
  )
}

function UpdatePerson({
  row,
  classes,
  filters,
}: {
  row: PeopleRow
  classes: { id: string; label: string }[]
  filters: { query: string; role: string; status: string }
}) {
  const [open, setOpen] = useState(false)
  const student = row.role === "STUDENT"
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="h-10" />}>Update</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Update {row.name}</DialogTitle>
          <DialogDescription>
            {student
              ? "Change the name, sign-in, class, or roll number. Leave the password blank to keep the current one."
              : "Change the name or sign-in. Leave the password blank to keep the current one."}
          </DialogDescription>
        </DialogHeader>
        <ActionForm
          key={`${row.name}-${row.email}-${row.classSectionId}-${row.rollNumber}`}
          action={updatePersonAction}
          className="grid gap-3"
        >
          <input type="hidden" name="userId" value={row.userId} />
          <FilterFields query={filters.query} role={filters.role} status={filters.status} />
          <Field label="Name" name="name">
            <Input name="name" required minLength={2} defaultValue={row.name} className="h-10" />
          </Field>
          <Field label="Email" name="email">
            <Input name="email" type="email" required defaultValue={row.email} className="h-10" />
          </Field>
          <Field label="New password" name="password" hint="Optional. At least 8 characters, with a letter and a number.">
            <Input name="password" type="password" className="h-10" autoComplete="new-password" />
          </Field>
          {student ? (
            <>
              <Field label="Class" name="classSectionId">
                <Select name="classSectionId" required defaultValue={row.classSectionId}>
                  <option value="" disabled>
                    Choose a class
                  </option>
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Roll number" name="rollNumber">
                <Input name="rollNumber" required defaultValue={row.rollNumber} className="h-10" />
              </Field>
            </>
          ) : null}
          <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
        </ActionForm>
      </DialogContent>
    </Dialog>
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
