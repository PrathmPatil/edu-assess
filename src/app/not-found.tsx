import { BackLink } from "@/components/back-link"

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-lg flex-col items-start gap-4 px-4 py-20">
      <h1 className="font-heading text-3xl">That page is not in this workspace</h1>
      <p className="text-muted-foreground">
        The record may belong to another school, or the address is wrong.
      </p>
      <BackLink href="/">Back to Pariksha</BackLink>
    </main>
  )
}
