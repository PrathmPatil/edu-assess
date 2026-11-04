"use client"

import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"

export default function WorkspaceError({
  reset,
}: {
  error: Error
  reset: () => void
}) {
  const router = useRouter()
  return (
    <div role="alert" className="max-w-lg rounded-xl border border-border bg-card p-5">
      <h1 className="font-heading text-2xl">This page did not load</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Answers that were already saved are still on the server. Try the page again.
      </p>
      <div className="mt-4 flex gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Back
        </Button>
        <Button type="button" onClick={reset}>
          Try again
        </Button>
      </div>
    </div>
  )
}
