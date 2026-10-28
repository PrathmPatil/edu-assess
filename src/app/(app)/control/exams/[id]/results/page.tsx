import { ResultSheet } from "@/components/result-sheet"

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ResultSheet params={params} roles={["EXAM_CONTROLLER"]} backBase="/control/exams" />
}
