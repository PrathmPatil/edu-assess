"use server"

import { revalidatePath } from "next/cache"
import { redirect, unstable_rethrow } from "next/navigation"
import { requireActor, login, logout, switchRole } from "@/server/auth"
import { isRedirectError, recordAccess, statusForError } from "@/server/access-log"
import { field, fields, runAction, type ActionState } from "@/server/action"
import { AppError } from "@/server/errors"

async function done(work: () => Promise<void>, notice: string): Promise<ActionState> {
  const result = await runAction(work)
  return result ?? { notice }
}
import { homeForRole } from "@/lib/labels"
import {
  activateSchool,
  archiveSchool,
  createSchool,
  suspendSchool,
} from "@/server/services/platform"
import {
  assignTeacher,
  createAcademicYear,
  createClassSection,
  createClassSubject,
  createPerson,
  importStudents,
  createSubject,
  createTopic,
  activatePerson,
  deactivatePerson,
  deletePerson,
  updatePerson,
  enrollStudent,
  updateSchoolSettings,
} from "@/server/services/academic"
import {
  createBankQuestions,
  createProgrammingQuestions,
  deleteBankQuestion,
  parseCaseLines,
  programQuestionInput,
  updateBankQuestion,
} from "@/server/services/questions"
import { parseStudentSheet } from "@/server/student-sheet"
import { saveAnswer, startAttempt, submitAttempt } from "@/server/services/attempts"
import { reviewGrade } from "@/server/services/grading"
import { redactStudentScripts } from "@/server/services/privacy"
import { createPractical, reviewPractical, submitPractical } from "@/server/services/practicals"
import { importSyllabus } from "@/server/services/syllabus"
import { approveViva, createViva, saveVivaAnswer, submitViva } from "@/server/services/viva"
import { markNotificationsRead, openNotification } from "@/server/services/notifications"
import {
  approveExam,
  cancelExam,
  closeExam,
  generatePaper,
  openExam,
  publishClassSubject,
  publishResults,
  regenerateExamQuestion,
  reopenAttempt,
  returnToTeacher,
  scheduleExam,
  submitForReview,
  updateExamQuestion,
  withdrawToDraft,
} from "@/server/services/exams"

export async function loginAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(
    async () => {
      const actor = await login(field(formData, "email"), field(formData, "password"))
      redirect(homeForRole(actor.role))
    },
    { action: "login", email: field(formData, "email") },
  )
}

export async function logoutAction(): Promise<ActionState> {
  return runAction(async () => {
    await logout()
    redirect("/login")
  }, { action: "logout" })
}

export async function switchRoleAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    await requireActor()
    const role = await switchRole(field(formData, "assignmentId"))
    redirect(homeForRole(role))
  })
}

export async function createSchoolAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor(["SUPERADMIN"])
    const created = await createSchool(actor, {
      name: field(formData, "name"),
      slug: field(formData, "slug"),
      code: field(formData, "code"),
      city: field(formData, "city"),
      board: field(formData, "board"),
      adminName: field(formData, "adminName"),
      adminEmail: field(formData, "adminEmail"),
      adminPassword: field(formData, "adminPassword"),
    })
    redirect(`/platform/schools/${created.organizationId}`)
  }, { action: "createSchool" })
}

export async function activateSchoolAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor(["SUPERADMIN"])
    await activateSchool(actor, field(formData, "schoolId"))
  }, "School is active.")
}

export async function suspendSchoolAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor(["SUPERADMIN"])
    await suspendSchool(actor, field(formData, "schoolId"), field(formData, "reason"))
  }, "School is suspended.")
}

export async function archiveSchoolAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor(["SUPERADMIN"])
    await archiveSchool(actor, field(formData, "schoolId"), field(formData, "reason"))
  }, "School is archived.")
}

export async function createYearAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await createAcademicYear(actor, {
      name: field(formData, "name"),
      startsOn: field(formData, "startsOn"),
      endsOn: field(formData, "endsOn"),
    })
  }, "Academic year added.")
}

export async function createClassAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await createClassSection(actor, {
      academicYearId: field(formData, "academicYearId"),
      gradeLabel: field(formData, "gradeLabel"),
      division: field(formData, "division"),
    })
  }, "Class added.")
}

