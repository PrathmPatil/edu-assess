import type { SittingRules } from "@/lib/sitting"

export const LANGUAGES = [
  { id: "python", label: "Python 3", runnable: true },
  { id: "javascript", label: "JavaScript", runnable: true },
  { id: "typescript", label: "TypeScript", runnable: false },
  { id: "java", label: "Java", runnable: false },
  { id: "c", label: "C", runnable: false },
  { id: "cpp", label: "C++", runnable: false },
  { id: "csharp", label: "C#", runnable: false },
  { id: "go", label: "Go", runnable: false },
  { id: "php", label: "PHP", runnable: false },
  { id: "ruby", label: "Ruby", runnable: false },
  { id: "kotlin", label: "Kotlin", runnable: false },
  { id: "swift", label: "Swift", runnable: false },
  { id: "rust", label: "Rust", runnable: false },
] as const

export type LanguageId = (typeof LANGUAGES)[number]["id"]

export type JudgeKind = "text" | "number" | "bool" | "leap" | "factorial" | "optional"

export type ProblemSpec = {
  chapter: string
  title: string
  prompt: string
  signature: string
  points: string[]
  kind: JudgeKind
  functionName: string
  invoke: "wrap" | "raw"
  starters: Record<LanguageId, string>
}

function code(
  name: string,
  params: string,
  javaReturn: string,
  javaParams: string,
  cppReturn: string,
  cppParams: string,
  javaBody: string,
  cppBody: string,
): Record<LanguageId, string> {
  return {
    python: `def ${name}(${params}):\n    pass\n`,
    javascript: `function ${name}(${params}) {\n\n}\n`,
    typescript: `function ${name}(${params}) {\n\n}\n`,
    java: `public class Solution {\n    public static ${javaReturn} ${name}(${javaParams}) {\n        ${javaBody}\n    }\n}\n`,
    c: `#include <stdio.h>\n\n/* ${name}(${params}) */\n`,
    cpp: `#include <string>\n#include <vector>\nusing namespace std;\n\n${cppReturn} ${name}(${cppParams}) {\n    ${cppBody}\n}\n`,
    csharp: `public class Solution {\n    public static object ${name}(${params}) {\n        return null;\n    }\n}\n`,
    go: `package main\n\nfunc ${name}() interface{} {\n\treturn nil\n}\n`,
    php: `<?php\nfunction ${name}(${params}) {\n\n}\n`,
    ruby: `def ${name}(${params})\nend\n`,
    kotlin: `fun ${name}(${params}): Any? {\n    return null\n}\n`,
    swift: `func ${name}(${params}) -> Any? {\n    return nil\n}\n`,
    rust: `fn ${name}() {\n}\n`,
  }
}

