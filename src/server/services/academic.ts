import { Prisma, type Role } from "@prisma/client"
import { z } from "zod"
import { byChapter } from "@/lib/chapters"
import type { Actor } from "@/server/actor"
import { liveOrganization, requireOrg } from "@/server/actor"
import { writeAudit } from "@/server/audit"
import { getDb } from "@/server/db"
import {
  AppError,
  labeledFieldErrors,
  rethrowFieldConflict,
  rethrowKnown,
  zodFieldErrors,
  zodMessage,
} from "@/server/errors"
import { hashPassword } from "@/server/passwords"
import { assertPermission, type Permission } from "@/server/permissions"
import {
  buildStudentWorkbook,
  matchClass,
  type ClassChoice,
  type StudentSheetRow,
} from "@/server/student-sheet"

const ASSIGNABLE: Role[] = [
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "ACADEMIC_COORDINATOR",
  "EXAM_CONTROLLER",
  "TEACHER",
  "LAB_INSTRUCTOR",
  "INVIGILATOR",
  "STUDENT",
  "PARENT",
]

function can(actor: Actor, permission: Permission) {
  try {
    assertPermission(actor.role, permission)
    return true
  } catch {
    return false
  }
}

export async function getWorkspace(actor: Actor) {
  assertPermission(actor.role, "school.view")
  const organizationId = requireOrg(actor)
  const db = getDb()
  const [organization, years, classes, subjects, offerings, enrollments, topics, teachers, students] =
    await Promise.all([
      db.organization.findUnique({
        where: { id: organizationId },
        include: { settings: true },
      }),
      db.academicYear.findMany({
        where: { organizationId },
        orderBy: { startsOn: "desc" },
      }),
      db.classSection.findMany({
        where: { organizationId },
        include: { academicYear: true },
        orderBy: [{ gradeLabel: "asc" }, { division: "asc" }],
      }),
      db.subject.findMany({
        where: { organizationId },
        orderBy: { name: "asc" },
      }),
      db.classSubject.findMany({
        where: { organizationId },
        include: {
          classSection: true,
          subject: true,
          teacherAssignments: { include: { user: true } },
        },
      }),
      db.enrollment.findMany({
        where: { organizationId },
        include: { student: true, classSection: true },
        orderBy: { rollNumber: "asc" },
      }),
      db.syllabusTopic.findMany({
        where: { organizationId },
      }),
      db.roleAssignment.findMany({
        where: {
          organizationId,
          active: true,
          role: { in: ["TEACHER", "LAB_INSTRUCTOR"] },
          user: { status: "ACTIVE" },
        },
        include: { user: true },
      }),
      db.roleAssignment.findMany({
        where: {
          organizationId,
          active: true,
          role: "STUDENT",
          user: { status: "ACTIVE" },
        },
        include: { user: true },
      }),
    ])
  if (!organization) throw new AppError("NOT_FOUND", "School not found.")
  return {
    organization,
    years,
    classes,
    subjects,
    offerings,
    enrollments,
    topics: byChapter(topics),
    teachers: teachers.map((row) => row.user),
    students: students.map((row) => row.user),
    canManageAcademics: can(actor, "class.manage"),
    canManagePeople: can(actor, "user.invite"),
  }
}

function invalid(
  error: { issues: { path: PropertyKey[]; message: string }[] },
  labels: Record<string, string>,
): never {
  const fields = zodFieldErrors(error)
  throw new AppError("VALIDATION", labeledFieldErrors(fields, labels), fields)
}

const yearSchema = z.object({
  name: z.string().trim().min(4, "Name the academic year.").max(40),
  startsOn: z.string().min(1, "Choose a start date."),
  endsOn: z.string().min(1, "Choose an end date."),
})

