import { beforeEach, describe, expect, it } from "vitest"
import ExcelJS from "exceljs"
import type { Actor } from "@/server/actor"
import { getDb } from "@/server/db"
import { hashPassword, verifyPassword } from "@/server/passwords"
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
  importStudents,
} from "@/server/services/academic"
import { generatePaper, getExamAuthoring } from "@/server/services/exams"
import { activateSchool, createSchool } from "@/server/services/platform"
import { createProgrammingQuestions } from "@/server/services/questions"
import { buildStudentWorkbook, matchClass, parseStudentSheet, type ClassChoice } from "@/server/student-sheet"

const tenA: ClassChoice = { id: "a", gradeLabel: "10", division: "A", yearName: "2026-27" }
const tenANext: ClassChoice = { id: "b", gradeLabel: "10", division: "A", yearName: "2027-28" }
const nineB: ClassChoice = { id: "c", gradeLabel: "9", division: "B", yearName: "2026-27" }

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform-bulk@test.dev",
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

describe("student sheet", () => {
  it("matches a class from the labels a school admin would type", () => {
    expect(matchClass("Class 10 A", [tenA, nineB])).toEqual({ match: tenA })
    expect(matchClass("10 A", [tenA, nineB])).toEqual({ match: tenA })
    expect(matchClass("10A", [tenA, nineB])).toEqual({ match: tenA })
    expect(matchClass("10-A", [tenA, nineB])).toEqual({ match: tenA })
    expect(matchClass("Class 10 A · 2027-28", [tenA, tenANext])).toEqual({ match: tenANext })
    const ambiguous = matchClass("10 A", [tenA, tenANext])
    const missing = matchClass("Class 12 C", [tenA])
    expect("error" in ambiguous && ambiguous.error).toContain("more than one")
    expect("error" in missing && missing.error).toContain("not in this school")
  })

  it("round-trips the sample workbook and a csv with the same headings", async () => {
    const workbook = await buildStudentWorkbook([tenA, nineB])
    const sample = await parseStudentSheet(workbook)
    expect(sample).toEqual([
      {
        row: 2,
        name: "Priya Nair",
        email: "priya.nair@school.test",
        password: "Class10a#1",
        classLabel: "Class 10 A",
        rollNumber: "21",
      },
    ])
    const opened = new ExcelJS.Workbook()
    await opened.xlsx.load(workbook as unknown as ExcelJS.Buffer)
    expect(opened.getWorksheet("Classes")?.getRow(2).getCell(3).text).toBe("Class 10 A")
    expect(opened.getWorksheet("How to fill")?.getRow(2).getCell(1).text).toBe("Name")

    const csv = [
      "Name,Email,Password,Class,Roll number",
      "Asha Rao,asha.rao@school.test,Class10a#1,10 A,22",
      "Neel Shah,neel.shah@school.test,Class10a#2,Class 9 B,4",
    ].join("\n")
    const rows = await parseStudentSheet(Buffer.from(csv))
    expect(rows.map((row) => row.email)).toEqual(["asha.rao@school.test", "neel.shah@school.test"])
    expect(rows[1]?.classLabel).toBe("Class 9 B")
  })
})

