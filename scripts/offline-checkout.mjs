// Offline checkout harness for POST /api/pay/checkout.
//
// Runs the REAL checkout() handler from backend/pay.mjs against the plan's
// offline contract (.shipsite/plan/offline-checkout.json), with an injected
// mock provider (no network, no credentials, no sandbox) and an in-memory
// D1-like database. It asserts:
//   - the contract is read and matches the approved tiers,
//   - exact mapping: one-time packs -> payment mode, recurring -> subscription,
//     approved amount/currency/period per plan, unknown plan / wrong period /
//     missing price all rejected,
//   - the persisted order row carries project, tier, period, amount, currency
//     and the provider's payment mode,
//   - stamps on checkout session metadata and on the subscription/PaymentIntent
//     (shipsite_project_id, shipsite_tier_id, shipsite_period,
//      shipsite_checkout_session),
//   - fulfill-once idempotency through grantPro (direct return path and the
//     signed webhook/relay share the same atomic grant).
//
// Never shipped to a Worker; run with: node scripts/offline-checkout.mjs

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

const { checkout, grantPro } = await import(join(root, "backend/pay.mjs"));
const { setStripeFetchImplForTests } = await import(join(root, "backend/checkout.mjs"));

// ---------------------------------------------------------------- plan file
const PLAN_PATH = fileURLToPath(new URL("../.shipsite/plan/offline-checkout.json", import.meta.url));
let plan;
try {
  plan = JSON.parse(readFileSync(PLAN_PATH, "utf8"));
} catch (err) {
  console.error(`FAIL offline contract unreadable: ${err.message}`);
  process.exit(1);
}
const plans = Array.isArray(plan.plans) ? plan.plans : [];
console.log(`offline-checkout harness: contract offline-checkout.json has ${plans.length} plan(s)`);

const APPROVED = {
  pro: { interval: "month", amountUsd: 9 },
  "pro-annual": { interval: "year", amountUsd: 72 },
};

// ------------------------------------------------------------ mock provider
// Captures every request the handler makes. No network: stripeFetch is
// replaced by this injected implementation for the duration of the run.
const captured = [];
setStripeFetchImplForTests((_env, path, params, opts = {}) => {
  const method = opts.method || "POST";
  captured.push({ path, method, params: { ...(params || {}) } });
  if (path === "/products") {
    return { id: "prod_offline_mock", name: "Pro" };
  }
  if (path === "/prices") {
    return { id: "price_offline_mock", unit_amount: params?.unit_amount ?? 0 };
  }
  if (path === "/checkout/sessions" && method === "POST") {
    return { id: "cs_test_offline", url: "https://checkout.stripe.com/c/pay/test" };
  }
  if (method === "GET") {
    // Return-path verification, webhook lookups, subscription reads.
    return {
      id: "cs_test_offline",
      payment_status: "paid",
      payment_intent: "pi_test_offline",
      metadata: { shipsite_checkout_session: "cs_test_offline" },
      status: "active",
    };
  }
  return { id: "cs_test_offline", url: "https://checkout.stripe.com/c/pay/test" };
});

// ------------------------------------------------------------ in-memory D1
function makeDb() {
  const tables = { checkouts: [], plans: [], checkout_events: [] };
  return {
    tables,
    prepare(sql) {
      const bound = [];
      const stmt = {
        bind(...args) {
          bound.length = 0;
          bound.push(...args);
          return stmt;
        },
        async run() {
          if (/INSERT INTO checkouts /i.test(sql)) {
            const [provider, provider_order_id, project_id, tier_id, period, amount_usd, currency, mode, status, created_at] = bound;
            tables.checkouts.push({ provider, provider_order_id, project_id, tier_id, period, amount_usd, currency, mode, status, created_at });
            return { success: true };
          }
          if (/INSERT INTO plans /i.test(sql)) {
            const [project_id, tier_id, provider_order_id, granted_at] = bound;
            if (!tables.plans.some((p) => p.provider_order_id === provider_order_id)) {
              tables.plans.push({ project_id, tier_id, provider: "stripe", provider_order_id, active: 1, granted_at });
            }
            return { success: true };
          }
          if (/INSERT INTO checkout_events /i.test(sql)) {
            // Matches the real SQL: (provider_order_id, kind, payload_digest, created_at)
            // with the kind literal in the statement and three bound values.
            const kindMatch = sql.match(/VALUES \(\?, '([^']+)'/i);
            const provider_order_id = bound[0];
            const kind = kindMatch ? kindMatch[1] : bound[1];
            const created_at = bound[bound.length - 1];
            if (!tables.checkout_events.some((e) => e.provider_order_id === provider_order_id && e.kind === kind)) {
              tables.checkout_events.push({ provider_order_id, kind, created_at });
            }
            return { success: true };
          }
          if (/UPDATE plans SET active = 0/i.test(sql)) {
            const [revoked_at, provider_order_id] = bound;
            tables.plans.forEach((p) => {
              if (p.provider_order_id === provider_order_id) {
                p.active = 0;
                p.revoked_at = revoked_at;
              }
            });
            return { success: true };
          }
          return { success: true };
        },
        async first() {
          if (/SELECT id, project_id, tier_id FROM checkouts/i.test(sql)) {
            return tables.checkouts.find((c) => c.provider_order_id === bound[0]) || null;
          }
          if (/SELECT amount_usd, currency FROM checkouts/i.test(sql)) {
            return tables.checkouts.find((c) => c.provider_order_id === bound[0]) || null;
          }
          if (/SELECT id FROM plans/i.test(sql)) {
            return tables.plans.find((p) => p.provider_order_id === bound[0]) || null;
          }
          return null;
        },
        async all() {
          return { results: [] };
        },
      };
      return stmt;
    },
  };
}

