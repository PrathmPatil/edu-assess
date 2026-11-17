import { describe, expect, it } from "vitest"
import { previewLines } from "@/lib/page-preview"

describe("exam page preview", () => {
  it("wraps the visible exam text into short lines", () => {
    expect(previewLines("A body with zero acceleration is at rest or moving with uniform velocity.")).toEqual([
      "A body with zero acceleration is at rest",
      "or moving with uniform velocity.",
    ])
  })
})
