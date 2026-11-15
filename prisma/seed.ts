import { getDb } from "../src/server/db"
import type { Actor } from "../src/server/actor"
import { DEMO_ACCOUNTS } from "../src/lib/demo-accounts"
import { hashPassword } from "../src/server/passwords"
import { activateSchool, createSchool } from "../src/server/services/platform"
import {
  assignTeacher,
  createAcademicYear,
  createClassSection,
  createClassSubject,
  createPerson,
  createSubject,
  createTopic,
} from "../src/server/services/academic"
import { setProgrammingPaper } from "../src/server/services/programming"
import { createProject, postProjectMessage } from "../src/server/services/projects"
import { createBankQuestion } from "../src/server/services/questions"
import {
  approveExam,
  closeExam,
  generatePaper,
  openExam,
  submitForReview,
} from "../src/server/services/exams"
import { saveAnswer, startAttempt, submitAttempt } from "../src/server/services/attempts"
import { createPractical } from "../src/server/services/practicals"
import { createViva } from "../src/server/services/viva"
import { emptyDatabase } from "./wipe"
import {
  mathsBank,
  physicsBank,
  scienceBank,
  type BankMcq,
  type BankWritten,
} from "./banks"

function account(email: string) {
  const found = DEMO_ACCOUNTS.find((row) => row.email === email)
  if (!found) throw new Error(`Missing demo account ${email}`)
  return found
}

async function actorFor(email: string): Promise<Actor> {
  const user = await getDb().user.findUniqueOrThrow({
    where: { email },
    include: { roleAssignments: { where: { active: true }, include: { organization: true } } },
  })
  const assignment = user.roleAssignments[0]
  if (!assignment) throw new Error(`No role for ${email}`)
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: assignment.role,
    organizationId: assignment.organizationId,
    organizationStatus: assignment.organization?.status ?? null,
  }
}

async function addMcq(
  actor: Actor,
  subjectId: string,
  topicId: string,
  item: BankMcq,
) {
  await createBankQuestion(actor, {
    subjectId,
    topicId,
    type: "MCQ",
    difficulty: "moderate",
    stem: item.stem,
    marks: 1,
    explanation: item.explanation,
    options: [
      { text: item.correct, isCorrect: true },
      ...item.wrong.map((text) => ({ text, isCorrect: false })),
    ],
  })
}

async function addWritten(
  actor: Actor,
  subjectId: string,
  topicId: string,
  type: "SHORT" | "DESCRIPTIVE",
  item: BankWritten,
) {
  await createBankQuestion(actor, {
    subjectId,
    topicId,
    type,
    difficulty: "moderate",
    stem: item.stem,
    marks: item.marks,
    answerKey: item.answerKey,
    explanation: item.explanation,
    rubric: item.rubric,
  })
}

