import { postJson, text } from "@/server/json-route"
import { startAttempt } from "@/server/services/attempts"

export async function POST(request: Request) {
  return postJson("exam.start", request, async (actor, body) => {
    const result = await startAttempt(actor, text(body, "examId"))
    return { started: result.started, attemptId: result.attemptId }
  })
}
