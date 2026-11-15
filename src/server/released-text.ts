export function stemWithoutHiddenCases(stem: string) {
  return stem.replace(/\nCases\n[\s\S]*?(?=\nWrite a program|$)/, "\n")
}
