import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { LoginForm } from "@/components/login-form"
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts"
import { homeForRole } from "@/lib/labels"
import { getActor } from "@/server/auth"

export const metadata = { title: "Sign in" }

export default function LoginPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">Loading sign in…</p>}>
      <LoginScreen />
    </Suspense>
  )
}

async function LoginScreen() {
  const actor = await getActor()
  if (actor) redirect(homeForRole(actor.role))
  const showDemo = process.env.DEMO_ACCOUNTS !== "false"
  return (
    <main className="mx-auto grid min-h-screen max-w-5xl items-center gap-10 px-4 py-10 md:grid-cols-2">
      <div>
        <Link href="/" className="font-heading text-3xl text-primary">
          Pariksha
        </Link>
        <h1 className="mt-6 font-heading text-4xl">Sign in to your school</h1>
        <p className="mt-3 text-muted-foreground leading-7">
          Riverside Public School and Greenfield Academy are already set up. Each account sees only its own school. The platform superadmin can see schools, not student scripts.
        </p>
      </div>
      <div className="rounded-2xl border border-border bg-card p-6">
        <LoginForm accounts={showDemo ? DEMO_ACCOUNTS : []} />
      </div>
    </main>
  )
}
