import { readFileSync } from "node:fs"
import vm from "node:vm"
import { beforeEach, describe, expect, it } from "vitest"
import type { Actor } from "@/server/actor"
import { getDb } from "@/server/db"
import { judgeCase, PROGRAMMING_PROBLEMS, readReturned } from "@/lib/programming-problems"
import { hashPassword } from "@/server/passwords"
import { PROGRAMMING_QUESTIONS } from "@/server/programming-catalog"
import { createAcademicYear, createPerson } from "@/server/services/academic"
import { activateSchool, createSchool } from "@/server/services/platform"
import { setProgrammingPaper } from "@/server/services/programming"
import {
  loadProgrammingWorkspace,
  saveProgrammingDraft,
  submitProgrammingPaper,
} from "@/server/services/programming-workspace"
import { emptyDatabase } from "../prisma/wipe"

describe("programming judge", () => {
  it("accepts the reference results, including leap years, errors, and None", () => {
    expect(judgeCase("text", '"olleh"', readReturned("__VALUE__'olleh'"))).toMatchObject({ pass: true, actual: "olleh" })
    expect(judgeCase("text", '""', readReturned("__VALUE__''"))).toMatchObject({ pass: true, actual: "" })
    expect(judgeCase("leap", "Leap year", readReturned("__VALUE__True"))).toMatchObject({ pass: true, actual: "Leap year" })
    expect(judgeCase("leap", "Not a leap year", readReturned("__VALUE__False")).pass).toBe(true)
    expect(judgeCase("factorial", "Error", readReturned("__ERROR__Number must be non-negative"))).toMatchObject({
      pass: true,
      actual: "Error",
    })
    expect(judgeCase("factorial", "120", readReturned("__VALUE__120")).pass).toBe(true)
    expect(judgeCase("optional", "None", readReturned("__VALUE__None")).pass).toBe(true)
    expect(judgeCase("optional", "20", readReturned("__VALUE__None")).pass).toBe(false)
    expect(judgeCase("bool", "True", readReturned("__VALUE__True")).pass).toBe(true)
  })

  it("runs the Python samples against every listed case", async () => {
    const context = {
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
    }
    vm.createContext(context)
    vm.runInContext(readFileSync("public/vendor/skulpt.min.js", "utf8"), context)
    vm.runInContext(readFileSync("public/vendor/skulpt-stdlib.js", "utf8"), context)
    const Sk = (context as { Sk?: { configure: (options: unknown) => void; builtinFiles: { files: Record<string, string> }; python3: unknown; misceval: { asyncToPromise: (work: () => unknown) => Promise<unknown> }; importMainWithBody: (...args: unknown[]) => unknown } }).Sk
    if (!Sk) throw new Error("Skulpt did not load")
    for (const [index, question] of PROGRAMMING_QUESTIONS.entries()) {
      const problem = PROGRAMMING_PROBLEMS[index]
      expect(problem?.title).toBe(question.title)
      for (const row of question.cases) {
        let output = ""
        Sk.configure({
          output: (text: string) => {
            output += text
          },
          read: (filename: string) => {
            if (Sk.builtinFiles.files[filename] === undefined) throw new Error(filename)
            return Sk.builtinFiles.files[filename]
          },
          execLimit: 10000,
          __future__: Sk.python3,
        })
        const expression = problem!.invoke === "raw" ? `${problem!.functionName}${row.input}` : `${problem!.functionName}(${row.input})`
        const program = `${question.sample}\ntry:\n    __value = ${expression}\n    print("__VALUE__" + repr(__value))\nexcept Exception as __err:\n    print("__ERROR__" + str(__err))\n`
        output = ""
        await Sk.misceval.asyncToPromise(() => Sk.importMainWithBody("<stdin>", false, program, true))
        const judged = judgeCase(problem!.kind, row.expected, readReturned(output))
        expect(judged.pass, `${question.title} ${row.input} -> ${judged.actual}`).toBe(true)
      }
    }
  })
})

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform-coding@test.dev",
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

