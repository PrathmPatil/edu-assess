export type ProviderIdentity = {
  provider: string
  model: string
}

const LOCAL_DRAFT = "pariksha-draft-1"
const LOCAL_RUBRIC = "pariksha-rubric-1"

export function draftIdentity(): ProviderIdentity {
  return configured() ?? { provider: "pariksha", model: LOCAL_DRAFT }
}

export function rubricIdentity(): ProviderIdentity {
  return configured() ?? { provider: "pariksha", model: LOCAL_RUBRIC }
}

function configured(): ProviderIdentity | null {
  const key = process.env.AI_API_KEY?.trim()
  const base = process.env.AI_BASE_URL?.trim()
  if (!key || !base) return null
  return {
    provider: "openai-compatible",
    model: process.env.AI_MODEL?.trim() || "gpt-4o-mini",
  }
}

export async function suggestWrittenMarks(input: {
  stem: string
  answerKey: string
  response: string
  maximumMarks: number
}): Promise<{ suggestedMarks: number; evidence: string } | null> {
  const identity = configured()
  if (!identity) return null
  const key = process.env.AI_API_KEY!.trim()
  const base = process.env.AI_BASE_URL!.trim().replace(/\/$/, "")
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: identity.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You suggest marks for one school answer. Return JSON with suggestedMarks (number, half-mark steps, never above the maximum) and evidence (one sentence). A person confirms the official mark.",
          },
          {
            role: "user",
            content: JSON.stringify({
              stem: input.stem,
              answerKey: input.answerKey,
              response: input.response,
              maximumMarks: input.maximumMarks,
            }),
          },
        ],
      }),
    })
    if (!response.ok) return null
    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[]
    }
    const content = payload.choices?.[0]?.message?.content
    if (!content) return null
    const parsed = JSON.parse(content) as { suggestedMarks?: unknown; evidence?: unknown }
    if (typeof parsed.suggestedMarks !== "number" || typeof parsed.evidence !== "string") {
      return null
    }
    const capped = Math.max(0, Math.min(input.maximumMarks, Math.round(parsed.suggestedMarks * 2) / 2))
    return { suggestedMarks: capped, evidence: parsed.evidence.slice(0, 500) }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