export async function createAcademicYear(
  actor: Actor,
  input: z.input<typeof yearSchema>,
) {
  assertPermission(actor.role, "academic_year.manage")
  const organizationId = (await liveOrganization(actor)).id
  const parsed = yearSchema.safeParse(input)
  if (!parsed.success) invalid(parsed.error, { name: "Name", startsOn: "Starts", endsOn: "Ends" })
  const startsOn = new Date(parsed.data.startsOn)
  const endsOn = new Date(parsed.data.endsOn)
  if (Number.isNaN(startsOn.getTime())) {
    throw new AppError("VALIDATION", "Starts: Choose a real start date.", { startsOn: "Choose a real start date." })
  }
  if (Number.isNaN(endsOn.getTime())) {
    throw new AppError("VALIDATION", "Ends: Choose a real end date.", { endsOn: "Choose a real end date." })
  }
  if (endsOn <= startsOn) {
    throw new AppError("VALIDATION", "Ends: The year must end after it starts.", {
      endsOn: "The year must end after it starts.",
    })
  }
  const existingCurrent = await getDb().academicYear.count({
    where: { organizationId, isCurrent: true },
  })
  try {
    return await getDb().academicYear.create({
      data: {
        organizationId,
        name: parsed.data.name,
        startsOn,
        endsOn,
        isCurrent: existingCurrent === 0,
      },
    })
  } catch (error) {
    rethrowFieldConflict(error, "name", "That academic year already exists.")
  }
}

const classSchema = z.object({
  academicYearId: z.uuid("Choose an academic year."),
  gradeLabel: z.string().trim().min(1, "Enter the class.").max(12),
  division: z.string().trim().min(1, "Enter the division.").max(8),
})

export async function createClassSection(
  actor: Actor,
  input: z.input<typeof classSchema>,
) {
  assertPermission(actor.role, "class.manage")
  const organizationId = (await liveOrganization(actor)).id
  const parsed = classSchema.safeParse(input)
  if (!parsed.success) {
    invalid(parsed.error, { academicYearId: "Academic year", gradeLabel: "Grade", division: "Division" })
  }
  const year = await getDb().academicYear.findFirst({
    where: { id: parsed.data.academicYearId, organizationId },
  })
  if (!year) throw new AppError("NOT_FOUND", "Academic year not found.")
  try {
    return await getDb().classSection.create({
      data: {
        organizationId,
        academicYearId: year.id,
        gradeLabel: parsed.data.gradeLabel,
        division: parsed.data.division.toUpperCase(),
      },
    })
  } catch (error) {
    rethrowFieldConflict(error, "division", "That class and division already exist this year.")
  }
}

const subjectSchema = z.object({
  name: z.string().trim().min(2, "Enter the subject name.").max(80),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/, "Use 2–10 letters or numbers."),
})

export async function createSubject(
  actor: Actor,
  input: z.input<typeof subjectSchema>,
) {
  assertPermission(actor.role, "subject.manage")
  const organizationId = (await liveOrganization(actor)).id
  const parsed = subjectSchema.safeParse(input)
  if (!parsed.success) invalid(parsed.error, { name: "Name", code: "Code" })
  try {
    return await getDb().subject.create({
      data: { organizationId, name: parsed.data.name, code: parsed.data.code },
    })
  } catch (error) {
    rethrowFieldConflict(error, "code", "That subject code is already used.")
  }
}

export async function createClassSubject(
  actor: Actor,
  classSectionId: string,
  subjectId: string,
) {
  assertPermission(actor.role, "subject.manage")
  const organizationId = (await liveOrganization(actor)).id
  const [classSection, subject] = await Promise.all([
    getDb().classSection.findFirst({
      where: { id: classSectionId, organizationId },
    }),
    getDb().subject.findFirst({ where: { id: subjectId, organizationId } }),
  ])
  if (!classSection) {
    throw new AppError("NOT_FOUND", "Class: Choose a class in this school.", {
      classSectionId: "Choose a class in this school.",
    })
  }
  if (!subject) {
    throw new AppError("NOT_FOUND", "Subject: Choose a subject in this school.", {
      subjectId: "Choose a subject in this school.",
    })
  }
  try {
    return await getDb().classSubject.create({
      data: { organizationId, classSectionId, subjectId },
    })
  } catch (error) {
    rethrowFieldConflict(error, "subjectId", "That subject is already offered to this class.")
  }
}

