import type { Role } from "@prisma/client"
import { AppError } from "@/server/errors"

export const PERMISSIONS = [
  "platform.health.view",
  "platform.usage.view",
  "report.platform.view",
  "school.create",
  "school.view",
  "school.update",
  "school.activate",
  "school.suspend",
  "school.archive",
  "user.invite",
  "user.view",
  "user.update",
  "user.deactivate",
  "user.role.assign",
  "academic_year.manage",
  "class.manage",
  "subject.manage",
  "enrollment.manage",
  "teacher_assignment.manage",
  "question.create",
  "question.edit",
  "question.view",
  "paper.generate",
  "paper.edit",
  "paper.submit_review",
  "paper.approve",
  "paper.export",
  "exam.open",
  "exam.close",
  "exam.cancel",
  "attempt.start",
  "attempt.answer",
  "attempt.submit",
  "attempt.review",
  "grade.review",
  "grade.override",
  "grade.moderate",
  "result.publish",
  "report.student.view",
  "report.class.view",
  "report.school.view",
  "audit.view",
] as const

export type Permission = (typeof PERMISSIONS)[number]

const GRANTS: Record<Role, readonly Permission[]> = {
  SUPERADMIN: [
    "platform.health.view",
    "platform.usage.view",
    "report.platform.view",
    "school.create",
    "school.view",
    "school.update",
    "school.activate",
    "school.suspend",
    "school.archive",
    "audit.view",
  ],
  SCHOOL_ADMIN: [
    "school.view",
    "school.update",
    "user.invite",
    "user.view",
    "user.update",
    "user.deactivate",
    "user.role.assign",
    "academic_year.manage",
    "class.manage",
    "subject.manage",
    "enrollment.manage",
    "teacher_assignment.manage",
    "question.view",
    "report.school.view",
    "audit.view",
  ],
  PRINCIPAL: [
    "school.view",
    "user.view",
    "question.view",
    "report.school.view",
    "audit.view",
  ],
  ACADEMIC_COORDINATOR: [
    "school.view",
    "user.view",
    "academic_year.manage",
    "class.manage",
    "subject.manage",
    "teacher_assignment.manage",
    "question.view",
    "report.class.view",
    "report.school.view",
  ],
  EXAM_CONTROLLER: [
    "school.view",
    "user.view",
    "question.view",
    "paper.approve",
    "paper.export",
    "exam.open",
    "exam.close",
    "exam.cancel",
    "attempt.review",
    "grade.moderate",
    "result.publish",
    "report.class.view",
    "report.school.view",
    "audit.view",
  ],
  TEACHER: [
    "question.create",
    "question.edit",
    "question.view",
    "paper.generate",
    "paper.edit",
    "paper.submit_review",
    "paper.export",
    "grade.review",
    "grade.override",
    "attempt.review",
    "report.class.view",
  ],
  LAB_INSTRUCTOR: [
    "question.view",
    "grade.review",
    "attempt.review",
    "report.class.view",
  ],
  INVIGILATOR: ["user.view"],
  STUDENT: [
    "attempt.start",
    "attempt.answer",
    "attempt.submit",
    "report.student.view",
  ],
  PARENT: ["report.student.view"],
  SUPPORT_AUDITOR: ["school.view", "audit.view", "report.school.view"],
}

export function roleHas(role: Role, permission: Permission) {
  return GRANTS[role].includes(permission)
}

export function permissionsFor(role: Role) {
  return GRANTS[role]
}

export function assertPermission(role: Role, permission: Permission) {
  if (!roleHas(role, permission)) {
    throw new AppError(
      "FORBIDDEN",
      "Your role cannot do that. Ask a colleague who holds the right assignment.",
    )
  }
}
