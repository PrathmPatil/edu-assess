"use client"

import { useState } from "react"
import { createPersonAction } from "@/app/actions"
import { ActionForm, Field, Select, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { ROLE_LABEL } from "@/lib/labels"

const ROLES = [
  "TEACHER",
  "LAB_INSTRUCTOR",
  "EXAM_CONTROLLER",
  "ACADEMIC_COORDINATOR",
  "PRINCIPAL",
  "INVIGILATOR",
  "SCHOOL_ADMIN",
  "STUDENT",
  "PARENT",
] as const

export function PersonForm({
  classes,
  students,
}: {
  classes: { id: string; label: string }[]
  students: { id: string; name: string }[]
}) {
  const [role, setRole] = useState<(typeof ROLES)[number]>("TEACHER")
  return (
    <ActionForm action={createPersonAction} className="grid max-w-lg gap-4">
      <Field label="Name">
        <Input name="name" required minLength={2} className="h-10" autoComplete="name" />
      </Field>
      <Field label="Email">
        <Input name="email" type="email" required className="h-10" autoComplete="off" />
      </Field>
      <Field
        label="Password"
        hint="This pilot does not email the password. Share it with the person yourself. Use at least 8 characters, with a letter and a number."
      >
        <Input name="password" type="text" required minLength={8} className="h-10" autoComplete="new-password" />
      </Field>
      <Field label="Role">
        <Select name="role" value={role} onChange={(event) => setRole(event.target.value as (typeof ROLES)[number])}>
          {ROLES.map((item) => (
            <option key={item} value={item}>
              {ROLE_LABEL[item]}
            </option>
          ))}
        </Select>
      </Field>
      {role === "STUDENT" ? (
        <>
          {classes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Add a class in Academics before you can place a student.</p>
          ) : null}
          <Field label="Class" hint="The student only sees exams opened for this class.">
            <Select name="classSectionId" required defaultValue="" disabled={classes.length === 0}>
              <option value="" disabled>
                Choose a class
              </option>
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Roll number">
            <Input name="rollNumber" required className="h-10" />
          </Field>
        </>
      ) : null}
      {role === "PARENT" ? (
        <Field label="Child" hint="This parent can open that student’s published results, and nothing else.">
          <Select name="studentId" required defaultValue={students[0]?.id ?? ""}>
            {students.length === 0 ? <option value="">Enrol a student first</option> : null}
            {students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <SubmitButton pendingLabel="Adding…">Add person</SubmitButton>
    </ActionForm>
  )
}
