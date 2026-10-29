import { z } from "zod"
import type { Actor } from "@/server/actor"
import { liveOrganization, requireOrg } from "@/server/actor"
import { writeAudit } from "@/server/audit"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import {
  PROGRAMMING_DIVISION,
  PROGRAMMING_DURATION_MINUTES,
  PROGRAMMING_GRADES,
  PROGRAMMING_KIND,
  PROGRAMMING_MARKS,
  PROGRAMMING_QUESTIONS,
  PROGRAMMING_RUBRIC,
  PROGRAMMING_SUBJECT,
  programmingAnswerKey,
  programmingStem,
  programmingTitle,
  type ProgrammingQuestion,
} from "@/server/programming-catalog"
import { roleHas } from "@/server/permissions"
import {
  assignTeacher,
  createClassSection,
  createClassSubject,
  createSubject,
  createTopic,
} from "@/server/services/academic"

const PAPER_INSTRUCTIONS =
  "Write a program for each question. Match every case, including zero, negative numbers, empty text, and duplicates. A teacher confirms the marks. Sample programs are Python and are not run on the server."

export type ProgrammingClassPaper = {
  gradeLabel: string
  division: string
  classSectionId: string | null
  examId: string | null
  status: string | null
  title: string
  teachers: { id: string; name: string }[]
  assignedToYou: boolean
}

export type ProgrammingDesk = {
  yearName: string | null
  canSet: boolean
  teachers: { id: string; name: string; email: string }[]
  papers: ProgrammingClassPaper[]
  questions: ProgrammingQuestion[]
  totalMarks: number
  durationMinutes: number
}

function canSetPaper(actor: Actor) {
  return roleHas(actor.role, "class.manage") && roleHas(actor.role, "subject.manage")
}

function assertCanView(actor: Actor) {
  const allowed =
    roleHas(actor.role, "school.view") ||
    roleHas(actor.role, "question.view") ||
    roleHas(actor.role, "paper.approve")
  if (!allowed) {
    throw new AppError("FORBIDDEN", "You cannot open the programming paper.")
  }
}

async function currentYear(organizationId: string) {
  const db = getDb()
  const current = await db.academicYear.findFirst({
    where: { organizationId, isCurrent: true },
    orderBy: { startsOn: "desc" },
  })
  if (current) return current
  return db.academicYear.findFirst({
    where: { organizationId },
    orderBy: { startsOn: "desc" },
  })
}

export async function programmingDesk(actor: Actor): Promise<ProgrammingDesk> {
  assertCanView(actor)
  const organizationId = requireOrg(actor)
  const db = getDb()
  const year = await currentYear(organizationId)
  const subject = await db.subject.findFirst({
    where: { organizationId, code: PROGRAMMING_SUBJECT.code },
  })
  const classes = year
    ? await db.classSection.findMany({
        where: {
          organizationId,
          academicYearId: year.id,
          gradeLabel: { in: [...PROGRAMMING_GRADES] },
          division: PROGRAMMING_DIVISION,
        },
      })
    : []
  const classIds = classes.map((row) => row.id)
  const [offerings, exams, teacherRows] = await Promise.all([
    subject && classIds.length > 0
      ? db.classSubject.findMany({
          where: { organizationId, subjectId: subject.id, classSectionId: { in: classIds } },
          include: { teacherAssignments: { include: { user: true } } },
        })
      : Promise.resolve([]),
    subject
      ? db.exam.findMany({
          where: {
            organizationId,
            subjectId: subject.id,
            generationMeta: { path: ["kind"], equals: PROGRAMMING_KIND },
          },
          include: { classSection: true },
        })
      : Promise.resolve([]),
    db.roleAssignment.findMany({
      where: {
        organizationId,
        role: { in: ["TEACHER", "LAB_INSTRUCTOR"] },
        active: true,
        user: { status: "ACTIVE" },
      },
      include: { user: true },
      orderBy: { user: { name: "asc" } },
    }),
  ])
  const teachers = [...new Map(teacherRows.map((row) => [row.userId, row])).values()].map((row) => ({
    id: row.user.id,
    name: row.user.name,
    email: row.user.email,
  }))
  const papers = PROGRAMMING_GRADES.map((gradeLabel) => {
    const section = classes.find((row) => row.gradeLabel === gradeLabel) ?? null
    const offering = offerings.find((row) => row.classSectionId === section?.id)
    const exam =
      exams.find(
        (row) =>
          row.classSection.academicYearId === year?.id &&
          row.classSection.gradeLabel === gradeLabel &&
          row.classSection.division === PROGRAMMING_DIVISION,
      ) ?? null
    const assigned = (offering?.teacherAssignments ?? []).map((row) => ({
      id: row.user.id,
      name: row.user.name,
    }))
    return {
      gradeLabel,
      division: PROGRAMMING_DIVISION,
      classSectionId: section?.id ?? null,
      examId: exam?.id ?? null,
      status: exam?.status ?? null,
      title: programmingTitle(gradeLabel),
      teachers: assigned,
      assignedToYou: assigned.some((teacher) => teacher.id === actor.userId),
    }
  })
  return {
    yearName: year?.name ?? null,
    canSet: canSetPaper(actor),
    teachers,
    papers,
    questions: PROGRAMMING_QUESTIONS,
    totalMarks: PROGRAMMING_QUESTIONS.length * PROGRAMMING_MARKS,
    durationMinutes: PROGRAMMING_DURATION_MINUTES,
  }
}

