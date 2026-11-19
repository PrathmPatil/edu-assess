import type { Actor } from "@/server/actor"
import { requireOrg } from "@/server/actor"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { roleHas } from "@/server/permissions"

const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/

function cleanName(value: string) {
  const name = value.trim()
  if (!FILE_NAME.test(name) || name.includes("..")) {
    throw new AppError("VALIDATION", "Name the file with letters, numbers, dots, or hyphens.", {
      name: "Use letters, numbers, dots, or hyphens.",
    })
  }
  return name
}

async function visibleClassIds(actor: Actor, organizationId: string) {
  if (actor.role === "STUDENT") {
    const rows = await getDb().enrollment.findMany({
      where: { organizationId, studentId: actor.userId },
      select: { classSectionId: true },
    })
    return rows.map((row) => row.classSectionId)
  }
  if (actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR") {
    const rows = await getDb().teacherAssignment.findMany({
      where: { organizationId, userId: actor.userId },
      include: { classSubject: true },
    })
    return rows.map((row) => row.classSubject.classSectionId)
  }
  if (roleHas(actor.role, "school.view")) return null
  throw new AppError("FORBIDDEN", "You cannot open class projects.")
}

async function loadProject(actor: Actor, projectId: string) {
  const organizationId = requireOrg(actor)
  const project = await getDb().classProject.findFirst({
    where: { id: projectId, organizationId },
    include: {
      classSection: true,
      subject: true,
      files: { orderBy: { name: "asc" } },
      messages: { include: { author: true }, orderBy: { createdAt: "asc" } },
    },
  })
  if (!project) throw new AppError("NOT_FOUND", "Project not found.")
  const classIds = await visibleClassIds(actor, organizationId)
  if (classIds && !classIds.includes(project.classSectionId)) {
    throw new AppError("NOT_FOUND", "Project not found.")
  }
  if (actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR") {
    const assigned = await getDb().teacherAssignment.findFirst({
      where: {
        organizationId,
        userId: actor.userId,
        classSubject: { classSectionId: project.classSectionId, subjectId: project.subjectId },
      },
    })
    if (!assigned) throw new AppError("NOT_FOUND", "Project not found.")
  }
  return project
}

export async function listProjects(actor: Actor) {
  const organizationId = requireOrg(actor)
  const classIds = await visibleClassIds(actor, organizationId)
  const teaching = actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR"
  const assignments = teaching
    ? await getDb().teacherAssignment.findMany({
        where: { organizationId, userId: actor.userId },
        include: { classSubject: true },
      })
    : []
  if (teaching && assignments.length === 0) {
    return { canCreate: true, classes: [], projects: [] }
  }
  const projects = await getDb().classProject.findMany({
    where: {
      organizationId,
      ...(actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR"
        ? {
            OR: assignments.map((row) => ({
              classSectionId: row.classSubject.classSectionId,
              subjectId: row.classSubject.subjectId,
            })),
          }
        : classIds
          ? { classSectionId: { in: classIds } }
          : {}),
    },
    include: {
      classSection: true,
      subject: true,
      _count: { select: { files: true, messages: true } },
    },
    orderBy: { updatedAt: "desc" },
  })
  const canCreate = actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR" || roleHas(actor.role, "school.view")
  let classes: { id: string; label: string; subjects: { id: string; name: string }[] }[] = []
  if (canCreate) {
    const offerings = await getDb().classSubject.findMany({
      where: {
        organizationId,
        ...(classIds ? { classSectionId: { in: classIds } } : {}),
        ...(actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR"
          ? { teacherAssignments: { some: { userId: actor.userId } } }
          : {}),
      },
      include: { classSection: true, subject: true },
      orderBy: [{ classSection: { gradeLabel: "asc" } }, { subject: { name: "asc" } }],
    })
    const byClass = new Map<string, { id: string; label: string; subjects: { id: string; name: string }[] }>()
    for (const offering of offerings) {
      const label = `Class ${offering.classSection.gradeLabel} ${offering.classSection.division}`
      const current = byClass.get(offering.classSectionId) ?? {
        id: offering.classSectionId,
        label,
        subjects: [],
      }
      current.subjects.push({ id: offering.subjectId, name: offering.subject.name })
      byClass.set(offering.classSectionId, current)
    }
    classes = [...byClass.values()]
  }
  return {
    canCreate,
    classes,
    projects: projects.map((project) => ({
      id: project.id,
      title: project.title,
      brief: project.brief,
      classLabel: `Class ${project.classSection.gradeLabel} ${project.classSection.division}`,
      subjectName: project.subject.name,
      fileCount: project._count.files,
      messageCount: project._count.messages,
    })),
  }
}