export async function createSubjectAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await createSubject(actor, {
      name: field(formData, "name"),
      code: field(formData, "code"),
    })
  }, "Subject added.")
}

export async function offerSubjectAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await createClassSubject(actor, field(formData, "classSectionId"), field(formData, "subjectId"))
  }, "Subject offered to that class.")
}

export async function assignTeacherAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await assignTeacher(actor, field(formData, "classSubjectId"), field(formData, "teacherId"))
  }, "Teacher assigned.")
}

export async function enrollAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await enrollStudent(actor, {
      classSectionId: field(formData, "classSectionId"),
      studentId: field(formData, "studentId"),
      rollNumber: field(formData, "rollNumber"),
    })
  }, "Student enrolled.")
}

export async function createTopicAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  let topic: NonNullable<ActionState>["topic"]
  const result = await runAction(async () => {
    const actor = await requireActor()
    const created = await createTopic(actor, {
      subjectId: field(formData, "subjectId"),
      chapter: field(formData, "chapter"),
      title: field(formData, "title"),
      learningOutcome: field(formData, "learningOutcome"),
    })
    topic = {
      id: created.id,
      subjectId: created.subjectId,
      chapter: created.chapter,
      title: created.title,
    }
  })
  if (result) return result
  return { notice: "Chapter added.", topic }
}

export async function createPersonAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    await createPerson(actor, {
      name: field(formData, "name"),
      email: field(formData, "email"),
      role: field(formData, "role") as "TEACHER",
      password: field(formData, "password"),
      classSectionId: field(formData, "classSectionId") || undefined,
      rollNumber: field(formData, "rollNumber") || undefined,
      studentId: field(formData, "studentId") || undefined,
    })
    redirect("/school/people")
  })
}

function peopleListPath(formData: FormData) {
  const params = new URLSearchParams()
  const q = field(formData, "returnQuery")
  const role = field(formData, "returnRole")
  const status = field(formData, "returnStatus")
  if (q) params.set("q", q)
  if (role && role !== "all") params.set("role", role)
  if (status && status !== "all") params.set("status", status)
  const search = params.toString()
  return search ? `/school/people?${search}` : "/school/people"
}

export async function updatePersonAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    await updatePerson(actor, {
      userId: field(formData, "userId"),
      name: field(formData, "name"),
      email: field(formData, "email"),
      password: field(formData, "password"),
      classSectionId: field(formData, "classSectionId") || undefined,
      rollNumber: field(formData, "rollNumber") || undefined,
    })
    redirect(peopleListPath(formData))
  })
}

export async function activateAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    await activatePerson(actor, field(formData, "userId"))
    redirect(peopleListPath(formData))
  })
}

export async function deletePersonAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    await deletePerson(actor, field(formData, "userId"))
    redirect(peopleListPath(formData))
  })
}

export async function deactivateAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    await deactivatePerson(actor, field(formData, "userId"))
    redirect(peopleListPath(formData))
  })
}

export async function updateSettingsAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await updateSchoolSettings(actor, {
      city: field(formData, "city"),
      board: field(formData, "board"),
      answerKeyAfterPublish: formData.get("answerKeyAfterPublish") === "on",
      vivaEnabled: formData.get("vivaEnabled") === "on",
      practicalsEnabled: formData.get("practicalsEnabled") === "on",
      parentPortalEnabled: formData.get("parentPortalEnabled") === "on",
      scriptRetentionDays: Number(field(formData, "scriptRetentionDays")),
    })
  }, "Settings saved.")
}

function questionCount(formData: FormData) {
  const count = Number(field(formData, "count"))
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    throw new AppError("VALIDATION", "Add between 1 and 20 questions.")
  }
  return count
}

function caseLines(formData: FormData, key: string, label: string, index: number, total: number) {
  try {
    return parseCaseLines(field(formData, key), label)
  } catch (error) {
    if (error instanceof AppError && total > 1) {
      throw new AppError(error.code, `Program ${index + 1}: ${error.message}`)
    }
    throw error
  }
}

