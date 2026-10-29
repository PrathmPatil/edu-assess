"use client"

import {
  callExpression,
  judgeCase,
  readReturned,
  type CaseResult,
  type JudgeKind,
  type LanguageId,
  type ProblemSpec,
} from "@/lib/programming-problems"

type RunnableProblem = Pick<ProblemSpec, "functionName" | "invoke" | "kind">

type Skulpt = {
  configure: (options: {
    output: (text: string) => void
    read: (filename: string) => string
    execLimit: number
    __future__?: unknown
  }) => void
  builtinFiles?: { files: Record<string, string> }
  python3?: unknown
  misceval: {
    asyncToPromise: (work: () => unknown) => Promise<unknown>
  }
  importMainWithBody: (name: string, dump: boolean, body: string, canSuspend: boolean) => unknown
}

declare global {
  interface Window {
    Sk?: Skulpt
  }
}

let skulptPromise: Promise<Skulpt> | null = null

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`)
    if (existing) {
      resolve()
      return
    }
    const script = document.createElement("script")
    script.src = src
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error("The Python runner did not load."))
    document.body.appendChild(script)
  })
}

function loadSkulpt() {
  if (!skulptPromise) {
    skulptPromise = (async () => {
      await loadScript("/vendor/skulpt.min.js")
      await loadScript("/vendor/skulpt-stdlib.js")
      if (!window.Sk) throw new Error("The Python runner did not load.")
      return window.Sk
    })()
  }
  return skulptPromise
}

function blocked(source: string) {
  return /^\s*(import|from)\s+/m.test(source) || source.includes("__import__") || source.includes("eval(") || source.includes("exec(")
}

async function runPython(source: string, expression: string) {
  if (blocked(source)) {
    return { error: true, text: "Imports are not available in this test." }
  }
  const Sk = await loadSkulpt()
  let output = ""
  Sk.configure({
    output: (text) => {
      output += text
    },
    read: (filename) => {
      if (!Sk.builtinFiles || Sk.builtinFiles.files[filename] === undefined) {
        throw new Error("Imports are not available in this test.")
      }
      return Sk.builtinFiles.files[filename]
    },
    execLimit: 10000,
    __future__: Sk.python3,
  })
  const program = `${source}\ntry:\n    __value = ${expression}\n    print("__VALUE__" + repr(__value))\nexcept Exception as __err:\n    print("__ERROR__" + str(__err))\n`
  try {
    await Sk.misceval.asyncToPromise(() => Sk.importMainWithBody("<stdin>", false, program, true))
  } catch (error) {
    const message = error instanceof Error ? error.message : "The program stopped."
    return { error: true, text: message.includes("time limit") || message.includes("execLimit") ? "Time limit exceeded." : message }
  }
  return readReturned(output)
}

function runJavaScript(source: string, expression: string) {
  if (blocked(source) || /\b(fetch|XMLHttpRequest|WebSocket|localStorage|document|window|Function|eval)\b/.test(source)) {
    return Promise.resolve({ error: true, text: "That JavaScript is outside this test." })
  }
  return new Promise<{ error: boolean; text: string }>((resolve) => {
    const worker = new Worker(
      URL.createObjectURL(
        new Blob(
          [
            `self.onmessage = (event) => {
              const source = event.data.source
              const expression = event.data.expression
              const send = (value) => {
                if (value === null || value === undefined) return "None"
                if (typeof value === "boolean") return value ? "True" : "False"
                if (typeof value === "number") return String(value)
                if (typeof value === "string") return value
                return String(value)
              }
              try {
                const fn = new Function('"use strict";\\n' + source + '\\nreturn (' + expression + ');')
                self.postMessage({ error: false, text: send(fn()) })
              } catch (error) {
                self.postMessage({ error: true, text: error && error.message ? String(error.message) : "Error" })
              }
            }`,
          ],
          { type: "text/javascript" },
        ),
      ),
    )
    const timer = window.setTimeout(() => {
      worker.terminate()
      resolve({ error: true, text: "Time limit exceeded." })
    }, 1500)
    worker.onmessage = (event: MessageEvent<{ error: boolean; text: string }>) => {
      window.clearTimeout(timer)
      worker.terminate()
      resolve(event.data)
    }
    worker.onerror = () => {
      window.clearTimeout(timer)
      worker.terminate()
      resolve({ error: true, text: "The program stopped." })
    }
    worker.postMessage({ source, expression })
  })
}

export async function runCase(language: LanguageId, source: string, problem: RunnableProblem, input: string) {
  const expression = callExpression(problem, input)
  if (language === "python") return runPython(source, expression)
  if (language === "javascript") return runJavaScript(source, expression)
  return { error: true, text: "Run checks Python and JavaScript in this browser." }
}

export async function runCases(
  language: LanguageId,
  source: string,
  problem: RunnableProblem,
  cases: { input: string; expected: string; hidden: boolean }[],
): Promise<CaseResult[]> {
  const results: CaseResult[] = []
  for (const item of cases) {
    const returned = await runCase(language, source, problem, item.input)
    const judged = judgeCase(problem.kind as JudgeKind, item.expected, returned)
    results.push({
      input: item.input,
      expected: item.expected,
      actual: judged.actual,
      pass: judged.pass,
      hidden: item.hidden,
    })
  }
  return results
}