async function ensureSubject(actor: Actor, organizationId: string) {
  const existing = await getDb().subject.findFirst({
    where: { organizationId, code: PROGRAMMING_SUBJECT.code },
  })
  if (existing) return existing
  return createSubject(actor, {
    name: PROGRAMMING_SUBJECT.name,
    code: PROGRAMMING_SUBJECT.code,
  })
}

async function ensureClass(actor: Actor, organizationId: string, academicYearId: string, gradeLabel: string) {
  const existing = await getDb().classSection.findFirst({
    where: {
      organizationId,
      academicYearId,
      gradeLabel,
      division: PROGRAMMING_DIVISION,
    },
  })
  if (existing) return existing
  return createClassSection(actor, {
    academicYearId,
    gradeLabel,
    division: PROGRAMMING_DIVISION,
  })
}

async function ensureOffering(actor: Actor, organizationId: string, classSectionId: string, subjectId: string) {
  const existing = await getDb().classSubject.findFirst({
    where: { organizationId, classSectionId, subjectId },
  })
  if (existing) return existing
  return createClassSubject(actor, classSectionId, subjectId)
}

async function ensureAssignment(actor: Actor, organizationId: string, classSubjectId: string, teacherId: string) {
  const existing = await getDb().teacherAssignment.findFirst({
    where: { organizationId, classSubjectId, userId: teacherId },
  })
  if (existing) return existing
  return assignTeacher(actor, classSubjectId, teacherId)
}

async function ensureTopic(
  actor: Actor,
  organizationId: string,
  subjectId: string,
  question: ProgrammingQuestion,
  sortFallback: number,
) {
  const existing = await getDb().syllabusTopic.findFirst({
    where: { organizationId, subjectId, chapter: question.chapter },
  })
  if (existing) return existing
  const topic = await createTopic(actor, {
    subjectId,
    chapter: question.chapter,
    title: question.title,
    learningOutcome: question.rule.slice(0, 500),
  })
  if (topic.sortOrder !== sortFallback) {
    await getDb().syllabusTopic.update({
      where: { id: topic.id },
      data: { sortOrder: sortFallback },
    })
  }
  return topic
}

async function ensureQuestion(
  actor: Actor,
  organizationId: string,
  subjectId: string,
  topicId: string,
  question: ProgrammingQuestion,
) {
  const existing = await getDb().question.findFirst({
    where: { organizationId, subjectId, topicId },
    orderBy: { createdAt: "asc" },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  })
  const version = existing?.versions[0]
  if (version) return version
  return getDb().$transaction(async (tx) => {
    const created = await tx.question.create({
      data: {
        organizationId,
        subjectId,
        topicId,
        createdById: actor.userId,
      },
    })
    return tx.questionVersion.create({
      data: {
        organizationId,
        questionId: created.id,
        version: 1,
        type: "DESCRIPTIVE",
        difficulty: "easy",
        stem: programmingStem(question),
        marks: PROGRAMMING_MARKS,
        answerKey: programmingAnswerKey(question),
        explanation: "Mark the program from the cases. The sample is a Python reference and is not executed.",
        rubric: [...PROGRAMMING_RUBRIC],
        language: "en",
        source: "bank",
      },
    })
  })
}

