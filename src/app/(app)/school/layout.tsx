import { requireActor } from "@/server/auth"

export default async function SchoolLayout({ children }: { children: React.ReactNode }) {
  await requireActor(["SCHOOL_ADMIN", "PRINCIPAL", "ACADEMIC_COORDINATOR"])
  return children
}
