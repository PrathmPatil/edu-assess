import { postJson, text } from "@/server/json-route"
import { submitAttempt } from "@/server/services/attempts"

export async function POST(request: Request) {
  return postJson("exam.submit.force", request, async (actor, body) => {
    const attemptId = text(body, "attemptId")
    if (attemptId) {
      await submitAttempt(actor, attemptId)
    }
    return { notice: "Exam submitted." }
  })
}
