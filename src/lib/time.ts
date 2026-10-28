const OFFSET = "+05:30"

export function parseKolkata(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new Error("Use a date and time.")
  }
  const date = new Date(`${value}:00${OFFSET}`)
  if (Number.isNaN(date.getTime())) throw new Error("That date is not valid.")
  return date
}

export function toKolkataInput(value: Date | null | undefined) {
  if (!value) return ""
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ""
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`
}
