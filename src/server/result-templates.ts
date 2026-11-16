export type ResultQuestion = {
  label: string
}

export type ResultRow = {
  rollNumber: string
  studentName: string
  total: number | null
  maximum: number
  questionMarks: Array<number | null>
}

export type ResultPack = {
  schoolName: string
  title: string
  subjectName: string
  classLabel: string
  totalMarks: number
  publishedAt: Date | null
  questions: ResultQuestion[]
  rows: ResultRow[]
}

const PASS_PERCENT = 33

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

export function formatMarks(value: number) {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100)
}

export function resultOutcome(row: Pick<ResultRow, "total" | "maximum">) {
  if (row.total === null) return "Absent"
  if (row.maximum <= 0) return "Fail"
  return row.total * 100 >= row.maximum * PASS_PERCENT ? "Pass" : "Fail"
}

export function resultPercent(row: Pick<ResultRow, "total" | "maximum">) {
  if (row.total === null || row.maximum <= 0) return ""
  return `${Math.round((row.total * 100) / row.maximum)}%`
}

export function resultLine(row: ResultRow) {
  if (row.total === null) return "Absent"
  const percent = resultPercent(row)
  return `${formatMarks(row.total)}/${row.maximum}${percent ? `, ${percent}` : ""}, ${resultOutcome(row)}`
}

function xml(value: string) {
  return escapeHtml(value)
}

function cell(value: string | number, kind: "String" | "Number" = "String") {
  return `<Cell><Data ss:Type="${kind}">${kind === "Number" ? value : xml(String(value))}</Data></Cell>`
}

function publishedLabel(value: Date | null) {
  if (!value) return ""
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(value)
}

export function marksheetWorkbook(pack: ResultPack) {
  const headings = ["Roll", "Student", ...pack.questions.map((question) => question.label), "Marks", "Out of", "Percent", "Result"]
  const intro = [
    ["School", pack.schoolName],
    ["Exam", pack.title],
    ["Subject", pack.subjectName],
    ["Class", pack.classLabel],
    ["Published", publishedLabel(pack.publishedAt)],
    ["Pass mark", `${PASS_PERCENT}% of the paper`],
  ]
  const rows = [
    ...intro.map(([label, value]) => `<Row>${cell(label)}${cell(value)}</Row>`),
    "<Row></Row>",
    `<Row>${headings.map((heading) => cell(heading)).join("")}</Row>`,
    ...pack.rows.map((row) => {
      const scores = row.questionMarks.map((mark) => (mark === null ? cell("") : cell(mark, "Number")))
      const total = row.total === null ? cell("") : cell(row.total, "Number")
      return `<Row>${cell(row.rollNumber)}${cell(row.studentName)}${scores.join("")}${total}${cell(row.maximum, "Number")}${cell(resultPercent(row))}${cell(resultOutcome(row))}</Row>`
    }),
  ]
  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Marksheet"><Table>
${rows.join("\n")}
</Table></Worksheet>
</Workbook>`
}

function csvCell(value: string | number) {
  const text = String(value)
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`
  return text
}

export function registerCsv(pack: ResultPack) {
  const headings = ["Roll", "Student", ...pack.questions.map((question) => question.label), "Marks", "Out of", "Percent", "Result"]
  const lines = [
    headings.map(csvCell).join(","),
    ...pack.rows.map((row) =>
      [
        row.rollNumber,
        row.studentName,
        ...row.questionMarks.map((mark) => (mark === null ? "" : formatMarks(mark))),
        row.total === null ? "" : formatMarks(row.total),
        row.maximum,
        resultPercent(row),
        resultOutcome(row),
      ]
        .map(csvCell)
        .join(","),
    ),
  ]
  return `\uFEFF${lines.join("\n")}\n`
}

export function resultCardsHtml(pack: ResultPack) {
  const cards = pack.rows
    .map((row) => {
      const questions = pack.questions
        .map((question, index) => {
          const mark = row.questionMarks[index]
          return `<tr><td>${xml(question.label)}</td><td>${mark === null ? "—" : xml(formatMarks(mark))}</td></tr>`
        })
        .join("")
      return `<article class="card">
        <p class="school">${xml(pack.schoolName)}</p>
        <h1>Result card</h1>
        <p>${xml(pack.title)} · ${xml(pack.subjectName)} · ${xml(pack.classLabel)}</p>
        <p class="who"><strong>${xml(row.studentName)}</strong>${row.rollNumber ? ` · Roll ${xml(row.rollNumber)}` : ""}</p>
        <p class="score">${xml(resultLine(row))}</p>
        ${questions ? `<table><thead><tr><th>Question</th><th>Marks</th></tr></thead><tbody>${questions}</tbody></table>` : ""}
        <p class="foot">Published ${xml(publishedLabel(pack.publishedAt) || "—")} · Pass mark ${PASS_PERCENT}%. This card has marks only.</p>
      </article>`
    })
    .join("\n")
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${xml(pack.title)} result cards</title>
<style>
  body { margin: 0; font-family: Georgia, serif; color: #1c1917; background: #f6f3ee; }
  .card { max-width: 640px; margin: 16px auto; padding: 28px; background: white; border: 1px solid #1f4e3d; page-break-inside: avoid; }
  .school { margin: 0; letter-spacing: 0.04em; text-transform: uppercase; font-size: 12px; color: #1f4e3d; }
  h1 { margin: 8px 0; font-size: 32px; }
  .who { font-size: 18px; }
  .score { font-size: 22px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 6px 0; border-bottom: 1px solid #e7e5e4; }
  .foot { color: #57534e; font-size: 13px; }
  @media print { body { background: white; } .card { margin: 0 0 24px; } }
</style>
</head>
<body>
${cards || `<article class="card"><h1>No scripts</h1><p>Nobody was assigned to ${xml(pack.title)}.</p></article>`}
</body>
</html>`
}

export function classSheetText(pack: ResultPack) {
  const lines = pack.rows.map(
    (row) => `${row.rollNumber || "—"}\t${row.studentName}\t${resultLine(row)}`,
  )
  return [`Roll\tStudent\tResult`, ...lines].join("\n")
}

export function fileSlug(value: string) {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)
  return cleaned || "result"
}
