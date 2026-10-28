import { requireActor } from "@/server/auth"

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  await requireActor(["SUPERADMIN"])
  return children
}
