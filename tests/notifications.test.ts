import { beforeEach, describe, expect, it } from "vitest"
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
  createTopic,
} from "@/server/services/academic"
import { getPlayer } from "@/server/services/attempts"
import { approveExam, generatePaper, scheduleExam, submitForReview } from "@/server/services/exams"
import { listNotifications, openNotification } from "@/server/services/notifications"
import { activateSchool, createSchool } from "@/server/services/platform"
import { createBankQuestion } from "@/server/services/questions"

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform-notices@test.dev",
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

describe("paper notifications", () => {
  beforeEach(emptyDatabase)

  it("tells the controller, the teacher, and only that class", async () => {
    const platform = await platformActor()
    const school = await createSchool(platform, {
      name: "Notice School",
      slug: "notice-school",
      code: "NOT",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin",
      adminEmail: "admin.notice@test.dev",
      adminPassword: "test-pass-1",
    })
    await activateSchool(platform, school.organizationId)
    const admin = await actorByEmail("admin.notice@test.dev")
    const year = await createAcademicYear(admin, {
      name: "2026-27",
      startsOn: "2026-04-01",
      endsOn: "2027-03-31",
    })
    const classSection = await createClassSection(admin, {
      academicYearId: year.id,
      gradeLabel: "8",
      division: "B",
    })
    const otherClass = await createClassSection(admin, {
      academicYearId: year.id,
      gradeLabel: "9",
      division: "A",
    })
    const subject = await createSubject(admin, { name: "Science", code: "SCI" })
    const offering = await createClassSubject(admin, classSection.id, subject.id)
    const topic = await createTopic(admin, {
      subjectId: subject.id,
      chapter: "Crops",
      title: "Crop production",
      learningOutcome: "Name one practice used to improve crop yield.",
    })
    await createPerson(admin, {
      name: "Teacher",
      email: "teacher.notice@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await createPerson(admin, {
      name: "Controller",
      email: "controller.notice@test.dev",
      role: "EXAM_CONTROLLER",
      password: "test-pass-1",
    })
    await createPerson(admin, {
      name: "Student",
      email: "student.notice@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: classSection.id,
      rollNumber: "1",
    })
    await createPerson(admin, {
      name: "Other class",
      email: "other.notice@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: otherClass.id,
      rollNumber: "1",
    })
    const teacherUser = await getDb().user.findUniqueOrThrow({ where: { email: "teacher.notice@test.dev" } })
    await assignTeacher(admin, offering.id, teacherUser.id)
    const teacher = await actorByEmail("teacher.notice@test.dev")
    const controller = await actorByEmail("controller.notice@test.dev")
    const student = await actorByEmail("student.notice@test.dev")
    const outsider = await actorByEmail("other.notice@test.dev")
    await createBankQuestion(teacher, {
      subjectId: subject.id,
      topicId: topic.id,
      type: "MCQ",
      difficulty: "moderate",
      stem: "Which practice improves crop yield?",
      marks: 1,
      explanation: "Crop rotation.",
      options: [
        { text: "Crop rotation", isCorrect: true },
        { text: "Leaving the field unused forever", isCorrect: false },
        { text: "Planting only one crop for decades", isCorrect: false },
        { text: "Skipping irrigation", isCorrect: false },
      ],
    })
    await createBankQuestion(teacher, {
      subjectId: subject.id,
      topicId: topic.id,
      type: "DESCRIPTIVE",
      difficulty: "moderate",
      stem: "Explain one practice that improves crop production.",
      marks: 5,
      answerKey: "Crop rotation keeps the soil fertile by changing the crop each season.",
      explanation: "Name the practice and why it helps.",
      rubric: [
        { name: "Practice", maximumMarks: 3, detail: "Crop rotation or manure." },
        { name: "Reason", maximumMarks: 2, detail: "Soil fertility or yield." },
      ],
    })
    const paper = await generatePaper(teacher, {
      classSectionId: classSection.id,
      subjectId: subject.id,
      topicIds: [topic.id],
      title: "Crop production — practice",
      totalMarks: 6,
      durationMinutes: 20,
      difficulty: "moderate",
      language: "en",
    })

    await expect(getPlayer(student, paper.examId)).rejects.toMatchObject({ code: "NOT_FOUND" })
    await submitForReview(teacher, paper.examId)
    await expect(getPlayer(student, paper.examId)).rejects.toMatchObject({ code: "NOT_FOUND" })
    const submitted = await listNotifications(controller)
    expect(submitted.map((row) => row.title)).toContain("Paper waiting for approval")
    expect((await listNotifications(teacher)).map((row) => row.title)).toContain("Sent for approval")
    expect(await listNotifications(student)).toEqual([])

    await approveExam(controller, paper.examId)
    expect((await listNotifications(teacher)).map((row) => row.title)).toContain("Paper approved")
    expect(await listNotifications(student)).toEqual([])
    await expect(getPlayer(student, paper.examId)).rejects.toMatchObject({ code: "NOT_FOUND" })

    const scheduled = await scheduleExam(controller, paper.examId, "2027-06-01T09:00", "2027-06-01T10:00")
    expect(scheduled.opened).toBe(false)
    const studentNotices = await listNotifications(student)
    expect(studentNotices.map((row) => row.title)).toEqual(["Exam scheduled"])
    expect(studentNotices[0]?.href).toBe("/learn")
    expect(await listNotifications(outsider)).toEqual([])
    expect((await listNotifications(teacher)).some((row) => row.title === "Sitting scheduled")).toBe(true)

    const opened = await openNotification(student, studentNotices[0]!.id)
    expect(opened).toBe("/learn")
    expect((await listNotifications(student))[0]?.readAt).toBeTruthy()
    await expect(openNotification(outsider, studentNotices[0]!.id)).rejects.toMatchObject({ code: "NOT_FOUND" })
  })
})