export const PROGRAMMING_PROBLEMS: ProblemSpec[] = [
  {
    chapter: "1",
    title: "Even or odd",
    prompt: "Given an integer n, determine whether it is even or odd.",
    signature: "even_or_odd(n) -> Even or Odd",
    points: [
      "Return Even or Odd. Do not print the answer.",
      "Zero is even. A negative even number is still even.",
      "n is a single integer.",
    ],
    kind: "text",
    functionName: "even_or_odd",
    invoke: "wrap",
    starters: code("even_or_odd", "n", "String", "int n", "string", "int n", 'return "";', 'return "";'),
  },
  {
    chapter: "2",
    title: "Largest of three numbers",
    prompt: "Given three numbers a, b, and c, return the largest.",
    signature: "largest(a, b, c) -> number",
    points: [
      "Compare all three values.",
      "When two or three share the largest value, return that value.",
      "Negative numbers are allowed.",
    ],
    kind: "number",
    functionName: "largest",
    invoke: "raw",
    starters: code("largest", "a, b, c", "int", "int a, int b, int c", "int", "int a, int b, int c", "return 0;", "return 0;"),
  },
  {
    chapter: "3",
    title: "Leap year",
    prompt: "Check whether a year is a leap year.",
    signature: "is_leap_year(year) -> Leap year or Not a leap year",
    points: [
      "A year is a leap year if it is divisible by 400, or divisible by 4 but not by 100.",
      "1900 is not a leap year. 2000 is a leap year.",
      "Return Leap year or Not a leap year. True and False are also accepted.",
    ],
    kind: "leap",
    functionName: "is_leap_year",
    invoke: "wrap",
    starters: code("is_leap_year", "year", "boolean", "int year", "bool", "int year", "return false;", "return false;"),
  },
  {
    chapter: "4",
    title: "Reverse a string",
    prompt: "Reverse a string without changing its characters.",
    signature: "reverse_string(s) -> string",
    points: [
      "Keep every character, including digits.",
      "An empty string stays empty.",
      "Do not sort the characters. Reverse their order.",
    ],
    kind: "text",
    functionName: "reverse_string",
    invoke: "wrap",
    starters: code("reverse_string", "s", "String", "String s", "string", "string s", 'return "";', 'return "";'),
  },
  {
    chapter: "5",
    title: "Palindrome",
    prompt: "Check whether a string is a palindrome.",
    signature: "is_palindrome(s) -> True or False",
    points: [
      "A palindrome reads the same forward and backward.",
      "Ignore letter case and spaces.",
      "An empty string is a palindrome.",
    ],
    kind: "bool",
    functionName: "is_palindrome",
    invoke: "wrap",
    starters: code("is_palindrome", "s", "boolean", "String s", "bool", "string s", "return false;", "return false;"),
  },
  {
    chapter: "6",
    title: "Factorial",
    prompt: "Calculate n!, the product of every integer from n down to 1.",
    signature: "factorial(n) -> number or Error",
    points: [
      "By definition, 0! = 1.",
      "A negative number is an error, not a factorial.",
      "Return the number for 0 and every positive integer.",
    ],
    kind: "factorial",
    functionName: "factorial",
    invoke: "wrap",
    starters: code("factorial", "n", "int", "int n", "int", "int n", "return 0;", "return 0;"),
  },
  {
    chapter: "7",
    title: "Prime number",
    prompt: "Check whether a number is prime.",
    signature: "is_prime(n) -> True or False",
    points: [
      "A prime number is greater than 1 and has exactly two positive divisors: 1 and itself.",
      "0, 1, and negative numbers are not prime.",
      "2 is prime.",
    ],
    kind: "bool",
    functionName: "is_prime",
    invoke: "wrap",
    starters: code("is_prime", "n", "boolean", "int n", "bool", "int n", "return false;", "return false;"),
  },
  {
    chapter: "8",
    title: "Sum of digits",
    prompt: "Given an integer, return the sum of its digits.",
    signature: "sum_of_digits(n) -> number",
    points: [
      "Ignore the negative sign.",
      "The sum of the digits of 0 is 0.",
      "Add the digits. Do not multiply them.",
    ],
    kind: "number",
    functionName: "sum_of_digits",
    invoke: "wrap",
    starters: code("sum_of_digits", "n", "int", "int n", "int", "int n", "return 0;", "return 0;"),
  },
  {
    chapter: "9",
    title: "Second-largest number",
    prompt: "Given a list, find the second-largest distinct value.",
    signature: "second_largest(nums) -> number or None",
    points: [
      "Duplicates do not count as a second value.",
      "Return None when fewer than two distinct numbers exist.",
      "An empty list returns None.",
    ],
    kind: "optional",
    functionName: "second_largest",
    invoke: "wrap",
    starters: code(
      "second_largest",
      "nums",
      "Integer",
      "int[] nums",
      "int",
      "vector<int> nums",
      "return null;",
      "return 0;",
    ),
  },
  {
    chapter: "10",
    title: "Count vowels",
    prompt: "Count the vowels in a string.",
    signature: "count_vowels(s) -> number",
    points: [
      "Count a, e, i, o, and u only.",
      "Ignore letter case.",
      "The letter y is not a vowel. An empty string has 0 vowels.",
    ],
    kind: "number",
    functionName: "count_vowels",
    invoke: "wrap",
    starters: code("count_vowels", "s", "int", "String s", "int", "string s", "return 0;", "return 0;"),
  },
]

