"use client"

import { useState } from "react"
import { Field, Select } from "@/components/forms"

export function OfferingPicker({
  offerings,
}: {
  offerings: { id: string; classSectionId: string; subjectId: string; label: string }[]
}) {
  const first = offerings[0]
  const [value, setValue] = useState(first ? `${first.classSectionId}|${first.subjectId}` : "")
  const [classSectionId, subjectId] = value.split("|")
  return (
    <>
      <Field label="Class and subject">
        <Select value={value} onChange={(event) => setValue(event.target.value)} aria-label="Class and subject">
          {offerings.map((row) => (
            <option key={row.id} value={`${row.classSectionId}|${row.subjectId}`}>
              {row.label}
            </option>
          ))}
        </Select>
      </Field>
      <input type="hidden" name="classSectionId" value={classSectionId ?? ""} />
      <input type="hidden" name="subjectId" value={subjectId ?? ""} />
    </>
  )
}
