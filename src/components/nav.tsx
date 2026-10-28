"use client"

import Link from "next/link"
import { useState } from "react"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"

export function isCurrent(pathname: string, href: string) {
  const roots = ["/platform", "/school", "/teach", "/control", "/learn"]
  if (roots.includes(href)) return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function SideNav({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname()
  return (
    <nav className="flex flex-col gap-1" aria-label="Workspace">
      {items.map((item) => {
        const current = isCurrent(pathname, item.href)
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-sm ${current ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
          >
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}

export function MobileNav({ items }: { items: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  return (
    <div className="md:hidden">
      <Button
        type="button"
        variant="outline"
        className="h-10"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Close menu" : "Menu"}
      </Button>
      {open ? (
        <nav
          aria-label="Workspace"
          className="absolute inset-x-0 top-full z-30 border-b border-border bg-card p-3 shadow-sm"
        >
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isCurrent(pathname, item.href) ? "page" : undefined}
              className="block rounded-lg px-3 py-2 text-sm hover:bg-muted"
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  )
}
