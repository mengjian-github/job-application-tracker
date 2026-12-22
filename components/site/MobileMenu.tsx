"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavLink = { label: string; href: string };

export function MobileMenu({
  links,
  menuLabel = "Menu",
  openLabel = "Open menu",
  closeLabel = "Close menu",
}: {
  links: NavLink[];
  menuLabel?: string;
  openLabel?: string;
  closeLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="jt-mobile">
      <button
        type="button"
        className="jt-menu-btn"
        aria-expanded={open}
        aria-controls="jt-mobile-menu"
        aria-label={open ? closeLabel : openLabel}
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M5 5l14 14M19 5L5 19" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      {open ? (
        <div className="jt-mobile-sheet" id="jt-mobile-menu" role="dialog" aria-label={menuLabel}>
          <nav aria-label="Site">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="jt-mobile-link">
                {l.label}
              </Link>
            ))}
          </nav>
          <Link href="/#tool" className="jt-btn jt-btn-primary jt-mobile-cta">
            Open the tracker
          </Link>
        </div>
      ) : null}
    </div>
  );
}
