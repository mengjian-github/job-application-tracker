"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavLink = { label: string; href: string };

export function HeaderNav({ links }: { links: NavLink[] }) {
  const pathname = usePathname();
  return (
    <nav className="jt-nav" aria-label="Site">
      {links.map((l) => {
        const base = l.href.replace(/\/$/, "") || "/";
        const active = pathname === base || pathname === l.href;
        return (
          <Link key={l.href} href={l.href} className="jt-nav-link" aria-current={active ? "page" : undefined}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
