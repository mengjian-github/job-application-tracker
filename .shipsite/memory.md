# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-25 · Keep the site's pages and pricing as they are, and wire only the shared sign-in and payment modules plus the isolated preview and production D1 bindings and worker-first API handling in wrangler.toml. — owner's words: "never create pages or change pricing, and set the verified isolated preview and production D1 bindings and worker-first API handling in wrangler.toml" — why: The operator scoped this round strictly to mounting the platform modules and configuring bindings without any page or pricing changes. (from owner)

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2026-12-23 · QA keeps finding: route-6:word-per-line:390px th "Stripe checkout" 2 words on 2 lines, 116px wide: the column is too narrow for its words; widen the label column (a min-width, or set terms above their values on narrow sc — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_84e562df-f4f-infra-qa)

## Lessons
- 2026-12-23 · SiteEvents is mounted once in app/layout.tsx so native (SiteChrome) pages report page_view; removing it silently drops analytics on /pricing/ etc. — why: Conversion-check finding: native pages rendered SiteChrome, not Layout.tsx, so 0/8 funnel steps had data. (from run_7dc49f06-370)
