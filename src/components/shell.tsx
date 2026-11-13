import Link from "next/link"
import { Bell } from "lucide-react"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { MobileNav, SideNav } from "@/components/nav"
import { ActionForm, SubmitButton, Select } from "@/components/forms"
import { logoutAction, switchRoleAction } from "@/app/actions"
import { getActor } from "@/server/auth"
import { getDb } from "@/server/db"
import { sweepDueExams } from "@/server/services/exams"
import { listActiveRoles } from "@/server/session"
import { ROLE_LABEL, homeForRole } from "@/lib/labels"
import { linksFor } from "@/lib/nav"
import { unreadCount } from "@/server/services/notifications"

export function WorkspaceFallback() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <p className="text-sm text-muted-foreground">Opening your workspace…</p>
    </div>
  )
}

export async function Workspace({ children }: { children: React.ReactNode }) {
  const actor = await getActor()
  if (!actor) redirect("/login")
  await sweepDueExams()
  const [organization, roles, settings, unread] = await Promise.all([
    actor.organizationId
      ? getDb().organization.findUnique({ where: { id: actor.organizationId } })
      : Promise.resolve(null),
    listActiveRoles(actor.userId),
    actor.organizationId
      ? getDb().organizationSettings.findUnique({ where: { organizationId: actor.organizationId } })
      : Promise.resolve(null),
    unreadCount(actor),
  ])
  const items = linksFor(actor.role, {
    viva: settings?.vivaEnabled ?? false,
    practicals: settings?.practicalsEnabled ?? false,
    parent: settings?.parentPortalEnabled ?? false,
  })
  const current = roles.find(
    (role) => role.role === actor.role && role.organizationId === actor.organizationId,
  )
  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className="hidden border-r border-border bg-card md:flex md:min-h-screen md:flex-col md:gap-6 md:p-4 print:hidden">
        <Link href={homeForRole(actor.role)} className="px-2">
          <span className="font-heading text-2xl text-primary">Pariksha</span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {organization?.name ?? "Platform"}
          </span>
        </Link>
        <SideNav items={items} />
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur print:hidden">
          <div className="relative flex items-center gap-3">
            <MobileNav items={items} />
            <div>
              <p className="text-sm font-medium">{actor.name}</p>
              <p className="text-xs text-muted-foreground">
                {ROLE_LABEL[actor.role]} · {organization?.name ?? "Platform"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/notifications"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-muted"
              aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
            >
              <Bell className="size-4 sm:hidden" />
              <span className="hidden sm:inline">Notifications</span>
              {unread > 0 ? (
                <span className="rounded-full bg-primary px-2 text-xs text-primary-foreground">{unread}</span>
              ) : null}
            </Link>
            {roles.length > 1 && current ? (
              <ActionForm action={switchRoleAction} className="hidden items-center gap-2 sm:flex">
                <Select name="assignmentId" defaultValue={current.id} aria-label="Active role">
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {ROLE_LABEL[role.role]}
                      {role.organization ? ` · ${role.organization.name}` : ""}
                    </option>
                  ))}
                </Select>
                <SubmitButton variant="outline" pendingLabel="Switching…">
                  Switch
                </SubmitButton>
              </ActionForm>
            ) : null}
            <ActionForm action={logoutAction}>
              <SubmitButton variant="outline" pendingLabel="Signing out…">
                Sign out
              </SubmitButton>
            </ActionForm>
          </div>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-5xl px-4 py-6">{children}</main>
      </div>
    </div>
  )
}

export function WorkspaceBoundary({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<WorkspaceFallback />}>
      <Workspace>{children}</Workspace>
    </Suspense>
  )
}