export async function setProgrammingPaper(actor: Actor, input: { teacherId?: string } = {}) {
  if (!canSetPaper(actor)) {
    throw new AppError(
      "FORBIDDEN",
      "A school admin sets the Programming Language paper for Class 9 and Class 10.",
    )
  }
  const organization = await liveOrganization(actor)
  const teacherId = input.teacherId?.trim() ?? ""
  if (teacherId && !z.uuid().safeParse(teacherId).success) {
    throw new AppError("VALIDATION", "Teacher: Choose a teacher.", {
      teacherId: "Choose a teacher.",
    })
  }
  const year = await currentYear(organization.id)
  if (!year) {
    throw new AppError("VALIDATION", "Add an academic year before setting this paper.")
  }
  const subject = await ensureSubject(actor, organization.id)
  const sections = []
  for (const gradeLabel of PROGRAMMING_GRADES) {
    sections.push(await ensureClass(actor, organization.id, year.id, gradeLabel))
  }
  const offerings = []
  for (const section of sections) {
    offerings.push(await ensureOffering(actor, organization.id, section.id, subject.id))
  }
  let teacherName = ""
  if (teacherId) {
    const teacher = await getDb().user.findFirst({
      where: { id: teacherId, status: "ACTIVE" },
      select: { name: true },
    })
    for (const offering of offerings) {
      await ensureAssignment(actor, organization.id, offering.id, teacherId)
    }
    teacherName = teacher?.name ?? ""
  }
  const topics: { id: string }[] = []
  const versions: { id: string; marks: number }[] = []
  for (const [index, question] of PROGRAMMING_QUESTIONS.entries()) {
    const topic = await ensureTopic(actor, organization.id, subject.id, question, index + 1)
    topics.push(topic)
    versions.push(await ensureQuestion(actor, organization.id, subject.id, topic.id, question))
  }
  const papers: { gradeLabel: string; division: string; examId: string; created: boolean }[] = []
  for (const section of sections) {
    const existing = await getDb().exam.findFirst({
      where: {
        organizationId: organization.id,
        classSectionId: section.id,
        subjectId: subject.id,
        generationMeta: { path: ["kind"], equals: PROGRAMMING_KIND },
      },
    })
    if (existing) {
      papers.push({
        gradeLabel: section.gradeLabel,
        division: section.division,
        examId: existing.id,
        created: false,
      })
      continue
    }
    const exam = await getDb().$transaction(async (tx) => {
      const created = await tx.exam.create({
        data: {
          organizationId: organization.id,
          academicYearId: section.academicYearId,
          classSectionId: section.id,
          subjectId: subject.id,
          title: programmingTitle(section.gradeLabel),
          status: "DRAFT",
          durationMinutes: PROGRAMMING_DURATION_MINUTES,
          totalMarks: PROGRAMMING_QUESTIONS.length * PROGRAMMING_MARKS,
          language: "en",
          difficulty: "easy",
          instructions: PAPER_INSTRUCTIONS,
          generationModel: "programming-set",
          generationMeta: {
            kind: PROGRAMMING_KIND,
            engine: "the programming practice set",
            grade: section.gradeLabel,
            questionCount: PROGRAMMING_QUESTIONS.length,
          },
          createdById: actor.userId,
        },
      })
      await tx.examTopic.createMany({
        data: topics.map((topic) => ({ examId: created.id, topicId: topic.id })),
      })
      const sectionRow = await tx.examSection.create({
        data: {
          examId: created.id,
          title: "Programs",
          instructions: "Write a program for every question. Match the cases, including the boundaries.",
          sortOrder: 0,
        },
      })
      await tx.examQuestion.createMany({
        data: versions.map((version, index) => ({
          examId: created.id,
          sectionId: sectionRow.id,
          questionVersionId: version.id,
          sortOrder: index,
          marks: version.marks,
        })),
      })
      return created
    })
    papers.push({
      gradeLabel: section.gradeLabel,
      division: section.division,
      examId: exam.id,
      created: true,
    })
  }
  await writeAudit(getDb(), {
    organizationId: organization.id,
    actorId: actor.userId,
    action: "paper.set_programming",
    targetType: "exam",
    targetId: papers[0]?.examId ?? subject.id,
    metadata: { examIds: papers.map((paper) => paper.examId), teacherId: teacherId || null },
  })
  const classNames = papers.map((paper) => `Class ${paper.gradeLabel} ${paper.division}`).join(" and ")
  const fresh = papers.some((paper) => paper.created)
  const notice = fresh
    ? `Programming paper set for ${classNames}.`
    : `Programming paper is already set for ${classNames}.`
  return {
    notice: teacherName ? `${notice} ${teacherName} can open both drafts.` : notice,
    papers,
  }
}
