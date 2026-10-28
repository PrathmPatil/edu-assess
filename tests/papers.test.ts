import { describe, expect, it } from "vitest"
import { buildBlueprint, validatePaper } from "@/server/papers"
import { roleHas } from "@/server/permissions"
import {
  assertMarkValue,
  scoreDescriptive,
  scoreMcq,
  scoreShort,
} from "@/server/score"

describe("paper blueprint", () => {
  it("makes the marks add up and groups sections", () => {
    for (const total of [8, 15, 20, 30]) {
      const slots = buildBlueprint(total)
      const sum = slots.reduce((totalMarks, slot) => totalMarks + slot.marks, 0)
      expect(sum).toBe(total)
      const sections = slots.map((slot) => slot.section).join("")
      expect(sections).toBe([...sections].sort().join(""))
    }
  })

  it("rejects an inconsistent paper", () => {
    const result = validatePaper(
      [
        {
          stem: "Same stem",
          type: "MCQ",
          marks: 1,
          answerKey: "A",
          source: "bank",
          topicId: "topic",
          options: [
            { text: "A", isCorrect: true },
            { text: "B", isCorrect: true },
            { text: "", isCorrect: false },
          ],
          rubric: null,
        },
        {
          stem: "Same stem",
          type: "SHORT",
          marks: 3,
          answerKey: "",
          source: "generated",
          topicId: null,
          options: [],
          rubric: null,
        },
      ],
      10,
    )
    expect(result.errors.length).toBeGreaterThan(0)
    expect(result.warnings.some((warning) => warning.includes("syllabus draft"))).toBe(
      true,
    )
  })
})

describe("marking suggestions", () => {
  it("never suggests more than the maximum", () => {
    const mcq = scoreMcq("opt-1", "opt-1", 1)
    const short = scoreShort("2 m/s^2", "2 m/s²", 3)
    const essay = scoreDescriptive(
      "velocity acceleration displacement time equations",
      "State the equations and calculate 75 m",
      5,
      [
        { name: "Equations", maximumMarks: 3, detail: "equations of motion" },
        { name: "Result", maximumMarks: 2, detail: "75 m" },
      ],
    )
    expect(mcq.suggestedMarks).toBeLessThanOrEqual(1)
    expect(short.suggestedMarks).toBe(3)
    expect(essay.suggestedMarks).toBeLessThanOrEqual(5)
    expect(essay.requiresTeacherReview).toBe(true)
    expect(mcq.requiresTeacherReview).toBe(false)
  })

  it("rejects marks outside the question", () => {
    expect(() => assertMarkValue(6, 5)).toThrow(/between 0 and 5/)
    expect(() => assertMarkValue(1.2, 5)).toThrow(/half/)
  })
})

describe("permission grants", () => {
  it("keeps publication and school creation on separate roles", () => {
    expect(roleHas("SUPERADMIN", "school.create")).toBe(true)
    expect(roleHas("SUPERADMIN", "result.publish")).toBe(false)
    expect(roleHas("SUPERADMIN", "grade.override")).toBe(false)
    expect(roleHas("SCHOOL_ADMIN", "result.publish")).toBe(false)
    expect(roleHas("TEACHER", "paper.approve")).toBe(false)
    expect(roleHas("TEACHER", "paper.generate")).toBe(true)
    expect(roleHas("EXAM_CONTROLLER", "result.publish")).toBe(true)
    expect(roleHas("STUDENT", "attempt.submit")).toBe(true)
    expect(roleHas("STUDENT", "question.view")).toBe(false)
    expect(roleHas("INVIGILATOR", "grade.review")).toBe(false)
  })
})
