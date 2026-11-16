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
      groupLabel="Action"
      placeholder="Person, action, or reason"
      columns={["Action", "Person", "When", "Reason"]}
      items={rows.map((row) => {
        const when = formatWhen(row.createdAt)
        return {
          id: row.id,
          text: `${row.action} ${row.actor.name} ${row.organization?.name ?? ""} ${row.reason} ${when}`,
          group: row.action,
          content: (
            <tr className="border-b border-border/70 last:border-0">
              <td className="whitespace-nowrap px-3 py-3 font-medium">{row.action}</td>
              <td className="whitespace-nowrap px-3 py-3">
                {row.actor.name}
                {row.organization ? <span className="block text-xs text-muted-foreground">{row.organization.name}</span> : null}
              </td>
              <td className="whitespace-nowrap px-3 py-3">
                <time dateTime={row.createdAt.toISOString()}>{when}</time>
              </td>
              <td className="px-3 py-3 text-muted-foreground">{row.reason || "—"}</td>
            </tr>
          ),
        }
      })}
    />
  )
}
