import Link from "next/link"
import { Suspense } from "react"
import { ProjectCreate } from "@/components/project-create"
import { RecordFilters } from "@/components/record-filters"
import { requireActor } from "@/server/auth"
import { listProjects } from "@/server/services/projects"

export const metadata = { title: "Projects" }

export default function ProjectsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading projects…</p>}>
      <Projects />
    </Suspense>
  )
}

async function Projects() {
  const actor = await requireActor([
    "STUDENT",
    "TEACHER",
    "LAB_INSTRUCTOR",
    "SCHOOL_ADMIN",
    "PRINCIPAL",
    "ACADEMIC_COORDINATOR",
  ])
  const desk = await listProjects(actor)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl">Projects</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          A class folder of files, with a chat beside the file you are reading.
        </p>
      </div>
      {desk.projects.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-5 text-sm text-muted-foreground">
          No project folder yet.
        </p>
      ) : (
        <RecordFilters
          groupLabel="Subject"
          placeholder="Project, class, or subject"
          columns={["Project", "Class", "Subject", "Files", "Messages"]}
          items={desk.projects.map((project) => {
            return {
              id: project.id,
              text: `${project.title} ${project.classLabel} ${project.subjectName} ${project.brief ?? ""}`,
              group: project.subjectName,
              content: (
                <tr className="border-b border-border/70 last:border-0">
                  <td className="px-3 py-3">
                    <Link href={`/projects/${project.id}`} className="font-medium text-primary">
                      {project.title}
                    </Link>
                    {project.brief ? <span className="block text-xs text-muted-foreground">{project.brief}</span> : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">{project.classLabel}</td>
                  <td className="whitespace-nowrap px-3 py-3">{project.subjectName}</td>
                  <td className="whitespace-nowrap px-3 py-3">{project.fileCount}</td>
                  <td className="whitespace-nowrap px-3 py-3">{project.messageCount}</td>
                </tr>
              ),
            }
          })}
        />
      )}
      {desk.canCreate ? <ProjectCreate classes={desk.classes} /> : null}
    </div>
  )
}