export async function assignTeacher(
  actor: Actor,
  classSubjectId: string,
  teacherId: string,
) {
  assertPermission(actor.role, "teacher_assignment.manage")
  const organizationId = (await liveOrganization(actor)).id
  const offering = await getDb().classSubject.findFirst({
    where: { id: classSubjectId, organizationId },
  })
  if (!offering) {
    throw new AppError("NOT_FOUND", "Class subject: Choose a class subject.", {
      classSubjectId: "Choose a class subject.",
    })
  }
  const teacher = await getDb().roleAssignment.findFirst({
    where: {
      organizationId,
      userId: teacherId,
      role: { in: ["TEACHER", "LAB_INSTRUCTOR"] },
      active: true,
      user: { status: "ACTIVE" },
    },
  })
  if (!teacher) {
    throw new AppError("VALIDATION", "Teacher: Choose an active teacher in this school.", {
      teacherId: "Choose an active teacher in this school.",
    })
  }
  try {
    return await getDb().teacherAssignment.create({
      data: { organizationId, classSubjectId, userId: teacherId },
    })
  } catch (error) {
    rethrowFieldConflict(error, "teacherId", "That teacher is already assigned here.")
  }
}

const enrollSchema = z.object({
  classSectionId: z.uuid("Choose a class."),
  studentId: z.uuid("Choose a student."),
  rollNumber: z.string().trim().min(1, "Enter a roll number.").max(12),
})

export async function enrollStudent(
  actor: Actor,
  input: z.input<typeof enrollSchema>,
) {
  assertPermission(actor.role, "enrollment.manage")
  const organizationId = (await liveOrganization(actor)).id
  const parsed = enrollSchema.safeParse(input)
  if (!parsed.success) {
    invalid(parsed.error, { classSectionId: "Class", studentId: "Student", rollNumber: "Roll number" })
  }
  const classSection = await getDb().classSection.findFirst({
    where: { id: parsed.data.classSectionId, organizationId },
  })
  if (!classSection) {
    throw new AppError("NOT_FOUND", "Class: Choose a class in this school.", {
      classSectionId: "Choose a class in this school.",
    })
  }
  const student = await getDb().roleAssignment.findFirst({
    where: {
      organizationId,
      userId: parsed.data.studentId,
      role: "STUDENT",
      active: true,
    },
  })
  if (!student) {
    throw new AppError("VALIDATION", "Student: Choose a student in this school.", {
      studentId: "Choose a student in this school.",
    })
  }
  try {
    return await getDb().enrollment.create({
      data: {
        organizationId,
        academicYearId: classSection.academicYearId,
        classSectionId: classSection.id,
        studentId: parsed.data.studentId,
        rollNumber: parsed.data.rollNumber,
      },
    })
  } catch (error) {
    rethrowFieldConflict(
      error,
      "rollNumber",
      "That student is already enrolled this year, or the roll number is taken.",
    )
  }
}

const topicSchema = z.object({
  subjectId: z.uuid("Choose a subject."),
  chapter: z.string().trim().min(1, "Name the chapter.").max(80),
  title: z.string().trim().min(2, "Name the topic.").max(120),
  learningOutcome: z
    .string()
    .trim()
    .min(8, "Write the learning outcome.")
    .max(500),
})

export async function createTopic(
  actor: Actor,
  input: z.input<typeof topicSchema>,
) {
  const organization = await liveOrganization(actor)
  if (
    !can(actor, "subject.manage") &&
    !can(actor, "question.create")
  ) {
    throw new AppError("FORBIDDEN", "You cannot edit the syllabus.")
  }
  const parsed = topicSchema.safeParse(input)
  if (!parsed.success) {
    invalid(parsed.error, {
      subjectId: "Subject",
      chapter: "Chapter",
      title: "Topic",
      learningOutcome: "Learning outcome",
    })
  }
  const subject = await getDb().subject.findFirst({
    where: { id: parsed.data.subjectId, organizationId: organization.id },
  })
  if (!subject) throw new AppError("NOT_FOUND", "Subject not found.")
  if (actor.role === "TEACHER") {
    const taught = await getDb().teacherAssignment.findFirst({
      where: {
        organizationId: organization.id,
        userId: actor.userId,
        classSubject: { subjectId: subject.id },
      },
    })
    if (!taught) {
      throw new AppError("FORBIDDEN", "You do not teach this subject.")
    }
  }
  const count = await getDb().syllabusTopic.count({
    where: { subjectId: subject.id },
  })
  return getDb().syllabusTopic.create({
    data: {
      organizationId: organization.id,
      subjectId: subject.id,
      chapter: parsed.data.chapter,
      title: parsed.data.title,
      learningOutcome: parsed.data.learningOutcome,
      sortOrder: count + 1,
    },
  })
}

