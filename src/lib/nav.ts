function workspaceLinks(
  role: string,
  flags: { viva?: boolean; practicals?: boolean; parent?: boolean } = {},
) {
  const extras = [
    ...(flags.viva ? [{ href: role === "STUDENT" ? "/learn/viva" : "/teach/viva", label: "Viva" }] : []),
    ...(flags.practicals
      ? [{ href: role === "STUDENT" ? "/learn/practicals" : "/teach/practicals", label: "Practicals" }]
      : []),
  ]
  switch (role) {
    case "SUPERADMIN":
      return [
        { href: "/platform", label: "Schools" },
        { href: "/platform/audit", label: "Audit" },
        { href: "/platform/activity", label: "Activity" },
      ]
    case "SCHOOL_ADMIN":
      return [
        { href: "/school", label: "Setup" },
        { href: "/school/academics", label: "Academics" },
        { href: "/projects", label: "Projects" },
        { href: "/school/programming", label: "Programming" },
        { href: "/school/people", label: "People" },
        { href: "/school/exams", label: "Exams" },
        { href: "/school/reports", label: "Reports" },
        { href: "/school/settings", label: "Settings" },
        { href: "/school/audit", label: "Audit" },
        { href: "/school/activity", label: "Activity" },
      ]
    case "PRINCIPAL":
      return [
        { href: "/school", label: "Overview" },
        { href: "/school/academics", label: "Academics" },
        { href: "/projects", label: "Projects" },
        { href: "/school/programming", label: "Programming" },
        { href: "/school/people", label: "People" },
        { href: "/school/exams", label: "Exams" },
        { href: "/school/reports", label: "Reports" },
        { href: "/school/audit", label: "Audit" },
        { href: "/school/activity", label: "Activity" },
      ]
    case "ACADEMIC_COORDINATOR":
      return [
        { href: "/school", label: "Overview" },
        { href: "/school/academics", label: "Academics" },
        { href: "/projects", label: "Projects" },
        { href: "/school/programming", label: "Programming" },
        { href: "/school/people", label: "People" },
        { href: "/school/exams", label: "Exams" },
        { href: "/school/reports", label: "Reports" },
      ]
    case "EXAM_CONTROLLER":
      return [
        { href: "/control", label: "Exam board" },
        { href: "/control/programming", label: "Programming" },
        { href: "/control/grading", label: "Marking" },
        { href: "/school/reports", label: "Reports" },
        { href: "/control/audit", label: "Audit" },
        { href: "/control/activity", label: "Activity" },
      ]
    case "TEACHER":
      return [
        { href: "/teach", label: "Today" },
        { href: "/teach/programming", label: "Programming" },
        { href: "/projects", label: "Projects" },
        { href: "/teach/questions", label: "Question bank" },
        { href: "/teach/papers/new", label: "New paper" },
        { href: "/teach/grading", label: "Marking" },
        ...extras,
      ]
    case "LAB_INSTRUCTOR":
      return [
        { href: "/teach", label: "Today" },
        { href: "/teach/programming", label: "Programming" },
        { href: "/projects", label: "Projects" },
        { href: "/teach/questions", label: "Question bank" },
        { href: "/teach/grading", label: "Marking" },
        ...(flags.practicals ? [{ href: "/teach/practicals", label: "Practicals" }] : []),
      ]
    case "STUDENT":
      return [
        { href: "/learn", label: "Assessments" },
        { href: "/learn/programming", label: "Programming" },
        { href: "/projects", label: "Projects" },
        ...extras,
      ]
    case "PARENT":
      return flags.parent ? [{ href: "/family", label: "Results" }] : []
    case "INVIGILATOR":
      return [{ href: "/invigilate", label: "Sitting" }]
    default:
      return []
  }
}

export function linksFor(
  role: string,
  flags: { viva?: boolean; practicals?: boolean; parent?: boolean } = {},
) {
  return [...workspaceLinks(role, flags), { href: "/notifications", label: "Notifications" }]
}
