import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { Button } from "@/components/ui/button"
import { homeForRole } from "@/lib/labels"
import { getActor } from "@/server/auth"

export default function HomePage() {
  return (
    <Suspense fallback={<Landing />}>
      <Gate />
    </Suspense>
  )
}

async function Gate() {
  const actor = await getActor()
  if (actor) redirect(homeForRole(actor.role))
  return <Landing />
}

function Landing() {
  return (
    <div className="ruled min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-6">
        <p className="font-heading text-2xl text-primary">Pariksha</p>
        <Button nativeButton={false} render={<Link href="/login" />} className="h-10 px-4">
          Sign in
        </Button>
      </header>
      <main className="mx-auto grid max-w-5xl gap-10 px-4 py-8 md:grid-cols-[1.3fr_0.7fr] md:py-16">
        <div>
          <p className="text-sm font-medium tracking-wide text-primary uppercase">
            Examination workspace
          </p>
          <h1 className="mt-3 max-w-xl font-heading text-5xl leading-tight text-balance">
            From the syllabus to a published result, inside one school.
          </h1>
          <p className="mt-4 max-w-xl text-lg leading-8 text-muted-foreground">
            A teacher drafts the paper. A validator checks the marks, the options, and the answer key. An examination controller approves it. Students sit it on a server-side clock. Marks are not released until a person signs them off.
          </p>
          <div className="mt-6 flex gap-3">
            <Button nativeButton={false} render={<Link href="/login" />} className="h-10 px-4">
              Open a workspace
            </Button>
          </div>
        </div>
        <ol className="space-y-3">
          {[
            ["1", "Draft", "Questions are chosen from the school’s own bank, or flagged as syllabus drafts."],
            ["2", "Approve", "The controller freezes the paper. A published version does not change underneath a student."],
            ["3", "Sit", "Objective items mark from the key. Longer answers stay suggestions until a teacher confirms them."],
            ["4", "Release", "Another school cannot see the script. Results stay hidden until publication."],
          ].map(([step, title, copy]) => (
            <li key={step} className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">Step {step}</p>
              <p className="font-heading text-xl">{title}</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{copy}</p>
            </li>
          ))}
        </ol>
      </main>
    </div>
  )
}
