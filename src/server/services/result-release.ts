import type { Actor, Tx } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import { writeAudit } from "@/server/audit"
import type { Db } from "@/server/db"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { sendMail } from "@/server/mail"
import { assertPermission, roleHas } from "@/server/permissions"
import {
  classSheetText,
  escapeHtml,
  fileSlug,
  marksheetWorkbook,
  registerCsv,
  resultCardsHtml,
  resultLine,
  type ResultPack,
} from "@/server/result-templates"
import { studentResultHref, teacherPaperHref } from "@/server/services/notifications"

type Writer = Db | Tx

type Notice = {
  userId: string
  email: string
  name: string
  audience: "student" | "parent" | "staff"
  title: string
  body: string
  href: string
  text: string
}

export type DispatchSummary = {
  messages: number
  sent: number
  held: number
  failed: number
  notice: string
}

function summaryNotice(summary: Omit<DispatchSummary, "notice">) {
  const mail =
    summary.sent === 0 && summary.failed === 0
      ? "Email is held until Brevo’s free plan is connected. The messages are in Notifications."
      : `${summary.sent} emails sent${summary.failed ? `, ${summary.failed} failed` : ""}${summary.held ? `, ${summary.held} held` : ""}.`
  return `Sent ${summary.messages} messages. ${mail}`
}

async function assertCanRead(actor: Actor, exam: { organizationId: string; classSectionId: string; subjectId: string; status: string }) {
  const allowed = roleHas(actor.role, "report.class.view") || roleHas(actor.role, "report.school.view")
  if (!allowed) throw new AppError("FORBIDDEN", "You cannot view this result sheet.")
  if (exam.organizationId !== requireOrg(actor)) throw new AppError("NOT_FOUND", "Exam not found.")
  if (exam.status !== "PUBLISHED") throw new AppError("FORBIDDEN", "Results are not published yet.")
  if (actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR") {
    const offering = await getDb().classSubject.findFirst({
      where: {
        organizationId: exam.organizationId,
        classSectionId: exam.classSectionId,
        subjectId: exam.subjectId,
      },
    })
    const assigned = offering
      ? await getDb().teacherAssignment.findFirst({
          where: { organizationId: exam.organizationId, userId: actor.userId, classSubjectId: offering.id },
        })
      : null
    if (!assigned) throw new AppError("FORBIDDEN", "You are not assigned to this class and subject.")
  }
}

async function loadPack(actor: Actor, examId: string) {
  const organizationId = requireOrg(actor)
  const exam = await getDb().exam.findFirst({
    where: { id: examId, organizationId },
    include: {
      organization: true,
      subject: true,
      classSection: true,
      items: { orderBy: { sortOrder: "asc" } },
      attempts: { include: { student: true, grades: true } },
    },
  })
  if (!exam) throw new AppError("NOT_FOUND", "Exam not found.")
  await assertCanRead(actor, exam)
  const enrollments = await getDb().enrollment.findMany({
    where: { organizationId, classSectionId: exam.classSectionId },
  })
  const rollByStudent = new Map(enrollments.map((row) => [row.studentId, row.rollNumber]))
  const questions = exam.items.map((item, index) => ({ id: item.id, label: `Q${index + 1}` }))
  const rows = exam.attempts
    .map((attempt) => {
      const absent = attempt.status === "NOT_STARTED"
      const byQuestion = new Map(attempt.grades.map((grade) => [grade.examQuestionId, grade.finalMarks]))
      const total = absent ? null : attempt.grades.reduce((sum, grade) => sum + (grade.finalMarks ?? 0), 0)
      return {
        userId: attempt.studentId,
        email: attempt.student.email,
        active: attempt.student.status === "ACTIVE",
        rollNumber: rollByStudent.get(attempt.studentId) ?? "",
        studentName: attempt.student.name,
        total,
        maximum: exam.totalMarks,
        questionMarks: questions.map((question) => {
          if (absent) return null
          const mark = byQuestion.get(question.id)
          return mark ?? null
        }),
      }
    })
    .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }))
  const pack: ResultPack = {
    schoolName: exam.organization.name,
    title: exam.title,
    subjectName: exam.subject.name,
    classLabel: `Class ${exam.classSection.gradeLabel} ${exam.classSection.division}`,
    totalMarks: exam.totalMarks,
    publishedAt: exam.publishedAt,
    questions: questions.map((question) => ({ label: question.label })),
    rows,
  }
  return { exam, pack, rows }
}

export async function resultFile(actor: Actor, examId: string, template: string) {
  const { pack } = await loadPack(actor, examId)
  const base = fileSlug(`${pack.title}-${pack.classLabel}`)
  if (template === "marksheet") {
    return {
      filename: `${base}-marksheet.xls`,
      contentType: "application/vnd.ms-excel; charset=utf-8",
      body: marksheetWorkbook(pack),
    }
  }
  if (template === "register") {
    return {
      filename: `${base}-register.csv`,
      contentType: "text/csv; charset=utf-8",
      body: registerCsv(pack),
    }
  }
  if (template === "cards") {
    return {
      filename: `${base}-result-cards.html`,
      contentType: "text/html; charset=utf-8",
      body: resultCardsHtml(pack),
    }
  }
  throw new AppError("VALIDATION", "Choose a marksheet, register, or result cards.")
}

