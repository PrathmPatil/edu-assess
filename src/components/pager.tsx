"use client"

export const PAGE_SIZE = 10

export function pageWindow<T>(rows: T[], page: number) {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(Math.max(page, 0), pages - 1)
  const start = rows.length === 0 ? 0 : current * PAGE_SIZE
  return {
    pages,
    current,
    rows: rows.slice(start, start + PAGE_SIZE),
    from: rows.length === 0 ? 0 : start + 1,
    to: Math.min(start + PAGE_SIZE, rows.length),
  }
}

export function Pager({
  page,
  pages,
  onPage,
}: {
  page: number
  pages: number
  onPage: (page: number) => void
}) {
  if (pages <= 1) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        Page {page + 1} of {pages}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          className="h-10 rounded-lg border border-border px-3 text-sm disabled:opacity-40"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="h-10 rounded-lg border border-border px-3 text-sm disabled:opacity-40"
          disabled={page >= pages - 1}
          onClick={() => onPage(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  )
}
