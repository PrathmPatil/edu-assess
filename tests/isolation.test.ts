import { beforeEach, describe, expect, it } from "vitest"
import type { Actor } from "@/server/actor"
import { getDb } from "@/server/db"
import { hashPassword } from "@/server/passwords"
import { authenticate } from "@/server/session"
import {
  assignTeacher,
  createAcademicYear,
  createClassSection,
  createClassSubject,
  createPerson,
  createSubject,
  createTopic,
  enrollStudent,
} from "@/server/services/academic"
import { saveAnswer, getPlayer, getResult, startAttempt, submitAttempt } from "@/server/services/attempts"
import {
  approveExam,
  closeExam,
  generatePaper,
  getExamAuthoring,
  openExam,
  publishResults,
  submitForReview,
} from "@/server/services/exams"
import { getGradeReview, reviewGrade } from "@/server/services/grading"
import { activateSchool, createSchool, suspendSchool } from "@/server/services/platform"
import { createBankQuestion } from "@/server/services/questions"

async function emptyDatabase() {
  const db = getDb()
  await db.auditLog.deleteMany()
  await db.gradeEntry.deleteMany()
  await db.attemptAnswer.deleteMany()
  await db.examAttempt.deleteMany()
  await db.examQuestion.deleteMany()
  await db.examSection.deleteMany()
  await db.examTopic.deleteMany()
  await db.exam.deleteMany()
  await db.questionOption.deleteMany()
  await db.questionVersion.deleteMany()
  await db.question.deleteMany()
  await db.syllabusTopic.deleteMany()
  await db.teacherAssignment.deleteMany()
  await db.classSubject.deleteMany()
  await db.enrollment.deleteMany()
  await db.classSection.deleteMany()
  await db.subject.deleteMany()
  await db.academicYear.deleteMany()
  await db.session.deleteMany()
  await db.roleAssignment.deleteMany()
  await db.organizationSettings.deleteMany()
  await db.user.deleteMany()
  await db.organization.deleteMany()
}

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform@test.dev",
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
    include: {
      roleAssignments: { where: { active: true }, include: { organization: true } },
    },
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

