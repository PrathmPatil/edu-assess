import { beforeEach, describe, expect, it } from "vitest"
import type { Actor } from "@/server/actor"
import { toKolkataInput } from "@/lib/time"
import { getDb } from "@/server/db"
import { hashPassword } from "@/server/passwords"
import { emptyDatabase } from "../prisma/wipe"
import {
  createAcademicYear,
  createClassSection,
  createClassSubject,
  createPerson,
  createSubject,
  createTopic,
  updateSchoolSettings,
} from "@/server/services/academic"
import { getPlayer, getResult, saveAnswer, startAttempt, submitAttempt } from "@/server/services/attempts"
import {
  approveExam,
  classResultSheet,
  generatePaper,
  getExamAuthoring,
  publishResults,
  reopenAttempt,
  scheduleExam,
  submitForReview,
  sweepDueExams,
} from "@/server/services/exams"
import { getGradeReview, reviewGrade } from "@/server/services/grading"
import { activateSchool, createSchool } from "@/server/services/platform"
import { redactStudentScripts } from "@/server/services/privacy"
import { createBankQuestion } from "@/server/services/questions"
import { purgeExpiredScripts } from "@/server/services/retention"
import { approveViva, createViva, getStudentViva, saveVivaAnswer, submitViva } from "@/server/services/viva"

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform.release@test.dev",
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
  if (!assignment) throw new Error(`No role for ${email}`)
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: assignment.role,
    organizationId: assignment.organizationId,
    organizationStatus: assignment.organization?.status ?? null,
  }
}

