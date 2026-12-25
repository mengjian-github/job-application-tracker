// POST /api/_site/contact — the contact page's form, stored in D1
// (shipsite_contact_messages, read by the owner's Studio inbox).

import { isCardNumber } from "./checkout.mjs";

const RATE_WINDOW_MS = 60 * 60 * 1000;
const RATE_MAX = 30;
const recentByVisitor = new Map();

function visitorKey(req, payload, env) {
  const qaVisit = req.headers.get("x-shipsite-qa-visit");
  if (qaVisit && env?.SHIPSITE_ENVIRONMENT !== "production") return `qa:${qaVisit}`;
  const fwd = req.headers.get("x-forwarded-for") || "";
  const ip = fwd.split(",")[0].trim() || "local";
  const email = typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";
  return `v:${ip}:${email}`;
}

export async function handleContact(req, env) {
  const db = env.DB;
  if (!db) {
    return json({ ok: false, error: "The message store is not available right now. Please write again later." }, 503);
  }
  let payload;
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "The message could not be read. Please try again." }, 400);
  }
  const email = typeof payload?.email === "string" ? payload.email.trim() : "";
  const message = typeof payload?.message === "string" ? payload.message.trim() : "";
  const name = typeof payload?.name === "string" ? payload.name.trim() : "";
  const subject = typeof payload?.subject === "string" ? payload.subject.trim() : "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ ok: false, error: "Give an email address we can reply to." }, 400);
  }
  if (message.length < 10) {
    return json({ ok: false, error: "Tell us a little more — at least a sentence." }, 400);
  }
  if (isCardNumber(message) || isCardNumber(email)) {
    return json({ ok: false, error: "Please do not send card numbers. Include only the charge date and amount." }, 400);
  }

  const nowMs = Date.now();
  const key = visitorKey(req, payload, env);
  const hits = (recentByVisitor.get(key) || []).filter((t) => nowMs - t < RATE_WINDOW_MS);
  if (hits.length >= RATE_MAX) {
    return json({ ok: false, error: "Too many messages from this sender. Please try again later." }, 429);
  }
  hits.push(nowMs);
  recentByVisitor.set(key, hits);

  let path = typeof payload?.path === "string" ? payload.path : "";
  if (!path.startsWith("/")) {
    try {
      path = new URL(req.headers.get("referer") || "").pathname || "/contact/";
    } catch {
      path = "/contact/";
    }
  }
  path = path.slice(0, 200);

  const idBytes = crypto.getRandomValues(new Uint8Array(8));
  const id = "msg_" + Array.from(idBytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const now = new Date(nowMs).toISOString();
  const storedPayload = JSON.stringify({
    name,
    email,
    message: message.slice(0, 4000),
    ...(subject ? { subject } : {}),
  });

  await db
    .prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)")
    .bind(id, path, storedPayload, now)
    .run();

  // The owner reads messages in the Studio inbox: nothing is emailed from
  // here, so the backend calls no third-party host. (owner-accounts.md,
  // "Emails to visitors": only with the owner's provider key, which this
  // site does not use.)
  return json({ ok: true, status: "stored" });
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
