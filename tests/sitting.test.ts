import { readFile, rm } from "node:fs/promises"
import { beforeEach, describe, expect, it } from "vitest"
import type { Actor } from "@/server/actor"
import { getDb } from "@/server/db"
import { hashPassword } from "@/server/passwords"
import { emptyDatabase } from "../prisma/wipe"
import { screenShareAvailable, screenShareMode, signalNotes } from "@/lib/sitting"
import { getPlayer, startAttempt, submitAttempt } from "@/server/services/attempts"
import {
  assignTeacher,
  createAcademicYear,
  createClassSection,
  createClassSubject,
  createPerson,
  createSubject,
  createTopic,
} from "@/server/services/academic"
import { toKolkataInput } from "@/lib/time"
import { approveExam, closeExam, generatePaper, openExam, rescheduleExam, scheduleExam, submitForReview } from "@/server/services/exams"
import { listLiveSittings } from "@/server/services/invigilation"
import { activateSchool, createSchool } from "@/server/services/platform"
import { createBankQuestion } from "@/server/services/questions"
import { appendExamRecording, openExamRecording } from "@/server/services/recording"
import { openExamPreview, saveExamPreview } from "@/server/services/preview"
import { recordSittingSignal } from "@/server/services/sitting"

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform-sitting@test.dev",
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