describe("scheduled sittings, privacy, and later desks", () => {
  beforeEach(emptyDatabase)

  it("opens on a schedule, keeps a submitted script closed, and hides the answer key from a parent", async () => {
    const platform = await platformActor()
    const school = await createSchool(platform, {
      name: "Release School",
      slug: "release-school",
      code: "REL",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin",
      adminEmail: "admin.release@test.dev",
      adminPassword: "test-pass-1",
    })
    await activateSchool(platform, school.organizationId)
    const admin = await actorByEmail("admin.release@test.dev")
    const year = await createAcademicYear(admin, {
      name: "2026-27",
      startsOn: "2026-04-01",
      endsOn: "2027-03-31",
    })
    const classSection = await createClassSection(admin, {
      academicYearId: year.id,
      gradeLabel: "10",
      division: "A",
    })
    const subject = await createSubject(admin, { name: "Physics", code: "PHY" })
    const offering = await createClassSubject(admin, classSection.id, subject.id)
    const topic = await createTopic(admin, {
      subjectId: subject.id,
      chapter: "Motion",
      title: "Velocity",
      learningOutcome: "Calculate acceleration from a change in velocity.",
    })
    await createPerson(admin, {
      name: "Teacher",
      email: "teacher.release@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await createPerson(admin, {
      name: "Controller",
      email: "controller.release@test.dev",
      role: "EXAM_CONTROLLER",
      password: "test-pass-1",
    })
    await createPerson(admin, {
      name: "Student",
      email: "student.release@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: classSection.id,
      rollNumber: "1",
    })
    const teacherUser = await getDb().user.findUniqueOrThrow({ where: { email: "teacher.release@test.dev" } })
    await getDb().teacherAssignment.create({
      data: { organizationId: school.organizationId, classSubjectId: offering.id, userId: teacherUser.id },
    })
    const teacher = await actorByEmail("teacher.release@test.dev")
    const controller = await actorByEmail("controller.release@test.dev")
    const student = await actorByEmail("student.release@test.dev")
    await createPerson(admin, {
      name: "Parent",
      email: "parent.release@test.dev",
      role: "PARENT",
      password: "test-pass-1",
      studentId: student.userId,
    })
    const parent = await actorByEmail("parent.release@test.dev")
    await updateSchoolSettings(admin, {
      city: "Pune",
      board: "CBSE",
      answerKeyAfterPublish: true,
      vivaEnabled: true,
      practicalsEnabled: false,
      parentPortalEnabled: true,
      scriptRetentionDays: 365,
    })
    await createBankQuestion(teacher, {
      subjectId: subject.id,
      topicId: topic.id,
      type: "MCQ",
      difficulty: "moderate",
      stem: "Acceleration is the rate of change of which quantity?",
      marks: 1,
      explanation: "Velocity.",
      options: [
        { text: "Velocity", isCorrect: true },
        { text: "Mass", isCorrect: false },
        { text: "Temperature", isCorrect: false },
        { text: "Charge", isCorrect: false },
      ],
    })
    const paper = await generatePaper(teacher, {
      classSectionId: classSection.id,
      subjectId: subject.id,
      topicIds: [topic.id],
      title: "Scheduled motion check",
      totalMarks: 1,
      durationMinutes: 10,
      difficulty: "easy",
      language: "en",
    })
    const run = await getDb().aiRun.findFirst({ where: { targetId: paper.examId, purpose: "paper.draft" } })
    expect(run?.model).toBe("pariksha-draft-1")
    await expect(getExamAuthoring(platform, paper.examId)).rejects.toMatchObject({ code: "FORBIDDEN" })
    await submitForReview(teacher, paper.examId)
    await approveExam(controller, paper.examId)
    const opens = new Date(Date.now() - 5 * 60 * 1000)
    const closes = new Date(Date.now() + 60 * 60 * 1000)
    await scheduleExam(controller, paper.examId, toKolkataInput(opens), toKolkataInput(closes))
    const live = await getDb().exam.findUniqueOrThrow({ where: { id: paper.examId } })
    expect(live.status).toBe("LIVE")

    const started = await startAttempt(student, paper.examId)
    const item = await getDb().examQuestion.findFirstOrThrow({
      where: { examId: paper.examId },
      include: { questionVersion: { include: { options: true } } },
    })
    const correct = item.questionVersion.options.find((option) => option.isCorrect)
    await saveAnswer(student, {
      attemptId: started.attemptId,
      examQuestionId: item.id,
      responseText: "secret working",
      selectedOptionId: correct?.id ?? null,
    })
    await submitAttempt(student, started.attemptId)
    const again = await submitAttempt(student, started.attemptId)
    expect(again.alreadySubmitted).toBe(true)
    const closedPlayer = await getPlayer(student, paper.examId)
    expect(closedPlayer.phase).toBe("submitted")
    expect(closedPlayer.questions).toEqual([])
    await expect(startAttempt(student, paper.examId)).rejects.toMatchObject({ code: "VALIDATION" })
    await expect(getResult(parent, paper.examId, student.userId)).rejects.toMatchObject({ code: "FORBIDDEN" })
    await expect(classResultSheet(controller, paper.examId)).rejects.toMatchObject({ code: "FORBIDDEN" })
    await expect(getGradeReview(platform, started.attemptId)).rejects.toMatchObject({ code: "FORBIDDEN" })

    await expect(reopenAttempt(controller, started.attemptId, "The student lost connection.")).rejects.toMatchObject({
      code: "VALIDATION",
    })
    const locked = await getDb().examAttempt.findUniqueOrThrow({ where: { id: started.attemptId } })
    expect(["SUBMITTED", "GRADED"]).toContain(locked.status)
    const kept = await getDb().attemptAnswer.findFirstOrThrow({ where: { attemptId: started.attemptId } })
    expect(kept.responseText).toBe("secret working")

    const grade = await getDb().gradeEntry.findFirstOrThrow({ where: { attemptId: started.attemptId } })
    if (grade.status === "AI_SUGGESTED") {
      await reviewGrade(teacher, grade.id, grade.suggestedMarks, "Confirmed after the reopen.")
    }
    await getDb().exam.update({ where: { id: paper.examId }, data: { status: "CLOSED", closedAt: new Date() } })
    await publishResults(controller, paper.examId, "Reviewed and ready to release.")
    const released = await getResult(parent, paper.examId, student.userId)
    expect(released.total).toBeGreaterThan(0)
    expect(released.items.every((row) => row.answerKey === null && row.correctOption === null)).toBe(true)
    const own = await getResult(student, paper.examId)
    const objective = own.items.find((row) => row.type === "MCQ")
    expect(objective?.correctOption).toContain("Velocity")
    expect(objective?.matched).toBe(true)
    const sheet = await classResultSheet(controller, paper.examId)
    expect(sheet.rows.some((row) => row.studentName === "Student" && row.total !== null)).toBe(true)

    await redactStudentScripts(admin, student.userId, "Parent asked for the script to be removed.")
    const cleared = await getDb().attemptAnswer.findFirstOrThrow({ where: { attemptId: started.attemptId } })
    expect(cleared.responseText).toBe("")
    expect(cleared.selectedOptionId).toBeNull()
    const view = await getDb().auditLog.findFirst({ where: { action: "retention.redact", targetId: student.userId } })
    expect(view?.organizationId).toBe(school.organizationId)

    await getDb().examAttempt.update({
      where: { id: started.attemptId },
      data: { submittedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) },
    })
    await getDb().attemptAnswer.update({
      where: { id: cleared.id },
      data: { responseText: "should expire" },
    })
    await getDb().organizationSettings.update({
      where: { organizationId: school.organizationId },
      data: { scriptRetentionDays: 1 },
    })
    await purgeExpiredScripts()
    const expired = await getDb().attemptAnswer.findUniqueOrThrow({ where: { id: cleared.id } })
    expect(expired.responseText).toBe("")

    const viva = await createViva(teacher, {
      classSectionId: classSection.id,
      subjectId: subject.id,
      title: "Oral motion",
      prompts: "Explain constant acceleration in your own words. | 2 | acceleration velocity",
    })
    const session = await getDb().vivaSession.findFirstOrThrow({ where: { templateId: viva.templateId } })
    await saveVivaAnswer(student, session.id, (await getDb().vivaPrompt.findFirstOrThrow({ where: { templateId: viva.templateId } })).id, "I will finish this later")
    const paused = await getStudentViva(student, session.id)
    expect(paused.status).toBe("IN_PROGRESS")
    expect(paused.prompts[0]?.response).toContain("later")
    await submitViva(student, session.id)
    await expect(approveViva(teacher, session.id, 1, "short")).rejects.toMatchObject({ code: "VALIDATION" })
    await approveViva(teacher, session.id, 1, "The answer was incomplete, so one mark.")
    const approved = await getStudentViva(student, session.id)
    expect(approved.score).toBe(1)

    await getDb().exam.update({
      where: { id: paper.examId },
      data: { status: "APPROVED", scheduledOpenAt: new Date(Date.now() - 1000), openedAt: null },
    })
    await sweepDueExams()
    const swept = await getDb().exam.findUniqueOrThrow({ where: { id: paper.examId } })
    expect(swept.status).toBe("LIVE")
  })

  it("does not open a sitting whose window is still ahead", async () => {
    const platform = await platformActor()
    const school = await createSchool(platform, {
      name: "Later School",
      slug: "later-school",
      code: "LAT",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin Later",
      adminEmail: "admin.later@test.dev",
      adminPassword: "test-pass-1",
    })
    await activateSchool(platform, school.organizationId)
    const admin = await actorByEmail("admin.later@test.dev")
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
    const subject = await createSubject(admin, { name: "Maths", code: "MAT" })
    const offering = await createClassSubject(admin, classSection.id, subject.id)
    const topic = await createTopic(admin, {
      subjectId: subject.id,
      chapter: "Algebra",
      title: "Linear equations",
      learningOutcome: "Solve a linear equation in one variable.",
    })
    await createPerson(admin, {
      name: "Teacher Later",
      email: "teacher.later@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await createPerson(admin, {
      name: "Controller Later",
      email: "controller.later@test.dev",
      role: "EXAM_CONTROLLER",
      password: "test-pass-1",
    })
    await createPerson(admin, {
      name: "Student Later",
      email: "student.later@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: classSection.id,
      rollNumber: "3",
    })
    const teacherUser = await getDb().user.findUniqueOrThrow({ where: { email: "teacher.later@test.dev" } })
    await getDb().teacherAssignment.create({
      data: { organizationId: school.organizationId, classSubjectId: offering.id, userId: teacherUser.id },
    })
    const teacher = await actorByEmail("teacher.later@test.dev")
    const controller = await actorByEmail("controller.later@test.dev")
    await createBankQuestion(teacher, {
      subjectId: subject.id,
      topicId: topic.id,
      type: "SHORT",
      difficulty: "easy",
      stem: "Solve x + 2 = 5 and state the value of x.",
      marks: 2,
      answerKey: "x = 3",
      explanation: "Subtract 2.",
    })
    const paper = await generatePaper(teacher, {
      classSectionId: classSection.id,
      subjectId: subject.id,
      topicIds: [topic.id],
      title: "Future window",
      totalMarks: 2,
      durationMinutes: 15,
      difficulty: "easy",
      language: "en",
    })
    await submitForReview(teacher, paper.examId)
    await approveExam(controller, paper.examId)
    const opens = new Date(Date.now() + 2 * 60 * 60 * 1000)
    const closes = new Date(Date.now() + 3 * 60 * 60 * 1000)
    await scheduleExam(controller, paper.examId, toKolkataInput(opens), toKolkataInput(closes))
    await sweepDueExams()
    const waiting = await getDb().exam.findUniqueOrThrow({ where: { id: paper.examId } })
    expect(waiting.status).toBe("APPROVED")
  })
})
