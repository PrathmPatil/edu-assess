export type ClientSystem = {
  ipAddress: string
  userAgent: string
  browser: string
  os: string
  device: string
}

export const EMPTY_SYSTEM: ClientSystem = {
  ipAddress: "",
  userAgent: "",
  browser: "Unknown",
  os: "Unknown",
  device: "Desktop",
}

export function describeUserAgent(userAgent: string) {
  const ua = userAgent || ""
  let os = "Unknown"
  if (/Windows NT/i.test(ua)) os = "Windows"
  else if (/Android/i.test(ua)) os = "Android"
  else if (/iPhone|iPad|iOS/i.test(ua)) os = "iOS"
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS"
  else if (/CrOS/i.test(ua)) os = "ChromeOS"
  else if (/Linux/i.test(ua)) os = "Linux"

  let browser = "Unknown"
  if (/Edg\//.test(ua)) browser = "Edge"
  else if (/OPR\/|Opera/.test(ua)) browser = "Opera"
  else if (/Firefox\//.test(ua)) browser = "Firefox"
  else if (/Chrome\//.test(ua)) browser = "Chrome"
  else if (/Safari\//.test(ua)) browser = "Safari"

  let device = "Desktop"
  if (/iPad|Tablet/i.test(ua)) device = "Tablet"
  else if (/Android/i.test(ua) && !/Mobile/i.test(ua)) device = "Tablet"
  else if (/Mobi|iPhone|Android/i.test(ua)) device = "Phone"

  return { browser, os, device }
}

export function systemFromHeaders(source: {
  userAgent?: string | null
  forwardedFor?: string | null
  realIp?: string | null
}): ClientSystem {
  const userAgent = (source.userAgent ?? "").slice(0, 400)
  const forwarded = (source.forwardedFor ?? "").split(",")[0]?.trim() ?? ""
  const ipAddress = (forwarded || source.realIp || "").slice(0, 80)
  return {
    ipAddress,
    userAgent,
    ...describeUserAgent(userAgent),
  }
}

export async function readClientSystem(): Promise<ClientSystem> {
  try {
    const { headers } = await import("next/headers")
    const incoming = await headers()
    return systemFromHeaders({
      userAgent: incoming.get("user-agent"),
      forwardedFor: incoming.get("x-forwarded-for"),
      realIp: incoming.get("x-real-ip"),
    })
  } catch {
    return EMPTY_SYSTEM
  }
}
