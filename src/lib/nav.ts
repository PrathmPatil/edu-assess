export function linksFor(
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
        ...extras,
      ]
    case "LAB_INSTRUCTOR":
      return [
        { href: "/teach", label: "Today" },
        { href: "/teach/questions", label: "Question bank" },
        { href: "/teach/grading", label: "Marking" },
        ...(flags.practicals ? [{ href: "/teach/practicals", label: "Practicals" }] : []),
      ]
    case "STUDENT":
      return [{ href: "/learn", label: "Assessments" }, ...extras]
    case "PARENT":
      return flags.parent ? [{ href: "/family", label: "Results" }] : []
    case "INVIGILATOR":
      return [{ href: "/invigilate", label: "Sitting" }]
    default:
      return []
  }
}