describe("sitting access", () => {
  beforeEach(emptyDatabase)

  it("describes the checks the invigilator can see", () => {
    expect(
      signalNotes(
        {
          restrictCopyPaste: true,
          requireCamera: true,
          requireMicrophone: false,
          restrictTabChange: true,
          requireScreenShare: false,
        },
        ["TAB_LEFT", "TAB_LEFT", "CAMERA_ON", "COPY_BLOCKED", "CAMERA_OFF"],
      ),
    ).toEqual(["Left the tab 2 times", "Copy blocked once", "Camera off"])
  })

  it("lets a phone without screen share keep the paper open and tells the examiner", () => {
    const rules = {
      restrictCopyPaste: false,
      requireCamera: false,
      requireMicrophone: false,
      restrictTabChange: false,
      requireScreenShare: true,
    }
    expect(signalNotes(rules, ["SCREEN_PAGE"])).toEqual(["Exam page preview"])
    expect(screenShareMode({ userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/120.0.0.0", mediaDevices: { getDisplayMedia() {} } })).toBe("phone")
    expect(screenShareAvailable({ userAgent: "Mozilla/5.0", mediaDevices: {} })).toBe(false)
    expect(
      screenShareAvailable({
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15",
        platform: "iPhone",
        maxTouchPoints: 5,
        mediaDevices: { getDisplayMedia() {} },
      }),
    ).toBe(false)
    expect(
      screenShareAvailable({
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
        platform: "MacIntel",
        maxTouchPoints: 5,
        mediaDevices: { getDisplayMedia() {} },
      }),
    ).toBe(false)
    expect(
      screenShareAvailable({
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0",
        platform: "Win32",
        maxTouchPoints: 0,
        mediaDevices: { getDisplayMedia() {} },
      }),
    ).toBe(true)
  })

  it("stores the examiner's checks and records only the ones that are on", async () => {
    const platform = await platformActor()
    const school = await createSchool(platform, {
      name: "Sitting School",
      slug: "sitting-school",
      code: "SIT",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin",
      adminEmail: "admin.sitting@test.dev",
      adminPassword: "test-pass-1",
    })
    await activateSchool(platform, school.organizationId)
    const admin = await actorByEmail("admin.sitting@test.dev")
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
      email: "teacher.sitting@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await createPerson(admin, {
      name: "Controller",
      email: "controller.sitting@test.dev",
      role: "EXAM_CONTROLLER",
      password: "test-pass-1",
    })
    await createPerson(admin, {
      name: "Invigilator",
      email: "invigilator.sitting@test.dev",
      role: "INVIGILATOR",
      password: "test-pass-1",
    })
    await createPerson(admin, {
      name: "Student",
      email: "student.sitting@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: classSection.id,
      rollNumber: "1",
    })
    await createPerson(admin, {
      name: "Classmate",
      email: "classmate.sitting@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: classSection.id,
      rollNumber: "2",
    })
    const teacherUser = await getDb().user.findUniqueOrThrow({ where: { email: "teacher.sitting@test.dev" } })
    await assignTeacher(admin, offering.id, teacherUser.id)
    const teacher = await actorByEmail("teacher.sitting@test.dev")
    const controller = await actorByEmail("controller.sitting@test.dev")
    const invigilator = await actorByEmail("invigilator.sitting@test.dev")
    const student = await actorByEmail("student.sitting@test.dev")
    const classmate = await actorByEmail("classmate.sitting@test.dev")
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
        { name: "Definition", maximumMarks: 3, detail: "Change in velocity divided by time." },
        { name: "Example", maximumMarks: 2, detail: "A numerical example such as 2 m/s²." },
      ],
    })
    const paper = await generatePaper(teacher, {
      classSectionId: classSection.id,
      subjectId: subject.id,
      topicIds: [topic.id],
      title: "Sitting check",
      totalMarks: 6,
      durationMinutes: 15,
      difficulty: "moderate",
      language: "en",
    })
    await submitForReview(teacher, paper.examId)
    await approveExam(controller, paper.examId)
    const scheduled = await scheduleExam(controller, paper.examId, "2027-06-01T09:00", "2027-06-01T10:00", {
      restrictCopyPaste: true,
      requireCamera: true,
      requireMicrophone: true,
      restrictTabChange: true,
      requireScreenShare: true,
    })
    expect(scheduled.opened).toBe(false)
    const scheduledExam = await getDb().exam.findUniqueOrThrow({ where: { id: paper.examId } })
    expect(scheduledExam.status).toBe("APPROVED")
    expect(scheduledExam.requireCamera).toBe(true)

    await openExam(controller, paper.examId, {
      restrictCopyPaste: true,
      requireCamera: false,
      requireMicrophone: false,
      restrictTabChange: true,
      requireScreenShare: true,
    })
    const player = await getPlayer(student, paper.examId)
    expect(player.sitting).toEqual({
      restrictCopyPaste: true,
      requireCamera: false,
      requireMicrophone: false,
      restrictTabChange: true,
      requireScreenShare: true,
    })
    await expect(recordSittingSignal(student, paper.examId, "TAB_LEFT")).rejects.toMatchObject({
      code: "VALIDATION",
    })

    await startAttempt(student, paper.examId)
    await expect(recordSittingSignal(student, paper.examId, "CAMERA_ON")).rejects.toMatchObject({
      code: "VALIDATION",
    })
    expect(await recordSittingSignal(student, paper.examId, "TAB_LEFT")).toEqual({ recorded: true })
    expect(await recordSittingSignal(student, paper.examId, "COPY_BLOCKED")).toEqual({ recorded: true })
    expect(await recordSittingSignal(student, paper.examId, "SCREEN_ON")).toEqual({ recorded: true })
    const frame = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
    await expect(saveExamPreview(classmate, paper.examId, "screen", frame)).rejects.toMatchObject({
      code: "VALIDATION",
    })
    expect(await saveExamPreview(student, paper.examId, "screen", frame)).toEqual({ stored: true })
    await expect(saveExamPreview(student, paper.examId, "camera", frame)).rejects.toMatchObject({
      code: "VALIDATION",
    })
    await expect(recordSittingSignal(classmate, paper.examId, "TAB_LEFT")).rejects.toMatchObject({
      code: "VALIDATION",
    })

    const sittings = await listLiveSittings(invigilator)
    const row = sittings.find((exam) => exam.id === paper.examId)
    const seated = row?.students.find((person) => person.name === "Student")
    expect(seated?.notes).toEqual(["Left the tab once", "Copy blocked once", "Screen shared"])
    expect(row?.rules.requireCamera).toBe(false)

    const started = await getDb().examAttempt.findFirstOrThrow({
      where: { examId: paper.examId, studentId: student.userId },
    })
    await getDb().exam.update({
      where: { id: paper.examId },
      data: { requireCamera: true, requireMicrophone: true },
    })
    await expect(appendExamRecording(classmate, paper.examId, Buffer.from("nope"))).rejects.toMatchObject({
      code: "VALIDATION",
    })
    const stored = await appendExamRecording(student, paper.examId, Buffer.from("webm-chunk"))
    expect(stored).toEqual({ stored: true, bytes: Buffer.from("webm-chunk").length })
    const withRecording = await listLiveSittings(invigilator)
    const recorded = withRecording
      .find((exam) => exam.id === paper.examId)
      ?.students.find((person) => person.name === "Student")
    expect(recorded?.recordingBytes).toBe(Buffer.from("webm-chunk").length)
    const opened = await openExamRecording(controller, started.id)
    expect(await readFile(opened.file)).toEqual(Buffer.from("webm-chunk"))
    await expect(openExamRecording(student, started.id)).rejects.toMatchObject({ code: "FORBIDDEN" })
    const preview = await openExamPreview(controller, started.id, "screen")
    expect(await readFile(preview.file)).toEqual(frame)
    await expect(openExamPreview(student, started.id, "screen")).rejects.toMatchObject({ code: "FORBIDDEN" })
    await rm(opened.file, { force: true })
    await rm(preview.file, { force: true })

    await submitAttempt(student, started.id)
    await expect(appendExamRecording(student, paper.examId, Buffer.from("late"))).rejects.toMatchObject({
      code: "VALIDATION",
    })
    await expect(recordSittingSignal(student, paper.examId, "TAB_LEFT")).rejects.toMatchObject({
      code: "VALIDATION",
    })

    await closeExam(controller, paper.examId)
    await expect(
      rescheduleExam(controller, paper.examId, "2020-01-01T09:00", "2020-01-01T10:00"),
    ).rejects.toMatchObject({ code: "VALIDATION" })
    await expect(
      rescheduleExam(teacher, paper.examId, "2027-07-01T09:00", "2027-07-01T10:00"),
    ).rejects.toMatchObject({ code: "FORBIDDEN" })
    const moved = await rescheduleExam(controller, paper.examId, "2027-07-01T09:00", "2027-07-01T10:00")
    expect(moved.opened).toBe(false)
    const scheduledAgain = await getDb().exam.findUniqueOrThrow({ where: { id: paper.examId } })
    expect(scheduledAgain.status).toBe("APPROVED")
    expect(scheduledAgain.closedAt).toBeNull()
    expect(scheduledAgain.scheduledOpenAt?.toISOString()).toBe("2027-07-01T03:30:00.000Z")
    expect((await getPlayer(student, paper.examId)).phase).toBe("submitted")
    await expect(startAttempt(student, paper.examId)).rejects.toMatchObject({ code: "NOT_FOUND" })
    expect((await getPlayer(classmate, paper.examId)).phase).toBe("closed")

    await getDb().exam.update({ where: { id: paper.examId }, data: { status: "PUBLISHED" } })
    await expect(
      rescheduleExam(controller, paper.examId, "2027-08-01T09:00", "2027-08-01T10:00"),
    ).rejects.toMatchObject({ code: "VALIDATION" })
    await getDb().exam.update({ where: { id: paper.examId }, data: { status: "CLOSED" } })

    const opens = new Date(Date.now() - 60_000)
    const closes = new Date(Date.now() + 2 * 60 * 60 * 1000)
    const liveAgain = await rescheduleExam(
      controller,
      paper.examId,
      toKolkataInput(opens),
      toKolkataInput(closes),
    )
    expect(liveAgain.opened).toBe(true)
    expect((await getDb().exam.findUniqueOrThrow({ where: { id: paper.examId } })).status).toBe("LIVE")
    expect((await startAttempt(classmate, paper.examId)).started).toBe(true)
    await expect(startAttempt(student, paper.examId)).rejects.toMatchObject({
      message: "This paper has been submitted.",
    })
  })
})