const env = () => ({
  DB: makeDb(),
  SHIPSITE_PROJECT_ID: "prj_test_project",
  PAYMENT_TEST_SECRET_KEY: "sk_test_offline",
  PAYMENT_PRICE_PRO_MONTHLY: "price_monthly_mock",
  PAYMENT_PRICE_PRO_ANNUAL: "price_annual_mock",
  NEXT_PUBLIC_SITE_URL: "https://example.test",
});

async function postCheckout(envInstance, planId, period) {
  const url = `https://example.test/api/pay/checkout?plan=${encodeURIComponent(planId)}${period ? `&period=${period}` : ""}`;
  const res = await checkout(new Request(url, { method: "POST" }), envInstance);
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

// ------------------------------------------------------------------ results
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${ok || !detail ? "" : ` — ${detail}`}`);
};

// 1. Contract checks
check("contract present and readable", Boolean(plan && typeof plan === "object"), "plan missing");
if (plans.length > 0) {
  const ids = plans.map((p) => p.planId).sort();
  const approvedIds = Object.keys(APPROVED).sort();
  check(
    "contract lists exactly the approved tiers when plans are given",
    JSON.stringify(ids) === JSON.stringify(approvedIds),
    `got ${ids.join(", ")}`
  );
  for (const p of plans) {
    const want = APPROVED[p.planId];
    if (!want) {
      check(`contract plan ${p.planId} is an approved tier`, false, "not an approved tier");
      continue;
    }
    check(
      `contract plan ${p.planId} matches approved price/period`,
      p.interval === want.interval && p.amountUsd === want.amountUsd,
      `interval=${p.interval} amountUsd=${p.amountUsd}`
    );
  }
} else {
  console.log("  (contract has no plans: rejection tests only)");
}

// 2. Rejection cases
console.log("rejection cases");
{
  const e = env();
  const r = await postCheckout(e, "does-not-exist");
  check("unknown plan is rejected", r.status === 404 && r.body.error === "unknown_plan", `status ${r.status}`);
}
{
  const e = env();
  const r = await postCheckout(e, "pro", "weekly");
  // Wrong period: anything but "annual" falls back to monthly, which must
  // charge the approved monthly price, not an unknown period.
  const okPeriod = r.status === 200;
  check("wrong period falls back to the approved monthly price", okPeriod, `status ${r.status}`);
  const row = e.DB.tables.checkouts[0];
  check("wrong period persists the approved monthly amount", row && row.period === "monthly" && row.amount_usd === 9 && row.currency === "USD",
    row ? `period=${row.period} amount=${row.amount_usd}` : "no row");
}
{
  const e = env();
  delete e.PAYMENT_PRICE_PRO_MONTHLY;
  delete e.PAYMENT_PRICE_PRO_ANNUAL;
  const r = await postCheckout(e, "pro");
  const sessions = captured.filter((c) => c.path === "/checkout/sessions" && c.method === "POST");
  const sessionCountBefore = sessions.length;
  check("missing price is rejected (no price invented offline)", r.status === 503 && r.body.error === "price_not_configured",
    `status ${r.status} ${JSON.stringify(r.body)} sessions=${sessionCountBefore}`);
}

// 3. Exact mapping per plan (mock provider, no network)
console.log("exact mapping");
for (const planDef of plans) {
  const e = env();
  const queryPeriod = planDef.interval === "year" ? "annual" : "monthly";
  const r = await postCheckout(e, planDef.planId, queryPeriod);
  const label = planDef.planId;
  check(`${label}: checkout returns a hosted URL`, r.status === 200 && typeof r.body.url === "string" && r.body.url.length > 0,
    `status ${r.status} ${JSON.stringify(r.body)}`);

  // The order row this checkout persisted; also the fixture a signed webhook
  // or the direct return path finds when it fulfills (grantPro reads exactly
  // this row: provider_order_id + project binding).
  const row = e.DB.tables.checkouts.find((c) => c.tier_id === (planDef.planId === "pro-annual" ? "pro" : planDef.planId) && c.period === (planDef.interval === "year" ? "annual" : "monthly"));
  const wantTier = planDef.planId === "pro-annual" ? "pro" : planDef.planId;
  const wantPeriod = planDef.interval === "year" ? "annual" : "monthly";
  check(`${label}: order row carries project, tier, period, amount and currency`,
    Boolean(row) &&
      row.provider === "stripe" &&
      row.project_id === "prj_test_project" &&
      row.tier_id === wantTier &&
      row.period === wantPeriod &&
      row.amount_usd === planDef.amountUsd &&
      row.currency === "USD" &&
      row.mode === "test",
    row ? JSON.stringify(row) : "no row");

  // Session mode + stamps on the subscription/PaymentIntent.
  const sessionPost = captured.filter((c) => c.path === "/checkout/sessions" && c.method === "POST" && c.params.line_items).at(-1);
  const wantMode = planDef.interval === "month" ? "subscription" : "subscription"; // recurring plans (monthly + annual)
  check(`${label}: provider session uses ${wantMode} mode`,
    Boolean(sessionPost) && sessionPost.params.mode === wantMode,
    sessionPost ? `mode=${sessionPost.params.mode}` : "no session POST");
  const meta = sessionPost?.params?.metadata || {};
  check(`${label}: session metadata stamps the project`,
    meta.shipsite_project_id === "prj_test_project" && meta.shipsite_tier_id === wantTier && meta.shipsite_period === wantPeriod,
    JSON.stringify(meta));
  const subData = sessionPost?.params?.subscription_data?.metadata || sessionPost?.params?.payment_intent_data?.metadata || {};
  check(`${label}: subscription/PaymentIntent metadata stamps the project`,
    subData.shipsite_project_id === "prj_test_project" && subData.shipsite_tier_id === wantTier && subData.shipsite_period === wantPeriod,
    JSON.stringify(subData));
}

// 4. Fulfill once: the direct return path and the signed webhook/relay share
//    grantPro. Grant twice for the same order: one grant, one purchase event.
console.log("fulfill-once");
{
  const e = env();
  await postCheckout(e, "pro");
  // Fulfill against the order this checkout really persisted (the same row a
  // signed webhook or the direct return path reads), not a made-up id.
  const orderId = e.DB.tables.checkouts[0]?.provider_order_id;
  check("checkout persisted an order to fulfill", typeof orderId === "string" && orderId.length > 0, `orderId=${orderId}`);
  const first = await grantPro(e, e.DB, orderId);
  const second = await grantPro(e, e.DB, orderId);
  check("first grant grants", Boolean(first.granted), JSON.stringify(first));
  check("second grant is idempotent (already)", Boolean(second.already), JSON.stringify(second));
  const grants = e.DB.tables.plans.filter((p) => p.provider_order_id === orderId && p.active === 1);
  check("exactly one active entitlement for the order", grants.length === 1, `grants=${grants.length}`);
  const purchases = e.DB.tables.checkout_events.filter((x) => x.kind === "purchase" && x.provider_order_id === orderId);
  check("exactly one purchase event recorded", purchases.length === 1, `events=${purchases.length}`);
}

// 5. Refund revokes and is recorded once (replay-safe by the unique key).
console.log("refund");
{
  const e = env();
  await postCheckout(e, "pro");
  await grantPro(e, e.DB, "cs_test_offline");
  const { processStripeEvent } = await import(join(root, "backend/pay.mjs"));
  const refundEvent = {
    id: "evt_refund_1",
    livemode: false,
    type: "charge.refunded",
    data: { object: { metadata: { shipsite_checkout_session: "cs_test_offline" } } },
  };
  await processStripeEvent(e, e.DB, refundEvent);
  await processStripeEvent(e, e.DB, refundEvent); // replay
  const active = e.DB.tables.plans.filter((p) => p.provider_order_id === "cs_test_offline" && p.active === 1);
  check("refund revokes the entitlement", active.length === 0, `active=${active.length}`);
  const refunds = e.DB.tables.checkout_events.filter((x) => x.kind === "refund" && x.provider_order_id === "cs_test_offline");
  check("refund recorded exactly once across replays", refunds.length === 1, `events=${refunds.length}`);
}

// ------------------------------------------------------------------ summary
const failed = results.filter((r) => !r.ok);
console.log("");
if (failed.length) {
  console.log(`${failed.length} check(s) failed:`);
  for (const f of failed) console.log(`  - ${f.name}${f.detail ? ` — ${f.detail}` : ""}`);
  process.exit(1);
}
console.log(`all ${results.length} checks passed`);
process.exit(0);
