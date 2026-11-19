"use client"

import { BackLink } from "@/components/back-link"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { CodeEditor } from "@/components/code-editor"
import { useSittingGuard } from "@/components/sitting-guard"
import { runCases } from "@/lib/code-runner"
import { Check, ChevronDown, Send } from "lucide-react"
import {
  LANGUAGES,
  type CaseResult,
  type CodingQuestion,
  type CodingWorkspaceData,
  type LanguageId,
} from "@/lib/programming-problems"

type Files = Record<LanguageId, string>

type Slot = {
  language: LanguageId
  files: Files
}

function filesFor(question: CodingQuestion, saved?: { language: LanguageId; files: Files }): Slot {
  const files = { ...question.starters }
  if (saved) {
    for (const language of LANGUAGES) {
      if (saved.files[language.id]?.trim()) files[language.id] = saved.files[language.id]
    }
  }
  return { language: saved?.language ?? "python", files }
}

type QuestionStatus = "unchecked" | "checked" | "submitted"

const STATUS_TILE: Record<QuestionStatus, string> = {
  unchecked: "border-[#e4e4e4] bg-white text-[#4b4b4b]",
  checked: "border-[#d5e4f0] bg-[#f4f8fb] text-[#3c4a58]",
  submitted: "border-[#d3ebc8] bg-[#f3fbf0] text-[#3d4f3a]",
}

const STATUS_SWATCH: Record<QuestionStatus, string> = {
  unchecked: "border-[#e4e4e4] bg-white",
  checked: "border-[#d5e4f0] bg-[#f4f8fb]",
  submitted: "border-[#d3ebc8] bg-[#e7f6df]",
}

const STATUS_LABEL: Record<QuestionStatus, string> = {
  unchecked: "Unchecked",
  checked: "Checked",
  submitted: "Submitted",
}

function questionTileClass(status: QuestionStatus, active: boolean) {
  if (active) return "border-[#b7d7a4] bg-[#e7f6df] text-[#243024]"
  return STATUS_TILE[status]
}

function dashboardFor(exitHref: string) {
  if (exitHref.startsWith("/control")) return "/control"
  if (exitHref.startsWith("/teach")) return "/teach"
  if (exitHref.startsWith("/school")) return "/school"
  return "/learn"
}

function PaperCongratulations({
  title,
  preview,
  dashboardHref,
}: {
  title: string
  preview: boolean
  dashboardHref: string
}) {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center gap-4 py-16">
      <p className="text-sm font-medium text-primary">Paper submitted</p>
      <h1 className="font-heading text-4xl">Congratulations</h1>
      <p className="text-sm leading-6 text-muted-foreground">
        {preview
          ? `${title} is finished. This was a preview, so a student's paper was not sent.`
          : `${title} is with your teacher. You cannot change the answers. Results appear after the school publishes them.`}
      </p>
      <Button nativeButton={false} render={<Link href={dashboardHref} />} className="h-10 w-fit">
        Go to dashboard
      </Button>
    </div>
  )
}

function clockLabel(seconds: number) {
  const safe = Math.max(0, seconds)
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const rest = safe % 60
  return [hours, minutes, rest].map((part) => String(part).padStart(2, "0")).join(":")
}

