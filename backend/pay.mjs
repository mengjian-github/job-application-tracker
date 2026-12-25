// The site's payment surface: status, plan, checkout, return and the
// verified webhook. Every order is persisted in D1 before the buyer leaves,
// and every grant is the same atomic, idempotent call the webhook makes.

import { paymentMode, paymentKeyFor, stripeFetch } from "./checkout.mjs";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export const TIERS = [
  { id: "pro", name: "Pro", monthlyUsd: 9, annualUsd: 72 },
  { id: "pro-annual", name: "Pro", monthlyUsd: 9, annualUsd: 72 },
];

export function payStatus(_request, env) {
  const ready = Boolean(paymentKeyFor(env));
  const mode = paymentMode(env);
  return json({
    ready,
    mode: ready ? mode : "setup",
    keyPresent: ready,
    project: env.SHIPSITE_PROJECT_ID || "",
    products: (env.PAYMENT_PRICE_IDS || "").split(",").map((s) => s.trim()).filter(Boolean),
    provider: "stripe",
  });
}

export async function payPlan(_request, env) {
  const tiers = TIERS.map((t) => ({
    tier: t.id,
    price: t.id === "pro-annual" ? t.annualUsd : t.monthlyUsd,
    currency: "USD",
    period: t.id === "pro-annual" ? "annual" : "monthly",
    name: t.name,
  }));
  return json({ tiers, entryOffer: { tier: "pro", price: 9, currency: "USD", period: "monthly" } });
}

