import { postJson, text } from "@/server/json-route"
import { rulesFromBody, saveSittingRules } from "@/server/services/sitting"

export async function POST(request: Request) {
  return postJson("exam.sitting.save", request, async (actor, body) => {
    await saveSittingRules(actor, text(body, "examId"), rulesFromBody(body))
    return { notice: "Sitting restrictions saved." }
  })
}
