"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"

export function ProjectCreate({
  classes,
}: {
  classes: { id: string; label: string; subjects: { id: string; name: string }[] }[]
}) {
  const router = useRouter()
  const [classSectionId, setClassSectionId] = useState(classes[0]?.id ?? "")
  const subjects = classes.find((row) => row.id === classSectionId)?.subjects ?? []
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "")
  const [title, setTitle] = useState("")
  const [brief, setBrief] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  return (
    <form
      className="grid gap-3 rounded-xl border border-border bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault()
        setPending(true)
        setError("")
        void fetch("/api/projects", {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "project", classSectionId, subjectId, title, brief }),
        })
          .then(async (response) => {
            const data = (await response.json().catch(() => null)) as { error?: string; projectId?: string } | null
            if (!response.ok || !data?.projectId) {
              setError(data?.error || "The project was not created.")
              return
            }
            router.push(`/projects/${data.projectId}`)
            router.refresh()
          })
          .catch(() => setError("The server did not receive that request. Try again."))
          .finally(() => setPending(false))
      }}
    >
      <div>
        <h2 className="font-medium">New project</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The folder starts with hello.py. The chat sits beside the file.
        </p>
      </div>
      <label className="grid gap-1 text-sm">
        <span className="font-medium">Title</span>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          className="h-10 rounded-lg border border-input bg-background px-3"
        />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-medium">Note</span>
        <textarea
          value={brief}
          onChange={(event) => setBrief(event.target.value)}
          className="min-h-20 rounded-lg border border-input bg-background px-3 py-2"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Class</span>
          <select
            value={classSectionId}
            onChange={(event) => {
              const next = event.target.value
              setClassSectionId(next)
              const first = classes.find((row) => row.id === next)?.subjects[0]
              setSubjectId(first?.id ?? "")
            }}
            className="h-10 rounded-lg border border-input bg-background px-3"
          >
            {classes.map((row) => (
              <option key={row.id} value={row.id}>
                {row.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Subject</span>
          <select
            value={subjectId}
            onChange={(event) => setSubjectId(event.target.value)}
            className="h-10 rounded-lg border border-input bg-background px-3"
          >
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="h-10 w-fit" disabled={pending || classes.length === 0}>
        {pending ? "Creating…" : "Create project"}
      </Button>
    </form>
  )
}
