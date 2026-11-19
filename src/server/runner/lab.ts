export type LabResult = {
  stdout: string
  stderr: string
  passed: boolean
  steps: number
}

export type LabCase = {
  input: string
  expected: string
}

type Value = number | string

const NAME = /^[A-Za-z_][A-Za-z0-9_]*/

export function runLab(
  source: string,
  expectedOutput: string,
  instructionLimit = 2000,
  inputs: string[] = [],
): LabResult {
  if (source.length > 8000) {
    return { stdout: "", stderr: "That program is too long.", passed: false, steps: 0 }
  }
  const env = new Map<string, Value>()
  const lines: string[] = []
  let steps = 0
  let inputIndex = 0

  const charge = () => {
    steps += 1
    if (steps > instructionLimit) {
      throw new Error("The program used its instruction limit.")
    }
  }

  const nextInput = () => {
    const val = inputs[inputIndex] ?? ""
    inputIndex += 1
    return val
  }

  try {
    const rawLines = source.split(/\r?\n/)
    for (const raw of rawLines) {
      const line = raw.trim()
      if (!line || line.startsWith("#")) continue
      if (/^(import|from|require|eval|exec|open|process|__)\b/.test(line)) {
        throw new Error("This lab accepts assignments and print only.")
      }
      if (line.startsWith("print(") && line.endsWith(")")) {
        const inner = line.slice(6, -1).trim()
        const value = evalExpr(inner, env, charge, nextInput)
        lines.push(String(value))
        continue
      }
      const eq = line.indexOf("=")
      if (eq <= 0) throw new Error(`Could not read this line: ${line}`)
      const name = line.slice(0, eq).trim()
      if (!NAME.test(name) || name.length !== (name.match(NAME)?.[0].length ?? 0)) {
        throw new Error(`'${name}' is not a name this lab can store.`)
      }
      const value = evalExpr(line.slice(eq + 1).trim(), env, charge, nextInput)
      charge()
      env.set(name, value)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "The program stopped."
    return { stdout: lines.join("\n"), stderr: message, passed: false, steps }
  }
  const stdout = lines.join("\n")
  const passed = stdout.trimEnd() === expectedOutput.trimEnd()
  return {
    stdout,
    stderr: passed ? "" : "Output does not match the expected result.",
    passed,
    steps,
  }
}

function evalExpr(input: string, env: Map<string, Value>, charge: () => void, nextInput: () => string): Value {
  const parser = new Parser(input, env, charge, nextInput)
  const value = parser.parseExpression()
  parser.skip()
  if (parser.rest()) throw new Error(`Could not read '${parser.rest()}'.`)
  return value
}

class Parser {
  private index = 0

  constructor(
    private readonly input: string,
    private readonly env: Map<string, Value>,
    private readonly charge: () => void,
    private readonly nextInput: () => string,
  ) {}

  rest() {
    return this.input.slice(this.index).trim()
  }

  skip() {
    while (this.index < this.input.length && this.input[this.index] === " ") this.index += 1
  }

  parseExpression(): Value {
    return this.parseAdd()
  }

  private parseAdd(): Value {
    let value = this.parseMul()
    for (;;) {
      this.skip()
      const op = this.input[this.index]
      if (op !== "+" && op !== "-") break
      this.index += 1
      const right = this.parseMul()
      this.charge()
      value = apply(op, value, right)
    }
    return value
  }

  private parseMul(): Value {
    let value = this.parseUnary()
    for (;;) {
      this.skip()
      const op = this.input[this.index]
      if (op !== "*" && op !== "/" && op !== "%") break
      this.index += 1
      const right = this.parseUnary()
      this.charge()
      value = apply(op, value, right)
    }
    return value
  }

  private parseUnary(): Value {
    this.skip()
    if (this.input[this.index] === "-") {
      this.index += 1
      const value = this.parseUnary()
      this.charge()
      if (typeof value !== "number") throw new Error("Minus applies to numbers.")
      return -value
    }
    return this.parsePrimary()
  }

  private parsePrimary(): Value {
    this.skip()
    const char = this.input[this.index]
    if (char === "(") {
      this.index += 1
      const value = this.parseExpression()
      this.skip()
      if (this.input[this.index] !== ")") throw new Error("A bracket was not closed.")
      this.index += 1
      return value
    }
    if (char === '"') return this.parseString()
    if (char >= "0" && char <= "9") return this.parseNumber()

    const match = this.input.slice(this.index).match(NAME)
    if (!match) throw new Error("Expected a number, a name, or a quoted word.")
    const name = match[0]
    this.index += name.length

    if (name === "input") {
      this.skip()
      if (this.input[this.index] === "(") {
        this.index += 1
        this.skip()
        // allow optional prompt string
        if (this.input[this.index] === '"') this.parseString()
        this.skip()
        if (this.input[this.index] !== ")") throw new Error("Expected ) after input.")
        this.index += 1
        const raw = this.nextInput()
        return isNaN(Number(raw)) || raw.trim() === "" ? raw : Number(raw)
      }
    }

    if (!this.env.has(name)) throw new Error(`'${name}' has no value yet.`)
    return this.env.get(name)!
  }

  private parseNumber() {
    const match = this.input.slice(this.index).match(/^\d+(\.\d+)?/)
    if (!match) throw new Error("Expected a number.")
    this.index += match[0].length
    return Number(match[0])
  }

  private parseString() {
    this.index += 1
    let value = ""
    while (this.index < this.input.length) {
      const char = this.input[this.index]
      this.index += 1
      if (char === '"') return value
      if (char === "\\") {
        const next = this.input[this.index]
        if (next === undefined) throw new Error("A quote was not closed.")
        value += next
        this.index += 1
        continue
      }
      value += char
    }
    throw new Error("A quote was not closed.")
  }
}

function apply(op: string, left: Value, right: Value): Value {
  if (op === "+" && (typeof left === "string" || typeof right === "string")) {
    return String(left) + String(right)
  }
  if (typeof left !== "number" || typeof right !== "number") {
    throw new Error("That operation needs numbers.")
  }
  if ((op === "/" || op === "%") && right === 0) throw new Error("Division by zero.")
  if (op === "+") return left + right
  if (op === "-") return left - right
  if (op === "*") return left * right
  if (op === "/") return left / right
  return left % right
}
