import { RecordFilters } from "@/components/record-filters"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { listAudit } from "@/server/services/platform"
import { formatWhen } from "@/lib/format"

export async function AuditList() {
  const actor = await requireActor()
  let failure: string | null = null
  let rows: Awaited<ReturnType<typeof listAudit>> = []
  try {
    rows = await listAudit(actor)
  } catch (error) {
    if (error instanceof AppError) failure = error.message
    else throw error
  }
  if (failure) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Audit is not available</AlertTitle>
        <AlertDescription>{failure}</AlertDescription>
      </Alert>
    )
  }
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No audited actions yet. School suspension, role changes, mark changes, and result publication are recorded here.
      </p>
    )
  }
  return (
    <RecordFilters
      listTag="ol"
      groupLabel="Action"
      placeholder="Person, action, or reason"
      items={rows.map((row) => {
        const when = formatWhen(row.createdAt)
        const detail = `${row.actor.name}${row.organization ? ` · ${row.organization.name}` : ""}${row.reason ? ` · ${row.reason}` : ""}`
        return {
          id: row.id,
          text: `${row.action} ${detail} ${when}`,
          group: row.action,
          content: (
            <li className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">{row.action}</p>
                <time className="text-xs text-muted-foreground" dateTime={row.createdAt.toISOString()}>
                  {when}
                </time>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
            </li>
          ),
        }
      })}
    />
  )
}
