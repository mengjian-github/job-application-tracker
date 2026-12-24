import { renderCopy } from "@/lib/copy";
import type { PageContent } from "@/lib/content";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import SectionItems from "./SectionItems";

type Section = {
  id: string;
  title: string;
  body?: string;
  items?: (string | { title: string; body?: string })[];
};

type Cta = { label: string; href: string; primary?: boolean };

// The example-row section embeds its CSV between two --- lines; render it as a
// copyable pre block rather than prose paragraphs, like the guide's starter CSV.
function splitCsvBody(body: string): { pre: string; csv: string | null; post: string } {
  const parts = body.split(/\n-{3,}\n/);
  if (parts.length < 3) return { pre: body, csv: null, post: "" };
  return { pre: parts[0], csv: parts[1].trim(), post: parts.slice(2).join("\n\n") };
}

export default function JobSearchSpreadsheetPage({ content }: { content: PageContent }) {
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as { question: string; answer: string }[];
  const ctas = (content.ctas ?? []) as Cta[];
  const hero = content as PageContent & { h1?: string; title?: string; heroText?: string };

  return (
    <div className="jt-page">
      <SiteHeader config={siteConfig} />
      <main id="jt-main">
        <section className="jt-hero jt-hero-plain">
          <div className="jt-shell">
            <h1>{hero.h1 ?? hero.title}</h1>
            {hero.heroText ? <p className="jt-hero-lede">{renderCopy(hero.heroText)}</p> : null}
            {ctas.length ? (
              <div className="jt-hero-ctas">
                {ctas.map((cta, i) => (
                  <a key={i} className={"jt-btn " + (cta.primary ? "jt-btn-primary" : "jt-btn-secondary")} href={cta.href}>
                    {cta.label}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        <div className="jt-shell">
          {sections.map((sec) => {
            const isCsv = Boolean(sec.body && /\n-{3,}\n/.test(sec.body));
            const csv = isCsv ? splitCsvBody(sec.body as string) : null;
            return (
              <section key={sec.id} id={sec.id} className="jt-section" aria-labelledby={`${sec.id}-title`}>
                <h2 id={`${sec.id}-title`}>{sec.title}</h2>
                {csv ? (
                  <>
                    {csv.pre
                      .split("\n\n")
                      .filter((p) => p.trim())
                      .map((p, i) => (
                        <p key={i} className="jt-prose">
                          {renderCopy(p)}
                        </p>
                      ))}
                    {csv.csv ? (
                      <pre role="group" className="jt-code" aria-label="Example row contents">
                        {csv.csv}
                      </pre>
                    ) : null}
                    {csv.post
                      .split("\n\n")
                      .filter((p) => p.trim())
                      .map((p, i) => (
                        <p key={`post-${i}`} className="jt-prose">
                          {renderCopy(p)}
                        </p>
                      ))}
                  </>
                ) : (
                  sec.body
                    ?.split("\n\n")
                    .filter((p) => p.trim())
                    .map((p, i) => (
                      <p key={i} className="jt-prose">
                        {renderCopy(p)}
                      </p>
                    ))
                )}
                {sec.items?.length ? <SectionItems items={sec.items} /> : null}
              </section>
            );
          })}

          {faq.length ? (
            <section className="jt-section" id="spreadsheet-faq" aria-labelledby="spreadsheet-faq-title">
              <h2 id="spreadsheet-faq-title">Questions</h2>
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

          <section className="jt-section" id="related" aria-labelledby="related-title">
            <h2 id="related-title">Related pages</h2>
            <ul className="jt-list">
              <li>
                <a className="jt-link" href="/how-to-track-job-applications/">
                  How to track job applications
                </a>{" "}
                — the same fields and follow-up rules, worked through as a step-by-step guide with a starter CSV.
              </li>
              <li>
                <a className="jt-link" href="/">
                  Open the free job application tracker
                </a>{" "}
                — import the sheet you just built and see today's follow-ups.
              </li>
            </ul>
          </section>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
