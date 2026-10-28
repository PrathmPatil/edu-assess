import type { RubricCriterion } from "@/server/papers"
import { AppError } from "@/server/errors"

const STOP = new Set(
  "the a an of to and or in on for with from by is are was were be this that it as at".split(
    " ",
  ),
)

export function roundHalf(value: number) {
  return Math.round(value * 2) / 2
}

export function assertMarkValue(value: number, maximum: number) {
  if (!Number.isFinite(value) || value < 0 || value > maximum) {
    throw new AppError(
      "VALIDATION",
      `Marks must be between 0 and ${maximum}.`,
    )
  }
  if (Math.round(value * 2) !== value * 2) {
    throw new AppError("VALIDATION", "Use whole or half marks.")
  }
}

export function normalizeAnswer(value: string) {
  return value
    .toLowerCase()
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .replace(/\^/g, "")
    .replace(/[^a-z0-9/+\-.\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function tokenize(value: string) {
  return new Set(
    normalizeAnswer(value)
      .split(" ")
      .map((token) => token.trim())
      .filter((token) => token.length > 1 && !STOP.has(token)),
  )
}

export type CriterionScore = {
  name: string
  maximumMarks: number
  suggestedMarks: number
  evidence: string
}

export type Suggestion = {
  suggestedMarks: number
  evidence: string
  criteria: CriterionScore[]
  requiresTeacherReview: boolean
  method: "ANSWER_KEY" | "RUBRIC_SUGGESTION"
  modelVersion: string
}

export function scoreMcq(
  selectedOptionId: string | null,
  correctOptionId: string | null,
  maximumMarks: number,
): Suggestion {
  if (!selectedOptionId) {
    return {
      suggestedMarks: 0,
      evidence: "No option selected.",
      criteria: [],
      requiresTeacherReview: false,
      method: "ANSWER_KEY",
      modelVersion: "answer-key",
    }
  }
  const correct = Boolean(correctOptionId) && selectedOptionId === correctOptionId
  return {
    suggestedMarks: correct ? maximumMarks : 0,
    evidence: correct
      ? "Matches the answer key."
      : "Does not match the answer key.",
    criteria: [],
    requiresTeacherReview: false,
    method: "ANSWER_KEY",
    modelVersion: "answer-key",
  }
}

export function scoreShort(
  response: string,
  answerKey: string,
  maximumMarks: number,
): Suggestion {
  const written = response.trim()
  if (!written) {
    return {
      suggestedMarks: 0,
      evidence: "No answer was submitted.",
      criteria: [],
      requiresTeacherReview: false,
      method: "ANSWER_KEY",
      modelVersion: "answer-key",
    }
  }
  if (normalizeAnswer(written) === normalizeAnswer(answerKey)) {
    return {
      suggestedMarks: maximumMarks,
      evidence: "Matches the answer key after normalising units and spacing.",
      criteria: [],
      requiresTeacherReview: false,
      method: "ANSWER_KEY",
      modelVersion: "answer-key",
    }
  }
  const responseTokens = tokenize(written)
  const keyTokens = [...tokenize(answerKey)]
  const overlap = keyTokens.filter((token) => responseTokens.has(token))
  const ratio = keyTokens.length === 0 ? 0 : overlap.length / keyTokens.length
  const suggested = roundHalf(
    Math.min(maximumMarks, ratio >= 0.55 ? maximumMarks / 2 : 0),
  )
  return {
    suggestedMarks: suggested,
    evidence: overlap.length
      ? `Partial overlap with the key: ${overlap.slice(0, 8).join(", ")}.`
      : "The response does not share key terms with the answer key.",
    criteria: [],
    requiresTeacherReview: true,
    method: "RUBRIC_SUGGESTION",
    modelVersion: "pariksha-rubric-1",
  }
}

export function scoreDescriptive(
  response: string,
  answerKey: string,
  maximumMarks: number,
  rubric: RubricCriterion[] | null,
): Suggestion {
  const criteriaSource =
    rubric && rubric.length > 0
      ? rubric
      : [
          {
            name: "Answer key",
            maximumMarks,
            detail: answerKey,
          },
        ]
  const responseTokens = tokenize(response)
  const criteria: CriterionScore[] = criteriaSource.map((criterion) => {
    const keyTokens = [...tokenize(`${criterion.name} ${criterion.detail}`)]
    if (!response.trim() || keyTokens.length === 0) {
      return {
        name: criterion.name,
        maximumMarks: criterion.maximumMarks,
        suggestedMarks: 0,
        evidence: response.trim()
          ? "No comparable key terms were found."
          : "No answer was submitted.",
      }
    }
    const overlap = keyTokens.filter((token) => responseTokens.has(token))
    const ratio = overlap.length / keyTokens.length
    const suggestedMarks = roundHalf(
      Math.min(criterion.maximumMarks, ratio * criterion.maximumMarks),
    )
    return {
      name: criterion.name,
      maximumMarks: criterion.maximumMarks,
      suggestedMarks,
      evidence: overlap.length
        ? `Response mentions: ${overlap.slice(0, 6).join(", ")}.`
        : "No key ideas from this criterion were found in the response.",
    }
  })
  const suggestedMarks = roundHalf(
    Math.min(
      maximumMarks,
      criteria.reduce((total, criterion) => total + criterion.suggestedMarks, 0),
    ),
  )
  return {
    suggestedMarks,
    evidence: criteria
      .map((criterion) => `${criterion.name}: ${criterion.evidence}`)
      .join(" "),
    criteria,
    requiresTeacherReview: true,
    method: "RUBRIC_SUGGESTION",
    modelVersion: "pariksha-rubric-1",
  }
}
