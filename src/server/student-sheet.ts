import ExcelJS from "exceljs"
import { Readable } from "node:stream"
import { classLabel } from "@/lib/labels"
import { AppError } from "@/server/errors"

export const STUDENT_SHEET_HEADERS = ["Name", "Email", "Password", "Class", "Roll number"] as const
const MAX_STUDENT_ROWS = 300

export type ClassChoice = {
  id: string
  gradeLabel: string
  division: string
  yearName: string
}

export type StudentSheetRow = {
  row: number
  name: string
  email: string
  password: string
  classLabel: string
  rollNumber: string
}

const HEADER_KEYS = {
  name: "name",
  studentname: "name",
  email: "email",
  emailaddress: "email",
  password: "password",
  class: "class",
  classsection: "class",
  rollnumber: "roll",
  rollno: "roll",
  roll: "roll",
} as const

type HeaderKey = (typeof HEADER_KEYS)[keyof typeof HEADER_KEYS]

function compact(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "")
}

export function classFillValue(choice: ClassChoice, classes: ClassChoice[]) {
  const base = classLabel(choice.gradeLabel, choice.division)
  const twins = classes.filter(
    (item) => item.gradeLabel === choice.gradeLabel && item.division === choice.division,
  )
  return twins.length > 1 ? `${base} · ${choice.yearName}` : base
}

export function matchClass(raw: string, classes: ClassChoice[]): { match: ClassChoice } | { error: string } {
  const text = raw.trim()
  if (!text) return { error: "Enter a class." }
  const target = compact(text)
  const hits = classes.filter((choice) => {
    const base = classLabel(choice.gradeLabel, choice.division)
    const short = `${choice.gradeLabel} ${choice.division}`
    const year = choice.yearName
    const candidates = [
      base,
      `${base} · ${year}`,
      `${base} (${year})`,
      short,
      `${choice.gradeLabel}-${choice.division}`,
      `${choice.gradeLabel}${choice.division}`,
      `${short} ${year}`,
      `${base} ${year}`,
    ]
    return candidates.some((candidate) => compact(candidate) === target)
  })
  if (hits.length === 1) return { match: hits[0]! }
  if (hits.length > 1) {
    return {
      error: `Class "${text}" matches more than one section. Use the label from the Classes sheet, including the year.`,
    }
  }
  return { error: `Class "${text}" is not in this school. Copy a label from the Classes sheet.` }
}

function cellText(value: unknown): string {
  if (value == null) return ""
  if (typeof value === "string") return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value).trim()
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === "object") {
    const record = value as { text?: unknown; result?: unknown; richText?: { text?: string }[] }
    if (typeof record.text === "string") return record.text.trim()
    if (Array.isArray(record.richText)) {
      return record.richText.map((part) => part.text ?? "").join("").trim()
    }
    if ("result" in record) return cellText(record.result)
  }
  return ""
}

export async function buildStudentWorkbook(classes: ClassChoice[]) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = "Pariksha"
  const students = workbook.addWorksheet("Students")
  students.addRow([...STUDENT_SHEET_HEADERS])
  students.getRow(1).font = { bold: true }
  const exampleClass = classes[0] ? classFillValue(classes[0], classes) : "Class 10 A"
  students.addRow(["Priya Nair", "priya.nair@school.test", "Class10a#1", exampleClass, "21"])
  students.columns = [
    { width: 24 },
    { width: 32 },
    { width: 18 },
    { width: 28 },
    { width: 16 },
  ]

  const classSheet = workbook.addWorksheet("Classes")
  classSheet.addRow(["Class", "Year", "Write this in the Class column"])
  classSheet.getRow(1).font = { bold: true }
  if (classes.length === 0) {
    classSheet.addRow(["", "", "Add a class in Academics, then download this sample again."])
  } else {
    for (const choice of classes) {
      classSheet.addRow([classLabel(choice.gradeLabel, choice.division), choice.yearName, classFillValue(choice, classes)])
    }
  }
  classSheet.columns = [{ width: 18 }, { width: 16 }, { width: 40 }]

  const notes = workbook.addWorksheet("How to fill")
  notes.addRow(["Column", "What to enter"])
  notes.getRow(1).font = { bold: true }
  for (const row of [
    ["Name", "The student's name. At least 2 characters."],
    ["Email", "The sign-in address. It cannot already belong to an account."],
    ["Password", "At least 8 characters, with a letter and a number. It is not emailed. Share it yourself."],
    ["Class", "Copy a value from the Write this column on the Classes sheet. 10 A also works when that class is the only one."],
    ["Roll number", "Unique inside that class."],
    ["Role", "Every row becomes a student. Do not add a role column."],
    ["Example", "Replace the example row, or change its email and roll number, before you upload."],
    ["Mistakes", "If any row is wrong, no student from the file is added."],
  ]) {
    notes.addRow(row)
  }
  notes.columns = [{ width: 16 }, { width: 92 }]

  const buffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(buffer)
}

async function workbookFromBytes(bytes: Buffer) {
  const workbook = new ExcelJS.Workbook()
  const zip = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b
  try {
    if (zip) {
      await workbook.xlsx.load(bytes as unknown as ExcelJS.Buffer)
    } else {
      await workbook.csv.read(Readable.from([bytes.toString("utf8")]))
    }
  } catch {
    throw new AppError("VALIDATION", "That file could not be read. Download the sample and fill that.")
  }
  return workbook
}

export async function parseStudentSheet(bytes: Buffer): Promise<StudentSheetRow[]> {
  if (bytes.length === 0) {
    throw new AppError("VALIDATION", "Choose the Excel file.")
  }
  const workbook = await workbookFromBytes(bytes)
  const sheet = workbook.getWorksheet("Students") ?? workbook.worksheets[0]
  if (!sheet) {
    throw new AppError(
      "VALIDATION",
      "The first row must be the headings: Name, Email, Password, Class, Roll number.",
    )
  }

  let headerRow = 0
  const columns: Partial<Record<HeaderKey, number>> = {}
  sheet.eachRow((row, rowNumber) => {
    if (headerRow) return
    const mapped: Partial<Record<HeaderKey, number>> = {}
    row.eachCell({ includeEmpty: false }, (cell, column) => {
      const key = HEADER_KEYS[compact(cellText(cell.value)) as keyof typeof HEADER_KEYS]
      if (key && mapped[key] == null) mapped[key] = column
    })
    if (mapped.name && mapped.email && mapped.password && mapped.class && mapped.roll) {
      headerRow = rowNumber
      Object.assign(columns, mapped)
    }
  })
  if (!headerRow || !columns.name || !columns.email || !columns.password || !columns.class || !columns.roll) {
    throw new AppError(
      "VALIDATION",
      "The first row must be the headings: Name, Email, Password, Class, Roll number. Download the sample and fill that.",
    )
  }

  const rows: StudentSheetRow[] = []
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber <= headerRow) return
    const name = cellText(row.getCell(columns.name!).value)
    const email = cellText(row.getCell(columns.email!).value)
    const password = cellText(row.getCell(columns.password!).value)
    const className = cellText(row.getCell(columns.class!).value)
    const rollNumber = cellText(row.getCell(columns.roll!).value)
    if (!name && !email && !password && !className && !rollNumber) return
    rows.push({ row: rowNumber, name, email, password, classLabel: className, rollNumber })
  })
  if (rows.length === 0) {
    throw new AppError("VALIDATION", "The sheet has no students. Add a row under the headings.")
  }
  if (rows.length > MAX_STUDENT_ROWS) {
    throw new AppError("VALIDATION", `Upload at most ${MAX_STUDENT_ROWS} students at a time.`)
  }
  return rows
}
