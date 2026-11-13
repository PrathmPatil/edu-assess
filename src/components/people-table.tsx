"use client"

import { useMemo, useState } from "react"
import { deactivateAction, updatePersonAction } from "@/app/actions"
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
}: {
  rows: PeopleRow[]
  classes: { id: string; label: string }[]
  canManage: boolean
}) {
  const [query, setQuery] = useState("")
  const [role, setRole] = useState("all")
  const [status, setStatus] = useState("all")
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

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-border bg-card p-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Search</span>
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, email, or class"
              aria-label="Search this list"
              className="h-10 bg-background"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Role</span>
            <Select aria-label="Role" value={role} onChange={(event) => setRole(event.target.value)}>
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
            <StatusChip label="All" count={rows.length} selected={status === "all"} onClick={() => setStatus("all")} />
            <StatusChip
              label="Active"
              count={rows.filter((row) => row.status === "Active").length}
              selected={status === "Active"}
              onClick={() => setStatus("Active")}
            />
            <StatusChip
              label="Deactivated"
              count={rows.filter((row) => row.status === "Deactivated").length}
              selected={status === "Deactivated"}
              onClick={() => setStatus("Deactivated")}
            />
          </div>
          {filtering ? (
            <button
              type="button"
              className="text-sm text-primary underline-offset-2 hover:underline"
              onClick={() => {
                setQuery("")
                setRole("all")
                setStatus("all")
              }}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {filtered.length === rows.length
          ? `${rows.length} ${rows.length === 1 ? "row" : "rows"}`
          : `${filtered.length} of ${rows.length} rows`}
      </p>
      {filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          Nothing matches these filters.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Email</th>
                <th className="px-3 py-2 font-medium">Role</th>
                <th className="px-3 py-2 font-medium">Class</th>
                <th className="px-3 py-2 font-medium">Roll</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id} className="border-b border-border/70 last:border-0">
                  <td className="px-3 py-3 font-medium">{row.name}</td>
                  <td className="px-3 py-3">{row.email}</td>
                  <td className="px-3 py-3">{row.roleLabel}</td>
                  <td className="px-3 py-3">{row.className || "—"}</td>
                  <td className="px-3 py-3">{row.rollNumber || "—"}</td>
                  <td className="px-3 py-3">{row.status}</td>
                  <td className="px-3 py-3">
                    {canManage ? (
                      <div className="flex flex-wrap gap-2">
                        <UpdatePerson row={row} classes={classes} />
                        {row.status === "Active" && !row.self ? (
                          <ActionForm
                            action={deactivateAction}
                            confirm={`Delete ${row.name}? They will not be able to sign in. Exam records stay.`}
                          >
                            <input type="hidden" name="userId" value={row.userId} />
                            <SubmitButton variant="outline" pendingLabel="Deleting…">
                              Delete
                            </SubmitButton>
                          </ActionForm>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            disabled
                            className="h-10"
                            title={row.self ? "You cannot delete your own account." : "This account is already deactivated."}
                          >
                            Delete
                          </Button>
                        )}
                      </div>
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
    </div>
  )
}

function UpdatePerson({ row, classes }: { row: PeopleRow; classes: { id: string; label: string }[] }) {
  const student = row.role === "STUDENT"
  return (
    <Dialog>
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
        <ActionForm action={updatePersonAction} className="grid gap-3">
          <input type="hidden" name="userId" value={row.userId} />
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