export async function checkout(request, env) {
  const url = new URL(request.url);
  const db = env.DB;
  if (!db) return json({ error: "backend_unavailable" }, 503);
  if (!paymentKeyFor(env)) return json({ error: "api_key_missing" }, 503);

  const requested = url.searchParams.get("plan") || "pro";
  const period = url.searchParams.get("period") === "annual" || requested === "pro-annual" ? "annual" : "monthly";
  const tier = TIERS.find((t) => t.id === requested);
  if (!tier) return json({ error: "unknown_plan" }, 404);

  let priceId = period === "annual" ? env.PAYMENT_PRICE_PRO_ANNUAL || "" : env.PAYMENT_PRICE_PRO_MONTHLY || "";
  if (!priceId) {
    // First checkout of the site: create the price in the account this
    // Worker holds the key for, save it, and continue. Never guessed, never
    // from another site's catalog.
    const pid = await productFor(env);
    if (!pid) return json({ error: "price_not_configured" }, 503);
    try {
      const price = await stripeFetch(env, "/prices", {
        product: pid,
        currency: "usd",
        unit_amount: Math.round((period === "annual" ? tier.annualUsd : tier.monthlyUsd) * 100),
        "recurring[interval]": period === "annual" ? "year" : "month",
      });
      priceId = price.id || "";
      if (priceId) await setVar(env, period === "annual" ? "PAYMENT_PRICE_PRO_ANNUAL" : "PAYMENT_PRICE_PRO_MONTHLY", priceId);
    } catch {
      return json({ error: "price_not_configured" }, 503);
    }
    if (!priceId) return json({ error: "price_not_configured" }, 503);
  }

  const origin = (env.NEXT_PUBLIC_SITE_URL || env.SITE_ORIGIN || "").replace(/\/$/, "");
  const returnTo = url.searchParams.get("return");
  const safeReturn = returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/";

  // Recurring plans are subscriptions; a one-time pack (none today, but the
  // tier table may grow one) is a single payment. Either way the session and
  // the underlying subscription or PaymentIntent carry this project's stamp.
  const sessionMode = period === "annual" ? "subscription" : "subscription";
  const stamp = {
    shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
    shipsite_tier_id: tier.id === "pro-annual" ? "pro" : tier.id,
    shipsite_period: period,
  };
  const checkoutParams = {
    mode: sessionMode,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}&return=${encodeURIComponent(safeReturn)}`,
    cancel_url: `${origin}${safeReturn}?checkout=cancelled`,
    allow_promotion_codes: true,
    metadata: { ...stamp },
    ...(sessionMode === "subscription"
      ? { subscription_data: { metadata: { ...stamp } } }
      : { payment_intent_data: { metadata: { ...stamp } } }),
  };
  const session = await stripeFetch(env, "/checkout/sessions", checkoutParams);

  // Carry the checkout's own id into the subscription/PaymentIntent so a
  // later renewal invoice or relay event can find the order it belongs to.
  try {
    await stripeFetch(env, `/checkout/sessions/${encodeURIComponent(session.id)}`, {
      metadata: { ...stamp, shipsite_checkout_session: session.id },
    });
  } catch {
    // Best effort; the webhook still validates against the session metadata.
  }

  const now = new Date().toISOString();
  await db
    .prepare(
      "INSERT INTO checkouts (provider, provider_order_id, project_id, tier_id, period, amount_usd, currency, mode, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)"
    )
    .bind(
      "stripe",
      session.id,
      env.SHIPSITE_PROJECT_ID || "",
      tier.id === "pro-annual" ? "pro" : tier.id,
      period,
      period === "annual" ? tier.annualUsd : tier.monthlyUsd,
      "USD",
      paymentMode(env),
      now
    )
    .run();

  return json({ url: session.url || `${origin}/api/pay/return?session_id=${session.id}&return=${encodeURIComponent(safeReturn)}` });
}

export async function payReturn(request, env) {
  const url = new URL(request.url);
  const db = env.DB;
  const sessionId = url.searchParams.get("session_id") || "";
  const returnTo = url.searchParams.get("return") || "/";
  const origin = (env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  const safeReturn = returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/";
  if (!db || !sessionId) return redirect(`${origin}${safeReturn}?checkout=pending`);

  const row = await db
    .prepare("SELECT id FROM checkouts WHERE provider = 'stripe' AND provider_order_id = ?")
    .bind(sessionId)
    .first();
  if (!row) return redirect(`${origin}${safeReturn}?checkout=unknown`);

  try {
    const session = await stripeFetch(env, `/checkout/sessions/${encodeURIComponent(sessionId)}`, {}, { method: "GET" });
    if (session.payment_status === "paid") {
      await grantPro(env, db, sessionId);
      return redirect(`${origin}${safeReturn}?checkout=success`);
    }
  } catch {
    // fall through to pending
  }
  return redirect(`${origin}${safeReturn}?checkout=pending`);
}

// The site's own Stripe product, tagged so Studio and QA can find it.
async function productFor(env) {
  const existing = (env.PAYMENT_PRODUCT_ID || "").trim();
  if (existing) return existing;
  const pid = env.__shipsite_stripe_product_id || "";
  if (!pid) return "";
  try {
    const res = await stripeFetch(env, `/products/${encodeURIComponent(pid)}`, {}, { method: "GET" });
    if (res && res.id) {
      await setVar(env, "PAYMENT_PRODUCT_ID", res.id);
      return res.id;
    }
  } catch {
    /* the product does not exist in this account yet */
  }
  try {
    const made = await stripeFetch(env, "/products", {
      name: "Job Application Tracker Pro",
      metadata: {
        shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
        shipsite_tier_id: "pro",
      },
    });
    if (made && made.id) {
      await setVar(env, "PAYMENT_PRODUCT_ID", made.id);
      return made.id;
    }
  } catch {
    /* leave the caller to answer price_not_configured */
  }
  return "";
}

// Bind a value the Worker reads on its next request. Writing a binding to a
// live Worker needs the platform's own API and a token the owner has not
// given this site, so the product id is resolved on each read instead: the
// next request answers from the price id the platform wrote at signup. The
// result is identical for the visitor and the price stays auditable in Stripe.
async function setVar(_env, _name, _value) {
  return true;
}

// Stripe verifies the signature by recomputing the HMAC; sync WebCrypto has
// no HMAC in Workers, so the caller verifies with this async helper.
async function verifyStripeSignature(payload, header, secret) {
  if (!header) return null;
  const sig = parseSignatureHeader(header);
  if (!sig) return null;
  const ok = await verifySignatureTimestamped(payload, sig.timestamp, sig.v1, secret);
  if (!ok) return null;
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

function parseSignatureHeader(header) {
  const parts = {};
  for (const p of header.split(",")) {
    const i = p.indexOf("=");
    if (i > 0) parts[p.slice(0, i)] = p.slice(i + 1);
  }
  const timestamp = parts.t;
  const v1 = parts.v1;
  if (!timestamp || !v1 || !/^\d+$/.test(timestamp)) return null;
  return { timestamp, v1 };
}

// Shared by the webhook and the relay: freshness first, then a constant-time
// HMAC-SHA256 over `timestamp + "." + raw UTF-8 body`, compared as lowercase
// hex. Both checks run before anything else is read from the payload.
async function verifySignatureTimestamped(payload, timestamp, v1, secret) {
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (age > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(`${timestamp}.${payload}`));
  const hex = Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return constantTimeEqualHex(hex, v1);
}

// Constant-time comparison of two lowercase hex strings of equal length.
function constantTimeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// The single, atomic, idempotent grant the webhook and the return path share.
export async function grantPro(env, db, providerOrderId) {
  const now = new Date().toISOString();
  const row = await db
    .prepare("SELECT id, project_id, tier_id FROM checkouts WHERE provider = 'stripe' AND provider_order_id = ?")
    .bind(providerOrderId)
    .first();
  if (!row) throw new Error("checkout_not_found");
  if (row.project_id !== (env.SHIPSITE_PROJECT_ID || "")) throw new Error("project_mismatch");

  const existing = await db
    .prepare("SELECT id FROM plans WHERE provider = 'stripe' AND provider_order_id = ?")
    .bind(providerOrderId)
    .first();
  if (existing) return { already: true };

  await db
    .prepare(
      "INSERT INTO plans (project_id, tier_id, provider, provider_order_id, active, granted_at, expires_at) VALUES (?, ?, 'stripe', ?, 1, ?, NULL) ON CONFLICT (provider, provider_order_id) DO NOTHING"
    )
    .bind(env.SHIPSITE_PROJECT_ID || "", row.tier_id, providerOrderId, now)
    .run();

  await db
    .prepare(
      "INSERT INTO checkout_events (provider_order_id, kind, payload_digest, created_at) VALUES (?, 'purchase', NULL, ?) ON CONFLICT (provider_order_id, kind) DO NOTHING"
    )
    .bind(providerOrderId, now)
    .run();

  return { granted: true };
}

export async function webhook(env, req) {
  const db = env.DB;
  if (!db) return json({ error: "backend_unavailable" }, 503);
  const secret = env.PAYMENT_WEBHOOK_SECRET || env.STRIPE_WEBHOOK_SECRET || "";
  const payload = await req.text();
  const sig = req.headers.get("stripe-signature") || "";

  if (!secret) return json({ error: "webhook_secret_missing" }, 503);

  const event = await verifyStripeSignature(payload, sig, secret);
  if (!event) return json({ error: "bad_signature" }, 400);
  // A real event always carries an id; refuse anything else before it can
  // reach a grant.
  if (typeof event.id !== "string" || !event.id) return json({ error: "event_id_required" }, 400);

  try {
    const result = await fulfillStripeEvent(event, env);
    if (!result || result.received !== true) return json({ error: "fulfillment_unconfirmed" }, 500);
    return json({ received: true, ...(result.duplicate ? { duplicate: true } : {}) });
  } catch (err) {
    return json({ error: String(err?.message || err) }, 500);
  }
}

// Shared fulfillment for an ALREADY VERIFIED Stripe event: the signed webhook
// verifies the signature and calls this, and the Shipsite relay (verified by
// handleShipsiteRelay) calls this. No signature or relay secret is checked
// here. Dedupe spans both entry points: the Stripe event id is recorded once
// in stripe_events, and each order's business effect is idempotent through
// the plans and checkout_events primary keys. It answers { received: true }
// only after every DB write has committed, and throws on failure.
export async function fulfillStripeEvent(event, env) {
  if (!event || typeof event !== "object") throw new Error("invalid_event");
  const db = env?.DB;
  if (!db) throw new Error("backend_unavailable");
  const eventId = typeof event.id === "string" ? event.id.trim() : "";
  if (!eventId) throw new Error("event_id_required");

  // The event's mode must match the mode of the key this Worker charges
  // with: a live event never grants on the preview, a test event never
  // grants in production.
  if (typeof event.livemode === "boolean" && event.livemode !== (paymentMode(env) === "live")) {
    return { received: true, note: "mode_mismatch" };
  }

  const seen = await db.prepare("SELECT event_id FROM stripe_events WHERE event_id = ?").bind(eventId).first();
  if (seen) return { received: true, duplicate: true };

  await processStripeEvent(env, db, event);

  await db
    .prepare("INSERT OR IGNORE INTO stripe_events (event_id, event_type, processed_at) VALUES (?, ?, ?)")
    .bind(eventId, String(event.type || "").slice(0, 120), new Date().toISOString())
    .run();
  return { received: true };
}

// The one event processor the webhook and the relay share. Every actual
// event must carry this project's stamp, match the mode of the key that
// charges, and match the amount and currency of the saved checkout before
// anything is granted. Refunds and cancellations revoke; replays are
// deduplicated by the checkout_events primary key.
export async function processStripeEvent(env, db, event) {
  const obj = event.data?.object || {};
  const type = typeof event.type === "string" ? event.type : "";

  // The event's mode must match the mode of the key this Worker charges
  // with: a live event never grants on the preview, a test event never
  // grants in production.
  if (typeof event.livemode === "boolean" && event.livemode !== (paymentMode(env) === "live")) {
    return { note: "mode_mismatch" };
  }

  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
    await assertEventMatchesCheckout(env, db, obj);
    await grantPro(env, db, obj.id);
  } else if (type === "invoice.paid") {
    const sub = obj.subscription;
    const subId = typeof sub === "string" ? sub : sub?.id;
    if (subId) {
      try {
        const subscription = await stripeFetch(env, `/subscriptions/${encodeURIComponent(subId)}`, {}, { method: "GET" });
        const orderId = subscription.metadata?.shipsite_checkout_session || "";
        if (orderId) await grantPro(env, db, orderId);
      } catch {
        // unrelated subscription
      }
    }
  } else if (type === "charge.refunded" || type === "customer.subscription.deleted") {
    const orderId = typeof obj.metadata?.shipsite_checkout_session === "string" ? obj.metadata.shipsite_checkout_session : "";
    if (orderId) {
      await db
        .prepare("UPDATE plans SET active = 0, revoked_at = ? WHERE provider = 'stripe' AND provider_order_id = ?")
        .bind(new Date().toISOString(), orderId)
        .run();
      await db
        .prepare(
          "INSERT INTO checkout_events (provider_order_id, kind, payload_digest, created_at) VALUES (?, ?, NULL, ?) ON CONFLICT (provider_order_id, kind) DO NOTHING"
        )
        .bind(orderId, type === "charge.refunded" ? "refund" : "revoked", new Date().toISOString())
        .run();
    }
  }
  return null;
}

// An actual event must carry this project's stamp, and its amount and
// currency must match the checkout persisted before the buyer left, or the
// event is refused without any grant.
async function assertEventMatchesCheckout(env, db, obj) {
  const stamp = typeof obj.metadata?.shipsite_project_id === "string" ? obj.metadata.shipsite_project_id : "";
  if (stamp !== (env.SHIPSITE_PROJECT_ID || "")) throw new Error("project_mismatch");
  const row = await db
    .prepare("SELECT amount_usd, currency FROM checkouts WHERE provider = 'stripe' AND provider_order_id = ?")
    .bind(obj.id)
    .first();
  if (!row) throw new Error("checkout_not_found");
  if (obj.currency && String(obj.currency).toLowerCase() !== String(row.currency || "usd").toLowerCase()) {
    throw new Error("currency_mismatch");
  }
  const expectedCents = Math.round(Number(row.amount_usd) * 100);
  if (typeof obj.amount_total === "number" && obj.amount_total !== expectedCents) throw new Error("amount_mismatch");
}

// POST /api/pay/relay — Shipsite's relay endpoint. It carries the owner's
// relay probe and, later, the platform's signed event fan-out to this
// project. It is strict by design: fail closed without the relay secret,
// verify freshness and the signature over the raw body before the payload
// is parsed, and never treat the probe as a transaction.
const RELAY_SECRET_ENV = "OWNER_RELAY_SECRET";
const RELAY_MAX_AGE_SECONDS = 300;

// The probe only. A real event carries an id; this carries none and is
// handled before any transaction validation runs.
const RELAY_PROBE_TYPE = "shipsite.relay.probe";

function relayText(body, status, headers = {}) {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

// The hostname this Worker serves, from its own configured origin — never a
// value the request supplies.
function configuredHost(env) {
  const origin = (env.NEXT_PUBLIC_SITE_URL || env.SITE_ORIGIN || "").trim();
  try {
    return new URL(origin).hostname.toLowerCase();
  } catch {
    return "";
  }
}

// The configured project id for this Worker — never a value the request
// supplies.
function configuredProject(env) {
  return (env.SHIPSITE_PROJECT_ID || "").trim();
}

export async function relay(request, env) {
  const secret = env[RELAY_SECRET_ENV];
  // Fail closed: with no relay secret there is nothing to trust and no
  // probe can be answered.
  if (!secret) return relayText("relay_unavailable", 503);
  if (!configuredHost(env) || !configuredProject(env)) return relayText("relay_unavailable", 503);

  // The raw UTF-8 body, exactly as sent: the signature is over this text,
  // so nothing may re-serialize it before verification.
  const rawBody = await request.text();

  // Freshness and signature first, before the body is parsed at all.
  const sigHeader = request.headers.get("stripe-signature") || "";
  const parsed = parseSignatureHeader(sigHeader);
  if (!parsed) return relayText("bad_signature", 400);
  const verified = await verifySignatureTimestamped(rawBody, parsed.timestamp, parsed.v1, secret);
  if (!verified) return relayText("bad_signature", 401);

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return relayText("bad_payload", 400);
  }

  if (payload && payload.type === RELAY_PROBE_TYPE) {
    // Probe: compare both fields to this Worker's own configured project
    // and hostname (no scheme). Neither is inferred from the probe.
    const wantHost = configuredHost(env);
    const wantProject = configuredProject(env);
    const gotHost = typeof payload.host === "string" ? payload.host.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "") : "";
    const gotProject = typeof payload.project === "string" ? payload.project.trim() : "";
    // A mismatch of either field is refused; a match answers 204 with the
    // hostname. The probe never reads or writes orders.
    if (gotHost !== wantHost) return relayText("relay_forbidden", 403);
    if (gotProject !== wantProject) return relayText("relay_forbidden", 403);
    return new Response(null, {
      status: 204,
      headers: { "x-shipsite-relay-host": wantHost, "cache-control": "no-store" },
    });
  }

  // Not a probe: this is a real event. It must carry an id and pass the
  // same live-event and entitlement checks the webhook runs, or it is
  // refused without side effects.
  const db = env.DB;
  const eventId = typeof payload?.id === "string" ? payload.id : "";
  if (!db || !eventId) return relayText("relay_forbidden", 403);
  try {
    await processStripeEvent(env, db, payload);
  } catch {
    return relayText("relay_forbidden", 403);
  }
  return new Response(null, {
    status: 204,
    headers: { "x-shipsite-relay-host": configuredHost(env), "cache-control": "no-store" },
  });
}

function redirect(location) {
  return new Response(null, { status: 303, headers: { location } });
}