export function CodingWorkspace({ data, exitHref }: { data: CodingWorkspaceData; exitHref: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const submittedView = useSearchParams().get("submitted") === "1"
  const dashboardHref = dashboardFor(exitHref)
  const [index, setIndex] = useState(0)
  const [slots, setSlots] = useState<Slot[]>(() =>
    data.questions.map((question) => filesFor(question, data.drafts.find((draft) => draft.examQuestionId === question.examQuestionId))),
  )
  const [panel, setPanel] = useState<"problem" | "code">("problem")
  const [results, setResults] = useState<Record<string, CaseResult[]>>({})
  const [custom, setCustom] = useState("")
  const [customOutput, setCustomOutput] = useState("")
  const [running, setRunning] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const [savedAt, setSavedAt] = useState("")
  const [confirming, setConfirming] = useState(false)
  const [locked, setLocked] = useState(data.locked)
  const [handedIn, setHandedIn] = useState<Set<string>>(
    () => new Set(data.drafts.filter((draft) => draft.handedIn).map((draft) => draft.examQuestionId)),
  )
  const [languageOpen, setLanguageOpen] = useState(false)
  const languageMenuRef = useRef<HTMLDivElement>(null)
  const [summary, setSummary] = useState<{ title: string; passed: number; total: number }[] | null>(null)
  const [remaining, setRemaining] = useState<number | null>(null)

  const question = data.questions[index] ?? data.questions[0]
  const slot = slots[index]
  const language = LANGUAGES.find((item) => item.id === slot?.language) ?? LANGUAGES[0]
  const source = slot?.files[slot.language] ?? ""
  const shown = results[question?.examQuestionId ?? ""] ?? []
  const sampleResults = shown.filter((item) => !item.hidden)

  useEffect(() => {
    const storageKey = `pariksha-programming-clock:${data.examId}`
    const tick = () => {
      if (data.expiresAt) {
        setRemaining(Math.floor((new Date(data.expiresAt).getTime() - Date.now()) / 1000))
        return
      }
      if (data.mode === "preview") {
        setRemaining(null)
        return
      }
      const existing = window.localStorage.getItem(storageKey)
      const started = existing ? Number(existing) : Date.now()
      if (!existing) window.localStorage.setItem(storageKey, String(started))
      setRemaining(data.durationMinutes * 60 - Math.floor((Date.now() - started) / 1000))
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [data.durationMinutes, data.examId, data.expiresAt, data.mode])

  const timeUp = data.mode !== "preview" && remaining !== null && remaining <= 0
  // A practice clock lives in this browser. Reaching zero must not close the code box,
  // or the next visit cannot type. An official exam still closes the box when time ends.
  const frozen = locked || (data.mode === "exam" && timeUp)

  useEffect(() => {
    if (!languageOpen) return
    function onPointerDown(event: MouseEvent) {
      if (!languageMenuRef.current?.contains(event.target as Node)) setLanguageOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setLanguageOpen(false)
    }
    document.addEventListener("mousedown", onPointerDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [languageOpen])

  const passedCount = useMemo(() => sampleResults.filter((item) => item.pass).length, [sampleResults])

  function questionStatus(examQuestionId: string): QuestionStatus {
    if (handedIn.has(examQuestionId)) return "submitted"
    if (results[examQuestionId]) return "checked"
    return "unchecked"
  }

  function updateSource(value: string) {
    if (!question || value === source) return
    setSlots((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, files: { ...item.files, [item.language]: value } } : item,
      ),
    )
    setResults((current) => {
      if (!current[question.examQuestionId]) return current
      const next = { ...current }
      delete next[question.examQuestionId]
      return next
    })
    setHandedIn((current) => {
      if (!current.has(question.examQuestionId)) return current
      const next = new Set(current)
      next.delete(question.examQuestionId)
      return next
    })
  }

  function updateLanguage(languageId: LanguageId) {
    setSlots((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, language: languageId } : item)))
    setResults((current) => {
      const next = { ...current }
      delete next[question.examQuestionId]
      return next
    })
    setCustomOutput("")
  }

  async function save(target = index) {
    const current = slots[target]
    const currentQuestion = data.questions[target]
    if (!current || !currentQuestion || frozen) return false
    setSaving(true)
    setError("")
    try {
      const response = await fetch("/api/programming/draft", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          examId: data.examId,
          examQuestionId: currentQuestion.examQuestionId,
          language: current.language,
          files: current.files,
        }),
      })
      const body = (await response.json().catch(() => null)) as { error?: string; savedAt?: string } | null
      if (!response.ok) {
        setError(body?.error || "That did not save.")
        return false
      }
      const when = new Date(body?.savedAt ?? Date.now())
      setSavedAt(
        when.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }),
      )
      setNotice("Saved.")
      return true
    } catch {
      setError("The server did not receive that save.")
      return false
    } finally {
      setSaving(false)
    }
  }

  async function submitQuestion() {
    if (!question || !slot || frozen || handedIn.has(question.examQuestionId)) return
    setRunning(true)
    setError("")
    try {
      if (language.runnable) {
        const outcome = await runCases(slot.language, source, question, question.cases.filter((item) => !item.hidden))
        setResults((current) => ({ ...current, [question.examQuestionId]: outcome }))
      }
      const response = await fetch("/api/programming/draft", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          examId: data.examId,
          examQuestionId: question.examQuestionId,
          language: slot.language,
          files: slot.files,
          handIn: true,
        }),
      })
      const body = (await response.json().catch(() => null)) as { error?: string } | null
      if (!response.ok) {
        setError(body?.error || "That question was not submitted.")
        return
      }
      setHandedIn((current) => new Set(current).add(question.examQuestionId))
      setNotice(`Question ${question.number} is submitted. Submit the paper when the list is ready.`)
    } catch {
      setError("The server did not receive that question.")
    } finally {
      setRunning(false)
    }
  }

  async function run(cases = question.cases.filter((item) => !item.hidden)) {
    if (!language.runnable) {
      setError("Run checks Python and JavaScript in this browser. The other languages are saved for the teacher. The server does not execute code.")
      setPanel("code")
      return null
    }
    if (!source.trim()) {
      setError("Write the function before you run it.")
      return null
    }
    setRunning(true)
    setError("")
    setNotice("")
    try {
      const outcome = await runCases(slot.language, source, question, cases)
      setResults((current) => ({ ...current, [question.examQuestionId]: outcome }))
      if (custom.trim()) {
        const extra = await runCases(slot.language, source, question, [{ input: custom.trim(), expected: "", hidden: false }])
        setCustomOutput(extra[0]?.actual ?? "")
      } else {
        setCustomOutput("")
      }
      setPanel("code")
      return outcome
    } catch {
      setError("The program could not be checked.")
      return null
    } finally {
      setRunning(false)
    }
  }

  async function finish() {
    setRunning(true)
    setError("")
    if (data.mode === "preview") {
      setConfirming(false)
      router.push(`${pathname}?submitted=1`)
      setRunning(false)
      return
    }
    const rows: { title: string; passed: number; total: number }[] = []
    try {
      for (let position = 0; position < data.questions.length; position += 1) {
        const item = data.questions[position]
        const itemSlot = slots[position]
        if (!item || !itemSlot) continue
        const runnable = LANGUAGES.find((entry) => entry.id === itemSlot.language)?.runnable
        if (!runnable) {
          rows.push({ title: item.title, passed: 0, total: item.cases.filter((row) => !row.hidden).length })
          continue
        }
        const outcome = await runCases(
          itemSlot.language,
          itemSlot.files[itemSlot.language],
          item,
          item.cases.filter((row) => !row.hidden),
        )
        setResults((current) => ({ ...current, [item.examQuestionId]: outcome }))
        rows.push({ title: item.title, passed: outcome.filter((row) => row.pass).length, total: outcome.length })
      }
      setSummary(rows)
      const response = await fetch("/api/programming/submit", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          examId: data.examId,
          language: slot.language,
          answers: data.questions.map((item, itemIndex) => ({
            examQuestionId: item.examQuestionId,
            files: slots[itemIndex]?.files ?? item.starters,
          })),
        }),
      })
      const body = (await response.json().catch(() => null)) as { error?: string; official?: boolean } | null
      if (!response.ok) {
        setError(body?.error || "The paper was not submitted.")
        return
      }
      if (body?.official) setLocked(true)
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined)
      }
      setConfirming(false)
      router.push(`${pathname}?submitted=1`)
      return
    } catch {
      setError("The server did not receive that submission.")
    } finally {
      setRunning(false)
    }
  }

  const guard = useSittingGuard(data.examId, data.sitting, data.mode === "exam" && !locked, data.attemptId)
  if (submittedView || (data.mode === "exam" && locked)) {
    return <PaperCongratulations title={data.title} preview={data.mode === "preview"} dashboardHref={dashboardHref} />
  }
  if (!question || !slot) return null
  const hiddenCount = question.hiddenCaseCount

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background" data-sitting-page {...guard.handlers}>
      {guard.cover}
      {guard.notice}
      {guard.preview}
      <header className="flex items-center gap-3 border-b border-border px-3 py-2">
        <Button
          variant="outline"
          className="h-8 shrink-0 print:hidden"
          onClick={() => {
            if (data.mode === "exam" && !locked) {
              guard.confirmExit(exitHref)
            } else {
              window.location.href = exitHref
            }
          }}
        >
          Back
        </Button>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{data.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {data.classLabel} · Question {question.number} of {data.questions.length} · {data.totalMarks} marks
          </p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <Button type="button" className="h-8" onClick={() => setConfirming(true)} disabled={frozen || running || confirming}>
            <Send />
            Submit paper
          </Button>
          <p className="font-mono text-sm tabular-nums">
            {remaining === null ? `${data.durationMinutes} min` : clockLabel(remaining)}
          </p>
        </div>
      </header>

      {data.mode === "preview" ? (
        <p className="border-b border-border bg-accent px-3 py-2 text-xs text-muted-foreground">
          Preview. Python and JavaScript run in this browser. This is not an official student script.
        </p>
      ) : null}
      {guard.titles.length > 0 && data.mode === "exam" ? (
        <p className="border-b border-border bg-accent px-3 py-2 text-xs text-muted-foreground">
          {guard.titles.join(" · ")}
          {guard.microphoneOn ? " · Microphone is on" : ""}
        </p>
      ) : null}
      {guard.tabWarning ? (
        <p role="alert" className="border-b border-border bg-accent px-3 py-2 text-sm">
          {guard.tabWarning}{" "}
          <button type="button" className="font-medium text-primary" onClick={guard.dismissTab}>
            Continue
          </button>
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="border-b border-destructive/30 bg-card px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {notice || timeUp ? (
        <p role="status" className="border-b border-border bg-card px-3 py-2 text-sm text-primary">
          {timeUp ? (data.mode === "exam" ? "Time is up. The code box is closed." : "Practice time is over. You can keep writing.") : notice}
          {savedAt && !timeUp ? ` ${savedAt} IST` : ""}
        </p>
      ) : null}

      <div className="border-b border-border px-3 py-3 lg:hidden">
        <div className="grid grid-cols-5 gap-2">
          {data.questions.map((item, itemIndex) => {
            const status = questionStatus(item.examQuestionId)
            return (
              <button
                key={item.examQuestionId}
                type="button"
                title={STATUS_LABEL[status]}
                aria-label={`Question ${item.number}, ${STATUS_LABEL[status]}`}
                aria-current={itemIndex === index ? "true" : undefined}
                onClick={() => {
                  setCustom("")
                  setCustomOutput("")
                  setIndex(itemIndex)
                }}
                className={`flex h-10 items-center justify-center rounded-lg border text-sm ${questionTileClass(status, itemIndex === index)}`}
              >
                {item.number}
              </button>
            )
          })}
        </div>
      </div>
      <div className="flex border-b border-border lg:hidden">
        <button type="button" onClick={() => setPanel("problem")} className={`flex-1 py-2 text-sm ${panel === "problem" ? "border-b-2 border-primary font-medium" : ""}`}>
          Problem
        </button>
        <button type="button" onClick={() => setPanel("code")} className={`flex-1 py-2 text-sm ${panel === "code" ? "border-b-2 border-primary font-medium" : ""}`}>
          Code
        </button>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[12.5rem_minmax(0,1fr)_minmax(0,1.05fr)]">
        <aside className="hidden overflow-y-auto border-r border-border bg-[#fbfbfb] p-3 lg:block">
          <p className="pb-2 text-xs font-medium text-[#8a8a8a]">Questions</p>
          <div className="grid grid-cols-4 gap-2">
            {data.questions.map((item, itemIndex) => {
              const status = questionStatus(item.examQuestionId)
              return (
                <button
                  key={item.examQuestionId}
                  type="button"
                  title={STATUS_LABEL[status]}
                  aria-label={`Question ${item.number}, ${STATUS_LABEL[status]}`}
                  aria-current={itemIndex === index ? "true" : undefined}
                  onClick={() => {
                    setCustom("")
                    setCustomOutput("")
                    setIndex(itemIndex)
                  }}
                  className={`flex h-10 items-center justify-center rounded-lg border text-sm ${questionTileClass(status, itemIndex === index)}`}
                >
                  {item.number}
                </button>
              )
            })}
          </div>
          <ul className="mt-3 space-y-1 text-[11px] text-[#8a8a8a]">
            {(["unchecked", "checked", "submitted"] as const).map((status) => (
              <li key={status} className="flex items-center gap-2">
                <span className={`size-3 rounded border ${STATUS_SWATCH[status]}`} />
                {STATUS_LABEL[status]}
              </li>
            ))}
          </ul>
        </aside>

        <section data-sitting-card className={`${panel === "problem" ? "flex" : "hidden lg:flex"} min-h-0 flex-col overflow-y-auto border-r border-border p-4`}>
          <p className="text-xs text-muted-foreground">Question {question.number} · {question.marks} marks</p>
          <h1 className="mt-1 font-heading text-2xl">{question.title}</h1>
          <p className="mt-3 text-sm leading-6">{question.prompt}</p>
          <div className="mt-4 rounded-lg border border-border bg-card p-3">
            <h2 className="text-sm font-medium">Function</h2>
            <p className="mt-1 font-mono text-sm">{question.signature}</p>
          </div>
          <div className="mt-3 rounded-lg border border-border bg-card p-3">
            <h2 className="text-sm font-medium">Important points</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">
              {question.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
          <div className="mt-4 space-y-3">
            {question.cases.filter((item) => !item.hidden).map((item, caseIndex) => (
              <div key={`${item.input}-${item.expected}`} className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg bg-muted p-3">
                  <p className="text-xs font-medium text-muted-foreground">Sample input {caseIndex + 1}</p>
                  <pre className="mt-1 overflow-x-auto font-mono text-sm">{item.input}</pre>
                </div>
                <div className="rounded-lg bg-muted p-3">
                  <p className="text-xs font-medium text-muted-foreground">Sample output {caseIndex + 1}</p>
                  <pre className="mt-1 overflow-x-auto font-mono text-sm">{item.expected}</pre>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Run checks the sample cases. {hiddenCount} hidden {hiddenCount === 1 ? "case is" : "cases are"} marked by the teacher and {hiddenCount === 1 ? "is" : "are"} not sent to this browser. Submit paper sends the whole paper. Return the value from the function. The server does not run the program.
          </p>
        </section>

        <section className={`${panel === "code" ? "flex" : "hidden lg:flex"} min-h-0 min-w-0 flex-col`}>
          <div className="relative z-20 flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-2">
            <span className="text-xs text-muted-foreground">Language</span>
            <div className="relative" ref={languageMenuRef}>
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={languageOpen}
                onClick={() => setLanguageOpen((open) => !open)}
                className="inline-flex h-8 min-w-44 items-center justify-between gap-2 rounded-md border border-input bg-white px-2.5 text-sm"
              >
                <span>{language.label}</span>
                <ChevronDown className="size-4 text-muted-foreground" />
              </button>
              {languageOpen ? (
                <div role="listbox" aria-label="Language" className="absolute left-0 top-full z-[90] mt-1 max-h-80 w-64 overflow-y-auto rounded-lg border border-[#e4e4e4] bg-white p-1 text-sm shadow-lg">
                  <p className="px-2 py-1 text-xs text-[#8a8a8a]">Runs in this browser</p>
                  {LANGUAGES.filter((item) => item.runnable).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={slot.language === item.id}
                      onClick={() => {
                        updateLanguage(item.id)
                        setLanguageOpen(false)
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-[#f4f8fb]"
                    >
                      <span className="flex-1">{item.label}</span>
                      {slot.language === item.id ? <Check className="size-4" /> : null}
                    </button>
                  ))}
                  <p className="px-2 py-1 text-xs text-[#8a8a8a]">Saved for the teacher</p>
                  {LANGUAGES.filter((item) => !item.runnable).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={slot.language === item.id}
                      onClick={() => {
                        updateLanguage(item.id)
                        setLanguageOpen(false)
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-[#f4f8fb]"
                    >
                      <span className="flex-1">{item.label}</span>
                      {slot.language === item.id ? <Check className="size-4" /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <button
              type="button"
              className="ml-auto text-xs text-muted-foreground underline-offset-2 hover:underline"
              disabled={frozen}
              onClick={() => updateSource(question.starters[slot.language])}
            >
              Reset code
            </button>
          </div>
          <CodeEditor value={source} onChange={updateSource} readOnly={frozen} label={`Code for ${question.title}`} />
          <div className="max-h-48 overflow-y-auto border-t border-border bg-card px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-medium">Test cases</h2>
              {sampleResults.length > 0 ? (
                <p className={`text-xs ${passedCount === sampleResults.length ? "text-emerald-700" : "text-destructive"}`}>
                  {passedCount} / {sampleResults.length} sample cases passed
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Run to compare your return value with the sample output.</p>
              )}
            </div>
            <ul className="mt-2 space-y-2">
              {sampleResults.map((item, caseIndex) => (
                <li key={`${item.input}-${caseIndex}`} className="rounded-md border border-border p-2 text-xs">
                  <p className={`font-medium ${item.pass ? "text-emerald-700" : "text-destructive"}`}>
                    Sample case {caseIndex + 1} · {item.pass ? "Passed" : "Wrong answer"}
                  </p>
                  <p className="mt-1 font-mono">Input {item.input}</p>
                  <p className="font-mono">Expected {item.expected}</p>
                  <p className="font-mono">Output {item.actual}</p>
                </li>
              ))}
              {hiddenCount > 0 ? (
                <li className="rounded-md border border-border p-2 text-xs text-muted-foreground">
                  {hiddenCount} hidden {hiddenCount === 1 ? "case stays" : "cases stay"} with the teacher. This page does not receive {hiddenCount === 1 ? "its input or expected output" : "their inputs or expected outputs"}.
                </li>
              ) : null}
            </ul>
            <label className="mt-3 grid gap-1 text-xs">
              Custom input
              <input
                value={custom}
                onChange={(event) => setCustom(event.target.value)}
                placeholder="4"
                className="h-8 rounded-md border border-input bg-background px-2 font-mono text-sm"
              />
            </label>
            {customOutput ? <p className="mt-1 font-mono text-xs">Custom output {customOutput}</p> : null}
            {summary ? (
              <ul className="mt-3 space-y-1 text-xs">
                {summary.map((row) => (
                  <li key={row.title}>
                    {row.title}: {row.passed}/{row.total}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </section>
      </div>

      {confirming ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-background/80 p-4" role="dialog" aria-modal="true" aria-labelledby="submit-title">
          <div className="w-full max-w-md space-y-3 rounded-xl border border-border bg-card p-5">
            <h2 id="submit-title" className="font-heading text-2xl">Submit this paper?</h2>
            <p className="text-sm leading-6 text-muted-foreground">
              {data.mode === "preview"
                ? "You leave this page for the confirmation. A preview does not send a student's paper."
                : data.mode === "exam"
                  ? "You cannot change your answers after this. A teacher confirms the official mark, and you leave this page."
                  : "The case check is stored. It is not the official mark. You leave this page."}
            </p>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirming(false)} disabled={running}>
                Go back
              </Button>
              <Button type="button" onClick={() => void finish()} disabled={running}>
                {running ? "Sending…" : "Submit paper"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <footer className="flex flex-wrap items-center gap-2 border-t border-border bg-card px-3 py-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setCustom("")
            setCustomOutput("")
            setIndex((value) => Math.max(0, value - 1))
          }}
          disabled={index === 0}
        >
          Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setCustom("")
            setCustomOutput("")
            setIndex((value) => Math.min(data.questions.length - 1, value + 1))
          }}
          disabled={index === data.questions.length - 1}
        >
          Next
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => void save()} disabled={frozen || saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
          <Button type="button" variant="secondary" onClick={() => void run()} disabled={frozen || running}>
            {running ? "Running…" : "Run"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void submitQuestion()}
            disabled={frozen || running || handedIn.has(question.examQuestionId)}
          >
            <Check />
            {handedIn.has(question.examQuestionId) ? "Submitted" : "Submit question"}
          </Button>
        </div>
      </footer>
    </div>
  )
}