export async function importStudentsAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    const file = formData.get("file")
    if (!(file instanceof File) || file.size === 0) {
      throw new AppError("VALIDATION", "Choose the Excel file.")
    }
    if (file.size > 2_000_000) {
      throw new AppError("VALIDATION", "That file is larger than 2 MB.")
    }
    const name = file.name.toLowerCase()
    if (!name.endsWith(".xlsx") && !name.endsWith(".csv")) {
      throw new AppError("VALIDATION", "Upload the sample as .xlsx or .csv.")
    }
    const rows = await parseStudentSheet(Buffer.from(await file.arrayBuffer()))
    const result = await importStudents(actor, rows)
    redirect(`/school/people?imported=${result.count}`)
  })
}

export async function createQuestionAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    const count = questionCount(formData)
    if (field(formData, "kind") === "program") {
      const programs = []
      for (let index = 0; index < count; index += 1) {
        programs.push({
          subjectId: field(formData, "subjectId"),
          topicId: field(formData, `q${index}_topicId`),
          title: field(formData, `q${index}_title`),
          prompt: field(formData, `q${index}_prompt`),
          functionName: field(formData, `q${index}_function`),
          marks: Number(field(formData, `q${index}_marks`)),
          samples: caseLines(formData, `q${index}_samples`, "Sample cases", index, count),
          hidden: caseLines(formData, `q${index}_hidden`, "Hidden cases", index, count),
          sample: field(formData, `q${index}_sample`),
        })
      }
      await createProgrammingQuestions(actor, programs)
      redirect("/teach/questions")
    }
    const inputs = []
    for (let index = 0; index < count; index += 1) {
      const type = field(formData, `q${index}_type`) as "MCQ" | "SHORT" | "DESCRIPTIVE"
      const options =
        type === "MCQ"
          ? [0, 1, 2, 3].map((option) => ({
              text: field(formData, `q${index}_option${option}`),
              isCorrect: field(formData, `q${index}_correct`) === String(option),
            }))
          : []
      inputs.push({
        subjectId: field(formData, "subjectId"),
        topicId: field(formData, `q${index}_topicId`) || undefined,
        type,
        difficulty: field(formData, "difficulty") as "easy",
        stem: field(formData, `q${index}_stem`),
        marks: Number(field(formData, `q${index}_marks`)),
        answerKey: field(formData, `q${index}_answerKey`),
        explanation: field(formData, `q${index}_explanation`),
        options,
      })
    }
    await createBankQuestions(actor, inputs)
    redirect("/teach/questions")
  })
}

export async function updateBankQuestionAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    const questionId = field(formData, "questionId")
    if (field(formData, "kind") === "program") {
      const draft = programQuestionInput({
        subjectId: field(formData, "subjectId"),
        topicId: field(formData, "topicId"),
        title: field(formData, "title"),
        prompt: field(formData, "prompt"),
        functionName: field(formData, "function"),
        marks: Number(field(formData, "marks")),
        samples: parseCaseLines(field(formData, "samples"), "Sample cases"),
        hidden: parseCaseLines(field(formData, "hidden"), "Hidden cases"),
        sample: field(formData, "sample"),
      })
      await updateBankQuestion(actor, questionId, draft)
    } else {
      const type = field(formData, "type") as "MCQ" | "SHORT" | "DESCRIPTIVE"
      const options =
        type === "MCQ"
          ? [0, 1, 2, 3].map((option) => ({
              text: field(formData, `option${option}`),
              isCorrect: field(formData, "correct") === String(option),
            }))
          : []
      await updateBankQuestion(actor, questionId, {
        subjectId: field(formData, "subjectId"),
        topicId: field(formData, "topicId") || undefined,
        type,
        difficulty: field(formData, "difficulty") as "easy",
        stem: field(formData, "stem"),
        marks: Number(field(formData, "marks")),
        answerKey: field(formData, "answerKey"),
        explanation: field(formData, "explanation"),
        options,
      })
    }
    redirect("/teach/questions")
  })
}

export async function deleteBankQuestionAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    await deleteBankQuestion(actor, field(formData, "questionId"))
    redirect("/teach/questions")
  })
}

