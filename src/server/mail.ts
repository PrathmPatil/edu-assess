export function mailConfigured() {
  return Boolean(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL)
}

export async function sendMail(input: {
  to: string
  name: string
  subject: string
  text: string
  html: string
}) {
  const apiKey = process.env.BREVO_API_KEY
  const senderEmail = process.env.BREVO_SENDER_EMAIL
  if (!apiKey || !senderEmail) return "held" as const
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || "Pariksha"
  let response: Response
  try {
    response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: input.to, name: input.name }],
        subject: input.subject,
        textContent: input.text,
        htmlContent: input.html,
      }),
      signal: AbortSignal.timeout(10000),
    })
  } catch (error) {
    console.error("Brevo request failed", error instanceof Error ? error.message : "unknown")
    return "failed" as const
  }
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 180).replaceAll(apiKey, "[key]")
    console.error(`Brevo rejected a result email (${response.status}) ${detail}`)
    return "failed" as const
  }
  return "sent" as const
}
