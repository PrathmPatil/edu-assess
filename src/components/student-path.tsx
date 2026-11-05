const PATHS = {
  school: [
    { label: "Add the class", detail: "Academics needs a year and a class, such as Class 8 B, before a student can join it." },
    { label: "Add the student", detail: "People, then Add person, then Student. Choose that class and a roll number. Share the email and password yourself." },
    { label: "The class sits the paper", detail: "Opening or scheduling an exam for that class notifies every enrolled student. They sign in and start it from Assessments." },
    { label: "Results come later", detail: "A student sees marks only after the school publishes them." },
  ],
  student: [
    { label: "Your class", detail: "The school admin created this sign-in and placed you in one class. You do not add yourself." },
    { label: "When a paper opens", detail: "You do not see a draft. A notice arrives when the sitting is scheduled or open for your class." },
    { label: "Sit and submit", detail: "Start the paper, answer, and submit before the clock ends. Answers stay on the server." },
    { label: "Results", detail: "Submitted work stays hidden until the school publishes the result." },
  ],
} as const

export function StudentPath({ audience }: { audience: keyof typeof PATHS }) {
  const steps = PATHS[audience]
  return (
    <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((step, index) => (
        <li key={step.label} className="rounded-xl border border-border bg-card px-3 py-3">
          <p className="text-xs text-primary">{index + 1}</p>
          <p className="mt-1 font-medium">{step.label}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{step.detail}</p>
        </li>
      ))}
    </ol>
  )
}
