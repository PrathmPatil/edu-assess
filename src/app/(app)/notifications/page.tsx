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
          columns={["Notice", "Message", "When", "State"]}
          items={rows.map((row) => ({
            id: row.id,
            text: `${row.title} ${row.body}`,
            status: row.readAt ? "Read" : "Unread",
            content: (
              <tr className="border-b border-border/70 last:border-0">
                <td className="px-3 py-3 font-medium">
                  <ActionForm action={openNotificationAction}>
                    <input type="hidden" name="id" value={row.id} />
                    <button type="submit" className="text-left text-primary">
                      {row.readAt ? null : <span className="mr-2 inline-block size-2 rounded-full bg-primary" aria-hidden />}
                      {row.title}
                    </button>
                  </ActionForm>
                </td>
                <td className="max-w-md px-3 py-3 text-muted-foreground">{row.body}</td>
                <td className="whitespace-nowrap px-3 py-3">
                  <time dateTime={row.createdAt.toISOString()}>{formatWhen(row.createdAt)}</time>
                </td>
                <td className="whitespace-nowrap px-3 py-3">{row.readAt ? "Read" : "Unread"}</td>
              </tr>
            ),
          }))}
        />
      )}
    </div>
  )
}
