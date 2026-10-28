"use client"

export default function WorkspaceError({
  reset,
}: {
  error: Error
  reset: () => void
}) {
  return (
    <div role="alert" className="max-w-lg rounded-xl border border-border bg-card p-5">
      <h1 className="font-heading text-2xl">This page did not load</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Answers that were already saved are still on the server. Try the page again.
      </p>
      <button
        type="button"
        className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground"
        onClick={reset}
      >
        Try again
      </button>
    </div>
  )
}
