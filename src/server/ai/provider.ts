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
  
  if (base?.includes("localhost:11434") || base?.includes("127.0.0.1:11434")) {
    return {
      provider: "ollama",
      model: process.env.AI_MODEL?.trim() || "llama3",
    }
  }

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
  rubric: RubricCriterion[] | null
}): Promise<{
  suggestedMarks: number
  evidence: string
  criteria?: { name: string; maximumMarks: number; suggestedMarks: number; evidence: string }[]
} | null> {
  const identity = configured()
  if (!identity) return null
  const base = process.env.AI_BASE_URL!.trim().replace(/\/$/, "")
  const key = process.env.AI_API_KEY?.trim() || "ollama"
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const rubricPrompt = input.rubric
      ? ` Evaluate against these criteria: ${JSON.stringify(input.rubric)}. Return JSON with suggestedMarks, evidence, and a criteria array of { name, maximumMarks, suggestedMarks, evidence }.`
      : ""
    
    const url = identity.provider === "ollama" ? `${base}/api/chat` : `${base}/chat/completions`
    const body = identity.provider === "ollama" 
      ? {
          model: identity.model,
          stream: false,
          format: "json",
          messages: [
            {
              role: "system",
              content: `You suggest marks for one school answer. Return JSON with suggestedMarks (number, half-mark steps, never above the maximum) and evidence (one sentence).${rubricPrompt} A person confirms the official mark.`,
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
        }
      : {
          model: identity.model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `You suggest marks for one school answer. Return JSON with suggestedMarks (number, half-mark steps, never above the maximum) and evidence (one sentence).${rubricPrompt} A person confirms the official mark.`,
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
        }

    const response = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        ...(identity.provider !== "ollama" ? { Authorization: `Bearer ${key}` } : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    })
    if (!response.ok) return null
    const payload = (await response.json()) as any
    const content = identity.provider === "ollama" ? payload.message?.content : payload.choices?.[0]?.message?.content
    if (!content) return null
    const parsed = JSON.parse(content) as {
      suggestedMarks?: unknown
      evidence?: unknown
      criteria?: unknown[]
    }
    if (typeof parsed.suggestedMarks !== "number" || typeof parsed.evidence !== "string") {
      return null
    }
    const capped = Math.max(0, Math.min(input.maximumMarks, Math.round(parsed.suggestedMarks * 2) / 2))
    const criteria = Array.isArray(parsed.criteria)
      ? parsed.criteria.flatMap((row): { name: string; maximumMarks: number; suggestedMarks: number; evidence: string }[] => {
          if (!row || typeof row !== "object" || Array.isArray(row)) return []
          const item = row as Record<string, unknown>
          if (
            typeof item.name !== "string" ||
            typeof item.maximumMarks !== "number" ||
            typeof item.suggestedMarks !== "number" ||
            typeof item.evidence !== "string"
          ) {
            return []
          }
          return [
            {
              name: item.name,
              maximumMarks: item.maximumMarks,
              suggestedMarks: Math.max(0, Math.min(item.maximumMarks, Math.round(item.suggestedMarks * 2) / 2)),
              evidence: item.evidence.slice(0, 200),
            },
          ]
        })
      : undefined

    return { suggestedMarks: capped, evidence: parsed.evidence.slice(0, 500), criteria }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function suggestVivaMarks(input: {
  title: string
  transcript: { prompt: string; response: string; maximumMarks: number; expectedPoints: string }[]
}): Promise<{
  suggestedMarks: number
  evidence: string
  breakdown: { suggestedMarks: number; evidence: string }[]
} | null> {
  const identity = configured()
  if (!identity) return null
  const base = process.env.AI_BASE_URL!.trim().replace(/\/$/, "")
  const key = process.env.AI_API_KEY?.trim() || "ollama"
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20000)
  try {
    const url = identity.provider === "ollama" ? `${base}/api/chat` : `${base}/chat/completions`
    const systemContent = "You suggest marks for a viva (oral exam) transcript. Return JSON with suggestedMarks (total number, half-mark steps), evidence (one sentence summary), and breakdown (array of { suggestedMarks, evidence } matching the transcript order)."
    const userContent = JSON.stringify({
      title: input.title,
      transcript: input.transcript,
    })

    const body = identity.provider === "ollama"
      ? {
          model: identity.model,
          stream: false,
          format: "json",
          messages: [
            { role: "system", content: systemContent },
            { role: "user", content: userContent },
          ],
        }
      : {
          model: identity.model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemContent },
            { role: "user", content: userContent },
          ],
        }

    const response = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        ...(identity.provider !== "ollama" ? { Authorization: `Bearer ${key}` } : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    })
    if (!response.ok) return null
    const payload = (await response.json()) as any
    const content = identity.provider === "ollama" ? payload.message?.content : payload.choices?.[0]?.message?.content
    if (!content) return null
    const parsed = JSON.parse(content) as {
      suggestedMarks?: unknown
      evidence?: unknown
      breakdown?: unknown[]
    }
    if (typeof parsed.suggestedMarks !== "number" || typeof parsed.evidence !== "string") {
      return null
    }

    const breakdown = Array.isArray(parsed.breakdown)
      ? parsed.breakdown.flatMap((row, index): { suggestedMarks: number; evidence: string }[] => {
          if (!row || typeof row !== "object" || Array.isArray(row)) return []
          const item = row as Record<string, unknown>
          const prompt = input.transcript[index]
          if (!prompt) return []
          return [
            {
              suggestedMarks:
                typeof item.suggestedMarks === "number"
                  ? Math.max(0, Math.min(prompt.maximumMarks, Math.round(item.suggestedMarks * 2) / 2))
                  : 0,
              evidence: typeof item.evidence === "string" ? item.evidence.slice(0, 200) : "",
            },
          ]
        })
      : []

    return { suggestedMarks: parsed.suggestedMarks, evidence: parsed.evidence.slice(0, 500), breakdown }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