describe("bulk students and programs", () => {
  beforeEach(emptyDatabase)

  it("adds every valid student and adds none when a later row is wrong", async () => {
    const platform = await platformActor()
    const school = await createSchool(platform, {
      name: "Bulk School",
      slug: "bulk-school",
      code: "BULK",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin",
      adminEmail: "admin.bulk@test.dev",
      adminPassword: "test-pass-1",
    })
    await activateSchool(platform, school.organizationId)
    const admin = await actorByEmail("admin.bulk@test.dev")
    const year = await createAcademicYear(admin, {
      name: "2026-27",
      startsOn: "2026-04-01",
      endsOn: "2027-03-31",
    })
    await createClassSection(admin, { academicYearId: year.id, gradeLabel: "10", division: "A" })
    const csv = [
      "Name,Email,Password,Class,Roll number",
      "Asha Rao,asha.bulk@test.dev,Class10a#1,10 A,22",
      "Neel Shah,neel.bulk@test.dev,Class10a#2,Class 10 A,23",
    ].join("\n")
    const added = await importStudents(admin, await parseStudentSheet(Buffer.from(csv)))
    expect(added.count).toBe(2)
    const asha = await getDb().user.findUniqueOrThrow({ where: { email: "asha.bulk@test.dev" } })
    expect(await verifyPassword("Class10a#1", asha.passwordHash)).toBe(true)
    const seat = await getDb().enrollment.findFirstOrThrow({ where: { studentId: asha.id } })
    expect(seat.rollNumber).toBe("22")
    const role = await getDb().roleAssignment.findFirstOrThrow({ where: { userId: asha.id } })
    expect(role.role).toBe("STUDENT")

    const broken = [
      "Name,Email,Password,Class,Roll number",
      "Meera Das,meera.bulk@test.dev,Class10a#3,10 A,24",
      "Ravi Das,ravi.bulk@test.dev,short,10 A,25",
    ].join("\n")
    await expect(importStudents(admin, await parseStudentSheet(Buffer.from(broken)))).rejects.toBeInstanceOf(AppError)
    expect(await getDb().user.findUnique({ where: { email: "meera.bulk@test.dev" } })).toBeNull()

    const clash = [
      "Name,Email,Password,Class,Roll number",
      "Copy Asha,copy.bulk@test.dev,Class10a#4,10 A,22",
    ].join("\n")
    await expect(importStudents(admin, await parseStudentSheet(Buffer.from(clash)))).rejects.toMatchObject({
      code: "VALIDATION",
    })
    expect(await getDb().user.findUnique({ where: { email: "copy.bulk@test.dev" } })).toBeNull()
  })

  it("saves several programs and puts them on a programming paper with the practice set", async () => {
    const platform = await platformActor()
    const school = await createSchool(platform, {
      name: "Program School",
      slug: "program-school",
      code: "PROG",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin",
      adminEmail: "admin.programs@test.dev",
      adminPassword: "test-pass-1",
    })
    await activateSchool(platform, school.organizationId)
    const admin = await actorByEmail("admin.programs@test.dev")
    const year = await createAcademicYear(admin, {
      name: "2026-27",
      startsOn: "2026-04-01",
      endsOn: "2027-03-31",
    })
    const section = await createClassSection(admin, { academicYearId: year.id, gradeLabel: "10", division: "A" })
    const subject = await createSubject(admin, { name: "Programming Language", code: "PROG" })
    const offering = await createClassSubject(admin, section.id, subject.id)
    const loops = await createTopic(admin, {
      subjectId: subject.id,
      chapter: "Loops",
      title: "Counting",
      learningOutcome: "Count items in a list.",
    })
    const practice = await createTopic(admin, {
      subjectId: subject.id,
      chapter: "1",
      title: "Even or odd",
      learningOutcome: "Tell even numbers from odd numbers.",
    })
    const teacher = await createPerson(admin, {
      name: "Teacher",
      email: "teacher.programs@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await assignTeacher(admin, offering.id, teacher.userId)
    const teacherActor = await actorByEmail("teacher.programs@test.dev")

    await expect(
      createProgrammingQuestions(teacherActor, [
        program(subject.id, loops.id, "count_vowels", "Count the vowels"),
        {
          ...program(subject.id, loops.id, "bad name", "Broken"),
          samples: [],
        },
      ]),
    ).rejects.toMatchObject({ code: "VALIDATION" })
    expect(await getDb().question.count({ where: { subjectId: subject.id } })).toBe(0)

    const saved = await createProgrammingQuestions(teacherActor, [
      program(subject.id, loops.id, "count_vowels", "Count the vowels"),
      program(subject.id, loops.id, "double_it", "Double a number"),
    ])
    expect(saved.count).toBe(2)

    await expect(
      generatePaper(teacherActor, {
        classSectionId: section.id,
        subjectId: subject.id,
        topicIds: [loops.id],
        title: "Counting only",
        totalMarks: 20,
        durationMinutes: 40,
        difficulty: "moderate",
        language: "en",
      }),
    ).resolves.toEqual(expect.objectContaining({ examId: expect.any(String) }))

    const counting = await getDb().exam.findFirstOrThrow({
      where: { title: "Counting only" },
      include: { items: { orderBy: { sortOrder: "asc" }, include: { questionVersion: true } } },
    })
    expect(counting.totalMarks).toBe(10)
    expect(counting.items).toHaveLength(2)
    expect(counting.items[0]?.questionVersion.stem).toContain("Count the vowels")
    expect(counting.items[0]?.questionVersion.answerKey.startsWith("Function: count_vowels")).toBe(true)
    expect(counting.items[0]?.questionVersion.stem).toContain("hello")
    expect(counting.items[0]?.questionVersion.stem).not.toContain("rhythm")
    expect(counting.items[0]?.questionVersion.answerKey).toContain("rhythm")
    expect(counting.items[1]?.questionVersion.answerKey.startsWith("Function: double_it")).toBe(true)

    const mixed = await generatePaper(teacherActor, {
      classSectionId: section.id,
      subjectId: subject.id,
      topicIds: [practice.id, loops.id],
      title: "Practice and extra",
      totalMarks: 20,
      durationMinutes: 40,
      difficulty: "moderate",
      language: "en",
    })
    const authoring = await getExamAuthoring(teacherActor, mixed.examId)
    expect(authoring.items).toHaveLength(3)
    expect(authoring.totalMarks).toBe(15)
    expect(authoring.items[0]?.questionVersion.stem).toContain("even or odd")
    expect(authoring.items[1]?.questionVersion.answerKey.startsWith("Function:")).toBe(true)
    expect(authoring.items[2]?.questionVersion.answerKey.startsWith("Function:")).toBe(true)

    const emptyChapter = await createTopic(admin, {
      subjectId: subject.id,
      chapter: "Files",
      title: "Reading a file",
      learningOutcome: "Read a text file.",
    })
    await expect(
      generatePaper(teacherActor, {
        classSectionId: section.id,
        subjectId: subject.id,
        topicIds: [emptyChapter.id],
        title: "Missing programs",
        totalMarks: 20,
        durationMinutes: 30,
        difficulty: "moderate",
        language: "en",
      }),
    ).rejects.toMatchObject({
      code: "VALIDATION",
      message: expect.stringContaining("Files · Reading a file"),
    })
  })
})

function program(subjectId: string, topicId: string, functionName: string, title: string) {
  return {
    subjectId,
    topicId,
    title,
    prompt: `${title} from the value the caller passes in.`,
    functionName,
    marks: 5,
    samples: [{ input: "hello", expected: "2" }],
    hidden: [{ input: "rhythm", expected: "0" }],
    sample: `def ${functionName}(value):\n    return value`,
  }
}
