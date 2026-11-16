import { MarkingBoard } from "@/components/marking-board"
import { requireActor } from "@/server/auth"
import { roleHas } from "@/server/permissions"
import { listMarkingBoard } from "@/server/services/grading"

export async function GradingQueue({ basePath }: { basePath: string }) {
  const actor = await requireActor()
  const rows = await listMarkingBoard(actor)
  return (
    <MarkingBoard
      rows={rows.map((row) => ({ ...row, submittedAt: row.submittedAt?.toISOString() ?? null }))}
      basePath={basePath}
      canPublish={roleHas(actor.role, "result.publish")}
    />
  )
}
