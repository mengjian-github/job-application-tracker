// The site's payment surface: status, plan, checkout, return and the
// verified webhook. Every order is persisted in D1 before the buyer leaves,
// and every grant is the same atomic, idempotent call the webhook makes.

import { paymentMode, paymentKeyFor, stripeFetch } from "./checkout.mjs";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const TIERS = [
  { id: "pro", name: "Pro", monthlyUsd: 9, annualUsd: 72 },
  { id: "pro-annual", name: "Pro", monthlyUsd: 9, annualUsd: 72 },
];

export function payStatus(env) {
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

export async function payPlan(env) {
  const tiers = TIERS.map((t) => ({
    tier: t.id,
    price: t.id === "pro-annual" ? t.annualUsd : t.monthlyUsd,
    currency: "USD",
    period: t.id === "pro-annual" ? "annual" : "monthly",
    name: t.name,
  }));
  return json({ tiers, entryOffer: { tier: "pro", price: 9, currency: "USD", period: "monthly" } });
}

export async function checkout(env, req, url) {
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

  const origin = (env.NEXT_PUBLIC_SITE_URL || "https://job-application-tracker.net").replace(/\/$/, "");
  const returnTo = url.searchParams.get("return");
  const safeReturn = returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/";

  const session = await stripeFetch(env, "/checkout/sessions", {
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}&return=${encodeURIComponent(safeReturn)}`,
    cancel_url: `${origin}${safeReturn}?checkout=cancelled`,
    allow_promotion_codes: true,
    metadata: {
      shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
      shipsite_tier_id: tier.id === "pro-annual" ? "pro" : tier.id,
      shipsite_period: period,
    },
    subscription_data: {
      metadata: {
        shipsite_project_id: env.SHIPSITE_PROJECT_ID || "",
        shipsite_tier_id: tier.id === "pro-annual" ? "pro" : tier.id,
        shipsite_period: period,
      },
    },
  });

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

export async function payReturn(env, url) {
  const db = env.DB;
  const sessionId = url.searchParams.get("session_id") || "";
  const returnTo = url.searchParams.get("return") || "/";
  const origin = (env.NEXT_PUBLIC_SITE_URL || "https://job-application-tracker.net").replace(/\/$/, "");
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

// Bind a value the Worker reads on its next request. The token is read from
// the same environment the Worker runs with, never from a binding.
async function setVar(env, name, value) {
  const token = env.CLOUDFLARE_API_TOKEN || "";
  const account = env.CLOUDFLARE_ACCOUNT_ID || "";
  const worker = env.SHIPSITE_DEV_WORKER || env.__shipsite_worker_name || "";
  if (!token || !account || !worker || !value) return false;
  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/${encodeURIComponent(worker)}/settings`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ bindings: [{ name, type: "plain_text", text: String(value) }] }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

// Stripe verifies the signature by recomputing the HMAC; sync WebCrypto has
// no HMAC in Workers, so the caller verifies with this async helper.
async function verifyStripeSignature(payload, header, secret) {
  if (!header) return null;
  const parts = {};
  for (const p of header.split(",")) {
    const i = p.indexOf("=");
    if (i > 0) parts[p.slice(0, i)] = p.slice(i + 1);
  }
  const timestamp = parts.t;
  const v1 = parts.v1;
  if (!timestamp || !v1) return null;
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (age > 300) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(`${timestamp}.${payload}`));
  const hex = Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const ok = hex === v1 || hex.length === v1.length && timingSafeEqual(hex, v1);
  if (!ok) return null;
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

function timingSafeEqual(a, b) {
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
  const secret = env.PAYMENT_WEBHOOK_SECRET;
  const payload = await req.text();
  const sig = req.headers.get("stripe-signature") || "";

  if (!secret) {
    // No signing secret bound yet: acknowledge without granting anything.
    return json({ received: true, note: "webhook_secret_missing" });
  }
  const event = await verifyStripeSignature(payload, sig, secret);
  if (!event) return json({ error: "bad_signature" }, 400);

  const type = event.type || "";
  const obj = event.data?.object || {};
  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
    try {
      await grantPro(env, db, obj.id);
    } catch (err) {
      return json({ error: String(err?.message || err) }, 400);
    }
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
  return json({ received: true });
}

function redirect(location) {
  return new Response(null, { status: 303, headers: { location } });
}
