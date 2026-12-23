import { renderCopy } from "@/lib/copy";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import CapabilityBoard from "./CapabilityBoard";
import SectionItems from "./SectionItems";
import { siteConfig } from "@/lib/site-config";
import type { NativeRouteProps } from "./registry";

const config = siteConfig;

type Section = {
  id: string;
  title: string;
  body?: string;
  items?: (string | { title: string; body?: string })[];
};

type FaqItem = { question: string; answer: string };

type LinkGroup = { title: string; items: { title: string; href: string }[] };

export default function HomePage({ route, content }: NativeRouteProps) {
  const currentPath = route.path;
  const sections = (content.sections ?? []) as unknown as Section[];
  const faq = (content.faq ?? []) as FaqItem[];
  const hero = content as { title?: string; h1?: string; heroText?: string; eyebrow?: string };
  const ctas = (hero as { ctas?: { label: string; href: string }[] }).ctas ?? [];
  const links = ((content as unknown as { links?: LinkGroup[] }).links) ?? [];

  return (
    <div className="jt-page">
      <SiteHeader config={config} />
      <main id="jt-main">
        {/* The working tool leads the first screen: the capability panel is
            the first thing a visitor can use, and the tracker board follows
            it. */}
        <div className="jt-tool">
          <div className="jt-shell jt-shell--panel" id="tool">
            <CapabilityBoard />
          </div>
        </div>
        <div className="jt-hero">
          <div className="jt-shell">
            <h1>{hero.h1 ?? hero.title}</h1>
            {hero.heroText ? <p className="jt-hero-lede">{renderCopy(hero.heroText, "hero")}</p> : null}
            {ctas.length ? (
              <div className="jt-hero-ctas" role="group" aria-label="Main actions">
                {ctas.map((cta) => (
                  <Link
                    key={cta.href}
                    href={cta.href}
                    className={`jt-btn jt-btn-primary jt-hero-action${currentPath === cta.href ? " jt-hero-action--current" : ""}`}
                  >
                    {cta.label}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {sections.map((sec) => (
          <section key={sec.id} id={sec.id} className="jt-section jt-shell" aria-labelledby={`${sec.id}-title`}>
            <h2 id={`${sec.id}-title`}>{sec.title}</h2>
            {sec.body
              ? sec.body.split("\n\n").map((p, i) => (
                  <p key={i} className="jt-prose">{renderCopy(p)}</p>
                ))
              : null}
            {sec.items?.length ? <SectionItems items={sec.items} /> : null}
          </section>
        ))}

        {links.map((group) => (
          <section
            key={group.title}
            className="jt-section jt-section--links jt-shell"
            aria-labelledby={`links-${group.title.replace(/\s+/g, "-").toLowerCase()}`}
          >
            <h2 id={`links-${group.title.replace(/\s+/g, "-").toLowerCase()}`}>{group.title}</h2>
            <SectionItems
              items={group.items.map((item) => ({ title: item.title, body: item.href }))}
            />
          </section>
        ))}

        {faq.length ? (
          <section className="jt-section jt-shell" id="faq" aria-labelledby="faq-title">
            <h2 id="faq-title">Frequently asked questions</h2>
            <div className="jt-faq">
              {faq.map((f) => (
                <details key={f.question}>
                  <summary>{f.question}</summary>
                  <p>{renderCopy(f.answer)}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}

        <section className="jt-section jt-shell">
          <div className="jt-closing">
            <div>
              <h2>Start tracking today</h2>
              <p>
                No sign-up. Your applications stay on your device, and your first follow-up takes a minute. Not sure
                what to record for each one? Read{" "}
                <Link href="/how-to-track-job-applications/">how to track job applications</Link>.
              </p>
            </div>
            <Link href="#tool" className="jt-btn jt-btn-primary">Track a follow-up now</Link>
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}

