import { WorkspaceBoundary } from "@/components/shell"

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <WorkspaceBoundary>{children}</WorkspaceBoundary>
}
