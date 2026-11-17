export type SittingRules = {
  restrictCopyPaste: boolean
  requireCamera: boolean
  requireMicrophone: boolean
  restrictTabChange: boolean
  requireScreenShare: boolean
}

export const OPEN_SITTING: SittingRules = {
  restrictCopyPaste: false,
  requireCamera: false,
  requireMicrophone: false,
  restrictTabChange: false,
  requireScreenShare: false,
}

export const SITTING_KINDS = [
  "TAB_LEFT",
  "COPY_BLOCKED",
  "PASTE_BLOCKED",
  "CAMERA_ON",
  "CAMERA_OFF",
  "MICROPHONE_ON",
  "MICROPHONE_OFF",
  "SCREEN_ON",
  "SCREEN_OFF",
  "SCREEN_WINDOW",
  "SCREEN_AWAY",
  "SCREEN_UNSUPPORTED",
  "SCREEN_PAGE",
] as const

export type SittingKind = (typeof SITTING_KINDS)[number]

export function isSittingKind(value: string): value is SittingKind {
  return (SITTING_KINDS as readonly string[]).includes(value)
}

export function sittingFromRecord(row: SittingRules): SittingRules {
  return {
    restrictCopyPaste: row.restrictCopyPaste,
    requireCamera: row.requireCamera,
    requireMicrophone: row.requireMicrophone,
    restrictTabChange: row.restrictTabChange,
    requireScreenShare: row.requireScreenShare,
  }
}

export function sittingNotes(rules: SittingRules): { title: string; detail: string }[] {
  const notes: { title: string; detail: string }[] = []
  if (rules.restrictCopyPaste) {
    notes.push({
      title: "Copy and paste are off",
      detail: "You can type. You cannot copy the question or paste an answer.",
    })
  }
  if (rules.requireCamera) {
    notes.push({
      title: "Camera records the sitting",
      detail: rules.requireMicrophone
        ? "Allow the camera and microphone before you start. After you start, the preview is hidden and the school records picture and sound while you write."
        : "Allow the camera before you start. After you start, the preview is hidden and the school records the video while you write.",
    })
  }
  if (rules.requireMicrophone && !rules.requireCamera) {
    notes.push({
      title: "Microphone stays on",
      detail: "Allow the microphone in this browser. Audio is not recorded.",
    })
  }
  if (rules.restrictTabChange) {
    notes.push({
      title: "Stay on this tab",
      detail: "Leaving this tab pauses the paper until you come back. The invigilator can see that.",
    })
  }
  if (rules.requireScreenShare) {
    notes.push({
      title: "Share the entire screen",
      detail:
        "On a computer, share the whole screen. On a phone, the examiner watches this exam page, because the phone cannot share the rest of the screen. Leaving this tab pauses the paper until you come back.",
    })
  }
  return notes
}

export function signalNotes(rules: SittingRules, kinds: string[]): string[] {
  const counts = new Map<string, number>()
  let lastCamera = ""
  let lastMic = ""
  for (const kind of kinds) {
    counts.set(kind, (counts.get(kind) ?? 0) + 1)
    if (kind === "CAMERA_ON" || kind === "CAMERA_OFF") lastCamera = kind
    if (kind === "MICROPHONE_ON" || kind === "MICROPHONE_OFF") lastMic = kind
  }
  const notes: string[] = []
  const tabs = counts.get("TAB_LEFT") ?? 0
  if (rules.restrictTabChange && tabs > 0) {
    notes.push(tabs === 1 ? "Left the tab once" : `Left the tab ${tabs} times`)
  }
  const copies = counts.get("COPY_BLOCKED") ?? 0
  if (rules.restrictCopyPaste && copies > 0) {
    notes.push(copies === 1 ? "Copy blocked once" : `Copy blocked ${copies} times`)
  }
  const pastes = counts.get("PASTE_BLOCKED") ?? 0
  if (rules.restrictCopyPaste && pastes > 0) {
    notes.push(pastes === 1 ? "Paste blocked once" : `Paste blocked ${pastes} times`)
  }
  if (rules.requireCamera) {
    notes.push(lastCamera === "CAMERA_OFF" ? "Camera off" : lastCamera === "CAMERA_ON" ? "Camera on" : "Camera not seen")
  }
  if (rules.requireMicrophone) {
    notes.push(
      lastMic === "MICROPHONE_OFF" ? "Microphone off" : lastMic === "MICROPHONE_ON" ? "Microphone on" : "Microphone not seen",
    )
  }
  if (rules.requireScreenShare) {
    const lastScreen =
      [...kinds].reverse().find((kind) =>
        kind === "SCREEN_ON" || kind === "SCREEN_OFF" || kind === "SCREEN_PAGE" || kind === "SCREEN_UNSUPPORTED",
      ) ?? ""
    notes.push(
      lastScreen === "SCREEN_PAGE" || lastScreen === "SCREEN_UNSUPPORTED"
        ? "Exam page preview"
        : lastScreen === "SCREEN_OFF"
          ? "Screen share stopped"
          : lastScreen === "SCREEN_ON"
            ? "Screen shared"
            : "Screen not shared",
    )
    const windows = counts.get("SCREEN_WINDOW") ?? 0
    if (windows > 0) notes.push(windows === 1 ? "Shared a window instead of the screen" : `Shared a window ${windows} times`)
    const away = counts.get("SCREEN_AWAY") ?? 0
    if (away > 0) notes.push(away === 1 ? "Left the tab once" : `Left the tab ${away} times`)
  }
  return notes
}

export type ScreenShareMode = "monitor" | "phone" | "page"

type ScreenNav = {
  userAgent?: string
  platform?: string
  maxTouchPoints?: number
  mediaDevices?: { getDisplayMedia?: unknown }
} | null | undefined

export function screenShareMode(nav: ScreenNav): ScreenShareMode {
  if (!nav || typeof nav.mediaDevices?.getDisplayMedia !== "function") return "page"
  const ua = nav.userAgent ?? ""
  const ios =
    /iPhone|iPad|iPod/i.test(ua) || (nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1)
  if (ios) return "page"
  if (/Android/i.test(ua)) return "phone"
  return "monitor"
}

export function screenShareAvailable(nav: ScreenNav) {
  return screenShareMode(nav) !== "page"
}

export function isChecked(value: unknown) {
  return value === true || value === "true" || value === "on" || value === "1"
}

export function ruleForKind(kind: SittingKind): keyof SittingRules {
  if (kind === "TAB_LEFT") return "restrictTabChange"
  if (kind === "COPY_BLOCKED" || kind === "PASTE_BLOCKED") return "restrictCopyPaste"
  if (kind === "CAMERA_ON" || kind === "CAMERA_OFF") return "requireCamera"
  if (
    kind === "SCREEN_ON" ||
    kind === "SCREEN_OFF" ||
    kind === "SCREEN_WINDOW" ||
    kind === "SCREEN_AWAY" ||
    kind === "SCREEN_UNSUPPORTED" ||
    kind === "SCREEN_PAGE"
  ) {
    return "requireScreenShare"
  }
  return "requireMicrophone"
}
