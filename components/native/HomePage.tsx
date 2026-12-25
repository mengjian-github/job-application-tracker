import { renderCopy } from "@/lib/copy";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import CapabilityBoard from "./CapabilityBoard";
import SectionItems from "./SectionItems";
import { siteConfig } from "@/lib/site-config";

// Fields a Today entry keeps: derived from the sections below (today, record),
// drawn as a code table so a scanner lands on what the prose explains.
const RECORD_FIELDS: { field: string; detail: string }[] = [
  { field: "Company and role", detail: "Date applied, interview dates booked" },
  { field: "Job description and notes", detail: "Posting pasted once, kept with the entry" },
  { field: "Contact and resume version", detail: "Who you spoke to, which resume went out" },
  { field: "Status and next action", detail: "Stage, plus the next step and its due date" },
];
const TEMPLATE_COLUMNS: { field: string; detail: string }[] = [
  { field: "Company", detail: "Who is hiring — the name you will search for later" },
  { field: "Role", detail: "The job title as the posting words it" },
  { field: "Stage", detail: "Applied, screening, interview, offer, closed" },
  { field: "Date applied", detail: "When the application went out" },
  { field: "Due date", detail: "The next date that needs action from you" },
  { field: "Next action", detail: "The one step that moves it forward" },
  { field: "Notes", detail: "The posting, contacts and anything said" },
  { field: "Resume version", detail: "Which resume you sent for this application" },
];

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
            {sec.items?.length ? (
              <div className={sec.id === "record" || sec.id === "template" ? "jt-section-rows jt-section-rows--with-aside" : "jt-section-rows"}>
                <div>
                  <SectionItems items={sec.items} />
                </div>
                {sec.id === "record" || sec.id === "template" ? (
                  <aside className="jt-section-aside" aria-label={sec.id === "template" ? "Columns a job application tracker template needs" : "Fields each entry keeps"}>
                    <table className="jt-table jt-table--compact">
                      <caption className="sr-only">{sec.id === "template" ? "Columns a job application tracker template needs" : "Fields each application entry keeps"}</caption>
                      <thead>
                        <tr>
                          <th scope="col">Field</th>
                          <th scope="col">{sec.id === "template" ? "What it answers" : "Kept with the entry"}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(sec.id === "template" ? TEMPLATE_COLUMNS : RECORD_FIELDS).map((row) => (
                          <tr key={row.field}>
                            <th scope="row">{row.field}</th>
                            <td>{row.detail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </aside>
                ) : null}
              </div>
            ) : null}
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

