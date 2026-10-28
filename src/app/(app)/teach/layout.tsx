import { requireActor } from "@/server/auth"

export default async function TeachLayout({ children }: { children: React.ReactNode }) {
  await requireActor(["TEACHER", "LAB_INSTRUCTOR"])
  return children
}
