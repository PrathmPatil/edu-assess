import Link from "next/link"
import { Suspense } from "react"
import { Field, Select } from "@/components/forms"
import { RecordFilters } from "@/components/record-filters"
import { JsonForm } from "@/components/json-form"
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
  const canInvite = workspace.canManagePeople
  const canEnroll = roleHas(actor.role, "enrollment.manage")
  const { years, classes, subjects, offerings, enrollments, topics, teachers, students } = workspace
  const teacherRows = [...new Map(teachers.map((teacher) => [teacher.id, teacher])).values()]
  const documents = await listSyllabusDocuments(actor)

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-3xl">Academics</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Years, classes, subjects, and who teaches them. A teacher only sees the classes assigned here.
        </p>
        <p className="mt-2 text-sm">
          <Link href="/school/programming" className="text-primary">
            Programming Language
          </Link>{" "}
          holds the Class 9 and Class 10 practice paper.
        </p>
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Years</h2>
          {years.length === 0 ? (
            <p className="text-sm text-muted-foreground">No academic year yet.</p>
          ) : (
            <RecordFilters
              placeholder="Year"
              columns={["Year", "Starts", "Ends", "State"]}
              items={years.map((year) => {
                return {
                  id: year.id,
                  text: `${year.name} ${formatDate(year.startsOn)} ${formatDate(year.endsOn)}`,
                  status: year.isCurrent ? "Current" : "Other",
                  content: (
                    <tr className="border-b border-border/70 last:border-0">
                      <td className="whitespace-nowrap px-3 py-3">{year.name}</td>
                      <td className="whitespace-nowrap px-3 py-3">{formatDate(year.startsOn)}</td>
                      <td className="whitespace-nowrap px-3 py-3">{formatDate(year.endsOn)}</td>
                      <td className="whitespace-nowrap px-3 py-3">{year.isCurrent ? "Current" : "Other"}</td>
                    </tr>
                  ),
                }
              })}
            />
          )}
        </div>
        {canEdit ? (
          <JsonForm kind="year" className="grid gap-3 rounded-xl border border-border bg-card p-4" submitLabel="Add year" pendingLabel="Adding…">
            <h2 className="font-heading text-xl">Add a year</h2>
            <Field name="name" label="Name">
              <Input name="name" className="h-10" placeholder="2026–27" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field name="startsOn" label="Starts">
                <Input name="startsOn" type="date" className="h-10" />
              </Field>
              <Field name="endsOn" label="Ends">
                <Input name="endsOn" type="date" className="h-10" />
              </Field>
            </div>
          </JsonForm>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Classes</h2>
          {classes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No class yet.</p>
          ) : (
            <RecordFilters
              groupLabel="Year"
              placeholder="Class or year"
              columns={["Class", "Year"]}
              items={classes.map((item) => {
                const label = classLabel(item.gradeLabel, item.division)
                return {
                  id: item.id,
                  text: `${label} ${item.academicYear.name}`,
                  group: item.academicYear.name,
                  content: (
                    <tr className="border-b border-border/70 last:border-0">
                      <td className="whitespace-nowrap px-3 py-3">{label}</td>
                      <td className="whitespace-nowrap px-3 py-3">{item.academicYear.name}</td>
                    </tr>
                  ),
                }
              })}
            />
          )}
        </div>
        {canEdit ? (
          <JsonForm kind="class" className="grid gap-3 rounded-xl border border-border bg-card p-4" submitLabel="Add class" pendingLabel="Adding…">
            <h2 className="font-heading text-xl">Add a class</h2>
            <Field name="academicYearId" label="Academic year">
              <Select name="academicYearId" defaultValue={years[0]?.id ?? ""}>
                {years.length === 0 ? <option value="">Add a year first</option> : null}
                {years.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field name="gradeLabel" label="Grade">
                <Input name="gradeLabel" className="h-10" placeholder="10" />
              </Field>
              <Field name="division" label="Division">
                <Input name="division" className="h-10" placeholder="A" />
              </Field>
            </div>
          </JsonForm>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Subjects</h2>
          {subjects.length === 0 ? (
            <p className="text-sm text-muted-foreground">No subject yet.</p>
          ) : (
            <RecordFilters
              placeholder="Subject or code"
              columns={["Subject", "Code"]}
              items={subjects.map((subject) => ({
                id: subject.id,
                text: `${subject.name} ${subject.code}`,
                content: (
                  <tr className="border-b border-border/70 last:border-0">
                    <td className="whitespace-nowrap px-3 py-3">{subject.name}</td>
                    <td className="whitespace-nowrap px-3 py-3">{subject.code}</td>
                  </tr>
                ),
              }))}
            />
          )}
        </div>
        {canEdit ? (
          <JsonForm kind="subject" className="grid gap-3 rounded-xl border border-border bg-card p-4" submitLabel="Add subject" pendingLabel="Adding…">
            <h2 className="font-heading text-xl">Add a subject</h2>
            <Field name="name" label="Name">
              <Input name="name" className="h-10" placeholder="Physics" />
            </Field>
            <Field name="code" label="Code">
              <Input name="code" className="h-10" placeholder="PHY" />
            </Field>
          </JsonForm>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Teachers</h2>
          {teacherRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No teacher yet. Add one here, then assign them to a class subject.
            </p>
          ) : (
            <RecordFilters
              placeholder="Teacher name or email"
              columns={["Teacher", "Email"]}
              items={teacherRows.map((teacher) => ({
                id: teacher.id,
                text: `${teacher.name} ${teacher.email}`,
                content: (
                  <tr className="border-b border-border/70 last:border-0">
                    <td className="whitespace-nowrap px-3 py-3">{teacher.name}</td>
                    <td className="whitespace-nowrap px-3 py-3">{teacher.email}</td>
                  </tr>
                ),
              }))}
            />
          )}
        </div>
        {canInvite ? (
          <JsonForm kind="newTeacher" className="grid gap-3 rounded-xl border border-border bg-card p-4" submitLabel="Add teacher" pendingLabel="Adding…">
            <h2 className="font-heading text-xl">Add a teacher</h2>
            <Field name="name" label="Name">
              <Input name="name" className="h-10" placeholder="Meera Iyer" autoComplete="name" />
            </Field>
            <Field name="email" label="Email">
              <Input name="email" type="email" className="h-10" placeholder="meera@school.edu" autoComplete="off" />
            </Field>
            <Field name="password" label="Temporary password" hint="At least 8 characters, with a letter and a number. Share it directly.">
              <Input name="password" type="password" className="h-10" autoComplete="new-password" />
            </Field>
          </JsonForm>
        ) : (
          <p className="text-sm text-muted-foreground">A school admin adds teacher accounts. You can assign a teacher who is already on the list.</p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-xl">Offered to a class</h2>
        {offerings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No class is offering a subject yet.</p>
        ) : (
          <RecordFilters
            groupLabel="Subject"
            placeholder="Class, subject, or teacher"
            columns={["Class", "Subject", "Teacher"]}
            items={offerings.map((offering) => {
              const label = classLabel(offering.classSection.gradeLabel, offering.classSection.division)
              const teachers = offering.teacherAssignments.length
                ? offering.teacherAssignments.map((row) => row.user.name).join(", ")
                : "No teacher yet"
              return {
                id: offering.id,
                text: `${label} ${offering.subject.name} ${teachers}`,
                group: offering.subject.name,
                status: offering.teacherAssignments.length ? "Teacher assigned" : "No teacher",
                content: (
                  <tr className="border-b border-border/70 last:border-0">
                    <td className="whitespace-nowrap px-3 py-3">{label}</td>
                    <td className="whitespace-nowrap px-3 py-3">{offering.subject.name}</td>
                    <td className="px-3 py-3">{teachers}</td>
                  </tr>
                ),
              }
            })}
          />
        )}
        {canEdit ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <JsonForm kind="offering" className="grid gap-3 rounded-xl border border-border bg-card p-4" submitLabel="Offer subject" pendingLabel="Offering…">
              <h3 className="font-medium">Offer a subject</h3>
              <Field name="classSectionId" label="Class">
                <Select name="classSectionId" defaultValue={classes[0]?.id ?? ""}>
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {classLabel(item.gradeLabel, item.division)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field name="subjectId" label="Subject">
                <Select name="subjectId" defaultValue={subjects[0]?.id ?? ""}>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </JsonForm>
            <JsonForm kind="teacher" className="grid gap-3 rounded-xl border border-border bg-card p-4" submitLabel="Assign teacher" pendingLabel="Assigning…">
              <h3 className="font-medium">Assign a teacher</h3>
              <Field name="classSubjectId" label="Class subject">
                <Select name="classSubjectId" defaultValue={offerings[0]?.id ?? ""}>
                  {offerings.map((offering) => (
                    <option key={offering.id} value={offering.id}>
                      {classLabel(offering.classSection.gradeLabel, offering.classSection.division)} · {offering.subject.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field name="teacherId" label="Teacher">
                <Select name="teacherId" defaultValue={teacherRows[0]?.id ?? ""}>
                  {teacherRows.length === 0 ? <option value="">No teacher yet</option> : null}
                  {teacherRows.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </JsonForm>
          </div>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Enrolment</h2>
          <p className="text-sm text-muted-foreground">
            New students are added under People, which also places them in a class. Use this form when the account already exists and still needs a class. A student can be in one class for the year. Opening an exam assigns it to everyone in that class.
          </p>
          {enrollments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No student is enrolled yet.</p>
          ) : (
            <RecordFilters
              groupLabel="Class"
              placeholder="Student, roll, or class"
              columns={["Student", "Roll", "Class"]}
              items={enrollments.map((row) => {
                const label = classLabel(row.classSection.gradeLabel, row.classSection.division)
                return {
                  id: row.id,
                  text: `${row.student.name} ${row.rollNumber} ${label}`,
                  group: label,
                  content: (
                    <tr className="border-b border-border/70 last:border-0">
                      <td className="whitespace-nowrap px-3 py-3">{row.student.name}</td>
                      <td className="whitespace-nowrap px-3 py-3">{row.rollNumber}</td>
                      <td className="whitespace-nowrap px-3 py-3">{label}</td>
                    </tr>
                  ),
                }
              })}
            />
          )}
        </div>
        {canEnroll ? (
          <JsonForm kind="enrolment" className="grid gap-3 rounded-xl border border-border bg-card p-4" submitLabel="Enrol" pendingLabel="Enrolling…">
            <h2 className="font-heading text-xl">Enrol a student</h2>
            <Field name="studentId" label="Student">
              <Select name="studentId" defaultValue={students[0]?.id ?? ""}>
                {students.length === 0 ? <option value="">Add a student first</option> : null}
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field name="classSectionId" label="Class">
              <Select name="classSectionId" defaultValue={classes[0]?.id ?? ""}>
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {classLabel(item.gradeLabel, item.division)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field name="rollNumber" label="Roll number">
              <Input name="rollNumber" className="h-10" />
            </Field>
          </JsonForm>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="font-heading text-xl">Syllabus</h2>
          {topics.length === 0 ? (
            <p className="text-sm text-muted-foreground">No chapters yet. Papers are generated from these.</p>
          ) : (
            <RecordFilters
              placeholder="Chapter or outcome"
              columns={["Chapter", "Topic", "Outcome"]}
              items={topics.map((topic) => ({
                id: topic.id,
                text: `${topic.chapter} ${topic.title} ${topic.learningOutcome}`,
                content: (
                  <tr className="border-b border-border/70 last:border-0">
                    <td className="whitespace-nowrap px-3 py-3">{topic.chapter}</td>
                    <td className="whitespace-nowrap px-3 py-3">{topic.title}</td>
                    <td className="px-3 py-3 text-muted-foreground">{topic.learningOutcome}</td>
                  </tr>
                ),
              }))}
            />
          )}
        </div>
        {canEdit ? (
          <JsonForm kind="topic" className="grid gap-3 rounded-xl border border-border bg-card p-4" submitLabel="Add chapter" pendingLabel="Adding…">
            <h2 className="font-heading text-xl">Add a chapter</h2>
            <Field name="subjectId" label="Subject">
              <Select name="subjectId" defaultValue={subjects[0]?.id ?? ""}>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field name="chapter" label="Chapter">
              <Input name="chapter" className="h-10" placeholder="Motion" />
            </Field>
            <Field name="title" label="Topic">
              <Input name="title" className="h-10" placeholder="Equations of motion" />
            </Field>
            <Field name="learningOutcome" label="Learning outcome">
              <Textarea name="learningOutcome" className="min-h-20" />
            </Field>
          </JsonForm>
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
            <RecordFilters
              groupLabel="Subject"
              placeholder="Syllabus title"
              columns={["Syllabus", "Subject"]}
              items={documents.map((document) => ({
                id: document.id,
                text: `${document.title} ${document.subject.name}`,
                group: document.subject.name,
                content: (
                  <tr className="border-b border-border/70 last:border-0">
                    <td className="px-3 py-3">{document.title}</td>
                    <td className="whitespace-nowrap px-3 py-3">{document.subject.name}</td>
                  </tr>
                ),
              }))}
            />
          )}
        </div>
        {canEdit ? (
          <JsonForm kind="syllabus" className="grid gap-3 rounded-xl border border-border bg-card p-4" submitLabel="Add chapters" pendingLabel="Reading…">
            <h2 className="font-heading text-xl">Paste a syllabus</h2>
            <Field name="subjectId" label="Subject">
              <Select name="subjectId" defaultValue={subjects[0]?.id ?? ""}>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field name="title" label="Title">
              <Input name="title" className="h-10" placeholder="Class 10 Physics 2026–27" />
            </Field>
            <Field name="body" label="Text" hint="Start each chapter with a line like “Chapter 1 Motion” or “1. Motion”.">
              <Textarea name="body" className="min-h-36" />
            </Field>
          </JsonForm>
        ) : null}
      </section>
    </div>
  )
}
