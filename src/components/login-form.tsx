"use client"

import { useState } from "react"
import { loginAction } from "@/app/actions"
import { ActionForm, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { DEMO_PASSWORD, type DemoAccount } from "@/lib/demo-accounts"

export function LoginForm({ accounts }: { accounts: DemoAccount[] }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const schools = [...new Set(accounts.map((account) => account.school))]
  return (
    <div className="space-y-6">
      <ActionForm action={loginAction} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-10"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-10"
          />
        </div>
        <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
      </ActionForm>
      {accounts.length > 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Pilot accounts share the password <span className="font-medium text-foreground">{DEMO_PASSWORD}</span>.
            Choosing a name fills the form.
          </p>
          {schools.map((school) => (
            <div key={school}>
              <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {school}
              </p>
              <div className="flex flex-wrap gap-2">
                {accounts
                  .filter((account) => account.school === school)
                  .map((account) => (
                    <button
                      key={account.email}
                      type="button"
                      className="rounded-full border border-border bg-card px-3 py-1.5 text-left text-sm hover:bg-muted"
                      onClick={() => {
                        setEmail(account.email)
                        setPassword(DEMO_PASSWORD)
                      }}
                    >
                      <span className="font-medium">{account.name}</span>
                      <span className="text-muted-foreground"> · {account.role}</span>
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