export async function generatePaperAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    const created = await generatePaper(actor, {
      classSectionId: field(formData, "classSectionId"),
      subjectId: field(formData, "subjectId"),
      topicIds: fields(formData, "topicIds"),
      title: field(formData, "title"),
      totalMarks: Number(field(formData, "totalMarks")),
      durationMinutes: Number(field(formData, "durationMinutes")),
      difficulty: field(formData, "difficulty") as "moderate",
      language: "en",
    })
    redirect(`/teach/papers/${created.examId}`)
  })
}

export async function updateQuestionAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    const type = field(formData, "type")
    const options =
      type === "MCQ"
        ? [0, 1, 2, 3].map((index) => ({
            text: field(formData, `option${index}`),
            isCorrect: field(formData, "correct") === String(index),
          }))
        : []
    await updateExamQuestion(actor, field(formData, "examQuestionId"), {
      stem: field(formData, "stem"),
      marks: Number(field(formData, "marks")),
      answerKey: field(formData, "answerKey"),
      explanation: field(formData, "explanation"),
      options,
    })
  }, "Question saved.")
}

export async function regenerateAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await regenerateExamQuestion(actor, field(formData, "examQuestionId"))
  }, "Question replaced.")
}

export async function submitReviewAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await submitForReview(actor, field(formData, "examId"))
  }, "Sent for approval. The examination controller has been notified.")
}

export async function withdrawAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await withdrawToDraft(actor, field(formData, "examId"))
  }, "Paper is a draft again.")
}

export async function returnPaperAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await returnToTeacher(actor, field(formData, "examId"), field(formData, "reason"))
  }, "Returned to the teacher. They have been notified.")
}

export async function approveAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await approveExam(actor, field(formData, "examId"))
  }, "Paper approved. Schedule the sitting or open it for the class. The teacher has been notified.")
}

export async function openExamAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await openExam(actor, field(formData, "examId"))
  }, "Exam is live.")
}

export async function closeExamAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await closeExam(actor, field(formData, "examId"))
  }, "Exam is closed.")
}

export async function cancelExamAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await cancelExam(actor, field(formData, "examId"), field(formData, "reason"))
  }, "Exam cancelled.")
}

export async function publishAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  let notice = "Results published."
  const examId = field(formData, "examId")
  const result = await runAction(async () => {
    const actor = await requireActor()
    const summary = await publishResults(actor, examId, field(formData, "reason"))
    notice = summary ? `Results published. ${summary.notice}` : "Results published. Send them again from the class sheet."
    revalidatePath(`/control/exams/${examId}`)
    revalidatePath(`/control/exams/${examId}/results`)
    revalidatePath("/notifications")
    revalidatePath("/learn")
    revalidatePath("/family")
  })
  return result ?? { notice }
}

export async function publishClassSubjectAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  let notice = "Results published."
  const classSectionId = field(formData, "classSectionId")
  const subjectId = field(formData, "subjectId")
  const result = await runAction(async () => {
    const actor = await requireActor()
    notice = await publishClassSubject(actor, classSectionId, subjectId)
    revalidatePath("/control/grading")
    revalidatePath("/teach/grading")
    revalidatePath("/control")
    revalidatePath("/notifications")
    revalidatePath("/learn")
    revalidatePath("/family")
  })
  return result ?? { notice }
}

export async function sendResultsAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  let notice = "Results sent."
  const examId = field(formData, "examId")
  const result = await runAction(async () => {
    const actor = await requireActor()
    const { dispatchResults } = await import("@/server/services/result-release")
    const summary = await dispatchResults(actor, examId)
    notice = summary.notice
    revalidatePath(`/control/exams/${examId}`)
    revalidatePath(`/control/exams/${examId}/results`)
    revalidatePath(`/teach/papers/${examId}/results`)
    revalidatePath("/notifications")
    revalidatePath("/learn")
    revalidatePath("/family")
  })
  return result ?? { notice }
}

export async function startExamAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor(["STUDENT"])
    const examId = field(formData, "examId")
    await startAttempt(actor, examId)
    redirect(`/learn/exams/${examId}`)
  })
}

