"use client"

import { cancelExamAction } from "@/app/actions"
import { ActionForm, Field, SubmitButton } from "@/components/forms"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"

export function CancelExam({ examId }: { examId: string }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border px-4 py-3">
      <div className="max-w-xl">
        <h2 className="font-medium">Cancel this exam</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Opening and scheduling stay in the card above. Cancel only if this paper should not be held. A live exam is closed, not cancelled.
        </p>
      </div>
      <Dialog>
        <DialogTrigger
          render={<Button variant="outline" className="h-10 text-destructive" />}
        >
          Cancel this exam
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel this exam</DialogTitle>
            <DialogDescription>
              The paper leaves the board and students will not sit it. This cannot be undone from here.
            </DialogDescription>
          </DialogHeader>
          <ActionForm action={cancelExamAction} className="grid gap-3">
            <input type="hidden" name="examId" value={examId} />
            <Field label="Reason" name="reason" hint="At least 8 characters.">
              <Textarea name="reason" required minLength={8} className="min-h-20" />
            </Field>
            <SubmitButton variant="destructive" pendingLabel="Cancelling…">
              Cancel exam
            </SubmitButton>
          </ActionForm>
        </DialogContent>
      </Dialog>
    </section>
  )
}
