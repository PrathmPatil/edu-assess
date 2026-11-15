export const PROGRAMMING_SUBJECT = {
  name: "Programming Language",
  code: "PROG",
} as const

export const PROGRAMMING_KIND = "programming-practice"
export const PROGRAMMING_GRADES = ["9", "10"] as const
export const PROGRAMMING_DIVISION = "A"
export const PROGRAMMING_MARKS = 5
export const PROGRAMMING_DURATION_MINUTES = 90

export type ProgrammingCase = {
  input: string
  expected: string
}

export type ProgrammingQuestion = {
  chapter: string
  title: string
  prompt: string
  rule: string
  examples: ProgrammingCase[]
  cases: ProgrammingCase[]
  sample: string
}

export const PROGRAMMING_QUESTIONS: ProgrammingQuestion[] = [
  {
    chapter: "1",
    title: "Even or odd",
    prompt: "Given an integer n, determine whether it is even or odd.",
    rule: "A number is even when it is divisible by 2. Zero and negative even numbers are even. Every other integer is odd.",
    examples: [
      { input: "4", expected: "Even" },
      { input: "7", expected: "Odd" },
    ],
    cases: [
      { input: "0", expected: "Even" },
      { input: "1", expected: "Odd" },
      { input: "-4", expected: "Even" },
      { input: "-7", expected: "Odd" },
      { input: "100", expected: "Even" },
    ],
    sample: `def even_or_odd(n):
    if n % 2 == 0:
        return "Even"
    return "Odd"`,
  },
  {
    chapter: "2",
    title: "Largest of three numbers",
    prompt: "Given three numbers a, b, and c, return the largest.",
    rule: "Compare all three values. When two or three of them share the largest value, return that shared value.",
    examples: [{ input: "(10, 20, 30)", expected: "30" }],
    cases: [
      { input: "(10, 20, 30)", expected: "30" },
      { input: "(30, 20, 10)", expected: "30" },
      { input: "(5, 5, 2)", expected: "5" },
      { input: "(-5, -2, -9)", expected: "-2" },
      { input: "(7, 7, 7)", expected: "7" },
    ],
    sample: `def largest(a, b, c):
    if a >= b and a >= c:
        return a
    elif b >= a and b >= c:
        return b
    return c`,
  },
  {
    chapter: "3",
    title: "Leap year",
    prompt: "Check whether a year is a leap year.",
    rule: "A year is a leap year if it is divisible by 400, or divisible by 4 but not by 100. Report Leap year or Not a leap year.",
    examples: [
      { input: "2024", expected: "Leap year" },
      { input: "2025", expected: "Not a leap year" },
    ],
    cases: [
      { input: "2024", expected: "Leap year" },
      { input: "2025", expected: "Not a leap year" },
      { input: "1900", expected: "Not a leap year" },
      { input: "2000", expected: "Leap year" },
      { input: "2400", expected: "Leap year" },
    ],
    sample: `def is_leap_year(year):
    if year % 400 == 0:
        return True
    elif year % 100 == 0:
        return False
    return year % 4 == 0`,
  },
  {
    chapter: "4",
    title: "Reverse a string",
    prompt: "Reverse a string without changing its characters.",
    rule: "Keep every character, including digits. An empty string stays empty.",
    examples: [{ input: '"hello"', expected: '"olleh"' }],
    cases: [
      { input: '"hello"', expected: '"olleh"' },
      { input: '"Python"', expected: '"nohtyP"' },
      { input: '"a"', expected: '"a"' },
      { input: '""', expected: '""' },
      { input: '"12345"', expected: '"54321"' },
    ],
    sample: `def reverse_string(s):
    return s[::-1]`,
  },
  {
    chapter: "5",
    title: "Palindrome",
    prompt: "Check whether a string is a palindrome.",
    rule: "A palindrome reads the same forward and backward. Ignore letter case and spaces. An empty string is a palindrome.",
    examples: [
      { input: '"madam"', expected: "True" },
      { input: '"Race car"', expected: "True" },
    ],
    cases: [
      { input: '"madam"', expected: "True" },
      { input: '"Race car"', expected: "True" },
      { input: '"hello"', expected: "False" },
      { input: '""', expected: "True" },
      { input: '"A"', expected: "True" },
    ],
    sample: `def is_palindrome(s):
    cleaned = "".join(s.lower().split())
    return cleaned == cleaned[::-1]`,
  },
  {
    chapter: "6",
    title: "Factorial",
    prompt: "Calculate n!, the product of every integer from n down to 1.",
    rule: "By definition, 0! = 1. A negative number is an error, not a factorial.",
    examples: [
      { input: "5", expected: "120" },
      { input: "0", expected: "1" },
    ],
    cases: [
      { input: "0", expected: "1" },
      { input: "1", expected: "1" },
      { input: "5", expected: "120" },
      { input: "6", expected: "720" },
      { input: "-1", expected: "Error" },
    ],
    sample: `def factorial(n):
    if n < 0:
        raise ValueError("Number must be non-negative")
    result = 1
    for i in range(2, n + 1):
        result *= i
    return result`,
  },
  {
    chapter: "7",
    title: "Prime number",
    prompt: "Check whether a number is prime.",
    rule: "A prime number is greater than 1 and has exactly two positive divisors: 1 and itself. Numbers below 2 are not prime.",
    examples: [
      { input: "17", expected: "True" },
      { input: "9", expected: "False" },
    ],
    cases: [
      { input: "-5", expected: "False" },
      { input: "0", expected: "False" },
      { input: "1", expected: "False" },
      { input: "2", expected: "True" },
      { input: "9", expected: "False" },
      { input: "17", expected: "True" },
    ],
    sample: `def is_prime(n):
    if n < 2:
        return False
    for i in range(2, int(n ** 0.5) + 1):
        if n % i == 0:
            return False
    return True`,
  },
  {
    chapter: "8",
    title: "Sum of digits",
    prompt: "Given an integer, return the sum of its digits.",
    rule: "Ignore the negative sign. The sum of the digits of 0 is 0.",
    examples: [
      { input: "123", expected: "6" },
      { input: "-123", expected: "6" },
    ],
    cases: [
      { input: "123", expected: "6" },
      { input: "999", expected: "27" },
      { input: "0", expected: "0" },
      { input: "-123", expected: "6" },
      { input: "1001", expected: "2" },
    ],
    sample: `def sum_of_digits(n):
    n = abs(n)
    total = 0
    while n > 0:
        total += n % 10
        n //= 10
    return total`,
  },
  {
    chapter: "9",
    title: "Second-largest number",
    prompt: "Given a list, find the second-largest distinct value.",
    rule: "Duplicates do not count as a second value. If fewer than two distinct numbers exist, the result is None.",
    examples: [
      { input: "[10, 20, 30]", expected: "20" },
      { input: "[7, 7, 7]", expected: "None" },
    ],
    cases: [
      { input: "[10, 20, 30]", expected: "20" },
      { input: "[5, 5, 4]", expected: "4" },
      { input: "[7, 7, 7]", expected: "None" },
      { input: "[-1, -5, -3]", expected: "-3" },
      { input: "[]", expected: "None" },
      { input: "[10]", expected: "None" },
    ],
    sample: `def second_largest(nums):
    unique = set(nums)
    if len(unique) < 2:
        return None
    largest = second = float("-inf")
    for n in unique:
        if n > largest:
            second = largest
            largest = n
        elif n > second:
            second = n
    return second`,
  },
  {
    chapter: "10",
    title: "Count vowels",
    prompt: "Count the vowels in a string.",
    rule: "Count a, e, i, o, and u only. Ignore letter case. Other letters, including y, are not vowels.",
    examples: [
      { input: '"hello"', expected: "2" },
      { input: '"Education"', expected: "5" },
    ],
    cases: [
      { input: '"hello"', expected: "2" },
      { input: '"AEIOU"', expected: "5" },
      { input: '"rhythm"', expected: "0" },
      { input: '""', expected: "0" },
      { input: '"Education"', expected: "5" },
    ],
    sample: `def count_vowels(s):
    vowels = set("aeiou")
    return sum(1 for ch in s.lower() if ch in vowels)`,
  },
]