export async function getProject(actor: Actor, projectId: string) {
  const project = await loadProject(actor, projectId)
  return {
    id: project.id,
    title: project.title,
    brief: project.brief,
    classLabel: `Class ${project.classSection.gradeLabel} ${project.classSection.division}`,
    subjectName: project.subject.name,
    status: (project as any).status || "ACTIVE",
    feedback: (project as any).feedback || "",
    isTeacher: actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR" || roleHas(actor.role, "school.view"),
    files: project.files.map((file) => ({
      id: file.id,
      name: file.name,
      body: file.body,
    })),
    messages: project.messages.map((message) => ({
      id: message.id,
      authorName: message.author.name,
      mine: message.authorId === actor.userId,
      body: message.body,
      createdAt: message.createdAt.toISOString(),
    })),
  }
}

export async function createProject(
  actor: Actor,
  input: { classSectionId: string; subjectId: string; title: string; brief: string },
) {
  const organizationId = requireOrg(actor)
  const canCreate = actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR" || roleHas(actor.role, "school.view")
  if (!canCreate) throw new AppError("FORBIDDEN", "A teacher opens a class project.")
  const title = input.title.trim()
  const brief = input.brief.trim()
  if (title.length < 3 || title.length > 80) {
    throw new AppError("VALIDATION", "Name the project in a short title.", {
      title: "Use 3 to 80 characters.",
    })
  }
  if (brief.length > 500) {
    throw new AppError("VALIDATION", "Keep the note under 500 characters.", {
      brief: "Keep the note under 500 characters.",
    })
  }
  const offering = await getDb().classSubject.findFirst({
    where: { organizationId, classSectionId: input.classSectionId, subjectId: input.subjectId },
  })
  if (!offering) throw new AppError("NOT_FOUND", "That class does not offer this subject.")
  if (actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR") {
    const assigned = await getDb().teacherAssignment.findFirst({
      where: { organizationId, userId: actor.userId, classSubjectId: offering.id },
    })
    if (!assigned) throw new AppError("FORBIDDEN", "You are not assigned to this class and subject.")
  }
  const project = await getDb().classProject.create({
    data: {
      organizationId,
      classSectionId: input.classSectionId,
      subjectId: input.subjectId,
      title,
      brief,
      createdById: actor.userId,
      files: {
        create: {
          name: "hello.py",
          body: 'def hello():\n    return "Hello from the project folder"\n\nprint(hello())\n',
        },
      },
    },
  })
  return { projectId: project.id }
}

export async function addProjectFile(
  actor: Actor,
  input: { projectId: string; name: string; body: string },
) {
  const project = await loadProject(actor, input.projectId)
  const name = cleanName(input.name)
  const body = input.body.slice(0, 8000)
  const count = await getDb().projectFile.count({ where: { projectId: project.id } })
  if (count >= 20) throw new AppError("VALIDATION", "This folder already has 20 files.")
  const existing = await getDb().projectFile.findUnique({
    where: { projectId_name: { projectId: project.id, name } },
  })
  if (existing) {
    throw new AppError("VALIDATION", "That file is already in the folder.", {
      name: "Choose a different file name.",
    })
  }
  const file = await getDb().projectFile.create({
    data: { projectId: project.id, name, body },
  })
  await getDb().classProject.update({ where: { id: project.id }, data: { updatedAt: new Date() } })
  return { fileId: file.id, name: file.name }
}

