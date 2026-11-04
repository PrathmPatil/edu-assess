import { Suspense } from "react"
import { BackLink } from "@/components/back-link"
import { SchoolForm } from "@/components/school-form"

export const metadata = { title: "New school" }

export default function NewSchoolPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <div className="max-w-xl space-y-4">
        <BackLink href="/platform">Back to schools</BackLink>
        <h1 className="font-heading text-3xl">Create a school</h1>
        <p className="text-sm text-muted-foreground">
          The school starts in pending setup. Its admin can arrange classes before you activate exams.
        </p>
        <SchoolForm />
      </div>
    </Suspense>
  )
}