const personSchema = z.object({
  name: z.string().trim().min(2, "Enter a name.").max(80),
  email: z.email("Enter a valid email."),
  role: z.enum([
    "SCHOOL_ADMIN",
    "PRINCIPAL",
    "ACADEMIC_COORDINATOR",
    "EXAM_CONTROLLER",
    "TEACHER",
    "LAB_INSTRUCTOR",
    "INVIGILATOR",
    "STUDENT",
    "PARENT",
  ]),
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .regex(/[A-Za-z]/, "Include a letter.")
    .regex(/[0-9]/, "Include a number."),
  classSectionId: z.string().optional(),
  rollNumber: z.string().optional(),
  studentId: z.string().optional(),
})

export async function createPerson(
  actor: Actor,
  input: z.input<typeof personSchema>,
) {
  assertPermission(actor.role, "user.invite")
  const organizationId = (await liveOrganization(actor)).id
  const parsed = personSchema.safeParse(input)
  if (!parsed.success) {
    invalid(parsed.error, {
      name: "Name",
      email: "Email",
      password: "Temporary password",
      role: "Role",
      classSectionId: "Class",
      rollNumber: "Roll number",
      studentId: "Student",
    })
  }
  if (!ASSIGNABLE.includes(parsed.data.role)) {
    throw new AppError("VALIDATION", "That role cannot be assigned here.")
  }
  const email = parsed.data.email.toLowerCase()
  if (await getDb().user.findUnique({ where: { email } })) {
    throw new AppError("CONFLICT", "Email: That email already belongs to an account.", {
      email: "That email already belongs to an account.",
    })
  }
  let classSection: { id: string; academicYearId: string } | null = null
  if (parsed.data.role === "STUDENT") {
    if (!parsed.data.classSectionId || !parsed.data.rollNumber?.trim()) {
      throw new AppError(
        "VALIDATION",
        "Students need a class and a roll number.",
      )
    }
    classSection = await getDb().classSection.findFirst({
      where: { id: parsed.data.classSectionId, organizationId },
    })
    if (!classSection) throw new AppError("NOT_FOUND", "Class not found.")
  }
  let linkedStudentId: string | null = null
  if (parsed.data.role === "PARENT") {
    if (!parsed.data.studentId) {
      throw new AppError("VALIDATION", "Choose the student this parent can see.")
    }
    const student = await getDb().enrollment.findFirst({
      where: { organizationId, studentId: parsed.data.studentId },
    })
    if (!student) throw new AppError("NOT_FOUND", "Student not found.")
    linkedStudentId = student.studentId
  }
  const passwordHash = await hashPassword(parsed.data.password)
  try {
    return await getDb().$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: parsed.data.name,
          email,
          passwordHash,
          status: "ACTIVE",
        },
      })
      await tx.roleAssignment.create({
        data: {
          userId: user.id,
          organizationId,
          role: parsed.data.role,
        },
      })
      if (classSection) {
        await tx.enrollment.create({
          data: {
            organizationId,
            academicYearId: classSection.academicYearId,
            classSectionId: classSection.id,
            studentId: user.id,
            rollNumber: parsed.data.rollNumber!.trim(),
          },
        })
      }
      if (linkedStudentId) {
        await tx.parentLink.create({
          data: {
            organizationId,
            parentId: user.id,
            studentId: linkedStudentId,
          },
        })
      }
      await writeAudit(tx, {
        organizationId,
        actorId: actor.userId,
        action: "user.role.assign",
        targetType: "user",
        targetId: user.id,
        metadata: { role: parsed.data.role, email },
      })
      return { userId: user.id }
    })
  } catch (error) {
    rethrowKnown(error, "Could not add that person. Check the roll number.")
  }
}

const studentRowSchema = personSchema.pick({ name: true, email: true, password: true }).extend({
  rollNumber: z.string().trim().min(1, "Enter a roll number.").max(20, "Use at most 20 characters."),
})

function classChoices(
  classes: { id: string; gradeLabel: string; division: string; academicYear: { name: string } }[],
): ClassChoice[] {
  return classes.map((item) => ({
    id: item.id,
    gradeLabel: item.gradeLabel,
    division: item.division,
    yearName: item.academicYear.name,
  }))
}

