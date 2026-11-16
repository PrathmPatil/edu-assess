"use client"

import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import { loginAction } from "@/app/actions"
import { ActionForm, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { DemoAccount } from "@/lib/demo-accounts"

export function LoginForm({ accounts }: { accounts: DemoAccount[] }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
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
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-10 pr-10"
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((current) => !current)}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>
        <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
      </ActionForm>
      {accounts.length > 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Choosing a name fills the email. The password is the one set for this school, and it is not shown here.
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
