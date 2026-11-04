import Link from "next/link"
import { Suspense } from "react"
import { ProjectCreate } from "@/components/project-create"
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
        <ul className="grid gap-3">
          {desk.projects.map((project) => (
            <li key={project.id}>
              <Link href={`/projects/${project.id}`} className="block rounded-xl border border-border bg-card p-4 hover:bg-muted/40">
                <h2 className="font-heading text-xl">{project.title}</h2>
                <p className="text-sm text-muted-foreground">
                  {project.classLabel} · {project.subjectName} · {project.fileCount}{" "}
                  {project.fileCount === 1 ? "file" : "files"} · {project.messageCount}{" "}
                  {project.messageCount === 1 ? "message" : "messages"}
                </p>
                {project.brief ? <p className="mt-2 text-sm leading-6">{project.brief}</p> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {desk.canCreate ? <ProjectCreate classes={desk.classes} /> : null}
    </div>
  )
}