function importProblems(problems: string[]): never {
  const shown = problems.slice(0, 8)
  const extra = problems.length - shown.length
  const tail = extra > 0 ? ` ${extra} more ${extra === 1 ? "row needs" : "rows need"} a change.` : ""
  throw new AppError("VALIDATION", `${shown.join(" ")}${tail}`)
}

export async function studentTemplate(actor: Actor) {
  assertPermission(actor.role, "user.invite")
  const organizationId = (await liveOrganization(actor)).id
  const classes = await getDb().classSection.findMany({
    where: { organizationId },
    include: { academicYear: true },
    orderBy: [{ gradeLabel: "asc" }, { division: "asc" }],
  })
  const body = await buildStudentWorkbook(classChoices(classes))
  return { filename: "students-sample.xlsx", body }
}

export async function importStudents(actor: Actor, rows: StudentSheetRow[]) {
  assertPermission(actor.role, "user.invite")
  const organizationId = (await liveOrganization(actor)).id
  if (rows.length === 0) {
    throw new AppError("VALIDATION", "The sheet has no students. Add a row under the headings.")
  }
  if (rows.length > 300) {
    throw new AppError("VALIDATION", "Upload at most 300 students at a time.")
  }
  const classes = await getDb().classSection.findMany({
    where: { organizationId },
    include: { academicYear: true },
  })
  const choices = classChoices(classes)
  const byId = new Map(classes.map((item) => [item.id, item]))
  const problems: string[] = []
  const emailSeen = new Map<string, number>()
  const rollSeen = new Map<string, number>()
  const ready: {
    name: string
    email: string
    password: string
    rollNumber: string
    classSectionId: string
    academicYearId: string
  }[] = []

  for (const row of rows) {
    const issues: string[] = []
    const parsed = studentRowSchema.safeParse({
      name: row.name,
      email: row.email,
      password: row.password,
      rollNumber: row.rollNumber,
    })
    if (!parsed.success) {
      issues.push(
        labeledFieldErrors(zodFieldErrors(parsed.error), {
          name: "Name",
          email: "Email",
          password: "Password",
          rollNumber: "Roll number",
        }),
      )
    }
    const matched = matchClass(row.classLabel, choices)
    if ("error" in matched) issues.push(matched.error)
    if (parsed.success && "match" in matched) {
      const email = parsed.data.email.toLowerCase()
      const rollNumber = parsed.data.rollNumber.trim()
      const previousEmail = emailSeen.get(email)
      if (previousEmail) issues.push(`Email is the same as row ${previousEmail}.`)
      else emailSeen.set(email, row.row)
      const rollKey = `${matched.match.id}|${rollNumber}`
      const previousRoll = rollSeen.get(rollKey)
      if (previousRoll) {
        issues.push(`Roll number ${rollNumber} is already used for this class on row ${previousRoll}.`)
      } else {
        rollSeen.set(rollKey, row.row)
      }
      if (issues.length === 0) {
        const section = byId.get(matched.match.id)
        if (section) {
          ready.push({
            name: parsed.data.name,
            email,
            password: parsed.data.password,
            rollNumber,
            classSectionId: section.id,
            academicYearId: section.academicYearId,
          })
        }
      }
    }
    if (issues.length > 0) problems.push(`Row ${row.row}: ${issues.join(" ")}`)
  }
  if (problems.length > 0) importProblems(problems)

  const existingUsers = await getDb().user.findMany({
    where: { email: { in: ready.map((row) => row.email) } },
    select: { email: true },
  })
  const takenEmails = new Set(existingUsers.map((user) => user.email))
  const existingRolls = await getDb().enrollment.findMany({
    where: {
      organizationId,
      OR: ready.map((row) => ({ classSectionId: row.classSectionId, rollNumber: row.rollNumber })),
    },
    select: { classSectionId: true, rollNumber: true },
  })
  const takenRolls = new Set(existingRolls.map((seat) => `${seat.classSectionId}|${seat.rollNumber}`))
  for (const row of rows) {
    const email = row.email.trim().toLowerCase()
    const readyRow = ready.find((item) => item.email === email)
    if (!readyRow) continue
    const issues: string[] = []
    if (takenEmails.has(email)) issues.push("That email already belongs to an account.")
    if (takenRolls.has(`${readyRow.classSectionId}|${readyRow.rollNumber}`)) {
      issues.push(`Roll number ${readyRow.rollNumber} is already in that class.`)
    }
    if (issues.length > 0) problems.push(`Row ${row.row}: ${issues.join(" ")}`)
  }
  if (problems.length > 0) importProblems(problems)

  const hashes: string[] = []
  for (const row of ready) hashes.push(await hashPassword(row.password))
  try {
    await getDb().$transaction(
      async (tx) => {
        for (const [index, row] of ready.entries()) {
          const user = await tx.user.create({
            data: {
              name: row.name,
              email: row.email,
              passwordHash: hashes[index]!,
              status: "ACTIVE",
            },
          })
          await tx.roleAssignment.create({
            data: { userId: user.id, organizationId, role: "STUDENT" },
          })
          await tx.enrollment.create({
            data: {
              organizationId,
              academicYearId: row.academicYearId,
              classSectionId: row.classSectionId,
              studentId: user.id,
              rollNumber: row.rollNumber,
            },
          })
        }
        await writeAudit(tx, {
          organizationId,
          actorId: actor.userId,
          action: "students.import",
          targetType: "organization",
          targetId: organizationId,
          metadata: { count: ready.length },
        })
      },
      { timeout: 30_000 },
    )
  } catch (error) {
    rethrowKnown(error, "A row in that file conflicts with a student added at the same time. Check the sheet and upload again.")
  }
  return { count: ready.length }
}