async function main() {
  await emptyDatabase()
  const seedPassword = process.env.SEED_PASSWORD?.trim() ?? ""
  if (seedPassword.length < 8 || !/[A-Za-z]/.test(seedPassword) || !/[0-9]/.test(seedPassword)) {
    throw new Error("Set SEED_PASSWORD to at least 8 characters with a letter and a number before seeding.")
  }
  const passwordHash = await hashPassword(seedPassword)
  const superadmin = account("isha.varghese@pariksha.test")
  const platformUser = await getDb().user.create({
    data: {
      name: superadmin.name,
      email: superadmin.email,
      passwordHash,
      status: "ACTIVE",
      roleAssignments: {
        create: { role: "SUPERADMIN" },
      },
    },
  })
  const platform: Actor = {
    userId: platformUser.id,
    email: platformUser.email,
    name: platformUser.name,
    role: "SUPERADMIN",
    organizationId: null,
    organizationStatus: null,
  }

  const riversideAdmin = account("rohan.deshpande@pariksha.test")
  const greenfieldAdmin = account("fatima.rahman@pariksha.test")
  const riverside = await createSchool(platform, {
    name: "Riverside Public School",
    slug: "riverside",
    code: "RPS",
    city: "Pune",
    board: "CBSE",
    adminName: riversideAdmin.name,
    adminEmail: riversideAdmin.email,
    adminPassword: seedPassword,
  })
  const greenfield = await createSchool(platform, {
    name: "Greenfield Academy",
    slug: "greenfield",
    code: "GFA",
    city: "Kochi",
    board: "ICSE",
    adminName: greenfieldAdmin.name,
    adminEmail: greenfieldAdmin.email,
    adminPassword: seedPassword,
  })
  await activateSchool(platform, riverside.organizationId)
  await activateSchool(platform, greenfield.organizationId)

  const rohan = await actorFor(riversideAdmin.email)
  const fatima = await actorFor(greenfieldAdmin.email)

  const riversideYear = await createAcademicYear(rohan, {
    name: "2026–27",
    startsOn: "2026-04-01",
    endsOn: "2027-03-31",
  })
  const class10 = await createClassSection(rohan, {
    academicYearId: riversideYear.id,
    gradeLabel: "10",
    division: "A",
  })
  const physics = await createSubject(rohan, { name: "Physics", code: "PHY" })
  const maths = await createSubject(rohan, { name: "Mathematics", code: "MAT" })
  const physicsOffering = await createClassSubject(rohan, class10.id, physics.id)
  const mathsOffering = await createClassSubject(rohan, class10.id, maths.id)
  const motion = await createTopic(rohan, {
    subjectId: physics.id,
    ...physicsBank.topic,
  })
  const polynomials = await createTopic(rohan, {
    subjectId: maths.id,
    ...mathsBank.topic,
  })

  const meeraAccount = account("meera.iyer@pariksha.test")
  const aaravAccount = account("aarav.shah@pariksha.test")
  const kavitaAccount = account("kavita.menon@pariksha.test")
  await createPerson(rohan, {
    name: meeraAccount.name,
    email: meeraAccount.email,
    role: "TEACHER",
    password: seedPassword,
  })
  await createPerson(rohan, {
    name: kavitaAccount.name,
    email: kavitaAccount.email,
    role: "EXAM_CONTROLLER",
    password: seedPassword,
  })
  await createPerson(rohan, {
    name: aaravAccount.name,
    email: aaravAccount.email,
    role: "STUDENT",
    password: seedPassword,
    classSectionId: class10.id,
    rollNumber: "14",
  })
  const meeraUser = await getDb().user.findUniqueOrThrow({
    where: { email: meeraAccount.email },
  })
  await assignTeacher(rohan, physicsOffering.id, meeraUser.id)
  await assignTeacher(rohan, mathsOffering.id, meeraUser.id)

  const meera = await actorFor(meeraAccount.email)
  const kavita = await actorFor(kavitaAccount.email)
  const aarav = await actorFor(aaravAccount.email)

  const neelamAccount = account("neelam.shah@pariksha.test")
  const sanaAccount = account("sana.qureshi@pariksha.test")
  await createPerson(rohan, {
    name: neelamAccount.name,
    email: neelamAccount.email,
    role: "PARENT",
    password: seedPassword,
    studentId: aarav.userId,
  })
  await createPerson(rohan, {
    name: sanaAccount.name,
    email: sanaAccount.email,
    role: "INVIGILATOR",
    password: seedPassword,
  })
  await getDb().organizationSettings.update({
    where: { organizationId: riverside.organizationId },
    data: {
      vivaEnabled: true,
      practicalsEnabled: true,
      parentPortalEnabled: true,
    },
  })
  await createViva(meera, {
    classSectionId: class10.id,
    subjectId: physics.id,
    title: "Motion oral check",
    prompts: "State how velocity changes when acceleration is constant. | 2 | velocity acceleration",
  })
  await createPractical(meera, {
    classSectionId: class10.id,
    subjectId: physics.id,
    title: "Distance at constant speed",
    brief: "A body moves at 2 metres per second for 3 seconds. Print the distance.",
    starterCode: "distance = 2 * 3\nprint(distance)",
    expectedOutput: "6",
  })

  for (const item of physicsBank.mcq) {
    await addMcq(meera, physics.id, motion.id, item)
  }
  for (const item of physicsBank.short) {
    await addWritten(meera, physics.id, motion.id, "SHORT", item)
  }
  for (const item of physicsBank.long) {
    await addWritten(meera, physics.id, motion.id, "DESCRIPTIVE", item)
  }
  for (const item of mathsBank.mcq) {
    await addMcq(meera, maths.id, polynomials.id, item)
  }
  for (const item of mathsBank.short) {
    await addWritten(meera, maths.id, polynomials.id, "SHORT", item)
  }
  for (const item of mathsBank.long) {
    await addWritten(meera, maths.id, polynomials.id, "DESCRIPTIVE", item)
  }

  const live = await generatePaper(meera, {
    classSectionId: class10.id,
    subjectId: physics.id,
    topicIds: [motion.id],
    title: "Motion — unit test",
    totalMarks: 20,
    durationMinutes: 30,
    difficulty: "moderate",
    language: "en",
  })
  await submitForReview(meera, live.examId)
  await approveExam(kavita, live.examId)
  await openExam(kavita, live.examId)

  const checkpoint = await generatePaper(meera, {
    classSectionId: class10.id,
    subjectId: physics.id,
    topicIds: [motion.id],
    title: "Motion — checkpoint",
    totalMarks: 15,
    durationMinutes: 20,
    difficulty: "moderate",
    language: "en",
  })
  await submitForReview(meera, checkpoint.examId)
  await approveExam(kavita, checkpoint.examId)
  await openExam(kavita, checkpoint.examId)
  const started = await startAttempt(aarav, checkpoint.examId)
  const script = await getDb().examQuestion.findMany({
    where: { examId: checkpoint.examId },
    orderBy: { sortOrder: "asc" },
    include: {
      questionVersion: { include: { options: { orderBy: { sortOrder: "asc" } } } },
    },
  })
  for (const [index, item] of script.entries()) {
    if (item.questionVersion.type === "MCQ") {
      const correct = item.questionVersion.options.find((option) => option.isCorrect)
      const wrong = item.questionVersion.options.find((option) => !option.isCorrect)
      const chosen = index % 2 === 0 ? correct : wrong
      await saveAnswer(aarav, {
        attemptId: started.attemptId,
        examQuestionId: item.id,
        responseText: "",
        selectedOptionId: chosen?.id ?? null,
      })
    } else if (item.questionVersion.type === "SHORT") {
      await saveAnswer(aarav, {
        attemptId: started.attemptId,
        examQuestionId: item.id,
        responseText: item.questionVersion.answerKey,
        selectedOptionId: null,
      })
    } else {
      await saveAnswer(aarav, {
        attemptId: started.attemptId,
        examQuestionId: item.id,
        responseText:
          "The equations are v = u + at and s = ut + 1/2 at^2. u is initial velocity and a is acceleration. I did not finish the scooter distance.",
        selectedOptionId: null,
      })
    }
  }
  await submitAttempt(aarav, started.attemptId)
  await closeExam(kavita, checkpoint.examId)

  const periodic = await generatePaper(meera, {
    classSectionId: class10.id,
    subjectId: maths.id,
    topicIds: [polynomials.id],
    title: "Polynomials — periodic test",
    totalMarks: 20,
    durationMinutes: 40,
    difficulty: "moderate",
    language: "en",
  })
  await submitForReview(meera, periodic.examId)
  await setProgrammingPaper(rohan, { teacherId: meeraUser.id })
  const programming = await getDb().subject.findFirstOrThrow({
    where: { organizationId: riverside.organizationId, code: "PROG" },
  })
  const folder = await createProject(meera, {
    classSectionId: class10.id,
    subjectId: programming.id,
    title: "Class 10 programming folder",
    brief: "A shared folder for Class 10 A. Open hello.py, then use the chat to ask about it.",
  })
  await postProjectMessage(meera, {
    projectId: folder.projectId,
    body: "Open hello.py in this folder. What does it print?",
  })

  const greenYear = await createAcademicYear(fatima, {
    name: "2026–27",
    startsOn: "2026-06-01",
    endsOn: "2027-03-31",
  })
  const class8 = await createClassSection(fatima, {
    academicYearId: greenYear.id,
    gradeLabel: "8",
    division: "B",
  })
  const science = await createSubject(fatima, { name: "Science", code: "SCI" })
  const scienceOffering = await createClassSubject(fatima, class8.id, science.id)
  const crop = await createTopic(fatima, {
    subjectId: science.id,
    ...scienceBank.topics[0],
  })
  const microbes = await createTopic(fatima, {
    subjectId: science.id,
    ...scienceBank.topics[1],
  })
  const topicIds = [crop.id, microbes.id]
  const josephAccount = account("joseph.mathew@pariksha.test")
  const leelaAccount = account("leela.thomas@pariksha.test")
  await createPerson(fatima, {
    name: josephAccount.name,
    email: josephAccount.email,
    role: "TEACHER",
    password: seedPassword,
  })
  await createPerson(fatima, {
    name: leelaAccount.name,
    email: leelaAccount.email,
    role: "EXAM_CONTROLLER",
    password: seedPassword,
  })
  for (const student of [
    { email: "diya.nair@pariksha.test", rollNumber: "7" },
    { email: "arjun.menon@pariksha.test", rollNumber: "12" },
    { email: "meher.khan@pariksha.test", rollNumber: "18" },
    { email: "kabir.das@pariksha.test", rollNumber: "21" },
  ]) {
    const studentAccount = account(student.email)
    await createPerson(fatima, {
      name: studentAccount.name,
      email: studentAccount.email,
      role: "STUDENT",
      password: seedPassword,
      classSectionId: class8.id,
      rollNumber: student.rollNumber,
    })
  }
  const josephUser = await getDb().user.findUniqueOrThrow({
    where: { email: josephAccount.email },
  })
  await assignTeacher(fatima, scienceOffering.id, josephUser.id)
  const joseph = await actorFor(josephAccount.email)
  for (const item of scienceBank.mcq) {
    await addMcq(joseph, science.id, topicIds[item.topic]!, item)
  }
  for (const item of scienceBank.short) {
    await addWritten(joseph, science.id, topicIds[item.topic]!, "SHORT", item)
  }
  for (const item of scienceBank.long) {
    await addWritten(joseph, science.id, topicIds[item.topic]!, "DESCRIPTIVE", item)
  }
  await setProgrammingPaper(fatima, { teacherId: josephUser.id })
  await generatePaper(joseph, {
    classSectionId: class8.id,
    subjectId: science.id,
    topicIds,
    title: "Crop production and microbes — practice paper",
    totalMarks: 15,
    durationMinutes: 25,
    difficulty: "moderate",
    language: "en",
  })

  console.log("Seeded Riverside Public School and Greenfield Academy.")
}

main()
  .then(() => getDb().$disconnect())
  .catch(async (error) => {
    console.error(error)
    await getDb().$disconnect()
    process.exit(1)
  })
