import { requireActor } from "@/server/auth"

export default async function LearnLayout({ children }: { children: React.ReactNode }) {
  await requireActor(["STUDENT"])
  return children
}
