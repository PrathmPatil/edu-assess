import Link from "next/link"
import { Suspense } from "react"
import { deactivateAction } from "@/app/actions"
import { ActionForm, SubmitButton } from "@/components/forms"
import { Button } from "@/components/ui/button"
import { ROLE_LABEL } from "@/lib/labels"
import { requireActor } from "@/server/auth"
import { getWorkspace, listPeople } from "@/server/services/academic"

export const metadata = { title: "People" }

export default function PeoplePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading people…</p>}>
      <People />
    </Suspense>
  )
}

async function People() {
  const actor = await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  const [people, workspace] = await Promise.all([listPeople(actor), getWorkspace(actor)])
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl">People</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Accounts in this school only. Deactivating someone stops their sign-in. The last school admin stays active.
          </p>
        </div>
        {workspace.canManagePeople ? (
          <Button nativeButton={false} render={<Link href="/school/people/new" />} className="h-10 px-4">
            Add person
          </Button>
        ) : null}
      </div>
      {people.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          No one else is in this school yet.
        </p>
      ) : (
        <ul className="space-y-2">
          {people.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
              <div>
                <p className="font-medium">{row.user.name}</p>
                <p className="text-sm text-muted-foreground">
                  {row.user.email} · {ROLE_LABEL[row.role] ?? row.role}
                  {row.user.status !== "ACTIVE" ? " · Deactivated" : ""}
                </p>
              </div>
              {workspace.canManagePeople && row.user.status === "ACTIVE" && row.userId !== actor.userId ? (
                <ActionForm
                  action={deactivateAction}
                  confirm={`Deactivate ${row.user.name}? They will not be able to sign in.`}
                >
                  <input type="hidden" name="userId" value={row.userId} />
                  <SubmitButton variant="outline" pendingLabel="Deactivating…">
                    Deactivate
                  </SubmitButton>
                </ActionForm>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
