import { WorkspaceBoundary } from "@/components/shell"

export const instant = false

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <WorkspaceBoundary>{children}</WorkspaceBoundary>
}
