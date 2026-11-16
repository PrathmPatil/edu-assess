import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Actor } from "@/server/actor"
import { getDb } from "@/server/db"
import { hashPassword } from "@/server/passwords"
import { emptyDatabase } from "../prisma/wipe"
import {
  assignTeacher,
  createAcademicYear,
  createClassSection,
  createClassSubject,
  createPerson,
  createSubject,
} from "@/server/services/academic"
import { publishResults } from "@/server/services/exams"
import { listNotifications } from "@/server/services/notifications"
import { activateSchool, createSchool } from "@/server/services/platform"
import { dispatchResults, resultFile } from "@/server/services/result-release"
import { marksheetWorkbook, registerCsv, resultCardsHtml } from "@/server/result-templates"

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform-results@test.dev",
      passwordHash: await hashPassword("test-pass-1"),
      status: "ACTIVE",
      roleAssignments: { create: { role: "SUPERADMIN" } },
    },
  })
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: "SUPERADMIN",
    organizationId: null,
    organizationStatus: null,
  }
}

async function actorByEmail(email: string): Promise<Actor> {
  const user = await getDb().user.findUniqueOrThrow({
    where: { email },
    include: { roleAssignments: { where: { active: true }, include: { organization: true } } },
  })
  const assignment = user.roleAssignments[0]
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: assignment.role,
    organizationId: assignment.organizationId,
    organizationStatus: assignment.organization?.status ?? null,
  }
}

