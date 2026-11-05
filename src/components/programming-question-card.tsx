"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"

type CaseRow = { input: string; expected: string }

export function ProgrammingQuestionCard({
  index,
  marks,
  title,
  prompt,
  rule,
  examples,
  cases,
  sample,
}: {
  index: number
  marks: number
  title: string
  prompt: string
  rule: string
  examples: CaseRow[]
  cases: CaseRow[]
  sample?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <li id={`question-${index}`} className="scroll-mt-20 rounded-xl border border-border bg-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span>
          <span className="text-xs text-muted-foreground">
            Question {index} · {marks} marks
          </span>
          <span className="mt-0.5 block font-heading text-xl">{title}</span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="border-t border-border px-4 py-4">
          <p className="text-sm leading-6">{prompt}</p>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{rule}</p>
          <div className="mt-4">
            <h4 className="text-sm font-medium">Examples</h4>
            <ul className="mt-1 space-y-1 text-sm">
              {examples.map((row) => (
                <li key={`${row.input}-${row.expected}`}>
                  Input <span className="font-mono">{row.input}</span> → <span className="font-mono">{row.expected}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-4">
            <h4 className="text-sm font-medium">Cases</h4>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[16rem] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Input</th>
                    <th className="py-2 font-medium">Expected</th>
                  </tr>
                </thead>
                <tbody>
                  {cases.map((row) => (
                    <tr key={`${row.input}-${row.expected}`} className="border-b border-border/70">
                      <td className="py-2 pr-4 font-mono">{row.input}</td>
                      <td className="py-2 font-mono">{row.expected}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {sample ? (
            <div className="mt-4">
              <h4 className="text-sm font-medium">Sample program</h4>
              <p className="mt-1 text-xs text-muted-foreground">Python reference stored as the answer key. It is not executed.</p>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs leading-5">{sample}</pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
