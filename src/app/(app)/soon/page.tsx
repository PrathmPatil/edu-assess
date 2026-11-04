import { BackLink } from "@/components/back-link"

export const metadata = { title: "Workspace" }

export default function SoonPage() {
  return (
    <div className="flex max-w-lg flex-col items-start gap-4">
      <h1 className="font-heading text-3xl">This desk is not in this release</h1>
      <p className="text-muted-foreground leading-7">
        Support auditors still need a school-scoped grant. Invigilators, parents, viva, and practicals are available once the school turns them on and the person holds that role.
      </p>
      <BackLink href="/">Back to Pariksha</BackLink>
    </div>
  )
}