describe("result release", () => {
  beforeEach(emptyDatabase)
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it("keeps each person's result to themselves and leaves the answer key out of the files", async () => {
    const platform = await platformActor()
    const school = await createSchool(platform, {
      name: "Result School",
      slug: "result-school",
      code: "RES",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin",
      adminEmail: "admin.result@test.dev",
      adminPassword: "test-pass-1",
    })
    await activateSchool(platform, school.organizationId)
    const admin = await actorByEmail("admin.result@test.dev")
    const year = await createAcademicYear(admin, {
      name: "2026-27",
      startsOn: "2026-04-01",
      endsOn: "2027-03-31",
    })
    const classSection = await createClassSection(admin, {
      academicYearId: year.id,
      gradeLabel: "9",
      division: "A",
    })
    const otherClass = await createClassSection(admin, {
      academicYearId: year.id,
      gradeLabel: "10",
      division: "A",
    })
    const subject = await createSubject(admin, { name: "Mathematics", code: "MATH" })
    const offering = await createClassSubject(admin, classSection.id, subject.id)
    const teacher = await createPerson(admin, {
      name: "Teacher",
      email: "teacher.result@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await assignTeacher(admin, offering.id, teacher.userId)
    const controller = await createPerson(admin, {
      name: "Controller",
      email: "controller.result@test.dev",
      role: "EXAM_CONTROLLER",
      password: "test-pass-1",
    })
    const student = await createPerson(admin, {
      name: "Aarav Result",
      email: "aarav.result@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: classSection.id,
      rollNumber: "1",
    })
    const classmate = await createPerson(admin, {
      name: "Diya <Lab>",
      email: "diya.result@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: classSection.id,
      rollNumber: "2",
    })
    await createPerson(admin, {
      name: "Other Class",
      email: "other.result@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: otherClass.id,
      rollNumber: "1",
    })
    await createPerson(admin, {
      name: "Neelam Result",
      email: "parent.result@test.dev",
      role: "PARENT",
      password: "test-pass-1",
      studentId: student.userId,
    })
    await getDb().organizationSettings.update({
      where: { organizationId: school.organizationId },
      data: { parentPortalEnabled: true },
    })
    const question = await getDb().question.create({
      data: {
        organizationId: school.organizationId,
        subjectId: subject.id,
        createdById: teacher.userId,
      },
    })
    const version = await getDb().questionVersion.create({
      data: {
        organizationId: school.organizationId,
        questionId: question.id,
        version: 1,
        type: "MCQ",
        difficulty: "easy",
        stem: "What is 2 + 2?",
        marks: 10,
        answerKey: "SECRET-KEY",
      },
    })
    const exam = await getDb().exam.create({
      data: {
        organizationId: school.organizationId,
        academicYearId: year.id,
        classSectionId: classSection.id,
        subjectId: subject.id,
        title: "Algebra check",
        status: "CLOSED",
        durationMinutes: 30,
        totalMarks: 10,
        createdById: teacher.userId,
        closedAt: new Date(),
      },
    })
    const section = await getDb().examSection.create({
      data: { examId: exam.id, title: "A", sortOrder: 1 },
    })
    const item = await getDb().examQuestion.create({
      data: {
        examId: exam.id,
        sectionId: section.id,
        questionVersionId: version.id,
        sortOrder: 1,
        marks: 10,
      },
    })
    const sat = await getDb().examAttempt.create({
      data: {
        organizationId: school.organizationId,
        examId: exam.id,
        studentId: student.userId,
        status: "GRADED",
      },
    })
    await getDb().gradeEntry.create({
      data: {
        organizationId: school.organizationId,
        attemptId: sat.id,
        examQuestionId: item.id,
        maximumMarks: 10,
        suggestedMarks: 8,
        finalMarks: 8,
        method: "TEACHER",
        status: "APPROVED",
      },
    })
    await getDb().examAttempt.create({
      data: {
        organizationId: school.organizationId,
        examId: exam.id,
        studentId: classmate.userId,
        status: "NOT_STARTED",
      },
    })

    const controllerActor = await actorByEmail("controller.result@test.dev")
    const summary = await publishResults(controllerActor, exam.id, "Marks are confirmed.")
    expect(summary?.messages).toBeGreaterThan(0)
    expect(summary?.held).toBe(summary?.messages)
    expect(summary?.sent).toBe(0)

    const aarav = await actorByEmail("aarav.result@test.dev")
    const parent = await actorByEmail("parent.result@test.dev")
    const teacherActor = await actorByEmail("teacher.result@test.dev")
    const [aaravNotes, parentNotes, teacherNotes, otherNotes] = await Promise.all([
      listNotifications(aarav),
      listNotifications(parent),
      listNotifications(teacherActor),
      listNotifications(await actorByEmail("other.result@test.dev")),
    ])
    expect(aaravNotes.map((row) => row.body).join(" ")).toContain("8/10")
    expect(aaravNotes.map((row) => row.body).join(" ")).not.toContain("Diya")
    expect(parentNotes.map((row) => row.body).join(" ")).toContain("Aarav Result")
    expect(parentNotes.map((row) => row.body).join(" ")).not.toContain("Diya")
    expect(teacherNotes[0]?.body).toContain("1 of 2 sat")
    expect(otherNotes).toHaveLength(0)
    expect(controller.userId).toBeTruthy()

    const file = await resultFile(teacherActor, exam.id, "marksheet")
    expect(file.body).toContain("Aarav Result")
    expect(file.body).toContain("Diya &lt;Lab&gt;")
    expect(file.body).not.toContain("SECRET-KEY")
    expect(file.body).not.toContain("What is 2 + 2?")
    expect(file.body).not.toContain("Other Class")
    const csv = await resultFile(controllerActor, exam.id, "register")
    expect(csv.body).toContain("Aarav Result")
    expect(csv.body).not.toContain("SECRET-KEY")
    const cards = await resultFile(controllerActor, exam.id, "cards")
    expect(cards.body).toContain("Diya &lt;Lab&gt;")
    expect(cards.body).toContain("Absent")
    await expect(resultFile(aarav, exam.id, "marksheet")).rejects.toMatchObject({ code: "FORBIDDEN" })

    const outsider = await createPerson(admin, {
      name: "Outside Teacher",
      email: "outside.result@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await expect(resultFile(await actorByEmail("outside.result@test.dev"), exam.id, "cards")).rejects.toMatchObject({
      code: "FORBIDDEN",
    })
    expect(outsider.userId).toBeTruthy()

    vi.stubEnv("BREVO_API_KEY", "test-key")
    vi.stubEnv("BREVO_SENDER_EMAIL", "results@pariksha.test")
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = String(init?.body ?? "")
      expect(body).not.toContain("SECRET-KEY")
      expect(init?.headers && JSON.stringify(init.headers)).toContain("test-key")
      return new Response("{}", { status: 201 })
    })
    vi.stubGlobal("fetch", fetchMock)
    const again = await dispatchResults(controllerActor, exam.id)
    expect(again.sent).toBe(again.messages)
    expect(fetchMock).toHaveBeenCalled()
    const payloads = fetchMock.mock.calls.map((call) => String(call[1]?.body ?? ""))
    const studentMail = payloads.find((body) => body.includes("aarav.result@test.dev"))
    const parentMail = payloads.find((body) => body.includes("parent.result@test.dev"))
    const officeMail = payloads.find((body) => body.includes("admin.result@test.dev"))
    expect(studentMail).toContain("8/10")
    expect(studentMail).not.toContain("Diya")
    expect(parentMail).toContain("Aarav Result")
    expect(parentMail).not.toContain("Diya")
    expect(officeMail).toContain("Aarav Result")
    expect(officeMail).toContain("Diya")
  })

  it("escapes a downloaded marksheet", () => {
    const pack = {
      schoolName: "A & B",
      title: 'Quiz "one"',
      subjectName: "Science",
      classLabel: "Class 8 A",
      totalMarks: 5,
      publishedAt: new Date("2026-11-16T06:30:00Z"),
      questions: [{ label: "Q1" }],
      rows: [
        {
          rollNumber: "3",
          studentName: "Mina <Nair>",
          total: 5,
          maximum: 5,
          questionMarks: [5],
        },
      ],
    }
    const sheet = marksheetWorkbook(pack)
    expect(sheet).toContain("A &amp; B")
    expect(sheet).toContain("Mina &lt;Nair&gt;")
    expect(sheet).toContain("Quiz &quot;one&quot;")
    expect(registerCsv(pack)).toContain("Mina <Nair>")
    expect(resultCardsHtml(pack)).toContain("Mina &lt;Nair&gt;")
    expect(resultCardsHtml(pack)).toContain("Pass")
  })
})
