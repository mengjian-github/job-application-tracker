// The site's own header and footer. Geometry and type come from the layout
// kit (app/frame.css); the look is the site's recipe (recipe-styles.ts) and
// components/site/chrome.css. Chrome contract: config is a required prop of
// SiteHeader, config.nav is the visible header strip, brandLogo paints as
// <img className="brand-logo"> when set, aria-current is computed with
// usePathname (currentPath is an optional override so static callers
// compile), and SiteFooter renders config.footerGroups so every page of the
// site is reachable from the header or the footer.

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import "./chrome.css";
import { useState, type CSSProperties } from "react";
import type { SiteConfig } from "@/lib/site-config";

// The chrome contract types the nav strip plainly: label and href, nothing invented.
type NavLink = { label: string; href: string };
type FooterLinkGroup = { title: string; links: NavLink[] };

export type SiteHeaderProps = {
  config: SiteConfig;
  /** Optional override; the header reads the current route with usePathname when absent. */
  currentPath?: string;
  /** A link rendered before the footer's links — the site's own, e.g. a skip link. */
  skipHref?: string;
  skipLabel?: string;
  /** The header's aria-label, when the caller has one. */
  label?: string;
};

export type SiteFooterProps = {
  config: SiteConfig;
  currentPath?: string;
  /** The site's own smallprint; falls back to config.footerNote. */
  note?: string;
  label?: string;
};

const isCurrent = (currentPath: string, href: string): boolean => {
  if (href === "/") return currentPath === "/";
  return currentPath === href || currentPath.startsWith(href);
};

export function SiteHeader({ config, currentPath, skipHref, skipLabel, label }: SiteHeaderProps) {
  const pathname = usePathname() || "/";
  const path = currentPath ?? pathname;
  const [menuOpen, setMenuOpen] = useState(false);
  const nav: NavLink[] = config.nav;

  const link = (item: NavLink) => (
    <Link
      key={item.href}
      href={item.href}
      className="site-nav-link"
      data-nav-label={item.label}
      aria-current={isCurrent(path, item.href) ? "page" : undefined}
      onClick={() => setMenuOpen(false)}
    >
      {item.label}
    </Link>
  );

  const brand = (
    <Link href="/" className="site-brand" onClick={() => setMenuOpen(false)}>
      {config.brandLogo ? (
        // The contract's own shape: the brand mark as an <img className="brand-logo">.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="brand-logo" src={config.brandLogo} alt="" width={26} height={26} />
      ) : null}
      <span className="site-brand-name">{config.brandName}</span>
    </Link>
  );

  const primary = nav.find((item) => item.href === "/") || nav[0];
  const rest = nav.filter((item) => item !== primary);

  return (
    <header className="site-header" data-site-header>
      <div className="site-header-bar">
        {skipHref ? (
          <a className="skip-link" href={skipHref}>
            {skipLabel || "Skip to content"}
          </a>
        ) : null}
        {brand}
        <nav className="site-nav-desktop" aria-label={label || "Primary"}>
          {rest.map(link)}
        </nav>
        <div className="site-header-end">
          <button
            type="button"
            className="site-menu-button"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="site-menu-icon" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span className="site-menu-word">Menu</span>
          </button>
        </div>
      </div>
      <div id="site-menu" className="site-menu-panel" data-open={menuOpen ? "true" : "false"} hidden={!menuOpen}>
        <nav aria-label={label || "Primary"}>
          <div className="site-menu-links">{nav.map(link)}</div>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ config, currentPath, note, label }: SiteFooterProps) {
  const pathname = usePathname() || "/";
  const path = currentPath ?? pathname;
  const groups: FooterLinkGroup[] = config.footerGroups ?? [];
  const primary = config.nav.find((item) => item.href === "/") || config.nav[0];

  return (
    <footer className="site-footer" data-site-footer>
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <span className="site-brand-name">{config.brandName}</span>
          <p className="site-footer-note">{note ?? config.footerNote}</p>
        </div>
        <nav className="site-footer-groups" aria-label={label || "Footer"}>
          {groups.map((group) => (
            <div className="site-footer-group" key={group.title}>
              <h2 className="site-footer-group-title">{group.title}</h2>
              <ul>
                {group.links.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isCurrent(path, item.href) ? "page" : undefined}
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="site-footer-end">
        <p className="site-footer-small">
          {new Date().getFullYear()} {config.brandName}
        </p>
        <Link
          className="site-footer-tool"
          href={primary.href}
          aria-current={isCurrent(path, primary.href) ? "page" : undefined}
        >
          {primary.label}
        </Link>
      </div>
    </footer>
  );
}

/** The header's and footer's look, kept in one place so both share it. */
export const chromeStyles: CSSProperties = {};
