import { requireActor } from "@/server/auth"

export default async function ControlLayout({ children }: { children: React.ReactNode }) {
  await requireActor(["EXAM_CONTROLLER"])
  return children
}
