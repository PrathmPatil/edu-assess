import { AppError } from "@/server/errors"
import { postJson, text } from "@/server/json-route"
import { scheduleExam } from "@/server/services/exams"
import { rulesFromBody } from "@/server/services/sitting"

export async function POST(request: Request) {
  return postJson("exam.schedule", request, async (actor, body) => {
    const openAt = text(body, "openAt")
    const closeAt = text(body, "closeAt")
    const fields: Record<string, string> = {}
    if (!openAt) fields.openAt = "Choose when the exam opens."
    if (!closeAt) fields.closeAt = "Choose when the exam closes."
    if (Object.keys(fields).length > 0) {
      throw new AppError("VALIDATION", "Choose an open time and a close time.", fields)
    }
    const result = await scheduleExam(actor, text(body, "examId"), openAt, closeAt, rulesFromBody(body))
    return {
      notice: result.opened
        ? "Exam is live. The class and the teacher have been notified."
        : "Sitting scheduled. The class and the teacher have been notified.",
    }
  })
}
