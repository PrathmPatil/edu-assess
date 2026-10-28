import type { QuestionType } from "@prisma/client"

export type SectionKey = "A" | "B" | "C"

export type Slot = {
  type: QuestionType
  marks: number
  section: SectionKey
}

export const SECTION_META: Record<
  SectionKey,
  { title: string; instructions: string }
> = {
  A: {
    title: "Section A · Objective",
    instructions:
      "Choose the correct option. Each question shows its marks.",
  },
  B: {
    title: "Section B · Short answer",
    instructions:
      "Answer briefly. Show the working for numerical items.",
  },
  C: {
    title: "Section C · Long answer",
    instructions:
      "Answer in full. A rubric suggests marks, and a teacher confirms them.",
  },
}

const SECTION_ORDER: Record<SectionKey, number> = { A: 0, B: 1, C: 2 }

export function buildBlueprint(totalMarks: number): Slot[] {
  if (!Number.isInteger(totalMarks) || totalMarks < 1 || totalMarks > 100) {
    throw new Error("Total marks must be a whole number from 1 to 100.")
  }
  const slots: Slot[] = []
  let left = totalMarks
  const mcqTarget = Math.min(left, Math.max(0, Math.round(totalMarks * 0.4)))
  for (let i = 0; i < mcqTarget; i += 1) {
    slots.push({ type: "MCQ", marks: 1, section: "A" })
  }
  left -= mcqTarget

  let descriptiveBudget = totalMarks >= 10 ? Math.floor(left * 0.6) : 0
  while (descriptiveBudget >= 5 && left >= 5) {
    slots.push({ type: "DESCRIPTIVE", marks: 5, section: "C" })
    left -= 5
    descriptiveBudget -= 5
  }
  while (left >= 3) {
    slots.push({ type: "SHORT", marks: 3, section: "B" })
    left -= 3
  }
  while (left >= 2) {
    slots.push({ type: "SHORT", marks: 2, section: "B" })
    left -= 2
  }
  while (left >= 1) {
    slots.push({ type: "MCQ", marks: 1, section: "A" })
    left -= 1
  }
  slots.sort((a, b) => SECTION_ORDER[a.section] - SECTION_ORDER[b.section])
  return slots
}

export type RubricCriterion = {
  name: string
  maximumMarks: number
  detail: string
}

export type PaperCheckQuestion = {
  stem: string
  type: QuestionType
  marks: number
  answerKey: string
  source: string
  topicId: string | null
  options: { text: string; isCorrect: boolean }[]
  rubric: { maximumMarks: number }[] | null
}

