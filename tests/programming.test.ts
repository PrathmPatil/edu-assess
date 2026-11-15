import { beforeEach, describe, expect, it } from "vitest"
import { compareChapterLabels } from "@/lib/chapters"
import type { Actor } from "@/server/actor"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import {
  PROGRAMMING_QUESTIONS,
  programmingAnswerKey,
  programmingStem,
} from "@/server/programming-catalog"
import { hashPassword } from "@/server/passwords"
import { createAcademicYear, createPerson } from "@/server/services/academic"
import { generatePaper, getExamAuthoring, listExams } from "@/server/services/exams"
import { activateSchool, createSchool } from "@/server/services/platform"
import { programmingDesk, repairSchoolProgramming, setProgrammingPaper } from "@/server/services/programming"
import { emptyDatabase } from "../prisma/wipe"

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform-programming@test.dev",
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

describe("programming catalog", () => {
  it("keeps every question, case, and sample inside the bank limits", () => {
    expect(PROGRAMMING_QUESTIONS).toHaveLength(10)
    for (const question of PROGRAMMING_QUESTIONS) {
      const stem = programmingStem(question)
      const answerKey = programmingAnswerKey(question)
      expect(stem.length).toBeGreaterThanOrEqual(8)
      expect(stem.length).toBeLessThanOrEqual(4000)
      expect(answerKey.length).toBeGreaterThanOrEqual(3)
      expect(answerKey.length).toBeLessThanOrEqual(4000)
      expect(answerKey).toContain(question.sample)
      for (const row of question.cases) {
        const line = `- Input ${row.input} → ${row.expected}`
        const sample = question.examples.some((example) => example.input === row.input)
        if (sample) {
          expect(stem).toContain(line)
        } else {
          expect(stem).not.toContain(line)
          expect(answerKey).toContain(line)
        }
      }
    }
    const factorial = PROGRAMMING_QUESTIONS.find((question) => question.title === "Factorial")
    const palindrome = PROGRAMMING_QUESTIONS.find((question) => question.title === "Palindrome")
    expect(programmingStem(factorial!)).toContain("error")
    expect(programmingStem(factorial!)).not.toContain("Input -1")
    expect(programmingAnswerKey(factorial!)).toContain("Input -1 → Error")
    expect(programmingStem(palindrome!)).toContain("Ignore letter case and spaces")
    expect(programmingAnswerKey(factorial!)).toContain("ValueError")
  })

  it("lists chapter 10 after chapter 9", () => {
    expect(["10", "2", "1", "9"].sort(compareChapterLabels)).toEqual(["1", "2", "9", "10"])
  })
})