export function callExpression(problem: Pick<ProblemSpec, "functionName" | "invoke">, input: string) {
  if (problem.invoke === "raw") return `${problem.functionName}${input}`
  return `${problem.functionName}(${input})`
}

export function isLanguageId(value: string): value is LanguageId {
  return LANGUAGES.some((language) => language.id === value)
}

export type CodingCase = { input: string; expected: string; hidden: boolean }

export type CodingQuestion = {
  examQuestionId: string
  number: number
  marks: number
  title: string
  prompt: string
  signature: string
  points: string[]
  kind: JudgeKind
  functionName: string
  invoke: "wrap" | "raw"
  starters: Record<LanguageId, string>
  cases: CodingCase[]
  hiddenCaseCount: number
}

export type CodingDraft = {
  examQuestionId: string
  language: LanguageId
  files: Record<LanguageId, string>
  handedIn: boolean
}

export type CodingWorkspaceData = {
  examId: string
  title: string
  classLabel: string
  durationMinutes: number
  totalMarks: number
  mode: "practice" | "exam" | "preview"
  locked: boolean
  expiresAt: string | null
  attemptId: string | null
  questions: CodingQuestion[]
  drafts: CodingDraft[]
  sitting: SittingRules | null
}

export type CaseResult = {
  input: string
  expected: string
  actual: string
  pass: boolean
  hidden: boolean
}

export function readReturned(output: string): { error: boolean; text: string } {
  const line = output
    .split("\n")
    .map((row) => row.trim())
    .filter(Boolean)
    .at(-1) ?? ""
  if (line.startsWith("__ERROR__")) {
    return { error: true, text: line.slice("__ERROR__".length) || "Error" }
  }
  if (line.startsWith("__VALUE__")) {
    let raw = line.slice("__VALUE__".length)
    if (
      raw.length >= 2 &&
      ((raw.startsWith("'") && raw.endsWith("'")) || (raw.startsWith('"') && raw.endsWith('"')))
    ) {
      raw = raw.slice(1, -1).replace(/\\'/g, "'").replace(/\\"/g, '"')
    }
    return { error: false, text: raw }
  }
  return { error: true, text: output.trim() || "The program did not return a value." }
}

function unquote(value: string) {
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
  ) {
    return value.slice(1, -1)
  }
  return value
}

function asBool(text: string) {
  if (text === "True" || text === "true") return "True"
  if (text === "False" || text === "false") return "False"
  return text
}

function asLeap(text: string) {
  if (text === "True" || text === "true") return "Leap year"
  if (text === "False" || text === "false") return "Not a leap year"
  return text
}

export function judgeCase(kind: JudgeKind, expected: string, returned: { error: boolean; text: string }): {
  pass: boolean
  actual: string
} {
  if (kind === "factorial" && returned.error) {
    return { pass: expected === "Error", actual: "Error" }
  }
  if (kind === "leap") {
    const actual = returned.error ? "Error" : asLeap(returned.text)
    return { pass: actual === expected, actual }
  }
  if (returned.error) return { pass: false, actual: "Error" }
  if (kind === "bool") {
    const actual = asBool(returned.text)
    return { pass: actual === expected, actual }
  }
  if (kind === "optional" && (expected === "None" || returned.text === "None" || returned.text === "null")) {
    const actual = returned.text === "null" ? "None" : returned.text
    return { pass: expected === "None" && actual === "None", actual }
  }
  if (kind === "number" || kind === "factorial" || kind === "optional") {
    const actual = returned.text
    const pass = actual.trim() !== "" && Number(actual) === Number(expected)
    return { pass, actual }
  }
  const actual = returned.text
  return { pass: actual === unquote(expected), actual }
}
