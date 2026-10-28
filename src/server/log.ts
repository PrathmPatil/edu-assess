export function logEvent(event: string, fields: Record<string, string | number | boolean | null>) {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      event,
      ...fields,
    }),
  )
}
