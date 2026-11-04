import { notFound } from "next/navigation"
import { Suspense } from "react"
import { ProjectBoard } from "@/components/project-board"
import { requireActor } from "@/server/auth"
import { AppError } from "@/server/errors"
import { getProject } from "@/server/services/projects"

export const metadata = { title: "Project" }

export default function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the project…</p>}>
      <Project params={params} />
    </Suspense>
  )
}

async function Project({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const actor = await requireActor([
    "STUDENT",
    "TEACHER",
    "LAB_INSTRUCTOR",
    "SCHOOL_ADMIN",
    "PRINCIPAL",
    "ACADEMIC_COORDINATOR",
  ])
  let project
  try {
    project = await getProject(actor, projectId)
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) notFound()
    throw error
  }
  return <ProjectBoard {...project} />
}