describe("coding workspace", () => {
  beforeEach(emptyDatabase)

  it("gives the enrolled student the cases without the sample solution", async () => {
    const platform = await platformActor()
    const created = await createSchool(platform, {
      name: "Coding School",
      slug: "coding-school",
      code: "CODE",
      city: "Pune",
      board: "CBSE",
      adminName: "Coding Admin",
      adminEmail: "coding-admin@test.dev",
      adminPassword: "Coding#2026",
    })
    await activateSchool(platform, created.organizationId)
    const admin = await actorByEmail("coding-admin@test.dev")
    await createAcademicYear(admin, {
      name: "2026–27",
      startsOn: "2026-04-01",
      endsOn: "2027-03-31",
    })
    const teacher = await createPerson(admin, {
      name: "Coding Teacher",
      email: "coding-teacher@test.dev",
      role: "TEACHER",
      password: "Teacher#2026",
    })
    const papers = await setProgrammingPaper(admin, { teacherId: teacher.userId })
    const class10 = await getDb().classSection.findFirstOrThrow({
      where: { organizationId: created.organizationId, gradeLabel: "10", division: "A" },
    })
    await createPerson(admin, {
      name: "Coding Student",
      email: "coding-student@test.dev",
      role: "STUDENT",
      password: "Student#2026",
      classSectionId: class10.id,
      rollNumber: "3",
    })
    const student = await actorByEmail("coding-student@test.dev")
    const examId = papers.papers.find((paper) => paper.gradeLabel === "10")!.examId
    await expect(loadProgrammingWorkspace(student, examId)).rejects.toMatchObject({ code: "NOT_FOUND" })
    await getDb().exam.update({ where: { id: examId }, data: { status: "LIVE", openedAt: new Date() } })
    const workspace = await loadProgrammingWorkspace(student, examId)
    expect(workspace.mode).toBe("practice")
    expect(workspace.questions).toHaveLength(10)
    expect(workspace.questions[0]?.cases.some((row) => row.input === "4" && !row.hidden)).toBe(true)
    expect(workspace.questions[0]?.cases.every((row) => !row.hidden)).toBe(true)
    expect(workspace.questions[0]?.hiddenCaseCount).toBeGreaterThan(0)
    expect(workspace.questions[0]?.cases.some((row) => row.input === "-7")).toBe(false)
    expect(workspace.questions[5]?.title).toBe("Factorial")
    const packed = JSON.stringify(workspace.questions)
    expect(packed).not.toContain("n % 2")
    expect(packed).not.toContain("[::-1]")
    expect(packed).toContain("even_or_odd")

    await saveProgrammingDraft(student, {
      examId,
      examQuestionId: workspace.questions[0]!.examQuestionId,
      language: "python",
      files: { python: "def even_or_odd(n):\n    return 'Even'\n", javascript: "", java: "", cpp: "" },
    })
    const saved = await loadProgrammingWorkspace(student, examId)
    expect(saved.drafts[0]?.files.python).toContain("return 'Even'")
    expect(saved.drafts[0]?.handedIn).toBe(false)
    expect(saved.locked).toBe(false)

    await saveProgrammingDraft(student, {
      examId,
      examQuestionId: workspace.questions[0]!.examQuestionId,
      language: "python",
      files: { python: "def even_or_odd(n):\n    return 'Even'\n", javascript: "", java: "", cpp: "" },
      handIn: true,
    })
    const handed = await loadProgrammingWorkspace(student, examId)
    expect(handed.drafts[0]?.handedIn).toBe(true)
    expect(handed.locked).toBe(false)

    await submitProgrammingPaper(student, {
      examId,
      language: "python",
      answers: workspace.questions.map((question) => ({
        examQuestionId: question.examQuestionId,
        files: { python: "pass", javascript: "", java: "", cpp: "" },
      })),
    })
    const submitted = await loadProgrammingWorkspace(student, examId)
    expect(submitted.locked).toBe(false)
    const rewritten = await saveProgrammingDraft(student, {
      examId,
      examQuestionId: workspace.questions[0]!.examQuestionId,
      language: "python",
      files: { python: "changed", javascript: "", java: "", cpp: "" },
    })
    expect(rewritten.savedAt).toBeTruthy()
    const again = await loadProgrammingWorkspace(student, examId)
    expect(again.locked).toBe(false)
    const first = again.drafts.find((draft) => draft.examQuestionId === workspace.questions[0]!.examQuestionId)
    expect(first?.files.python).toContain("changed")

    const outsider = await createSchool(platform, {
      name: "Other Coding",
      slug: "other-coding",
      code: "OCODE",
      city: "Kochi",
      board: "ICSE",
      adminName: "Other Admin",
      adminEmail: "other-coding@test.dev",
      adminPassword: "Other#2026",
    })
    await activateSchool(platform, outsider.organizationId)
    await expect(loadProgrammingWorkspace(await actorByEmail("other-coding@test.dev"), examId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
  })
})