const MARKING_NOTE =
  "Write a program for this question. A teacher marks it against the cases. Sample programs are Python and are not run on the server."

function hiddenCases(question: ProgrammingQuestion) {
  const shown = new Set(question.examples.map((row) => row.input))
  return question.cases.filter((row) => !shown.has(row.input))
}

export function programmingStem(question: ProgrammingQuestion) {
  return [
    question.prompt,
    "",
    question.rule,
    "",
    "Examples",
    ...question.examples.map((row) => `- Input ${row.input} → ${row.expected}`),
    "",
    MARKING_NOTE,
  ].join("\n")
}

export function programmingAnswerKey(question: ProgrammingQuestion) {
  const hidden = hiddenCases(question)
  return [
    question.rule,
    "",
    question.sample,
    "",
    "Hidden cases",
    ...hidden.map((row) => `- Input ${row.input} → ${row.expected}`),
  ].join("\n")
}

export function programmingTitle(gradeLabel: string) {
  return `Programming Language — Class ${gradeLabel}`
}

export const PROGRAMMING_RUBRIC = [
  {
    name: "Listed cases",
    maximumMarks: 3,
    detail: "Every listed case, including the examples, produces the expected result.",
  },
  {
    name: "Boundaries",
    maximumMarks: 2,
    detail: "Zero, negatives, empty text, duplicates, and invalid input follow the rule.",
  },
] as const
