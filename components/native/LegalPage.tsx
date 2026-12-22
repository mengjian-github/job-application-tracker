import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import SectionItems from "./SectionItems";

const config = siteConfig;

type Section = {
  id: string;
  title: string;
  body?: string;
  items?: (string | { title: string; body?: string })[];
  table?: { caption?: string; columns: string[]; rows: { cells: string[]; status?: string; observedAt?: string; sourceUrl?: string }[]; lastCheckedAt?: string };
};

export default function LegalPage({
  content,
  kind,
}: {
  content: Record<string, unknown>;
  kind: "privacy" | "terms" | "cookies" | "refund";
}) {
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as { question: string; answer: string }[];
  const hero = content as { h1?: string; title?: string; description?: string; heroText?: string };

  return (
    <div className="jt-page">
      <SiteHeader config={config} />
      <main id="jt-main">
        <section className="jt-hero jt-hero-plain">
          <div className="jt-shell">
            <h1>{hero.h1 ?? hero.title}</h1>
            {hero.heroText ? <p className="jt-hero-lede">{renderCopy(hero.heroText)}</p> : null}
          </div>
        </section>

        <div className="jt-shell jt-legal">
          <nav className="jt-toc" aria-label="On this page">
            <h2>On this page</h2>
            <ul>
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>{s.title}</a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="jt-legal-body">
            {sections.map((sec) => (
              <section
                key={sec.id}
                id={sec.id}
                className="jt-legal-section"
                aria-labelledby={`${sec.id}-title`}
              >
                <h2 id={`${sec.id}-title`}>{sec.title}</h2>
                {sec.body
                  ? sec.body.split("\n\n").map((p, i) => (
                      <p key={i} className="jt-prose">
                        {renderCopy(p)}
                      </p>
                    ))
                  : null}
                {sec.items?.length ? <SectionItems items={sec.items} /> : null}
                {sec.table ? (
                  <div className="ss-scroll">
                    <table className="jt-table">
                      {sec.table.caption ? <caption>{sec.table.caption}</caption> : null}
                      <thead>
                        <tr>
                          {(sec.table.columns ?? []).map((h, i) => (
                            <th key={i} scope="col">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sec.table.rows.map((row, ri) => (
                          <tr key={ri}>
                            {(row.cells ?? []).map((cell, ci) =>
                              ci === 0 ? (
                                <th key={ci} scope="row">
                                  {renderCopy(cell, `r${ri}c${ci}`)}
                                </th>
                              ) : (
                                <td key={ci}>{renderCopy(cell, `r${ri}c${ci}`)}</td>
                              ),
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </section>
            ))}

            {faq.length ? (
              <section className="jt-legal-section" id="faq" aria-labelledby={`${kind}-faq-title`}>
                <h2 id={`${kind}-faq-title`}>Questions</h2>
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
          </div>
        </div>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
