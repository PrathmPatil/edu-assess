"use client"

import { Button } from "@/components/ui/button"

export function PrintButton() {
  return (
    <Button type="button" variant="outline" className="h-10" onClick={() => window.print()}>
      Print
    </Button>
  )
}
