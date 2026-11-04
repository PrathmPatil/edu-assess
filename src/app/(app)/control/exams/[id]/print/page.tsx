import { PrintPaper } from "@/components/print-paper"

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PrintPaper params={params} roles={["EXAM_CONTROLLER"]} backBase="/control/exams" />
}
