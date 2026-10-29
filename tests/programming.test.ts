import { beforeEach, describe, expect, it } from "vitest"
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
import { getExamAuthoring, listExams } from "@/server/services/exams"
import { activateSchool, createSchool } from "@/server/services/platform"
import { programmingDesk, setProgrammingPaper } from "@/server/services/programming"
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
        expect(stem).toContain(row.input)
        expect(stem).toContain(row.expected)
      }
    }
    const factorial = PROGRAMMING_QUESTIONS.find((question) => question.title === "Factorial")
    const palindrome = PROGRAMMING_QUESTIONS.find((question) => question.title === "Palindrome")
    expect(programmingStem(factorial!)).toContain("Error")
    expect(programmingStem(palindrome!)).toContain("Ignore letter case and spaces")
    expect(programmingAnswerKey(factorial!)).toContain("ValueError")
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
      expect(authoring.items[5]?.questionVersion.stem).toContain("-1")
      expect(authoring.items[5]?.questionVersion.stem).toContain("Error")
      expect(authoring.items[8]?.questionVersion.answerKey).toContain("None")
      expect(authoring.items[9]?.questionVersion.stem).toContain("rhythm")
      expect(authoring.instructions).toContain("not run")
      versions.push(authoring.items.map((item) => item.questionVersionId))
    }
    expect(versions[0]).toEqual(versions[1])

    const questionCount = await getDb().question.count({
      where: { organizationId: created.organizationId, subject: { code: "PROG" } },
    })
    expect(questionCount).toBe(10)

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
