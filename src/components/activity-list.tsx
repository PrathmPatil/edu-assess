import { RecordFilters } from "@/components/record-filters"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { formatWhen } from "@/lib/format"
import { requireActor } from "@/server/auth"
import { listRequestLogs } from "@/server/access-log"
import { AppError } from "@/server/errors"

function statusVariant(code: number) {
  if (code >= 500) return "destructive" as const
  if (code >= 400) return "outline" as const
  if (code >= 300) return "secondary" as const
  return "default" as const
}

function statusLabel(status: string) {
  switch (status) {
    case "OK":
      return "OK"
    case "REDIRECT":
      return "Redirect"
    case "UNAUTHENTICATED":
      return "Sign-in failed"
    case "FORBIDDEN":
      return "Not allowed"
    case "NOT_FOUND":
      return "Not found"
    case "CONFLICT":
      return "Conflict"
    case "VALIDATION":
      return "Check the form"
    case "ERROR":
      return "Error"
    default:
      return status
  }
}

export async function ActivityList() {
  const actor = await requireActor()
  let failure: string | null = null
  let rows: Awaited<ReturnType<typeof listRequestLogs>> = []
  try {
    rows = await listRequestLogs(actor)
  } catch (error) {
    if (error instanceof AppError) failure = error.message
    else throw error
  }
  if (failure) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Activity is not available</AlertTitle>
        <AlertDescription>{failure}</AlertDescription>
      </Alert>
    )
  }
  return (
    <div className="space-y-4">
      <p className="max-w-xl text-sm text-muted-foreground">
        Each row is one API call and its status. The browser, operating system, device, and address are taken from the sign-in that started the session. Passwords are not stored.
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No API calls recorded yet. Sign-in, paper actions, and answer saves appear here with a status code.
        </p>
      ) : (
        <RecordFilters
          listTag="ol"
          groupLabel="Action"
          placeholder="Person, action, or message"
          items={rows.map((row) => {
            const person = row.user?.name || row.email || "Unknown person"
            const place = `${row.browser || "Unknown browser"} on ${row.os || "Unknown system"}`
            const where = [place, row.device || "Desktop", row.ipAddress].filter(Boolean).join(" · ")
            const school = actor.role === "SUPERADMIN" && row.organization ? row.organization.name : ""
            const when = formatWhen(row.createdAt)
            return {
              id: row.id,
              text: `${row.action} ${person} ${school} ${where} ${row.message ?? ""} ${when}`,
              group: row.action,
              status: statusLabel(row.status),
              content: (
                <li className="rounded-xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{row.action}</p>
                    <Badge variant={statusVariant(row.statusCode)}>
                      {row.statusCode} {statusLabel(row.status)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {person}
                    {school ? ` · ${school}` : ""}
                    {" · "}
                    <time dateTime={row.createdAt.toISOString()}>{when}</time>
                    {row.durationMs > 0 ? ` · ${row.durationMs} ms` : ""}
                  </p>
                  <p className="mt-1 text-sm">{where}</p>
                  {row.message ? <p className="mt-1 text-sm text-muted-foreground">{row.message}</p> : null}
                </li>
              ),
            }
          })}
        />
      )}
    </div>
  )
}
