export function studentCanSeeExam(status: string, scheduledOpenAt?: Date | string | null) {
  if (status === "LIVE" || status === "CLOSED" || status === "PUBLISHED") return true
  return status === "APPROVED" && scheduledOpenAt != null
}

export function studentCanSitExam(status: string) {
  return status === "LIVE" || status === "CLOSED" || status === "PUBLISHED"
}