const updatePersonSchema = z.object({
  userId: z.uuid("Choose a person."),
  name: z.string().trim().min(2, "Enter a name.").max(80),
  email: z.email("Enter a valid email."),
  password: z
    .string()
    .trim()
    .refine((value) => value.length === 0 || (value.length >= 8 && /[A-Za-z]/.test(value) && /[0-9]/.test(value)), {
      message: "Use at least 8 characters, with a letter and a number.",
    }),
  classSectionId: z.string().optional(),
  rollNumber: z.string().optional(),
})

export async function updatePerson(actor: Actor, input: z.input<typeof updatePersonSchema>) {
  assertPermission(actor.role, "user.update")
  const organizationId = (await liveOrganization(actor)).id
  const parsed = updatePersonSchema.safeParse(input)
  if (!parsed.success) {
    invalid(parsed.error, {
      name: "Name",
      email: "Email",
      password: "Password",
      classSectionId: "Class",
      rollNumber: "Roll number",
    })
  }
  const membership = await getDb().roleAssignment.findFirst({
    where: { organizationId, userId: parsed.data.userId, active: true },
  })
  if (!membership) throw new AppError("NOT_FOUND", "Person not found.")
  const email = parsed.data.email.toLowerCase()
  const taken = await getDb().user.findFirst({
    where: { email, NOT: { id: parsed.data.userId } },
  })
  if (taken) {
    throw new AppError("CONFLICT", "Email: That email already belongs to an account.", {
      email: "That email already belongs to an account.",
    })
  }
  let classSection: { id: string; academicYearId: string } | null = null
  let rollNumber = ""
  if (membership.role === "STUDENT") {
    rollNumber = parsed.data.rollNumber?.trim() ?? ""
    if (!parsed.data.classSectionId || !rollNumber) {
      const fields: Record<string, string> = {}
      if (!parsed.data.classSectionId) fields.classSectionId = "Choose a class."
      if (!rollNumber) fields.rollNumber = "Enter a roll number."
      throw new AppError("VALIDATION", "Students need a class and a roll number.", fields)
    }
    classSection = await getDb().classSection.findFirst({
      where: { id: parsed.data.classSectionId, organizationId },
    })
    if (!classSection) throw new AppError("NOT_FOUND", "Class not found.")
  }
  const passwordHash = parsed.data.password ? await hashPassword(parsed.data.password) : null
  try {
    await getDb().$transaction(async (tx) => {
      await tx.user.update({
        where: { id: parsed.data.userId },
        data: {
          name: parsed.data.name,
          email,
          ...(passwordHash ? { passwordHash } : {}),
        },
      })
      if (passwordHash) {
        await tx.session.deleteMany({ where: { userId: parsed.data.userId } })
      }
      if (classSection) {
        const seats = await tx.enrollment.findMany({
          where: { organizationId, studentId: parsed.data.userId },
        })
        const seat = seats.find((item) => item.academicYearId === classSection.academicYearId) ?? seats[0]
        if (seat) {
          await tx.enrollment.update({
            where: { id: seat.id },
            data: {
              classSectionId: classSection.id,
              academicYearId: classSection.academicYearId,
              rollNumber,
            },
          })
        } else {
          await tx.enrollment.create({
            data: {
              organizationId,
              academicYearId: classSection.academicYearId,
              classSectionId: classSection.id,
              studentId: parsed.data.userId,
              rollNumber,
            },
          })
        }
      }
      await writeAudit(tx, {
        organizationId,
        actorId: actor.userId,
        action: "user.update",
        targetType: "user",
        targetId: parsed.data.userId,
        metadata: { email, role: membership.role },
      })
    })
  } catch (error) {
    rethrowFieldConflict(error, "rollNumber", "That roll number is already used in the class.")
  }
}