describe("tenant isolation and the exam lifecycle", () => {
  beforeEach(emptyDatabase)

  it("stops one school from reading or marking another school's exam", async () => {
    const platform = await platformActor()
    const schoolA = await createSchool(platform, {
      name: "School A",
      slug: "school-a",
      code: "SCHA",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin A",
      adminEmail: "admin.a@test.dev",
      adminPassword: "test-pass-1",
    })
    const schoolB = await createSchool(platform, {
      name: "School B",
      slug: "school-b",
      code: "SCHB",
      city: "Kochi",
      board: "ICSE",
      adminName: "Admin B",
      adminEmail: "admin.b@test.dev",
      adminPassword: "test-pass-1",
    })
    await activateSchool(platform, schoolA.organizationId)
    await activateSchool(platform, schoolB.organizationId)
    const adminA = await actorByEmail("admin.a@test.dev")
    const adminB = await actorByEmail("admin.b@test.dev")
    const year = await createAcademicYear(adminA, {
      name: "2026-27",
      startsOn: "2026-04-01",
      endsOn: "2027-03-31",
    })
    const classSection = await createClassSection(adminA, {
      academicYearId: year.id,
      gradeLabel: "10",
      division: "A",
    })
    const subject = await createSubject(adminA, { name: "Physics", code: "PHY" })
    const offering = await createClassSubject(adminA, classSection.id, subject.id)
    const topic = await createTopic(adminA, {
      subjectId: subject.id,
      chapter: "Motion",
      title: "Velocity",
      learningOutcome: "Calculate acceleration from a change in velocity.",
    })
    await createPerson(adminA, {
      name: "Teacher A",
      email: "teacher.a@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await createPerson(adminA, {
      name: "Controller A",
      email: "controller.a@test.dev",
      role: "EXAM_CONTROLLER",
      password: "test-pass-1",
    })
    await createPerson(adminA, {
      name: "Student A",
      email: "student.a@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: classSection.id,
      rollNumber: "1",
    })
    await createPerson(adminA, {
      name: "Student A2",
      email: "student.a2@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: classSection.id,
      rollNumber: "2",
    })
    const teacherUser = await getDb().user.findUniqueOrThrow({
      where: { email: "teacher.a@test.dev" },
    })
    await assignTeacher(adminA, offering.id, teacherUser.id)
    const teacher = await actorByEmail("teacher.a@test.dev")
    const controller = await actorByEmail("controller.a@test.dev")
    const student = await actorByEmail("student.a@test.dev")
    const classmate = await actorByEmail("student.a2@test.dev")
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
    await createBankQuestion(teacher, {
      subjectId: subject.id,
      topicId: topic.id,
      type: "DESCRIPTIVE",
      difficulty: "moderate",
      stem: "Explain acceleration and calculate one example.",
      marks: 5,
      answerKey: "Acceleration is change in velocity divided by time. Example: 2 m/s².",
      explanation: "Definition plus a calculation.",
      rubric: [
        {
          name: "Definition",
          maximumMarks: 3,
          detail: "Change in velocity divided by time.",
        },
        { name: "Example", maximumMarks: 2, detail: "A numerical example such as 2 m/s²." },
      ],
    })

    const yearB = await createAcademicYear(adminB, {
      name: "2026-27",
      startsOn: "2026-04-01",
      endsOn: "2027-03-31",
    })
    const classB = await createClassSection(adminB, {
      academicYearId: yearB.id,
      gradeLabel: "8",
      division: "B",
    })
    await createPerson(adminB, {
      name: "Teacher B",
      email: "teacher.b@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await createPerson(adminB, {
      name: "Student B",
      email: "student.b@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: classB.id,
      rollNumber: "1",
    })
    const teacherB = await actorByEmail("teacher.b@test.dev")
    const studentB = await actorByEmail("student.b@test.dev")

    await expect(
      enrollStudent(adminB, {
        classSectionId: classSection.id,
        studentId: studentB.userId,
        rollNumber: "9",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })

    const paper = await generatePaper(teacher, {
      classSectionId: classSection.id,
      subjectId: subject.id,
      topicIds: [topic.id],
      title: "Acceleration check",
      totalMarks: 6,
      durationMinutes: 15,
      difficulty: "moderate",
      language: "en",
    })
    await expect(getExamAuthoring(teacherB, paper.examId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
    await expect(getExamAuthoring(platform, paper.examId)).rejects.toMatchObject({
      code: "FORBIDDEN",
    })
    await expect(approveExam(teacher, paper.examId)).rejects.toMatchObject({
      code: "FORBIDDEN",
    })
    await expect(publishResults(adminA, paper.examId, "Release now")).rejects.toMatchObject({
      code: "FORBIDDEN",
    })

    await submitForReview(teacher, paper.examId)
    await approveExam(controller, paper.examId)
    await openExam(controller, paper.examId)
    await expect(getPlayer(studentB, paper.examId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    })

    const started = await startAttempt(student, paper.examId)
    const items = await getDb().examQuestion.findMany({
      where: { examId: paper.examId },
      include: { questionVersion: { include: { options: true } } },
      orderBy: { sortOrder: "asc" },
    })
    for (const item of items) {
      if (item.questionVersion.type === "MCQ") {
        const correct = item.questionVersion.options.find((option) => option.isCorrect)
        await saveAnswer(student, {
          attemptId: started.attemptId,
          examQuestionId: item.id,
          responseText: "",
          selectedOptionId: correct?.id ?? null,
        })
      } else {
        await saveAnswer(student, {
          attemptId: started.attemptId,
          examQuestionId: item.id,
          responseText: "Acceleration is change in velocity divided by time.",
          selectedOptionId: null,
        })
      }
    }
    const first = await submitAttempt(student, started.attemptId)
    const second = await submitAttempt(student, started.attemptId)
    expect(first.alreadySubmitted).toBe(false)
    expect(second.alreadySubmitted).toBe(true)
    const grades = await getDb().gradeEntry.findMany({
      where: { attemptId: started.attemptId },
    })
    for (const grade of grades) {
      expect(grade.suggestedMarks).toBeLessThanOrEqual(grade.maximumMarks)
    }
    const descriptive = grades.find((grade) => grade.status === "AI_SUGGESTED")
    expect(descriptive).toBeTruthy()
    await expect(
      reviewGrade(teacherB, descriptive!.id, 1, "I am from the other school"),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
    const confirmed =
      descriptive!.suggestedMarks === descriptive!.maximumMarks
        ? 0
        : descriptive!.maximumMarks
    await expect(
      reviewGrade(teacher, descriptive!.id, confirmed, ""),
    ).rejects.toMatchObject({
      code: "VALIDATION",
    })
    await reviewGrade(
      teacher,
      descriptive!.id,
      confirmed,
      "The definition is complete enough.",
    )
    const audit = await getDb().auditLog.findFirst({
      where: { action: "grade.override", targetId: descriptive!.id },
    })
    expect(audit?.organizationId).toBe(schoolA.organizationId)
    expect(audit?.reason).toContain("definition")

    await expect(getResult(student, paper.examId)).rejects.toMatchObject({
      code: "FORBIDDEN",
    })
    await closeExam(controller, paper.examId)
    await publishResults(controller, paper.examId, "Reviewed and ready to release.")
    const result = await getResult(student, paper.examId)
    expect(result.total).toBeGreaterThan(0)
    await expect(getResult(studentB, paper.examId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
    const classmateResult = await getResult(classmate, paper.examId)
    expect(classmateResult.total).toBe(0)
    expect(classmateResult.items.every((item) => item.response === "No answer")).toBe(
      true,
    )
    const classmateAttempt = await getDb().examAttempt.findFirst({
      where: { examId: paper.examId, studentId: classmate.userId },
    })
    expect(classmateAttempt?.status).toBe("NOT_STARTED")

    await getDb().user.update({
      where: { id: student.userId },
      data: { status: "DEACTIVATED" },
    })
    await expect(authenticate(student.email, "test-pass-1")).rejects.toMatchObject({
      code: "FORBIDDEN",
    })
    await suspendSchool(platform, schoolA.organizationId, "Fee dispute under review.")
    await expect(authenticate(adminA.email, "test-pass-1")).rejects.toMatchObject({
      code: "FORBIDDEN",
    })
    const suspension = await getDb().auditLog.findFirst({
      where: { action: "school.suspend", organizationId: schoolA.organizationId },
    })
    expect(suspension).toBeTruthy()
    await expect(getGradeReview(teacherB, started.attemptId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
  })
})
