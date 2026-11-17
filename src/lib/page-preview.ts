const WIDTH = 480
const HEIGHT = 720
const LINE = 20

export function previewLines(text: string, width = 42) {
  const lines: string[] = []
  for (const paragraph of text.split("\n")) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      lines.push("")
      continue
    }
    let line = ""
    for (const word of words) {
      const next = line ? `${line} ${word}` : word
      if (next.length > width && line) {
        lines.push(line)
        line = word
      } else {
        line = next
      }
    }
    if (line) lines.push(line)
  }
  return lines.slice(0, 32)
}

export function visibleExamText(root: ParentNode, viewportHeight: number) {
  const cards = [...root.querySelectorAll<HTMLElement>("[data-sitting-card]")].filter((card) => {
    const rect = card.getBoundingClientRect()
    return rect.bottom > 0 && rect.top < viewportHeight
  })
  const source = cards.length > 0 ? cards : [root instanceof HTMLElement ? root : document.body]
  return source
    .map((node) => node.innerText.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim())
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 1800)
}

export function captureVisibleExam(): Promise<Blob | null> {
  const root = document.querySelector<HTMLElement>("[data-sitting-page]") ?? document.body
  const canvas = document.createElement("canvas")
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext("2d")
  if (!context) return Promise.resolve(null)
  context.fillStyle = "#f6f1e8"
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = "#1c1915"
  context.font = "600 18px sans-serif"
  const title = document.querySelector("h1")?.textContent?.trim() || "Exam"
  context.fillText(title.slice(0, 36), 16, 32)
  context.font = "14px sans-serif"
  const lines = previewLines(visibleExamText(root, window.innerHeight))
  let y = 58
  for (const line of lines) {
    if (y > HEIGHT - 16) break
    context.fillText(line.slice(0, 48), 16, y)
    y += LINE
  }
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.7))
}