export function normalizeStem(stem: string) {
  return stem
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function validatePaper(
  questions: PaperCheckQuestion[],
  totalMarks: number,
) {
  const errors: string[] = []
  const warnings: string[] = []
  const sum = questions.reduce((total, question) => total + question.marks, 0)
  if (sum !== totalMarks) {
    errors.push(
      `Marks add up to ${sum}, but this paper is set for ${totalMarks}.`,
    )
  }
  const seen = new Map<string, number>()
  questions.forEach((question, index) => {
    const number = index + 1
    if (!question.stem.trim()) {
      errors.push(`Question ${number} has an empty stem.`)
    }
    if (!Number.isInteger(question.marks) || question.marks < 1) {
      errors.push(`Question ${number} needs a whole mark value of at least 1.`)
    }
    const key = normalizeStem(question.stem)
    if (key) {
      const previous = seen.get(key)
      if (previous) {
        errors.push(
          `Question ${number} repeats question ${previous}. Replace one of them.`,
        )
      } else {
        seen.set(key, number)
      }
    }
    if (question.type === "MCQ") {
      if (question.options.length !== 4) {
        errors.push(`Question ${number} needs exactly four options.`)
      }
      const correct = question.options.filter((option) => option.isCorrect)
      if (correct.length !== 1) {
        errors.push(`Question ${number} needs exactly one correct option.`)
      }
      if (question.options.some((option) => !option.text.trim())) {
        errors.push(`Question ${number} has a blank option.`)
      }
    } else if (question.answerKey.trim().length < 3) {
      errors.push(`Question ${number} needs an answer key before review.`)
    }
    if (question.rubric && question.rubric.length > 0) {
      const rubricSum = question.rubric.reduce(
        (total, criterion) => total + criterion.maximumMarks,
        0,
      )
      if (rubricSum !== question.marks) {
        errors.push(
          `Question ${number} rubric totals ${rubricSum}, not ${question.marks}.`,
        )
      }
    }
    if (!question.topicId) {
      warnings.push(`Question ${number} is not mapped to a chapter.`)
    }
    if (question.source === "generated") {
      warnings.push(
        `Question ${number} is a syllabus draft. Rewrite it before you treat it as final.`,
      )
    }
  })
  return { errors, warnings }
}

export type DraftQuestion = {
  type: QuestionType
  marks: number
  section: SectionKey
  stem: string
  answerKey: string
  explanation: string
  source: "generated"
  topicId: string | null
  options: { text: string; isCorrect: boolean }[]
  rubric: RubricCriterion[] | null
}

export function draftQuestion(
  slot: Slot,
  topic: { id: string; title: string; learningOutcome: string } | null,
  variant = 0,
): DraftQuestion {
  const title = topic?.title ?? "this chapter"
  const outcome =
    topic?.learningOutcome ??
    "State the idea from the syllabus and give one example."
  const draftLabel = `Draft ${variant + 1}`
  const shared = {
    type: slot.type,
    marks: slot.marks,
    section: slot.section,
    source: "generated" as const,
    topicId: topic?.id ?? null,
    explanation:
      "Draft assembled from the syllabus outcome. Rewrite the wording before approval.",
  }
  if (slot.type === "MCQ") {
    return {
      ...shared,
      stem: `${draftLabel}. Which statement best matches the learning outcome for ${title}?`,
      answerKey: outcome,
      options: [
        { text: outcome, isCorrect: true },
        {
          text: `A claim that contradicts the outcome for ${title}.`,
          isCorrect: false,
        },
        { text: "A result that is not part of this chapter.", isCorrect: false },
        { text: "None of the syllabus statements.", isCorrect: false },
      ],
      rubric: null,
    }
  }
  if (slot.type === "SHORT") {
    return {
      ...shared,
      stem: `${draftLabel}. In two or three sentences: ${outcome}`,
      answerKey: outcome,
      options: [],
      rubric: null,
    }
  }
  const exampleMarks = 1
  const coverageMarks = Math.max(1, slot.marks - exampleMarks)
  return {
    ...shared,
    stem: `${draftLabel}. Explain ${title}. Cover this outcome in your answer: ${outcome}`,
    answerKey: outcome,
    options: [],
    rubric: [
      {
        name: "Coverage of the outcome",
        maximumMarks: coverageMarks,
        detail: outcome,
      },
      {
        name: "Example or reasoning",
        maximumMarks: exampleMarks,
        detail: "Gives a relevant example or a clear reason.",
      },
    ],
  }
}

export type BankCandidate = {
  questionId: string
  versionId: string
  type: QuestionType
  marks: number
  difficulty: string
}

export function pickForSlots(
  bank: BankCandidate[],
  slots: Slot[],
  difficulty: string,
  blockedQuestionIds: Set<string> = new Set(),
) {
  const used = new Set(blockedQuestionIds)
  return slots.map((slot) => {
    const candidates = bank.filter(
      (question) =>
        !used.has(question.questionId) &&
        question.type === slot.type &&
        question.marks === slot.marks,
    )
    candidates.sort((a, b) => {
      const aRank = a.difficulty === difficulty ? 0 : 1
      const bRank = b.difficulty === difficulty ? 0 : 1
      return aRank - bRank
    })
    const chosen = candidates[0] ?? null
    if (chosen) used.add(chosen.questionId)
    return { slot, chosen }
  })
}
