import { AppError } from "@/server/errors"
import { postJson, text } from "@/server/json-route"
import { rescheduleExam } from "@/server/services/exams"

export async function POST(request: Request) {
  return postJson("exam.reschedule", request, async (actor, body) => {
    const openAt = text(body, "openAt")
    const closeAt = text(body, "closeAt")
    const fields: Record<string, string> = {}
    if (!openAt) fields.openAt = "Choose when the exam opens."
    if (!closeAt) fields.closeAt = "Choose when the exam closes."
    if (Object.keys(fields).length > 0) {
      throw new AppError("VALIDATION", "Choose an open time and a close time.", fields)
    }
    const result = await rescheduleExam(actor, text(body, "examId"), openAt, closeAt)
    return {
      notice: result.opened
        ? "Exam is live again. Scripts already submitted stay submitted."
        : "Sitting rescheduled. The class and the teacher have been notified. Scripts already submitted stay submitted.",
    }
  })
}
