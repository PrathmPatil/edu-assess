import { Suspense } from "react"
import { markNotificationsReadAction, openNotificationAction } from "@/app/actions"
import { ActionForm, SubmitButton } from "@/components/forms"
import { RecordFilters } from "@/components/record-filters"
import { formatWhen } from "@/lib/format"
import { requireActor } from "@/server/auth"
import { listNotifications } from "@/server/services/notifications"

export const metadata = { title: "Notifications" }

export default function NotificationsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading your notices…</p>}>
      <Notifications />
    </Suspense>
  )
}

async function Notifications() {
  const actor = await requireActor()
  const rows = await listNotifications(actor)
  const unread = rows.filter((row) => !row.readAt).length
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl">Notifications</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Papers, approvals, and sittings that belong to you. Other people do not see this list.
          </p>
        </div>
        {unread > 0 ? (
          <ActionForm action={markNotificationsReadAction}>
            <SubmitButton variant="outline" pendingLabel="Marking…">
              Mark all read
            </SubmitButton>
          </ActionForm>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          No notices yet. You will see a paper when it is sent for approval, approved, scheduled, or opened for your class.
        </p>
      ) : (
        <RecordFilters
          statusLabel="State"
          placeholder="Title or message"
          listClassName="space-y-2"
          items={rows.map((row) => ({
            id: row.id,
            text: `${row.title} ${row.body}`,
            status: row.readAt ? "Read" : "Unread",
            content: (
              <li className="rounded-xl border border-border bg-card px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <ActionForm action={openNotificationAction} className="min-w-0 flex-1">
                    <input type="hidden" name="id" value={row.id} />
                    <button type="submit" className="block w-full text-left">
                      <span className="flex items-center gap-2">
                        {row.readAt ? null : <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden />}
                        <span className="font-medium">{row.title}</span>
                      </span>
                      <span className="mt-1 block text-sm text-muted-foreground">{row.body}</span>
                    </button>
                  </ActionForm>
                  <time className="text-xs text-muted-foreground" dateTime={row.createdAt.toISOString()}>
                    {formatWhen(row.createdAt)}
                  </time>
                </div>
              </li>
            ),
          }))}
        />
      )}
    </div>
  )
}