export async function saveAnswerAction(input: {
  attemptId: string
  examQuestionId: string
  responseText: string
  selectedOptionId: string | null
}) {
  const started = Date.now()
  try {
    const actor = await requireActor(["STUDENT"])
    const saved = await saveAnswer(actor, input)
    await recordAccess({
      action: "saveAnswer",
      statusCode: 200,
      status: "OK",
      durationMs: Date.now() - started,
      email: actor.email,
    })
    return saved
  } catch (error) {
    if (isRedirectError(error)) {
      await recordAccess({
        action: "saveAnswer",
        statusCode: 303,
        status: "REDIRECT",
        durationMs: Date.now() - started,
      })
      unstable_rethrow(error)
    }
    const failure = statusForError(error)
    await recordAccess({
      action: "saveAnswer",
      ...failure,
      durationMs: Date.now() - started,
    })
    if (failure.statusCode === 500) console.error(error)
    return { error: failure.message, savedAt: "", remainingSeconds: null }
  }
}

export async function submitAttemptAction(attemptId: string): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor(["STUDENT"])
    await submitAttempt(actor, attemptId)
    redirect("/learn")
  })
}

export async function reviewGradeAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await reviewGrade(
      actor,
      field(formData, "gradeId"),
      Number(field(formData, "finalMarks")),
      field(formData, "reason"),
    )
  }, "Official mark saved.")
}

export async function scheduleExamAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await scheduleExam(actor, field(formData, "examId"), field(formData, "openAt"), field(formData, "closeAt"))
  }, "Sitting window saved.")
}

export async function reopenAttemptAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await reopenAttempt(actor, field(formData, "attemptId"), field(formData, "reason"))
  }, "Script reopened. That student can continue. The class sitting stays as it is.")
}

export async function importSyllabusAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await importSyllabus(actor, {
      subjectId: field(formData, "subjectId"),
      title: field(formData, "title"),
      body: field(formData, "body"),
    })
  }, "Syllabus chapters added.")
}

export async function redactScriptsAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await redactStudentScripts(actor, field(formData, "studentId"), field(formData, "reason"))
  }, "Answer text removed. Official marks stay on the record.")
}

export async function createVivaAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    await createViva(actor, {
      classSectionId: field(formData, "classSectionId"),
      subjectId: field(formData, "subjectId"),
      title: field(formData, "title"),
      prompts: field(formData, "prompts"),
    })
    redirect("/teach/viva")
  })
}

export async function saveVivaAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    const sessionId = field(formData, "sessionId")
    await saveVivaAnswer(actor, sessionId, field(formData, "promptId"), field(formData, "responseText"))
    revalidatePath(`/learn/viva/${sessionId}`)
  }, "Answer saved. You can leave and come back.")
}

export async function submitVivaAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    const sessionId = field(formData, "sessionId")
    await submitViva(actor, sessionId)
    revalidatePath(`/learn/viva/${sessionId}`)
    revalidatePath(`/teach/viva/${sessionId}`)
  }, "Viva submitted for review.")
}

export async function approveVivaAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await approveViva(actor, field(formData, "sessionId"), Number(field(formData, "score")), field(formData, "note"))
  }, "Viva score approved.")
}

export async function createPracticalAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    const created = await createPractical(actor, {
      classSectionId: field(formData, "classSectionId"),
      subjectId: field(formData, "subjectId"),
      title: field(formData, "title"),
      brief: field(formData, "brief"),
      starterCode: field(formData, "starterCode"),
      expectedOutput: field(formData, "expectedOutput"),
    })
    redirect(`/teach/practicals/${created.taskId}`)
  })
}

export async function submitPracticalAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    const taskId = field(formData, "taskId")
    const source = String(formData.get("source") ?? "")
    await submitPractical(actor, taskId, source)
    revalidatePath(`/learn/practicals/${taskId}`)
    revalidatePath(`/teach/practicals/${taskId}`)
  }, "Program checked.")
}

export async function reviewPracticalAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return done(async () => {
    const actor = await requireActor()
    await reviewPractical(actor, field(formData, "submissionId"), field(formData, "note"))
  }, "Review saved.")
}

export async function openNotificationAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireActor()
    const href = await openNotification(actor, field(formData, "id"))
    revalidatePath("/notifications")
    redirect(href)
  })
}

export async function markNotificationsReadAction(state: ActionState, formData: FormData): Promise<ActionState> {
  void state
  void formData
  return done(async () => {
    const actor = await requireActor()
    await markNotificationsRead(actor)
    revalidatePath("/notifications")
  }, "Notices marked as read.")
}
