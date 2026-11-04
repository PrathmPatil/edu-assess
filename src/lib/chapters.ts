export function compareChapterLabels(a: string, b: string) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
}

export function byChapter<T extends { chapter: string; sortOrder?: number }>(rows: T[]) {
  return [...rows].sort((left, right) => {
    const byLabel = compareChapterLabels(left.chapter, right.chapter)
    if (byLabel !== 0) return byLabel
    return (left.sortOrder ?? 0) - (right.sortOrder ?? 0)
  })
}
