export function linksFor(role: string) {
  switch (role) {
    case "SUPERADMIN":
      return [
        { href: "/platform", label: "Schools" },
        { href: "/platform/audit", label: "Audit" },
      ]
    case "SCHOOL_ADMIN":
      return [
        { href: "/school", label: "Setup" },
        { href: "/school/academics", label: "Academics" },
        { href: "/school/people", label: "People" },
        { href: "/school/exams", label: "Exams" },
        { href: "/school/settings", label: "Settings" },
        { href: "/school/audit", label: "Audit" },
      ]
    case "PRINCIPAL":
      return [
        { href: "/school", label: "Overview" },
        { href: "/school/academics", label: "Academics" },
        { href: "/school/people", label: "People" },
        { href: "/school/exams", label: "Exams" },
        { href: "/school/audit", label: "Audit" },
      ]
    case "ACADEMIC_COORDINATOR":
      return [
        { href: "/school", label: "Overview" },
        { href: "/school/academics", label: "Academics" },
        { href: "/school/people", label: "People" },
        { href: "/school/exams", label: "Exams" },
      ]
    case "EXAM_CONTROLLER":
      return [
        { href: "/control", label: "Exam board" },
        { href: "/control/grading", label: "Marking" },
        { href: "/control/audit", label: "Audit" },
      ]
    case "TEACHER":
      return [
        { href: "/teach", label: "Today" },
        { href: "/teach/questions", label: "Question bank" },
        { href: "/teach/papers/new", label: "New paper" },
        { href: "/teach/grading", label: "Marking" },
      ]
    case "LAB_INSTRUCTOR":
      return [
        { href: "/teach", label: "Today" },
        { href: "/teach/questions", label: "Question bank" },
        { href: "/teach/grading", label: "Marking" },
      ]
    case "STUDENT":
      return [{ href: "/learn", label: "Assessments" }]
    default:
      return []
  }
}