describe("programming paper", () => {
  beforeEach(emptyDatabase)

  it("sets the same ten questions for class 9 and class 10, once", async () => {
    const platform = await platformActor()
    const created = await createSchool(platform, {
      name: "Harbour School",
      slug: "harbour-prog",
      code: "HPRG",
      city: "Pune",
      board: "CBSE",
      adminName: "Harbour Admin",
      adminEmail: "harbour-prog@test.dev",
      adminPassword: "Harbour#2026",
    })
    await activateSchool(platform, created.organizationId)
    const admin = await actorByEmail("harbour-prog@test.dev")
    await createAcademicYear(admin, {
      name: "2026–27",
      startsOn: "2026-04-01",
      endsOn: "2027-03-31",
    })
    const teacher = await createPerson(admin, {
      name: "Programming Teacher",
      email: "prog-teacher@test.dev",
      role: "TEACHER",
      password: "Teacher#2026",
    })
    const other = await createPerson(admin, {
      name: "Other Teacher",
      email: "other-teacher@test.dev",
      role: "TEACHER",
      password: "Teacher#2026",
    })
    await createPerson(admin, {
      name: "Harbour Principal",
      email: "harbour-principal@test.dev",
      role: "PRINCIPAL",
      password: "Principal#2026",
    })

    const first = await setProgrammingPaper(admin, { teacherId: teacher.userId })
    const second = await setProgrammingPaper(admin, { teacherId: teacher.userId })
    expect(first.papers.map((paper) => paper.created)).toEqual([true, true])
    expect(second.papers.map((paper) => paper.examId)).toEqual(first.papers.map((paper) => paper.examId))
    expect(second.papers.every((paper) => !paper.created)).toBe(true)
    expect(second.notice).toContain("already set")
    expect(second.notice).toContain("Programming Teacher")

    const teacherActor = await actorByEmail("prog-teacher@test.dev")
    const otherActor = await actorByEmail("other-teacher@test.dev")
    const principalActor = await actorByEmail("harbour-principal@test.dev")
    await expect(setProgrammingPaper(teacherActor, {})).rejects.toBeInstanceOf(AppError)
    await expect(setProgrammingPaper(principalActor, {})).rejects.toMatchObject({ code: "FORBIDDEN" })

    const exams = await listExams(teacherActor)
    expect(exams.map((exam) => exam.title).sort()).toEqual([
      "Programming Language — Class 10",
      "Programming Language — Class 9",
    ])
    expect(await listExams(otherActor)).toEqual([])
    expect(other.userId).not.toBe(teacher.userId)

    const versions: string[][] = []
    for (const paper of first.papers) {
      const authoring = await getExamAuthoring(teacherActor, paper.examId)
      expect(authoring.validation.errors).toEqual([])
      expect(authoring.totalMarks).toBe(50)
      expect(authoring.items).toHaveLength(10)
      expect(authoring.items[0]?.questionVersion.stem).toContain("even or odd")
      expect(authoring.items[5]?.questionVersion.answerKey).toContain("-1")
      expect(authoring.items[5]?.questionVersion.answerKey).toContain("Error")
      expect(authoring.items[5]?.questionVersion.stem).toContain("error")
      expect(authoring.items[8]?.questionVersion.answerKey).toContain("None")
      expect(authoring.items[9]?.questionVersion.answerKey).toContain("rhythm")
      expect(authoring.items[9]?.questionVersion.stem).not.toContain("rhythm")
      expect(authoring.instructions).toContain("not run")
      versions.push(authoring.items.map((item) => item.questionVersionId))
    }
    expect(versions[0]).toHaveLength(10)
    expect(versions[0]).not.toEqual(versions[1])

    const questionCount = await getDb().question.count({
      where: { organizationId: created.organizationId, subject: { code: "PROG" } },
    })
    expect(questionCount).toBe(10)

    const classNine = await getDb().classSection.findFirstOrThrow({
      where: { organizationId: created.organizationId, gradeLabel: "9", division: "A" },
    })
    const selected = await getDb().syllabusTopic.findMany({
      where: { organizationId: created.organizationId, subject: { code: "PROG" }, chapter: { in: ["1", "3"] } },
      orderBy: { chapter: "asc" },
    })
    const drafted = await generatePaper(teacherActor, {
      classSectionId: classNine.id,
      subjectId: selected[0]!.subjectId,
      topicIds: selected.map((topic) => topic.id),
      title: "Even and leap year",
      totalMarks: 20,
      durationMinutes: 30,
      difficulty: "moderate",
      language: "en",
    })
    const programs = await getExamAuthoring(teacherActor, drafted.examId)
    expect(programs.totalMarks).toBe(10)
    expect(programs.sections.map((section) => section.title)).toEqual(["Programs"])
    expect(programs.items).toHaveLength(2)
    expect(programs.items.every((item) => item.questionVersion.type === "DESCRIPTIVE")).toBe(true)
    expect(programs.items.every((item) => item.questionVersion.options.length === 0)).toBe(true)
    expect(programs.items[0]?.questionVersion.stem).toContain("even or odd")
    expect(programs.items[1]?.questionVersion.stem).toContain("leap year")

    const bad = await getDb().exam.create({
      data: {
        organizationId: created.organizationId,
        academicYearId: classNine.academicYearId,
        classSectionId: classNine.id,
        subjectId: selected[0]!.subjectId,
        title: "Objective programming draft",
        status: "DRAFT",
        durationMinutes: 20,
        totalMarks: 1,
        language: "en",
        difficulty: "moderate",
        instructions: "Choose one.",
        createdById: admin.userId,
      },
    })
    const mcqQuestion = await getDb().question.create({
      data: {
        organizationId: created.organizationId,
        subjectId: selected[0]!.subjectId,
        createdById: admin.userId,
      },
    })
    const mcqVersion = await getDb().questionVersion.create({
      data: {
        organizationId: created.organizationId,
        questionId: mcqQuestion.id,
        version: 1,
        type: "MCQ",
        difficulty: "easy",
        stem: "Draft 1. Which statement best matches the learning outcome for Even or odd?",
        marks: 1,
        answerKey: "Even",
        source: "generated",
        options: {
          create: [
            { label: "A", text: "Even", isCorrect: true, sortOrder: 0 },
            { label: "B", text: "Odd", isCorrect: false, sortOrder: 1 },
            { label: "C", text: "Both", isCorrect: false, sortOrder: 2 },
            { label: "D", text: "Neither", isCorrect: false, sortOrder: 3 },
          ],
        },
      },
    })
    const objective = await getDb().examSection.create({
      data: { examId: bad.id, title: "Section A · Objective", instructions: "Choose.", sortOrder: 0 },
    })
    await getDb().examQuestion.create({
      data: { examId: bad.id, sectionId: objective.id, questionVersionId: mcqVersion.id, sortOrder: 0, marks: 1 },
    })
    await getDb().examTopic.create({
      data: { examId: bad.id, topicId: selected[0]!.id },
    })
    const repaired = await repairSchoolProgramming(admin)
    expect(repaired.repaired).toContain(bad.id)
    const fixed = await getExamAuthoring(teacherActor, bad.id)
    expect(fixed.totalMarks).toBe(5)
    expect(fixed.sections[0]?.title).toBe("Programs")
    expect(fixed.items).toHaveLength(1)
    expect(fixed.items[0]?.questionVersion.type).toBe("DESCRIPTIVE")
    expect(fixed.items[0]?.questionVersion.stem).toContain("even or odd")
    expect(
      await getDb().question.count({
        where: { organizationId: created.organizationId, subject: { code: "PROG" }, versions: { some: { type: "MCQ" } } },
      }),
    ).toBe(0)

    const otherSchool = await createSchool(platform, {
      name: "North School",
      slug: "north-prog",
      code: "NPRG",
      city: "Kochi",
      board: "ICSE",
      adminName: "North Admin",
      adminEmail: "north-prog@test.dev",
      adminPassword: "North#2026",
    })
    await activateSchool(platform, otherSchool.organizationId)
    const northAdmin = await actorByEmail("north-prog@test.dev")
    const northTeacher = await createPerson(northAdmin, {
      name: "North Teacher",
      email: "north-teacher@test.dev",
      role: "TEACHER",
      password: "Teacher#2026",
    })
    const northDesk = await programmingDesk(northAdmin)
    expect(northDesk.papers.every((paper) => paper.examId === null)).toBe(true)
    await expect(getExamAuthoring(await actorByEmail("north-teacher@test.dev"), first.papers[0]!.examId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
    expect(northTeacher.userId).toBeTruthy()
  })
})
