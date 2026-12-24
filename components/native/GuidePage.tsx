import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import SectionItems from "./SectionItems";

type Section = {
  id: string;
  title: string;
  body?: string;
  items?: (string | { title: string; body?: string })[];
};

type Cta = { label: string; href: string; primary?: boolean };

// The starter-csv section embeds its CSV between two --- lines; render it
// as a copyable pre block rather than prose paragraphs.
function splitCsvBody(body: string): { pre: string; csv: string | null; post: string } {
  const parts = body.split(/\n-{3,}\n/);
  if (parts.length < 3) return { pre: body, csv: null, post: "" };
  return { pre: parts[0], csv: parts[1].trim(), post: parts.slice(2).join("\n\n") };
}

export default function GuidePage({ content }: { content: Record<string, unknown> }) {
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as { question: string; answer: string }[];
  const ctas = (content.ctas ?? []) as Cta[];
  const hero = content as { h1?: string; title?: string; description?: string; heroText?: string };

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
                  <a
                    key={i}
                    className={"jt-btn " + (cta.primary ? "jt-btn-primary" : "jt-btn-secondary")}
                    href={cta.href}
                  >
                    {cta.label}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        <div className="jt-shell">
          {sections.map((sec) => {
            if (sec.id === "starter-csv" && sec.body) {
              const { pre, csv, post } = splitCsvBody(sec.body);
              return (
                <section key={sec.id} id={sec.id} className="jt-section" aria-labelledby={`${sec.id}-title`}>
                  <h2 id={`${sec.id}-title`}>{sec.title}</h2>
                  {pre
                    ? pre.split("\n\n").map((p, i) => (
                        <p key={i} className="jt-prose">
                          {renderCopy(p)}
                        </p>
                      ))
                    : null}
                  {csv ? (
                    <pre role="group" className="jt-code" aria-label="Starter CSV file contents">
                      {csv}
                    </pre>
                  ) : null}
                  {post
                    ? post
                        .split("\n\n")
                        .filter((p) => p.trim())
                        .map((p, i) => (
                          <p key={i} className="jt-prose">
                            {renderCopy(p)}
                          </p>
                        ))
                    : null}
                </section>
              );
            }
            return (
              <section key={sec.id} id={sec.id} className="jt-section" aria-labelledby={`${sec.id}-title`}>
                <h2 id={`${sec.id}-title`}>{sec.title}</h2>
                {sec.body
                  ? sec.body.split("\n\n").map((p, i) => (
                      <p key={i} className="jt-prose">
                        {renderCopy(p)}
                      </p>
                    ))
                  : null}
                {sec.items?.length ? <SectionItems items={sec.items} /> : null}
              </section>
            );
          })}

          {faq.length ? (
            <section className="jt-section" id="guide-faq" aria-labelledby="guide-faq-title">
              <h2 id="guide-faq-title">Questions</h2>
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
                <a className="jt-link" href="/">
                  Open the free job application tracker
                </a>{" "}
                — the Today view, board and table this guide describes.
              </li>
              <li>
                <a className="jt-link" href="/job-search-spreadsheet/">
                  Job search spreadsheet template
                </a>{" "}
                — the nine columns, a filled example row and the five steps to set the sheet up.
              </li>
              <li>
                <a className="jt-link" href="/pricing/">
                  Pricing
                </a>{" "}
                — what the free plan includes and what Pro adds.
              </li>
            </ul>
          </section>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
