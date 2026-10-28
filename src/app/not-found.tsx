import Link from "next/link"

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-4 py-20">
      <h1 className="font-heading text-3xl">That page is not in this workspace</h1>
      <p className="mt-3 text-muted-foreground">
        The record may belong to another school, or the address is wrong.
      </p>
      <Link href="/" className="mt-4 inline-block text-sm text-primary underline">
        Back to Pariksha
      </Link>
    </main>
  )
}
