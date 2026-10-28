import { Suspense } from "react"
import {
  assignTeacherAction,
  createClassAction,
  createSubjectAction,
  createTopicAction,
  createYearAction,
  enrollAction,
  importSyllabusAction,
  offerSubjectAction,
} from "@/app/actions"
import { ActionForm, Field, Select, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { classLabel } from "@/lib/labels"
import { formatDate } from "@/lib/format"
import { requireActor } from "@/server/auth"
import { roleHas } from "@/server/permissions"
import { getWorkspace } from "@/server/services/academic"
import { listSyllabusDocuments } from "@/server/services/syllabus"

export const metadata = { title: "Academics" }

export default function AcademicsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading academics…</p>}>
      <Academics />
    </Suspense>
  )
}

async function Academics() {
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  const workspace = await getWorkspace(actor)
  const canEdit = workspace.canManageAcademics
  const canEnroll = roleHas(actor.role, "enrollment.manage")
  const { years, classes, subjects, offerings, enrollments, topics, teachers, students } = workspace
  const documents = await listSyllabusDocuments(actor)

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-3xl">Academics</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Years, classes, subjects, and who teaches them. A teacher only sees the classes assigned here.
        </p>
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Years</h2>
          {years.length === 0 ? (
            <p className="text-sm text-muted-foreground">No academic year yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {years.map((year) => (
                <li key={year.id} className="rounded-lg border border-border bg-card px-3 py-2">
                  {year.name}
                  {year.isCurrent ? " · current" : ""} · {formatDate(year.startsOn)} – {formatDate(year.endsOn)}
                </li>
              ))}
            </ul>
          )}
        </div>
        {canEdit ? (
          <ActionForm action={createYearAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">Add a year</h2>
            <Field label="Name">
              <Input name="name" required className="h-10" placeholder="2026–27" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Starts">
                <Input name="startsOn" type="date" required className="h-10" />
              </Field>
              <Field label="Ends">
                <Input name="endsOn" type="date" required className="h-10" />
              </Field>
            </div>
            <SubmitButton pendingLabel="Adding…">Add year</SubmitButton>
          </ActionForm>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Classes</h2>
          {classes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No class yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {classes.map((item) => (
                <li key={item.id} className="rounded-lg border border-border bg-card px-3 py-2">
                  {classLabel(item.gradeLabel, item.division)} · {item.academicYear.name}
                </li>
              ))}
            </ul>
          )}
        </div>
        {canEdit ? (
          <ActionForm action={createClassAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">Add a class</h2>
            <Field label="Academic year">
              <Select name="academicYearId" required defaultValue={years[0]?.id ?? ""}>
                {years.length === 0 ? <option value="">Add a year first</option> : null}
                {years.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Grade">
                <Input name="gradeLabel" required className="h-10" placeholder="10" />
              </Field>
              <Field label="Division">
                <Input name="division" required className="h-10" placeholder="A" />
              </Field>
            </div>
            <SubmitButton pendingLabel="Adding…">Add class</SubmitButton>
          </ActionForm>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Subjects</h2>
          {subjects.length === 0 ? (
            <p className="text-sm text-muted-foreground">No subject yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {subjects.map((subject) => (
                <li key={subject.id} className="rounded-lg border border-border bg-card px-3 py-2">
                  {subject.name} · {subject.code}
                </li>
              ))}
            </ul>
          )}
        </div>
        {canEdit ? (
          <ActionForm action={createSubjectAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">Add a subject</h2>
            <Field label="Name">
              <Input name="name" required className="h-10" placeholder="Physics" />
            </Field>
            <Field label="Code">
              <Input name="code" required className="h-10" placeholder="PHY" />
            </Field>
            <SubmitButton pendingLabel="Adding…">Add subject</SubmitButton>
          </ActionForm>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-xl">Offered to a class</h2>
        {offerings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No class is offering a subject yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {offerings.map((offering) => (
              <li key={offering.id} className="rounded-lg border border-border bg-card px-3 py-2">
                {classLabel(offering.classSection.gradeLabel, offering.classSection.division)} · {offering.subject.name}
                <span className="text-muted-foreground">
                  {" "}
                  ·{" "}
                  {offering.teacherAssignments.length
                    ? offering.teacherAssignments.map((row) => row.user.name).join(", ")
                    : "No teacher yet"}
                </span>
              </li>
            ))}
          </ul>
        )}
        {canEdit ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <ActionForm action={offerSubjectAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
              <h3 className="font-medium">Offer a subject</h3>
              <Field label="Class">
                <Select name="classSectionId" required defaultValue={classes[0]?.id ?? ""}>
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {classLabel(item.gradeLabel, item.division)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Subject">
                <Select name="subjectId" required defaultValue={subjects[0]?.id ?? ""}>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <SubmitButton pendingLabel="Offering…">Offer subject</SubmitButton>
            </ActionForm>
            <ActionForm action={assignTeacherAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
              <h3 className="font-medium">Assign a teacher</h3>
              <Field label="Class subject">
                <Select name="classSubjectId" required defaultValue={offerings[0]?.id ?? ""}>
                  {offerings.map((offering) => (
                    <option key={offering.id} value={offering.id}>
                      {classLabel(offering.classSection.gradeLabel, offering.classSection.division)} · {offering.subject.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Teacher">
                <Select name="teacherId" required defaultValue={teachers[0]?.id ?? ""}>
                  {teachers.length === 0 ? <option value="">Add a teacher first</option> : null}
                  {teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <SubmitButton pendingLabel="Assigning…">Assign teacher</SubmitButton>
            </ActionForm>
          </div>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Enrolment</h2>
          {enrollments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No student is enrolled yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {enrollments.map((row) => (
                <li key={row.id} className="rounded-lg border border-border bg-card px-3 py-2">
                  {row.student.name} · roll {row.rollNumber} · {classLabel(row.classSection.gradeLabel, row.classSection.division)}
                </li>
              ))}
            </ul>
          )}
        </div>
        {canEnroll ? (
          <ActionForm action={enrollAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">Enrol a student</h2>
            <Field label="Student">
              <Select name="studentId" required defaultValue={students[0]?.id ?? ""}>
                {students.length === 0 ? <option value="">Add a student first</option> : null}
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Class">
              <Select name="classSectionId" required defaultValue={classes[0]?.id ?? ""}>
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {classLabel(item.gradeLabel, item.division)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Roll number">
              <Input name="rollNumber" required className="h-10" />
            </Field>
            <SubmitButton pendingLabel="Enrolling…">Enrol</SubmitButton>
          </ActionForm>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Syllabus</h2>
          {topics.length === 0 ? (
            <p className="text-sm text-muted-foreground">No chapters yet. Papers are generated from these.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {topics.map((topic) => (
                <li key={topic.id} className="rounded-lg border border-border bg-card px-3 py-2">
                  {topic.chapter} · {topic.title}
                  <span className="block text-muted-foreground">{topic.learningOutcome}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {canEdit ? (
          <ActionForm action={createTopicAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">Add a chapter</h2>
            <Field label="Subject">
              <Select name="subjectId" required defaultValue={subjects[0]?.id ?? ""}>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Chapter">
              <Input name="chapter" required className="h-10" placeholder="Motion" />
            </Field>
            <Field label="Topic">
              <Input name="title" required className="h-10" placeholder="Equations of motion" />
            </Field>
            <Field label="Learning outcome">
              <Textarea name="learningOutcome" required minLength={8} className="min-h-20" />
            </Field>
            <SubmitButton pendingLabel="Adding…">Add chapter</SubmitButton>
          </ActionForm>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Uploaded syllabi</h2>
          {documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Paste a syllabus and each chapter heading becomes a topic the paper generator can use.
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {documents.map((document) => (
                <li key={document.id} className="rounded-lg border border-border bg-card px-3 py-2">
                  {document.title}
                  <span className="block text-muted-foreground">{document.subject.name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {canEdit ? (
          <ActionForm action={importSyllabusAction} className="grid gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-heading text-xl">Paste a syllabus</h2>
            <Field label="Subject">
              <Select name="subjectId" required defaultValue={subjects[0]?.id ?? ""}>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Title">
              <Input name="title" required minLength={3} className="h-10" placeholder="Class 10 Physics 2026–27" />
            </Field>
            <Field label="Text" hint="Start each chapter with a line like “Chapter 1 Motion” or “1. Motion”.">
              <Textarea name="body" required minLength={20} className="min-h-36" />
            </Field>
            <SubmitButton pendingLabel="Reading…">Add chapters</SubmitButton>
          </ActionForm>
        ) : null}
      </section>
    </div>
  )
}