async function audience(actor: Actor, examId: string) {
  const { exam, pack, rows } = await loadPack(actor, examId)
  const settings = await getDb().organizationSettings.findUnique({
    where: { organizationId: exam.organizationId },
  })
  const [teachers, office, parents] = await Promise.all([
    getDb().teacherAssignment.findMany({
      where: {
        organizationId: exam.organizationId,
        classSubject: { classSectionId: exam.classSectionId, subjectId: exam.subjectId },
      },
      include: { user: true },
    }),
    getDb().roleAssignment.findMany({
      where: {
        organizationId: exam.organizationId,
        role: { in: ["SCHOOL_ADMIN", "PRINCIPAL"] },
        active: true,
      },
      include: { user: true },
    }),
    settings?.parentPortalEnabled
      ? getDb().parentLink.findMany({
          where: { organizationId: exam.organizationId, studentId: { in: rows.map((row) => row.userId) } },
          include: { parent: true, student: true },
        })
      : Promise.resolve([]),
  ])
  const creator = await getDb().user.findUnique({ where: { id: exam.createdById } })
  const sat = rows.filter((row) => row.total !== null).length
  const sheet = classSheetText(pack)
  const staffBody = `${exam.title} is published for ${pack.classLabel}. ${sat} of ${rows.length} sat the paper. Open the class sheet for every mark.`
  const staffText = `${staffBody}\n\n${sheet}\n\nPass mark is 33%. This message has marks only.`
  const notices: Notice[] = []
  const seen = new Set<string>()
  const add = (notice: Notice) => {
    if (!notice.userId || seen.has(notice.userId)) return
    seen.add(notice.userId)
    notices.push(notice)
  }
  const staff = [
    ...(creator && creator.status === "ACTIVE" ? [creator] : []),
    ...teachers.filter((row) => row.user.status === "ACTIVE").map((row) => row.user),
    ...office.filter((row) => row.user.status === "ACTIVE").map((row) => row.user),
  ]
  for (const person of staff) {
    add({
      userId: person.id,
      email: person.email,
      name: person.name,
      audience: "staff",
      title: "Results published",
      body: staffBody,
      href: person.id === exam.createdById || teachers.some((row) => row.userId === person.id)
        ? teacherPaperHref(exam.id) + "/results"
        : "/school/exams",
      text: staffText,
    })
  }
  for (const link of parents) {
    if (link.parent.status !== "ACTIVE") continue
    const row = rows.find((item) => item.userId === link.studentId)
    if (!row) continue
    const line = `${link.student.name} — ${resultLine(row)} in ${exam.title} (${pack.classLabel}).`
    add({
      userId: link.parentId,
      email: link.parent.email,
      name: link.parent.name,
      audience: "parent",
      title: "Result published",
      body: line,
      href: "/family",
      text: `${line}\n\nOpen Pariksha for the published result. This message has marks only.`,
    })
  }
  for (const row of rows) {
    if (!row.active) continue
    const line =
      row.total === null
        ? `You are marked absent for ${exam.title} (${pack.classLabel}).`
        : `You scored ${resultLine(row)} in ${exam.title} (${pack.classLabel}).`
    add({
      userId: row.userId,
      email: row.email,
      name: row.studentName,
      audience: "student",
      title: "Results published",
      body: line,
      href: studentResultHref(exam.id),
      text: `${line}\n\nOpen Pariksha to see your result. This message has your marks only.`,
    })
  }
  return { exam, pack, notices }
}

async function writeMessages(db: Writer, organizationId: string, notices: Notice[]) {
  if (notices.length === 0) return
  await db.notification.createMany({
    data: notices.map((notice) => ({
      organizationId,
      userId: notice.userId,
      kind: "result.published",
      title: notice.title,
      body: notice.body,
      href: notice.href,
    })),
  })
}

function mailHtml(notice: Notice) {
  const blocks = notice.text
    .split("\n")
    .map((line) => `<p style="margin:0 0 8px">${escapeHtml(line) || "&nbsp;"}</p>`)
    .join("")
  return `<div style="font-family:Georgia,serif;color:#1c1917">${blocks}</div>`
}

export async function dispatchResults(actor: Actor, examId: string): Promise<DispatchSummary> {
  assertPermission(actor.role, "result.publish")
  const { exam, notices } = await audience(actor, examId)
  await writeMessages(getDb(), exam.organizationId, notices)
  let sent = 0
  let held = 0
  let failed = 0
  for (const notice of notices) {
    const delivery = await sendMail({
      to: notice.email,
      name: notice.name,
      subject: `${notice.title}: ${exam.title}`,
      text: notice.text,
      html: mailHtml(notice),
    })
    if (delivery === "sent") sent += 1
    else if (delivery === "held") held += 1
    else failed += 1
  }
  const summary = { messages: notices.length, sent, held, failed }
  await writeAudit(getDb(), {
    organizationId: exam.organizationId,
    actorId: actor.userId,
    action: "result.dispatch",
    targetType: "exam",
    targetId: exam.id,
    metadata: summary,
  })
  return { ...summary, notice: summaryNotice(summary) }
}

export async function latestResultDispatch(organizationId: string, examId: string) {
  const row = await getDb().auditLog.findFirst({
    where: { organizationId, targetId: examId, action: "result.dispatch" },
    orderBy: { createdAt: "desc" },
  })
  if (!row || !row.metadata || typeof row.metadata !== "object" || Array.isArray(row.metadata)) return null
  const metadata = row.metadata as { messages?: unknown; sent?: unknown; held?: unknown; failed?: unknown }
  return {
    createdAt: row.createdAt,
    messages: Number(metadata.messages ?? 0),
    sent: Number(metadata.sent ?? 0),
    held: Number(metadata.held ?? 0),
    failed: Number(metadata.failed ?? 0),
  }
}
