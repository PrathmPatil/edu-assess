import { AppError } from "@/server/errors"
import { postJson, text } from "@/server/json-route"
import { addProjectFile, createProject, deleteProjectFile, postProjectMessage, renameProjectFile, saveProjectFile, updateProjectStatus } from "@/server/services/projects"

export async function POST(request: Request) {
  return postJson("project.save", request, async (actor, body) => {
    const kind = text(body, "kind")
    if (kind === "project") {
      const result = await createProject(actor, {
        classSectionId: text(body, "classSectionId"),
        subjectId: text(body, "subjectId"),
        title: text(body, "title"),
        brief: text(body, "brief"),
      })
      return { notice: "Project folder created.", ...result }
    }
    if (kind === "file") {
      const result = await addProjectFile(actor, {
        projectId: text(body, "projectId"),
        name: text(body, "name"),
        body: typeof body.body === "string" ? body.body : "",
      })
      return { notice: "File added.", ...result }
    }
    if (kind === "save") {
      const result = await saveProjectFile(actor, {
        projectId: text(body, "projectId"),
        fileId: text(body, "fileId"),
        body: typeof body.body === "string" ? body.body : "",
      })
      return { notice: "File saved.", ...result }
    }
    if (kind === "message") {
      const result = await postProjectMessage(actor, {
        projectId: text(body, "projectId"),
        body: text(body, "body"),
      })
      return { notice: "Message sent.", ...result }
    }
    if (kind === "status") {
      const result = await updateProjectStatus(
        actor,
        text(body, "projectId"),
        text(body, "status"),
        typeof body.feedback === "string" ? body.feedback : undefined,
      )
      return { notice: "Status updated.", ...result }
    }
    if (kind === "delete") {
      const result = await deleteProjectFile(actor, text(body, "projectId"), text(body, "fileId"))
      return { notice: "File deleted.", ...result }
    }
    if (kind === "rename") {
      const result = await renameProjectFile(actor, text(body, "projectId"), text(body, "fileId"), text(body, "name"))
      return { notice: "File renamed.", ...result }
    }
    throw new AppError("VALIDATION", "Choose a project action.")
  }, 201)
}
