import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { BillingSwitch } from "@/components/native/BillingSwitch";
import SectionItems from "./SectionItems";

const config = siteConfig;

type Section = {
  id: string;
  title: string;
  body?: string;
  items?: (string | { title: string; body?: string })[];
  table?: { caption?: string; columns: string[]; rows: { cells: string[]; status?: string; observedAt?: string; sourceUrl?: string }[]; lastCheckedAt?: string };
};

// Billing variants the toggle swaps between; contract: monthly default,
// annual shown as $6/mo with the true yearly charge beside it.
type Variant = { price: string; period: string; terms: string; id: string };

const TIERS = [
  {
    id: "free",
    name: "Free",
    blurb: "Everything you need to track the search, on your own device.",
    features: [
      "Today, board and table views of every application",
      "Add, edit and move applications through all seven stages",
      "CSV import with column mapping, preview and duplicate flags",
      "Cell-safe CSV export for Excel, Sheets or Numbers",
      "Follow-up and thank-you email drafts you copy yourself",
      "Sample set you can load and clear",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    blurb: "Match every resume against the posting before you apply.",
    features: [
      "Everything in Free, unchanged",
      "Paste a resume and a job description to compare keywords",
      "60 comparisons per month",
      "Matched and missing keywords in one glance",
      "Runs entirely on this device",
    ],
  },
];

const TABLE: Record<string, Record<string, Variant>> = {
  free: {
    monthly: { price: "$0", period: "forever", terms: "No account needed", id: "" },
    annual: { price: "$0", period: "forever", terms: "No account needed", id: "" },
  },
  pro: {
    monthly: { price: "$9", period: "/mo", terms: "Billed $9 monthly · cancel anytime", id: "pro" },
    annual: { price: "$6", period: "/mo", terms: "Billed $72 yearly · save 33%", id: "pro-annual" },
  },
};

const COMPARISON = {
  head: ["", "Free", "Pro"],
  rows: [
    ["Applications tracked", "Unlimited", "Unlimited"],
    ["Today, board and table views", "Yes", "Yes"],
    ["CSV import and export", "Yes", "Yes"],
    ["Follow-up and thank-you drafts", "Yes", "Yes"],
    ["Resume vs. job-description comparison", "—", "60 per month"],
    ["Price", "$0", "$9/month or $72/year"],
  ],
};

// Fallback copy if content/pricing.json's keywordSample block is absent.
// The block itself is the approved sample content; this mirrors its shape.
type KeywordSample = {
  title: string;
  illustrativeLabel: string;
  note: string;
  resumeHeading: string;
  resume: string;
  jdHeading: string;
  jd: string;
  outputHeading: string;
  matchedHeading: string;
  matched: string[];
  missingHeading: string;
  missing: string[];
};

const FAQS: { question: string; answer: string }[] = [
  {
    question: "What am I charged and when?",
    answer: "Pro is $9 a month or $72 a year, charged at checkout through a hosted Stripe checkout. The annual plan renews once a year; the monthly plan renews monthly until you cancel.",
  },
  {
    question: "How do I cancel?",
    answer:
      "Cancel any time from your billing settings, or ask through [the contact page](/contact/). Cancellation stops the next renewal: Pro stays active until the end of the period you paid for, then the tracker returns to the free plan. Applications stored on your device are never affected.",
  },
  {
    question: "Can I get a refund?",
    answer:
      "Refund requests are accepted within 14 days of the charge — the full terms are on the [refund page](/refund/). There is no partial refund for the unused months of a yearly plan unless the charge itself was wrong. If a payment went wrong, describe it through the [contact form](/contact/) with the date and amount.",
  },
  {
    question: "Does buying Pro upload my resume?",
    answer:
      "No. Pro comparisons run on your device. Your resume text and job description never leave your browser, and nothing about them goes into analytics.",
  },
  {
    question: "Is there a cap on the free plan?",
    answer:
      "No stated cap on tracked applications, imports, exports or drafts, and no account required. Pro is the only paid thing on this site.",
  },
];

export default function PricingPage({ content }: { content: Record<string, unknown> }) {
  const sections = (content.sections ?? []) as Section[];
  const faqList = ((content.faq ?? []) as { question: string; answer: string }[]).length
    ? (content.faq as { question: string; answer: string }[])
    : FAQS;
  const hero = content as { h1?: string; title?: string; description?: string; heroText?: string };
  const sample = (content.keywordSample ?? null) as KeywordSample | null;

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

        <div className="jt-shell">
          <div className="jt-pricing" data-mode="monthly">
            <BillingSwitch table={TABLE} defaultFreq="monthly" />
            <div className="jt-toggle" role="group" aria-label="Billing period">
              <button
                type="button"
                className="jt-toggle-btn"
                data-billing="monthly"
                aria-pressed="true"
                aria-label="Show monthly billing"
              >
                Monthly
              </button>
              <button
                type="button"
                className="jt-toggle-btn"
                data-billing="annual"
                aria-pressed="false"
                aria-label="Show annual billing"
              >
                Annual — save 33%
              </button>
            </div>

            {TIERS.map((tier) => (
              <section
                key={tier.id}
                id={tier.id}
                className={`jt-tier${tier.id === "pro" ? " jt-tier-pro" : ""}`}
                aria-labelledby={`${tier.id}-title`}
              >
                <h2 id={`${tier.id}-title`}>{tier.name}</h2>
                {tier.id === "pro" ? <p className="jt-tier-flag">Recommended</p> : null}
                <p className="jt-tier-price">
                  <span className="jt-price-amount" data-price={tier.id}>
                    {TABLE[tier.id].monthly.price}
                  </span>
                  <span className="jt-price-period" data-price-period={tier.id}>
                    {TABLE[tier.id].monthly.period}
                  </span>
                </p>
                <p className="jt-tier-terms" data-terms={tier.id}>
                  {TABLE[tier.id].monthly.terms}
                </p>
                <p className="jt-tier-blurb">{tier.blurb}</p>
                <ul className="jt-tier-list">
                  {tier.features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                {tier.id === "free" ? (
                  <a className="jt-btn jt-btn-secondary jt-tier-cta" href="/#tool">
                    Open the tracker
                  </a>
                ) : (
                  // Free-first launch: nothing to buy today. Pro stays listed as
                  // coming soon; a later change turns its checkout on.
                  <p className="jt-tier-cta jt-tier-cta-soon">
                    Coming soon
                  </p>
                )}
              </section>
            ))}
          </div>
        </div>

        {/* Verifiable sample: the Pro comparison's own output shape, labelled as
            illustrative. No reviews, counts or countdown — free-first stays. */}
        {sample ? (
        <div className="jt-shell">
          <section className="jt-section" id="sample" aria-labelledby="sample-title">
            <p className="jt-eyebrow">{sample.illustrativeLabel}</p>
            <h2 id="sample-title">{sample.title}</h2>
            <p className="jt-section-lede">{sample.note}</p>
            <div className="jt-drafts-grid">
              <div className="jt-field">
                <h3>{sample.resumeHeading}</h3>
                <p className="jt-prose">{sample.resume}</p>
              </div>
              <div className="jt-field">
                <h3>{sample.jdHeading}</h3>
                <p className="jt-prose">{sample.jd}</p>
              </div>
            </div>
            <div className="jt-compare">
              <h3>{sample.outputHeading}</h3>
              <div className="jt-compare-result">
                <p>
                  <strong>{sample.matchedHeading}:</strong>{" "}
                  {sample.matched.map((w) => (
                    <span key={w} className="jt-chip jt-chip-hit">
                      {w}
                    </span>
                  ))}
                </p>
                <p>
                  <strong>{sample.missingHeading}:</strong>{" "}
                  {sample.missing.map((w) => (
                    <span key={w} className="jt-chip jt-chip-miss">
                      {w}
                    </span>
                  ))}
                </p>
              </div>
            </div>
          </section>
        </div>
        ) : null}

        <div className="jt-shell">
          {sections.map((sec) => (
            <section
              key={sec.id}
              id={sec.id}
              className="jt-section"
              aria-labelledby={`${sec.id}-title`}
            >
              <h2 id={`${sec.id}-title`}>{sec.title}</h2>
              {sec.id === "plans" ? (
                <>
                  <div className="jt-split jt-plans-split">
                    <div>
                      {sec.body
                        ? sec.body.split("\n\n").map((p, i) => (
                            <p key={i} className="jt-prose">
                              {renderCopy(p)}
                            </p>
                          ))
                        : null}
                    </div>
                    {sec.table ? (
                      <aside className="jt-aside jt-plans-aside" aria-label={sec.table.caption ?? sec.title}>
                        <div className="ss-scroll jt-compare">
                          <table className="jt-table">
                            <caption className="jt-compare-caption">
                              {sec.table.caption ?? "Free and Pro, side by side"}
                            </caption>
                            <thead>
                              <tr>
                                {sec.table.columns.map((h, i) => (
                                  <th key={i} scope="col">
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {sec.table.rows.map((row) => (
                                <tr key={row.cells[0]}>
                                  <th scope="row">{row.cells[0]}</th>
                                  {row.cells.slice(1).map((cell, i) => (
                                    <td key={i}>{cell}</td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </aside>
                    ) : null}
                  </div>
                  {sec.items?.length ? (
                    <div className="jt-plan-grid">
                      {sec.items.map((raw, i) => {
                        const item = typeof raw === "string" ? { title: raw, body: undefined } : raw;
                        return (
                          <div className="jt-plan-card" key={i}>
                            <h3 className="jt-plan-card-title">{renderCopy(item.title, `${i}-t`)}</h3>
                            {item.body ? <p className="jt-plan-card-body">{renderCopy(item.body, `${i}-`)}</p> : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  {sec.body
                    ? sec.body.split("\n\n").map((p, i) => (
                        <p key={i} className="jt-prose">
                          {renderCopy(p)}
                        </p>
                      ))
                    : null}
                  {sec.items?.length ? <SectionItems items={sec.items} /> : null}
                  {sec.table ? (
                    <div className="ss-scroll jt-compare">
                      <table className="jt-table">
                        <caption className="jt-compare-caption">
                          {sec.table.caption ?? "Free and Pro, side by side"}
                        </caption>
                        <thead>
                          <tr>
                            {sec.table.columns.map((h, i) => (
                              <th key={i} scope="col">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sec.table.rows.map((row) => (
                            <tr key={row.cells[0]}>
                              <th scope="row">{row.cells[0]}</th>
                              {row.cells.slice(1).map((cell, i) => (
                                <td key={i}>{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </>
              )}
            </section>
          ))}

          {faqList.length ? (
            <section className="jt-section" id="faq" aria-labelledby="faq-title">
              <h2 id="faq-title">Questions</h2>
              <div className="jt-faq">
                {faqList.map((f) => (
                  <details key={f.question}>
                    <summary>{f.question}</summary>
                    <p>{renderCopy(f.answer)}</p>
                  </details>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
