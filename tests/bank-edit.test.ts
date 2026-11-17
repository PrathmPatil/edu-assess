import { beforeEach, describe, expect, it } from "vitest"
import type { Actor } from "@/server/actor"
import { getDb } from "@/server/db"
import { hashPassword } from "@/server/passwords"
import { emptyDatabase } from "../prisma/wipe"
import { AppError } from "@/server/errors"
import {
  assignTeacher,
  createAcademicYear,
  createClassSection,
  createClassSubject,
  createPerson,
  createSubject,
  createTopic,
} from "@/server/services/academic"
import { activateSchool, createSchool } from "@/server/services/platform"
import {
  createBankQuestion,
  createProgrammingQuestions,
  deleteBankQuestion,
  getBankQuestion,
  listBank,
  readStoredProgram,
  updateBankQuestion,
} from "@/server/services/questions"

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform-bank@test.dev",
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
    role: assignment!.role,
    organizationId: assignment!.organizationId,
    organizationStatus: assignment!.organization?.status ?? null,
  }
}

describe("question bank edit and remove", () => {
  beforeEach(emptyDatabase)

  it("keeps a paper copy when the bank question changes, and removes a question that is not on a paper", async () => {
    const platform = await platformActor()
    const school = await createSchool(platform, {
      name: "Bank School",
      slug: "bank-school",
      code: "BANK",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin",
      adminEmail: "admin.bank@test.dev",
      adminPassword: "test-pass-1",
    })
    await activateSchool(platform, school.organizationId)
    const admin = await actorByEmail("admin.bank@test.dev")
    const year = await createAcademicYear(admin, {
      name: "2026-27",
      startsOn: "2026-04-01",
      endsOn: "2027-03-31",
    })
    const section = await createClassSection(admin, { academicYearId: year.id, gradeLabel: "10", division: "A" })
    const subject = await createSubject(admin, { name: "Physics", code: "PHY" })
    const offering = await createClassSubject(admin, section.id, subject.id)
    const topic = await createTopic(admin, {
      subjectId: subject.id,
      chapter: "Motion",
      title: "Velocity",
      learningOutcome: "Calculate speed from distance and time.",
    })
    const teacher = await createPerson(admin, {
      name: "Teacher",
      email: "teacher.bank@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await assignTeacher(admin, offering.id, teacher.userId)
    const actor = await actorByEmail("teacher.bank@test.dev")
    const created = await createBankQuestion(actor, {
      subjectId: subject.id,
      topicId: topic.id,
      type: "SHORT",
      difficulty: "easy",
      stem: "What is the unit of speed in this chapter?",
      marks: 3,
      answerKey: "Metre per second.",
      explanation: "",
      options: [],
    })
    const saved = await getBankQuestion(actor, created.questionId)
    const exam = await getDb().exam.create({
      data: {
        organizationId: school.organizationId,
        academicYearId: year.id,
        classSectionId: section.id,
        subjectId: subject.id,
        title: "Motion check",
        durationMinutes: 20,
        totalMarks: 3,
        createdById: admin.userId,
      },
    })
    const examSection = await getDb().examSection.create({
      data: { examId: exam.id, title: "Short", sortOrder: 0 },
    })
    await getDb().examQuestion.create({
      data: {
        examId: exam.id,
        sectionId: examSection.id,
        questionVersionId: saved.version.id,
        sortOrder: 0,
        marks: 3,
      },
    })

    await updateBankQuestion(actor, created.questionId, {
      subjectId: subject.id,
      topicId: topic.id,
      type: "SHORT",
      difficulty: "easy",
      stem: "Name the unit used for speed.",
      marks: 3,
      answerKey: "Metre per second.",
      explanation: "SI unit.",
      options: [],
    })
    const paperCopy = await getDb().questionVersion.findUniqueOrThrow({ where: { id: saved.version.id } })
    expect(paperCopy.stem).toBe("What is the unit of speed in this chapter?")
    const edited = await getBankQuestion(actor, created.questionId)
    expect(edited.version.stem).toBe("Name the unit used for speed.")
    expect(edited.version.version).toBe(2)
    expect((await listBank(actor)).find((item) => item.questionId === created.questionId)?.onPaper).toBe(true)
    await expect(deleteBankQuestion(actor, created.questionId)).rejects.toBeInstanceOf(AppError)
    expect(await getDb().question.findUnique({ where: { id: created.questionId } })).not.toBeNull()

    const spare = await createBankQuestion(actor, {
      subjectId: subject.id,
      topicId: topic.id,
      type: "SHORT",
      difficulty: "easy",
      stem: "A spare question that no paper uses yet.",
      marks: 2,
      answerKey: "It can be removed.",
      explanation: "",
      options: [],
    })
    await deleteBankQuestion(actor, spare.questionId)
    expect(await getDb().question.findUnique({ where: { id: spare.questionId } })).toBeNull()
  })

  it("reads a saved program back into the edit fields", async () => {
    const platform = await platformActor()
    const school = await createSchool(platform, {
      name: "Program Bank",
      slug: "program-bank",
      code: "PBNK",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin",
      adminEmail: "admin.programbank@test.dev",
      adminPassword: "test-pass-1",
    })
    await activateSchool(platform, school.organizationId)
    const admin = await actorByEmail("admin.programbank@test.dev")
    const year = await createAcademicYear(admin, {
      name: "2026-27",
      startsOn: "2026-04-01",
      endsOn: "2027-03-31",
    })
    const section = await createClassSection(admin, { academicYearId: year.id, gradeLabel: "10", division: "A" })
    const subject = await createSubject(admin, { name: "Programming Language", code: "PROG" })
    const offering = await createClassSubject(admin, section.id, subject.id)
    const topic = await createTopic(admin, {
      subjectId: subject.id,
      chapter: "Strings",
      title: "Counting",
      learningOutcome: "Count the letters in a word.",
    })
    const teacher = await createPerson(admin, {
      name: "Teacher",
      email: "teacher.programbank@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await assignTeacher(admin, offering.id, teacher.userId)
    const actor = await actorByEmail("teacher.programbank@test.dev")
    const saved = await createProgrammingQuestions(actor, [
      {
        subjectId: subject.id,
        topicId: topic.id,
        title: "Count the vowels",
        prompt: "Given a word, return how many vowels it contains.",
        functionName: "count_vowels",
        marks: 5,
        samples: [{ input: "hello", expected: "2" }],
        hidden: [{ input: "rhythm", expected: "0" }],
        sample: "def count_vowels(s):\n    return 0",
      },
    ])
    const loaded = await getBankQuestion(actor, saved.questionIds[0]!)
    expect(loaded.program).toMatchObject({
      title: "Count the vowels",
      prompt: "Given a word, return how many vowels it contains.",
      functionName: "count_vowels",
      samples: [{ input: "hello", expected: "2" }],
      hidden: [{ input: "rhythm", expected: "0" }],
    })
    expect(loaded.program?.sample).toContain("count_vowels")
    const plain = await createProgrammingQuestions(actor, [
      {
        subjectId: subject.id,
        topicId: topic.id,
        title: "Double it",
        prompt: "Return twice the integer you are given.",
        functionName: "double_number",
        marks: 5,
        samples: [{ input: "4", expected: "8" }],
        hidden: [],
        sample: "def double_number(n):\n    return n * 2",
      },
    ])
    const plainLoaded = await getBankQuestion(actor, plain.questionIds[0]!)
    expect(plainLoaded.program).toMatchObject({
      title: "Double it",
      functionName: "double_number",
      hidden: [],
      samples: [{ input: "4", expected: "8" }],
    })
    expect(readStoredProgram("not a program", "just text")).toBeNull()
  })
})
