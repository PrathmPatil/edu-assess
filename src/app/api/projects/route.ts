import { AppError } from "@/server/errors"
import { postJson, text } from "@/server/json-route"
import { addProjectFile, createProject, postProjectMessage, saveProjectFile } from "@/server/services/projects"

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
    throw new AppError("VALIDATION", "Choose a project action.")
  }, 201)
}
