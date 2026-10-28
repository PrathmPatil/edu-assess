export const ROLE_LABEL: Record<string, string> = {
  SUPERADMIN: "Superadmin",
  SCHOOL_ADMIN: "School admin",
  PRINCIPAL: "Principal",
  ACADEMIC_COORDINATOR: "Academic coordinator",
  EXAM_CONTROLLER: "Examination controller",
  TEACHER: "Teacher",
  LAB_INSTRUCTOR: "Lab instructor",
  INVIGILATOR: "Invigilator",
  STUDENT: "Student",
  PARENT: "Parent",
  SUPPORT_AUDITOR: "Support auditor",
}

export const EXAM_STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  IN_REVIEW: "In review",
  APPROVED: "Approved",
  LIVE: "Live",
  CLOSED: "Closed",
  PUBLISHED: "Published",
  CANCELLED: "Cancelled",
}

export const ORG_STATUS_LABEL: Record<string, string> = {
  PENDING_SETUP: "Pending setup",
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
  ARCHIVED: "Archived",
}

export const ATTEMPT_STATUS_LABEL: Record<string, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  SUBMITTED: "Submitted",
  GRADED: "Graded",
}

export function classLabel(gradeLabel: string, division: string) {
  return `Class ${gradeLabel} ${division}`
}

export function homeForRole(role: string) {
  switch (role) {
    case "SUPERADMIN":
      return "/platform"
    case "SCHOOL_ADMIN":
    case "PRINCIPAL":
    case "ACADEMIC_COORDINATOR":
      return "/school"
    case "EXAM_CONTROLLER":
      return "/control"
    case "TEACHER":
    case "LAB_INSTRUCTOR":
      return "/teach"
    case "STUDENT":
      return "/learn"
    case "PARENT":
      return "/family"
    case "INVIGILATOR":
      return "/invigilate"
    default:
      return "/soon"
  }
}
