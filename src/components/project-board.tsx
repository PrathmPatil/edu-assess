"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { formatWhen } from "@/lib/format"

type ProjectFile = { id: string; name: string; body: string }
type ProjectMessage = {
  id: string
  authorName: string
  mine: boolean
  body: string
  createdAt: string
}

export function ProjectBoard({
  id: projectId,
  title,
  brief,
  classLabel,
  subjectName,
  files,
  messages,
}: {
  id: string
  title: string
  brief: string
  classLabel: string
  subjectName: string
  files: ProjectFile[]
  messages: ProjectMessage[]
}) {
  const router = useRouter()
  const [fileId, setFileId] = useState(files[0]?.id ?? "")
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(files.map((file) => [file.id, file.body])),
  )
  const [panel, setPanel] = useState<"files" | "file" | "chat">("file")
  const [fileName, setFileName] = useState("")
  const [message, setMessage] = useState("")
  const [pending, setPending] = useState("")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const selected = files.find((file) => file.id === fileId) ?? files[0]

  async function send(body: Record<string, string>, label: string) {
    setPending(label)
    setError("")
    setNotice("")
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = (await response.json().catch(() => null)) as { error?: string; notice?: string; fileId?: string } | null
      if (!response.ok) {
        setError(data?.error || "That did not save.")
        return null
      }
      setNotice(data?.notice || "Saved.")
      router.refresh()
      return data
    } catch {
      setError("The server did not receive that request. Try again.")
      return null
    } finally {
      setPending("")
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {classLabel} · {subjectName}
        </p>
        {brief ? <p className="mt-2 max-w-2xl text-sm leading-6">{brief}</p> : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-primary">
          {notice}
        </p>
      ) : null}
      <div className="flex gap-2 lg:hidden">
        {(
          [
            ["files", "Files"],
            ["file", "File"],
            ["chat", "Chat"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setPanel(key)}
            className={`rounded-md px-3 py-1.5 text-sm ${panel === key ? "bg-primary text-primary-foreground" : "bg-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)_320px]">
        <section className={`rounded-xl border border-border bg-card p-3 ${panel === "files" ? "block" : "hidden lg:block"}`}>
          <h2 className="px-1 text-sm font-medium">Project files</h2>
          {files.length === 0 ? (
            <p className="mt-3 px-1 text-sm text-muted-foreground">This folder is empty.</p>
          ) : (
            <ul className="mt-2 space-y-1">
              {files.map((file) => (
                <li key={file.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setFileId(file.id)
                      setPanel("file")
                    }}
                    className={`w-full rounded-md px-2 py-1.5 text-left font-mono text-sm ${file.id === selected?.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                  >
                    {file.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="mt-4 grid gap-2 border-t border-border pt-3"
            onSubmit={(event) => {
              event.preventDefault()
              void send({ kind: "file", projectId, name: fileName, body: "" }, "file").then((data) => {
                if (!data) return
                setFileName("")
                if (data.fileId) setFileId(data.fileId)
                setPanel("file")
              })
            }}
          >
            <label className="grid gap-1 text-sm">
              <span className="font-medium">New file</span>
              <input
                value={fileName}
                onChange={(event) => setFileName(event.target.value)}
                placeholder="notes.py"
                className="h-10 rounded-lg border border-input bg-background px-3 font-mono text-sm"
              />
            </label>
            <Button type="submit" variant="outline" className="h-10" disabled={pending !== ""}>
              {pending === "file" ? "Adding…" : "Add file"}
            </Button>
          </form>
        </section>

        <section className={`rounded-xl border border-border bg-card p-3 ${panel === "file" ? "block" : "hidden lg:block"}`}>
          {selected ? (
            <form
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void send(
                  { kind: "save", projectId, fileId: selected.id, body: drafts[selected.id] ?? "" },
                  "save",
                )
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-mono text-sm">{selected.name}</h2>
                <Button type="submit" className="h-9" disabled={pending !== ""}>
                  {pending === "save" ? "Saving…" : "Save"}
                </Button>
              </div>
              <textarea
                value={drafts[selected.id] ?? ""}
                onChange={(event) => setDrafts((current) => ({ ...current, [selected.id]: event.target.value }))}
                aria-label={`Contents of ${selected.name}`}
                className="min-h-80 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-sm leading-6"
              />
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">Add a file to start this project.</p>
          )}
        </section>

        <section className={`flex min-h-80 flex-col rounded-xl border border-border bg-card p-3 ${panel === "chat" ? "flex" : "hidden lg:flex"}`}>
          <h2 className="text-sm font-medium">Chat</h2>
          <div className="mt-2 flex-1 space-y-3 overflow-y-auto">
            {messages.length === 0 ? (
              <p className="text-sm text-muted-foreground">No messages in this project yet. Ask about the file.</p>
            ) : (
              messages.map((item) => (
                <article key={item.id} className={item.mine ? "text-right" : ""}>
                  <p className="text-xs text-muted-foreground">
                    {item.authorName} · {formatWhen(item.createdAt)}
                  </p>
                  <p className={`mt-1 inline-block max-w-full rounded-lg px-3 py-2 text-left text-sm leading-6 ${item.mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                    {item.body}
                  </p>
                </article>
              ))
            )}
          </div>
          <form
            className="mt-3 grid gap-2 border-t border-border pt-3"
            onSubmit={(event) => {
              event.preventDefault()
              const body = message
              void send({ kind: "message", projectId, body }, "message").then((data) => {
                if (data) setMessage("")
              })
            }}
          >
            <label className="sr-only" htmlFor="project-chat">
              Message
            </label>
            <textarea
              id="project-chat"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Ask about this file"
              className="min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
            />
            <Button type="submit" className="h-10" disabled={pending !== ""}>
              {pending === "message" ? "Sending…" : "Send"}
            </Button>
          </form>
        </section>
      </div>
    </div>
  )
}
