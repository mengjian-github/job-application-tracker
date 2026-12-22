import { SiteEvents } from "@/components/SiteEvents";
import { siteConfig } from "@/lib/site-config";

import "./chrome.css";
import { HeaderNav } from "./HeaderNav";
import { MobileMenu } from "./MobileMenu";

type Link = { href: string; label: string };

export function SiteHeader({
  brandLogo,
  links,
  actions,
  menuLabel,
}: {
  brandLogo?: string;
  links?: Link[];
  actions?: React.ReactNode;
  menuLabel?: string;
}) {
  const nav = links ?? (siteConfig.nav as Link[]);
  return (
    <>
      <SiteEvents />
      <a className="skip-link" href="#jt-main">
        Skip to content
      </a>
      <header className="site-header">
        <div className="site-header-inner">
          <a className="site-brand" href="/">
            {brandLogo ?? siteConfig.brandLogo ? (
              <img src={brandLogo ?? (siteConfig.brandLogo as string)} alt="" width={28} height={28} />
            ) : (
              <svg
                aria-hidden="true"
                width="28"
                height="28"
                viewBox="0 0 28 28"
                fill="none"
                className="site-mark"
              >
                <rect x="3" y="4" width="16" height="18" rx="3" fill="#E4A33C" />
                <path d="M7 10h8M7 14h8M7 18h5" stroke="#10382B" strokeWidth="1.6" strokeLinecap="round" />
                <path
                  d="M9 13.2l2.6 2.6L21.5 7"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            <span className="site-name">Job Application Tracker</span>
          </a>

          <HeaderNav links={nav} />

          <div className="site-header-right">
            {actions}
            <MobileMenu links={nav} menuLabel={menuLabel} />
          </div>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({
  groups,
  note,
  brandLogo,
}: {
  groups?: { title: string; links: Link[] }[];
  note?: React.ReactNode;
  brandLogo?: string;
}) {
  const footerGroups = groups ?? (siteConfig.footerGroups as { title: string; links: Link[] }[] | undefined) ?? [];
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <a className="site-brand" href="/">
            {brandLogo ?? siteConfig.brandLogo ? (
              <img src={brandLogo ?? (siteConfig.brandLogo as string)} alt="" width={24} height={24} />
            ) : (
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 28 28" fill="none" className="site-mark">
                <rect x="3" y="4" width="16" height="18" rx="3" fill="#E4A33C" />
                <path d="M7 10h8M7 14h8M7 18h5" stroke="#10382B" strokeWidth="1.6" strokeLinecap="round" />
                <path
                  d="M9 13.2l2.6 2.6L21.5 7"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            <span className="site-name">Job Application Tracker</span>
          </a>
          <p className="site-footer-note">
            {note ?? siteConfig.footerNote ?? "Track applications on your device. No account needed."}
          </p>
        </div>

        <nav className="site-footer-groups" aria-label="Footer">
          {footerGroups.map((g) => (
            <div className="site-footer-group" key={g.title}>
              <h2>{g.title}</h2>
              <ul>
                {g.links.map((l) => (
                  <li key={l.href}>
                    <a href={l.href}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="site-footer-smallprint">
        <span>© {new Date().getFullYear()} Job Application Tracker</span>
        <span>All data stays on your device.</span>
      </div>
    </footer>
  );
}