export async function listPeople(actor: Actor) {
  assertPermission(actor.role, "user.view")
  const organizationId = requireOrg(actor)
  return getDb().roleAssignment.findMany({
    where: { organizationId, active: true },
    include: {
      user: true,
    },
    orderBy: [{ role: "asc" }, { user: { name: "asc" } }],
  })
}

export async function activatePerson(actor: Actor, userId: string) {
  assertPermission(actor.role, "user.deactivate")
  const organizationId = (await liveOrganization(actor)).id
  const membership = await getDb().roleAssignment.findFirst({
    where: { organizationId, userId, active: true },
    include: { user: true },
  })
  if (!membership) throw new AppError("NOT_FOUND", "Person not found.")
  if (membership.user.status === "ACTIVE") {
    throw new AppError("VALIDATION", "This account is already active.")
  }
  await getDb().$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { status: "ACTIVE" },
    })
    await writeAudit(tx, {
      organizationId,
      actorId: actor.userId,
      action: "user.activate",
      targetType: "user",
      targetId: userId,
      metadata: { email: membership.user.email },
    })
  })
}

async function reserveLastSchoolAdmin(
  tx: Prisma.TransactionClient,
  organizationId: string,
  membership: { role: Role; user: { status: string } },
) {
  await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = CAST(${organizationId} AS uuid) FOR UPDATE`
  if (membership.role !== "SCHOOL_ADMIN" || membership.user.status !== "ACTIVE") return
  const adminCount = await tx.roleAssignment.count({
    where: {
      organizationId,
      role: "SCHOOL_ADMIN",
      active: true,
      user: { status: "ACTIVE" },
    },
  })
  if (adminCount <= 1) {
    throw new AppError("VALIDATION", "A school needs at least one active school admin.")
  }
}

export async function deactivatePerson(actor: Actor, userId: string) {
  assertPermission(actor.role, "user.deactivate")
  const organizationId = (await liveOrganization(actor)).id
  if (userId === actor.userId) {
    throw new AppError("VALIDATION", "You cannot deactivate your own account.")
  }
  const membership = await getDb().roleAssignment.findFirst({
    where: { organizationId, userId, active: true },
    include: { user: true },
  })
  if (!membership) throw new AppError("NOT_FOUND", "Person not found.")
  await getDb().$transaction(async (tx) => {
    await reserveLastSchoolAdmin(tx, organizationId, membership)
    await tx.user.update({
      where: { id: userId },
      data: { status: "DEACTIVATED" },
    })
    await writeAudit(tx, {
      organizationId,
      actorId: actor.userId,
      action: "user.deactivate",
      targetType: "user",
      targetId: userId,
      metadata: { email: membership.user.email },
    })
  })
}

export async function deletePerson(actor: Actor, userId: string) {
  assertPermission(actor.role, "user.deactivate")
  const organizationId = (await liveOrganization(actor)).id
  if (userId === actor.userId) {
    throw new AppError("VALIDATION", "You cannot delete your own account.")
  }
  const membership = await getDb().roleAssignment.findFirst({
    where: { organizationId, userId, active: true },
    include: { user: true },
  })
  if (!membership) throw new AppError("NOT_FOUND", "Person not found.")
  try {
    await getDb().$transaction(async (tx) => {
      await reserveLastSchoolAdmin(tx, organizationId, membership)
      await tx.exam.updateMany({
        where: { createdById: userId },
        data: { createdById: actor.userId },
      })
      await tx.classProject.updateMany({
        where: { createdById: userId },
        data: { createdById: actor.userId },
      })
      await tx.deletionRequest.updateMany({
        where: { requestedById: userId },
        data: { requestedById: actor.userId },
      })
      await tx.gradeEntry.updateMany({
        where: { reviewerId: userId },
        data: { reviewerId: null },
      })
      await tx.projectMessage.deleteMany({ where: { authorId: userId } })
      await tx.examAttempt.deleteMany({ where: { studentId: userId } })
      await tx.auditLog.deleteMany({ where: { actorId: userId } })
      await writeAudit(tx, {
        organizationId,
        actorId: actor.userId,
        action: "user.delete",
        targetType: "user",
        targetId: userId,
        metadata: { email: membership.user.email, name: membership.user.name },
      })
      await tx.user.delete({ where: { id: userId } })
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2003" || error.code === "P2002")) {
      throw new AppError("CONFLICT", "This person could not be removed. Deactivate them instead.")
    }
    throw error
  }
}

const settingsSchema = z.object({
  city: z.string().trim().max(80),
  board: z.string().trim().min(2).max(40),
  answerKeyAfterPublish: z.boolean(),
  vivaEnabled: z.boolean(),
  practicalsEnabled: z.boolean(),
  parentPortalEnabled: z.boolean(),
  scriptRetentionDays: z.coerce.number().int().min(30).max(3650),
})

export async function updateSchoolSettings(
  actor: Actor,
  input: z.input<typeof settingsSchema>,
) {
  assertPermission(actor.role, "school.update")
  const organization = await liveOrganization(actor)
  const parsed = settingsSchema.safeParse(input)
  if (!parsed.success) throw new AppError("VALIDATION", zodMessage(parsed.error))
  await getDb().$transaction(async (tx) => {
    await tx.organization.update({
      where: { id: organization.id },
      data: { city: parsed.data.city, board: parsed.data.board },
    })
    await tx.organizationSettings.upsert({
      where: { organizationId: organization.id },
      update: {
        answerKeyAfterPublish: parsed.data.answerKeyAfterPublish,
        vivaEnabled: parsed.data.vivaEnabled,
        practicalsEnabled: parsed.data.practicalsEnabled,
        parentPortalEnabled: parsed.data.parentPortalEnabled,
        scriptRetentionDays: parsed.data.scriptRetentionDays,
      },
      create: {
        organizationId: organization.id,
        answerKeyAfterPublish: parsed.data.answerKeyAfterPublish,
        vivaEnabled: parsed.data.vivaEnabled,
        practicalsEnabled: parsed.data.practicalsEnabled,
        parentPortalEnabled: parsed.data.parentPortalEnabled,
        scriptRetentionDays: parsed.data.scriptRetentionDays,
      },
    })
    await writeAudit(tx, {
      organizationId: organization.id,
      actorId: actor.userId,
      action: "school.update",
      targetType: "organization",
      targetId: organization.id,
      metadata: {
        city: parsed.data.city,
        board: parsed.data.board,
        answerKeyAfterPublish: parsed.data.answerKeyAfterPublish,
        vivaEnabled: parsed.data.vivaEnabled,
        practicalsEnabled: parsed.data.practicalsEnabled,
        parentPortalEnabled: parsed.data.parentPortalEnabled,
        scriptRetentionDays: parsed.data.scriptRetentionDays,
      },
    })
  })
}

export async function topicsForSubjects(actor: Actor, subjectIds: string[]) {
  const organizationId = requireOrg(actor)
  if (subjectIds.length === 0) return []
  if (actor.role === "TEACHER" || actor.role === "LAB_INSTRUCTOR") {
    const taught = await getDb().teacherAssignment.findMany({
      where: { organizationId, userId: actor.userId },
      include: { classSubject: true },
    })
    const allowed = new Set(taught.map((row) => row.classSubject.subjectId))
    if (subjectIds.some((id) => !allowed.has(id))) {
      throw new AppError("FORBIDDEN", "You do not teach this subject.")
    }
  }
  const topics = await getDb().syllabusTopic.findMany({
    where: { organizationId, subjectId: { in: subjectIds } },
  })
  return byChapter(topics)
}

export async function teacherOfferings(actor: Actor) {
  const organizationId = requireOrg(actor)
  return getDb().teacherAssignment.findMany({
    where: { organizationId, userId: actor.userId },
    include: {
      classSubject: { include: { classSection: true, subject: true } },
    },
  })
}
