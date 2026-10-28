import { getDb } from "@/server/db"

export async function purgeExpiredScripts(now = new Date()) {
  const schools = await getDb().organizationSettings.findMany({
    select: { organizationId: true, scriptRetentionDays: true },
  })
  for (const school of schools) {
    const days = school.scriptRetentionDays
    if (!Number.isFinite(days) || days < 0) continue
    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
    const attempts = await getDb().examAttempt.findMany({
      where: {
        organizationId: school.organizationId,
        submittedAt: { lt: cutoff },
        answers: {
          some: {
            OR: [{ responseText: { not: "" } }, { selectedOptionId: { not: null } }],
          },
        },
      },
      select: { id: true },
    })
    if (attempts.length === 0) continue
    await getDb().attemptAnswer.updateMany({
      where: { attemptId: { in: attempts.map((attempt) => attempt.id) } },
      data: { responseText: "", selectedOptionId: null },
    })
  }
}
