"use client"

import { useRef } from "react"

export function CodeEditor({
  value,
  onChange,
  readOnly,
  label,
}: {
  value: string
  onChange: (value: string) => void
  readOnly: boolean
  label: string
}) {
  const gutter = useRef<HTMLPreElement>(null)
  const lines = value.split("\n").length
  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-zinc-950 text-zinc-100">
      <pre
        ref={gutter}
        aria-hidden
        className="w-10 shrink-0 select-none overflow-hidden border-r border-white/10 py-3 text-right font-mono text-xs leading-6 text-zinc-500"
      >
        {Array.from({ length: Math.max(lines, 12) }, (_, index) => String(index + 1)).join("\n")}
      </pre>
      <textarea
        aria-label={label}
        value={value}
        readOnly={readOnly}
        spellCheck={false}
        onScroll={(event) => {
          if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop
        }}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Tab" || readOnly) return
          event.preventDefault()
          const target = event.currentTarget
          const start = target.selectionStart
          const next = `${value.slice(0, start)}  ${value.slice(target.selectionEnd)}`
          onChange(next)
          requestAnimationFrame(() => {
            target.selectionStart = start + 2
            target.selectionEnd = start + 2
          })
        }}
        className={`min-h-0 w-full flex-1 resize-none bg-transparent px-3 py-3 font-mono text-sm leading-6 outline-none ${readOnly ? "cursor-default" : "cursor-text"}`}
      />
    </div>
  )
}
