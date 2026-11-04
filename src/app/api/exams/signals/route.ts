import { postJson, text } from "@/server/json-route"
import { recordSittingSignal } from "@/server/services/sitting"

export async function POST(request: Request) {
  return postJson("exam.signal", request, async (actor, body) => {
    return recordSittingSignal(actor, text(body, "examId"), text(body, "kind"))
  }, 201)
}