export async function saveProjectFile(
  actor: Actor,
  input: { projectId: string; fileId: string; body: string },
) {
  const project = await loadProject(actor, input.projectId)
  const body = input.body.slice(0, 8000)
  const updated = await getDb().projectFile.updateMany({
    where: { id: input.fileId, projectId: project.id },
    data: { body },
  })
  if (updated.count === 0) throw new AppError("NOT_FOUND", "File not found.")
  await getDb().classProject.update({ where: { id: project.id }, data: { updatedAt: new Date() } })
  return { savedAt: new Date().toISOString() }
}

export async function postProjectMessage(actor: Actor, input: { projectId: string; body: string }) {
  const project = await loadProject(actor, input.projectId)
  const body = input.body.trim()
  if (body.length < 1 || body.length > 1000) {
    throw new AppError("VALIDATION", "Write a message of up to 1000 characters.", {
      body: "Write a message of up to 1000 characters.",
    })
  }
  const count = await getDb().projectMessage.count({ where: { projectId: project.id } })
  if (count >= 200) throw new AppError("VALIDATION", "This chat has reached its message limit.")
  const message = await getDb().projectMessage.create({
    data: { projectId: project.id, authorId: actor.userId, body },
  })
  await getDb().classProject.update({ where: { id: project.id }, data: { updatedAt: new Date() } })
  return { messageId: message.id, createdAt: message.createdAt.toISOString() }
}

export async function deleteProjectFile(actor: Actor, projectId: string, fileId: string) {
  const project = await loadProject(actor, projectId)
  const isTeacher = actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR" || roleHas(actor.role, "school.view")
  
  if (!isTeacher) {
    throw new AppError("FORBIDDEN", "Only a teacher can manage project files.")
  }

  const deleted = await getDb().projectFile.deleteMany({
    where: { id: fileId, projectId: project.id },
  })
  
  if (deleted.count === 0) throw new AppError("NOT_FOUND", "File not found.")
  
  await getDb().classProject.update({ where: { id: project.id }, data: { updatedAt: new Date() } })
  return { deleted: true }
}

export async function renameProjectFile(actor: Actor, projectId: string, fileId: string, newName: string) {
  const project = await loadProject(actor, projectId)
  const name = cleanName(newName)
  
  const existing = await getDb().projectFile.findUnique({
    where: { projectId_name: { projectId: project.id, name } },
  })
  if (existing) {
    throw new AppError("VALIDATION", "That file name is already in use.", {
      name: "Choose a different name.",
    })
  }

  const updated = await getDb().projectFile.updateMany({
    where: { id: fileId, projectId: project.id },
    data: { name },
  })
  
  if (updated.count === 0) throw new AppError("NOT_FOUND", "File not found.")
  
  await getDb().classProject.update({ where: { id: project.id }, data: { updatedAt: new Date() } })
  return { name }
}

export async function updateProjectStatus(actor: Actor, projectId: string, status: string, feedback?: string) {
  const project = await loadProject(actor, projectId)
  const isTeacher = actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR" || roleHas(actor.role, "school.view")
  
  if (!isTeacher && status !== "SUBMITTED") {
    throw new AppError("FORBIDDEN", "Only a teacher can review this project.")
  }

  const validStatuses = ["ACTIVE", "SUBMITTED", "REVIEWED"]
  if (!validStatuses.includes(status)) {
    throw new AppError("VALIDATION", "Invalid status.")
  }

  await getDb().classProject.update({
    where: { id: project.id },
    data: {
      status: status as any,
      feedback: feedback !== undefined ? feedback.slice(0, 2000) : undefined,
      updatedAt: new Date(),
    },
  })

  return { status }
}
