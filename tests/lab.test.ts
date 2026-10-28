import { describe, expect, it } from "vitest"
import { parseSyllabus } from "@/server/services/syllabus"
import { parsePrompts, responseIsUncertain } from "@/server/services/viva"
import { runLab } from "@/server/runner/lab"

describe("syllabus text", () => {
  it("splits chapter headings into topics", () => {
    const chapters = parseSyllabus(
      "Chapter 1 Motion\nVelocity changes with acceleration.\n\n2. Force\nA push or a pull.",
    )
    expect(chapters).toHaveLength(2)
    expect(chapters[0]?.title).toContain("Motion")
    expect(chapters[1]?.chapter).toBe("Chapter 2")
  })
})

describe("lab runner", () => {
  it("prints a calculated distance and rejects general code", () => {
    const ok = runLab("distance = 2 * 3\nprint(distance)", "6")
    expect(ok.passed).toBe(true)
    expect(ok.stdout).toBe("6")
    const blocked = runLab("import os\nprint(1)", "1")
    expect(blocked.passed).toBe(false)
    expect(blocked.stderr).toMatch(/assignments and print/)
    const divided = runLab("print(1 / 0)", "0")
    expect(divided.passed).toBe(false)
    expect(divided.stderr).toMatch(/zero/)
  })

  it("stops a program that exceeds the instruction limit", () => {
    const result = runLab("print(1 + 1 + 1)", "3", 1)
    expect(result.passed).toBe(false)
    expect(result.stderr).toMatch(/instruction limit/)
  })
})

describe("viva prompts", () => {
  it("flags a short answer and accepts a matching one", () => {
    expect(parsePrompts("State the equations of motion. | 2 | velocity acceleration")).toEqual([
      {
        prompt: "State the equations of motion.",
        maximumMarks: 2,
        expectedPoints: "velocity acceleration",
      },
    ])
    expect(responseIsUncertain("too short", "velocity acceleration")).toBe(true)
    expect(
      responseIsUncertain(
        "Velocity changes because acceleration is constant over time.",
        "velocity acceleration",
      ),
    ).toBe(false)
  })
})
