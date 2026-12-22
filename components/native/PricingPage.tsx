import { renderCopy } from "@/lib/copy";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { BillingSwitch } from "@/components/native/BillingSwitch";
import SectionItems from "./SectionItems";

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

const FAQS: { question: string; answer: string }[] = [
  {
    question: "Do I need an account to use the tracker?",
    answer:
      "No. The tracker works without sign-up: applications, drafts and notes stay in this browser's local storage on your device.",
  },
  {
    question: "What does Pro add?",
    answer:
      "Pro adds resume-versus-job-description keyword comparison: paste both texts, press Compare keywords, and see which terms from the posting are missing from your resume. Pro includes 60 comparisons per month.",
  },
  {
    question: "What happens to my data if I stop paying?",
    answer:
      "Nothing changes on your device. Applications, drafts and notes live in this browser's local storage; Pro only unlocks the comparison. If Pro lapses, comparison pauses and everything else keeps working.",
  },
  {
    question: "How do I cancel?",
    answer:
      "Manage or cancel your subscription from the billing portal link in your receipt email, or from the site's contact page. Cancellation stops the next renewal; the current period runs to its end.",
  },
  {
    question: "Is there a refund policy?",
    answer: "Yes. See the refund policy for the terms that apply to Pro subscriptions.",
  },
];

export default function PricingPage({ content }: { content: Record<string, unknown> }) {
  const sections = (content.sections ?? []) as Section[];
  const faqList = ((content.faq ?? []) as { question: string; answer: string }[]).length
    ? (content.faq as { question: string; answer: string }[])
    : FAQS;
  const hero = content as { h1?: string; title?: string; description?: string; heroText?: string };

  return (
    <div className="jt-page">
      <SiteHeader />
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
                  <>
                    <a
                      className="jt-btn jt-btn-primary jt-tier-cta jt-cta-annual"
                      href="/api/pay/checkout?plan=pro-annual"
                      data-shipsite-checkout=""
                      data-product="pro-annual"
                      data-shipsite-cta=""
                      data-shipsite-moment="page"
                      data-shipsite-offer="pro-annual"
                    >
                      Start Pro annual
                    </a>
                    <a
                      className="jt-btn jt-btn-primary jt-tier-cta jt-cta-monthly"
                      href="/api/pay/checkout?plan=pro"
                      data-shipsite-checkout=""
                      data-product="pro"
                      data-shipsite-cta=""
                      data-shipsite-moment="page"
                      data-shipsite-offer="pro"
                    >
                      Start Pro monthly
                    </a>
                  </>
                )}
              </section>
            ))}
          </div>
        </div>

        <div className="jt-shell">
          {sections.map((sec) =>
            sec.id === "plans" ? null : (
              <section
                key={sec.id}
                id={sec.id}
                className="jt-section"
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
                {sec.id === "compare" ? (
                  <div className="ss-scroll jt-compare">
                    <table className="jt-table">
                      <caption className="jt-compare-caption">
                        Free and Pro, side by side
                      </caption>
                      <thead>
                        <tr>
                          {COMPARISON.head.map((h, i) => (
                            <th key={i} scope="col">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {COMPARISON.rows.map((row) => (
                          <tr key={row[0]}>
                            <th scope="row">{row[0]}</th>
                            <td>{row[1]}</td>
                            <td>{row[2]}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </section>
            ),
          )}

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
      <SiteFooter />
    </div>
  );
}
