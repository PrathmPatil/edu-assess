import { requireOrg } from "@/server/actor"
import type { Actor } from "@/server/actor"
import { getDb } from "@/server/db"
import { assertPermission } from "@/server/permissions"

export type SchoolReport = {
  totalStudents: number
  totalExams: number
  publishedResults: number
  averageScore: number
  passPercentage: number
  classSummaries: {
    classSectionId: string
    gradeLabel: string
    division: string
    averageScore: number
    passPercentage: number
  }[]
  subjectSummaries: {
    subjectId: string
    name: string
    averageScore: number
    passPercentage: number
  }[]
  classPerformance: {
    classSectionId: string
    gradeLabel: string
    division: string
    students: {
      id: string
      name: string
      rollNumber: string
      averageScore: number
      examsTaken: number
    }[]
  }[]
  topPerformers: {
    studentId: string
    name: string
    averageScore: number
    examsTaken: number
  }[]
  recentExams: {
    id: string
    title: string
    subjectName: string
    classLabel: string
    averageScore: number
    publishedAt: Date | null
  }[]
}

export async function schoolOverviewReport(actor: Actor): Promise<SchoolReport> {
  assertPermission(actor.role, "report.school.view")
  const organizationId = requireOrg(actor)
  const db = getDb()

  const [studentCount, exams, publishedAttempts] = await Promise.all([
    db.enrollment.count({ where: { organizationId } }),
    db.exam.findMany({
      where: { organizationId, status: { in: ["CLOSED", "PUBLISHED"] } },
      include: { classSection: true, subject: true },
      orderBy: { publishedAt: "desc" },
    }),
    db.examAttempt.findMany({
      where: { organizationId, status: "GRADED", exam: { status: "PUBLISHED" } },
      include: { grades: true, exam: { include: { subject: true, classSection: true } }, student: true },
    }),
  ])

  const examCount = exams.length
  const resultCount = publishedAttempts.length

  let totalMarks = 0
  let totalMaximum = 0
  let passes = 0

  for (const attempt of publishedAttempts) {
    const scored = attempt.grades.reduce((sum, g) => sum + (g.finalMarks ?? 0), 0)
    const max = attempt.grades.reduce((sum, g) => sum + g.maximumMarks, 0) || attempt.exam.totalMarks
    totalMarks += scored
    totalMaximum += max
    if (max > 0 && scored / max >= 0.35) {
      passes += 1
    }
  }

  const averageScore = totalMaximum > 0 ? (totalMarks / totalMaximum) * 100 : 0
  const passPercentage = resultCount > 0 ? (passes / resultCount) * 100 : 0

  // Group by class
  const byClass = new Map<string, { gradeLabel: string; division: string; marks: number; max: number; count: number; passes: number }>()
  for (const attempt of publishedAttempts) {
    const key = attempt.exam.classSectionId
    const stats = byClass.get(key) ?? {
      gradeLabel: attempt.exam.classSection.gradeLabel,
      division: attempt.exam.classSection.division,
      marks: 0,
      max: 0,
      count: 0,
      passes: 0,
    }
    const scored = attempt.grades.reduce((sum, g) => sum + (g.finalMarks ?? 0), 0)
    const max = attempt.grades.reduce((sum, g) => sum + g.maximumMarks, 0) || attempt.exam.totalMarks
    stats.marks += scored
    stats.max += max
    stats.count += 1
    if (max > 0 && scored / max >= 0.35) stats.passes += 1
    byClass.set(key, stats)
  }

  // Group by subject
  const bySubject = new Map<string, { name: string; marks: number; max: number; count: number; passes: number }>()
  for (const attempt of publishedAttempts) {
    const key = attempt.exam.subjectId
    const stats = bySubject.get(key) ?? {
      name: attempt.exam.subject.name,
      marks: 0,
      max: 0,
      count: 0,
      passes: 0,
    }
    const scored = attempt.grades.reduce((sum, g) => sum + (g.finalMarks ?? 0), 0)
    const max = attempt.grades.reduce((sum, g) => sum + g.maximumMarks, 0) || attempt.exam.totalMarks
    stats.marks += scored
    stats.max += max
    stats.count += 1
    if (max > 0 && scored / max >= 0.35) stats.passes += 1
    bySubject.set(key, stats)
  }

  // Top performers
  const byStudent = new Map<string, { name: string; marks: number; max: number; count: number }>()
  for (const attempt of publishedAttempts) {
    const key = attempt.studentId
    const stats = byStudent.get(key) ?? {
      name: attempt.student.name,
      marks: 0,
      max: 0,
      count: 0,
    }
    const scored = attempt.grades.reduce((sum, g) => sum + (g.finalMarks ?? 0), 0)
    const max = attempt.grades.reduce((sum, g) => sum + g.maximumMarks, 0) || attempt.exam.totalMarks
    stats.marks += scored
    stats.max += max
    stats.count += 1
    byStudent.set(key, stats)
  }

  const topPerformers = [...byStudent.entries()]
    .map(([id, stats]) => ({
      studentId: id,
      name: stats.name,
      averageScore: stats.max > 0 ? (stats.marks / stats.max) * 100 : 0,
      examsTaken: stats.count,
    }))
    .sort((a, b) => b.averageScore - a.averageScore)
    .slice(0, 5)

  // Recent exams
  const recentExams = exams
    .slice(0, 5)
    .map((exam) => {
      const attempts = publishedAttempts.filter((a) => a.examId === exam.id)
      const totalScored = attempts.reduce((sum, a) => sum + a.grades.reduce((s, g) => s + (g.finalMarks ?? 0), 0), 0)
      const totalMax = attempts.reduce((sum, a) => sum + (a.grades.reduce((s, g) => s + g.maximumMarks, 0) || a.exam.totalMarks), 0)
      return {
        id: exam.id,
        title: exam.title,
        subjectName: exam.subject.name,
        classLabel: `Class ${exam.classSection.gradeLabel} ${exam.classSection.division}`,
        averageScore: totalMax > 0 ? (totalScored / totalMax) * 100 : 0,
        publishedAt: exam.publishedAt,
      }
    })

  return {
    totalStudents: studentCount,
    totalExams: examCount,
    publishedResults: resultCount,
    averageScore,
    passPercentage,
    classSummaries: [...byClass.entries()].map(([id, stats]) => ({
      classSectionId: id,
      gradeLabel: stats.gradeLabel,
      division: stats.division,
      averageScore: stats.max > 0 ? (stats.marks / stats.max) * 100 : 0,
      passPercentage: stats.count > 0 ? (stats.passes / stats.count) * 100 : 0,
    })).sort((a, b) => a.gradeLabel.localeCompare(b.gradeLabel, undefined, { numeric: true })),
    subjectSummaries: [...bySubject.entries()].map(([id, stats]) => ({
      subjectId: id,
      name: stats.name,
      averageScore: stats.max > 0 ? (stats.marks / stats.max) * 100 : 0,
      passPercentage: stats.count > 0 ? (stats.passes / stats.count) * 100 : 0,
    })).sort((a, b) => a.name.localeCompare(b.name)),
    classPerformance: await Promise.all(classRows.map(async (cls) => {
      const enrollments = await db.enrollment.findMany({
        where: { classSectionId: cls.id, organizationId },
        include: { student: true },
        orderBy: { rollNumber: "asc" },
      })
      const studentStats = enrollments.map((enr) => {
        const studentAttempts = publishedAttempts.filter((a) => a.studentId === enr.studentId && a.exam.classSectionId === cls.id)
        let marks = 0
        let max = 0
        for (const a of studentAttempts) {
          marks += a.grades.reduce((sum, g) => sum + (g.finalMarks ?? 0), 0)
          max += a.grades.reduce((sum, g) => sum + g.maximumMarks, 0) || a.exam.totalMarks
        }
        return {
          id: enr.studentId,
          name: enr.student.name,
          rollNumber: enr.rollNumber,
          averageScore: max > 0 ? (marks / max) * 100 : 0,
          examsTaken: studentAttempts.length,
        }
      })
      return {
        classSectionId: cls.id,
        gradeLabel: cls.gradeLabel,
        division: cls.division,
        students: studentStats,
      }
    })),
    topPerformers,
    recentExams,
  }
}
