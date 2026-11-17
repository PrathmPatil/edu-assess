"use client"

import Link from "next/link"
import { useCallback, useState } from "react"
import { useActionState } from "react"
import { useRouter } from "next/navigation"
import { createTopicAction } from "@/app/actions"
import { Field, FieldErrorContext, Select, SubmitButton } from "@/components/forms"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { ActionState } from "@/server/action"

const EMPTY_FIELD_ERRORS: Record<string, string> = {}

export function QuestionBankActions({ subjects }: { subjects: { id: string; name: string }[] }) {
  const [notice, setNotice] = useState("")
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {subjects.length > 0 ? <AddChapterDialog subjects={subjects} onAdded={() => setNotice("Chapter added.")} /> : null}
        <Button nativeButton={false} render={<Link href="/teach/questions/new" />} className="h-10 px-4">
          New question
        </Button>
      </div>
      {notice ? (
        <p role="status" className="text-sm text-primary">
          {notice}
        </p>
      ) : null}
    </div>
  )
}

function AddChapterDialog({
  subjects,
  onAdded,
}: {
  subjects: { id: string; name: string }[]
  onAdded: () => void
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const action = useCallback(
    async (state: ActionState, formData: FormData) => {
      const result = await createTopicAction(state, formData)
      if (result?.topic) {
        onAdded()
        setFormKey((key) => key + 1)
        setOpen(false)
        router.refresh()
      }
      return result
    },
    [onAdded, router],
  )
  const [state, formAction] = useActionState(action, null)
  const fieldErrors = state?.fieldErrors ?? EMPTY_FIELD_ERRORS

  return (
    <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger render={<Button variant="outline" className="h-10 px-4" />}>Add Chapter</DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add a chapter</DialogTitle>
            <DialogDescription>Chapters group the questions a paper can include.</DialogDescription>
          </DialogHeader>
          <form key={formKey} action={formAction} className="grid gap-3">
            <FieldErrorContext.Provider value={fieldErrors}>
              <Field label="Subject" name="subjectId">
                <Select name="subjectId" defaultValue={subjects[0]?.id}>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Chapter" name="chapter">
                <Input name="chapter" required className="h-10" />
              </Field>
              <Field label="Topic" name="title">
                <Input name="title" required className="h-10" />
              </Field>
              <Field label="Learning outcome" name="learningOutcome">
                <Textarea name="learningOutcome" required minLength={8} className="min-h-20" />
              </Field>
            </FieldErrorContext.Provider>
            {state?.error && Object.keys(fieldErrors).length === 0 ? (
              <p role="alert" className="text-sm text-destructive">
                {state.error}
              </p>
            ) : null}
            <SubmitButton pendingLabel="Adding…">Add chapter</SubmitButton>
          </form>
        </DialogContent>
    </Dialog>
  )
}
