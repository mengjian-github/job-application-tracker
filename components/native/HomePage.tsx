import { renderCopy } from "@/lib/copy";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { strings } from "@/lib/ui-strings";
import { siteConfig } from "@/lib/site-config";
import Tracker from "./Tracker";

import SectionItems from "./SectionItems";

const config = siteConfig;

type Section = {
  id: string;
  title: string;
  body?: string;
  items?: (string | { title: string; body?: string })[];
};

export default function HomePage({ content }: { content: Record<string, unknown> }) {
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as { question: string; answer: string }[];
  const hero = content as {
    title?: string;
    h1?: string;
    description?: string;
    heroText?: string;
    eyebrow?: string;
    ctas?: { label: string; href: string }[];
  };

  return (
    <div className="jt-page">
      <SiteHeader config={config} />
      <main id="jt-main">
        <div className="jt-hero">
          <div className="jt-shell">
            <h1>{hero.h1 ?? hero.title}</h1>
            {hero.heroText ? <p className="jt-hero-lede">{renderCopy(hero.heroText)}</p> : null}
          </div>
        </div>
        <div className="jt-shell">
          <Tracker strings={strings} />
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
              <p>No sign-up. Your applications stay on your device, and your first follow-up takes a minute.</p>
            </div>
            <Link href="#tool" className="jt-btn jt-btn-primary">Track a follow-up now</Link>
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
