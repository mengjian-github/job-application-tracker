// The Stripe checkout ledger: persist the order before redirect, verify the
// payment server-side on return, and record it. Test keys are used on the
// preview Worker, live keys on production — never inferred from what the
// environment happens to hold.

const STRIPE_API = "https://api.stripe.com/v1";

export function paymentMode(env) {
  const key = paymentKeyFor(env);
  if (!key) return "setup";
  return key.startsWith("sk_test_") || key.startsWith("rk_test_") ? "test" : "live";
}

export function paymentKeyFor(env) {
  // The Worker picks its key by environment: the test key only ever lives on
  // the preview Worker, the live key only on production. Never inferred from
  // what a Worker happens to hold.
  return env.PAYMENT_TEST_SECRET_KEY || env.PAYMENT_SECRET_KEY || "";
}

export function isCardNumber(v) {
  return typeof v === "string" && /\b(?:\d[ -]*?){13,19}\b/.test(v);
}

// Test seam: the offline harness injects a mock provider so no call leaves
// the machine. Never set in a deployed Worker.
let fetchImpl = null;
export function setStripeFetchImplForTests(fn) {
  fetchImpl = fn;
}

export async function stripeFetch(env, path, params, opts = {}) {
  if (fetchImpl) return fetchImpl(env, path, params, opts);
  const key = paymentKeyFor(env);
  if (!key) {
    const err = new Error("PAYMENT_SECRET_KEY is not bound to this Worker");
    err.code = "api_key_missing";
    throw err;
  }
  const body = new URLSearchParams();
  const flat = (obj, prefix) => {
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined || v === null) continue;
      const key2 = prefix ? `${prefix}[${k}]` : k;
      if (typeof v === "object" && !Array.isArray(v)) flat(v, key2);
      else if (Array.isArray(v)) v.forEach((item, i) => (typeof item === "object" ? flat(item, `${key2}[${i}]`) : body.append(`${key2}[${i}]`, String(item))));
      else body.append(key2, String(v));
    }
  };
  flat(params || {});
  const res = await fetch(STRIPE_API + path, {
    method: opts.method || "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(opts.headers || {}),
    },
    body: opts.raw ? body : body.toString(),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (res.status === 401 || res.status === 403) {
    const err = new Error("Stripe rejected the key bound to this Worker");
    err.code = "payment_key_invalid";
    throw err;
  }
  if (!res.ok) {
    const err = new Error(data?.error?.message || `stripe_${res.status}`);
    err.status = res.status;
    err.code = data?.error?.code || `stripe_${res.status}`;
    throw err;
  }
  return data;
}

export async function verifyCheckout(env, db, orderId) {
  const row = await db
    .prepare("SELECT provider_order_id, project_id, tier_id, amount_usd, currency, status FROM checkouts WHERE id = ?")
    .bind(orderId)
    .first();
  if (!row) throw new Error("checkout_not_found");
  const session = await stripeFetch(env, `/checkout/sessions/${encodeURIComponent(row.provider_order_id)}`, {}, { method: "GET" });
  if (session.payment_status !== "paid") throw new Error("payment_not_paid");
  if (session.payment_intent) {
    const intent = await stripeFetch(env, `/payment_intents/${encodeURIComponent(session.payment_intent)}`, {}, { method: "GET" });
    if (intent.status !== "succeeded") throw new Error("payment_not_paid");
  }
  return { row, session };
}

// The exact body of the test harness's injected mock provider, returned by
// stripeFetch's injected counterpart. Never shipped to a Worker; only the
// offline harness in scripts/ calls this.
export function offlineMockStripe(env, path, params, opts = {}) {
  const recorded = { path, method: opts.method || "POST", params: { ...(params || {}) } };
  if (path === "/checkout/sessions" && (opts.method || "POST") === "POST") {
    const priceId = Array.isArray(params?.line_items) ? params.line_items[0]?.price || "" : "";
    const mode = params?.mode || "subscription";
    return {
      id: "cs_test_offline_0001",
      url: "offline-mock://checkout-session",
      payment_status: "unpaid",
      payment_intent: null,
      mode,
      line_items: [{ price: priceId }],
      __recorded: recorded,
    };
  }
  return { id: "offline_unknown", __recorded: recorded };
}
