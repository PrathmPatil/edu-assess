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
} from "@/server/services/academic"
import { activateSchool, createSchool } from "@/server/services/platform"
import { addProjectFile, createProject, getProject, listProjects, postProjectMessage } from "@/server/services/projects"

async function platformActor(): Promise<Actor> {
  const user = await getDb().user.create({
    data: {
      name: "Platform",
      email: "platform-projects@test.dev",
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

describe("class projects", () => {
  beforeEach(emptyDatabase)

  it("keeps a project file and chat inside one school", async () => {
    const platform = await platformActor()
    const school = await createSchool(platform, {
      name: "Project School",
      slug: "project-school",
      code: "PRJ",
      city: "Pune",
      board: "CBSE",
      adminName: "Admin",
      adminEmail: "admin.projects@test.dev",
      adminPassword: "test-pass-1",
    })
    const other = await createSchool(platform, {
      name: "Other School",
      slug: "other-project-school",
      code: "OPR",
      city: "Kochi",
      board: "ICSE",
      adminName: "Other",
      adminEmail: "other.projects@test.dev",
      adminPassword: "test-pass-1",
    })
    await activateSchool(platform, school.organizationId)
    await activateSchool(platform, other.organizationId)
    const admin = await actorByEmail("admin.projects@test.dev")
    const outsider = await actorByEmail("other.projects@test.dev")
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
    const subject = await createSubject(admin, { name: "Programming Language", code: "PROG" })
    const offering = await createClassSubject(admin, classSection.id, subject.id)
    await createPerson(admin, {
      name: "Teacher",
      email: "teacher.projects@test.dev",
      role: "TEACHER",
      password: "test-pass-1",
    })
    await createPerson(admin, {
      name: "Student",
      email: "student.projects@test.dev",
      role: "STUDENT",
      password: "test-pass-1",
      classSectionId: classSection.id,
      rollNumber: "1",
    })
    const teacherUser = await getDb().user.findUniqueOrThrow({ where: { email: "teacher.projects@test.dev" } })
    await assignTeacher(admin, offering.id, teacherUser.id)
    const teacher = await actorByEmail("teacher.projects@test.dev")
    const student = await actorByEmail("student.projects@test.dev")
    const created = await createProject(teacher, {
      classSectionId: classSection.id,
      subjectId: subject.id,
      title: "Class 10 programming folder",
      brief: "Open hello.py and ask in the chat.",
    })
    const added = await addProjectFile(student, {
      projectId: created.projectId,
      name: "notes.py",
      body: "print(1)\n",
    })
    expect(added.name).toBe("notes.py")
    await postProjectMessage(student, { projectId: created.projectId, body: "hello.py prints a greeting." })
    const project = await getProject(student, created.projectId)
    expect(project.files.map((file) => file.name)).toEqual(["hello.py", "notes.py"])
    expect(project.messages).toHaveLength(1)
    expect(project.messages[0]?.mine).toBe(true)
    const listed = await listProjects(teacher)
    expect(listed.projects).toHaveLength(1)
    await expect(getProject(outsider, created.projectId)).rejects.toMatchObject({ code: "NOT_FOUND" })
  })
})
