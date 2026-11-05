import { postJson, text } from "@/server/json-route"
import { openExam } from "@/server/services/exams"
import { rulesFromBody } from "@/server/services/sitting"

export async function POST(request: Request) {
  return postJson("exam.open", request, async (actor, body) => {
    await openExam(actor, text(body, "examId"), rulesFromBody(body))
    return { notice: "Exam is live. The class and the teacher have been notified." }
  })
}
