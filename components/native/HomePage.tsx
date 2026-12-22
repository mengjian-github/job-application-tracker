import { renderCopy } from "@/lib/copy";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { strings } from "@/lib/ui-strings";
import { siteConfig } from "@/lib/site-config";
import CapabilityPanel from "@/components/CapabilityPanel";
import { capabilityById, capabilityRunners } from "@/lib/capabilities";
import Tracker from "./Tracker";
import { useEffect, useState } from "react";
import { loadStore, type App } from "@/lib/tracker";
import SectionItems from "./SectionItems";

const config = siteConfig;

/** Server-rendered board: empty until the local store is read on the client. */
const EMPTY_APPS: App[] = [];

type Section = {
  id: string;
  title: string;
  body?: string;
  items?: (string | { title: string; body?: string })[];
};

/** FAQ entries live in the content file under `faq`. */
type FaqItem = { question: string; answer: string };

export default function HomePage({ content }: { content: Record<string, unknown> }) {
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as FaqItem[];
  const contract = capabilityById("job-application-tracker");
  const runner = capabilityRunners["job-application-tracker"];
  // The board's dataset: read from the same local store the runner writes.
  // `useState` + an effect keeps the board and the panel in step — a record
  // added through the panel appears here at once, and a delete updates both.
  const [apps, setApps] = useState<App[]>(EMPTY_APPS);
  useEffect(() => {
    const sync = () => setApps(loadStore().apps);
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("jat-updated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("jat-updated", sync);
    };
  }, []);
  // The panel and the board share the dataset shape: the runner's table rows
  // become the board's columns, one row per application.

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
        {/* The working tool leads the first screen: the capability panel is the
            first thing a visitor can use, and the tracker board follows it. */}
        {contract && runner ? (
          <div className="jt-shell jt-shell--panel">
            <CapabilityPanel contract={contract} runner={runner} />
          </div>
        ) : null}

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
