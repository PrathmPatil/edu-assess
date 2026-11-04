import Link from "next/link"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

export function BackLink({
  href,
  children,
  className,
}: {
  href: string
  children: string
  className?: string
}) {
  return (
    <Button
      nativeButton={false}
      render={<Link href={href} />}
      variant="outline"
      className={cn("h-9 print:hidden", className)}
    >
      {children}
    </Button>
  )
}
