// POST /api/_site/contact — the contact page's form, stored in D1 and
// reported to the owner by email when an SMTP key is bound.

import { isCardNumber } from "./checkout.mjs";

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
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ ok: false, error: "Give an email address we can reply to." }, 400);
  }
  if (message.length < 10) {
    return json({ ok: false, error: "Tell us a little more — at least a sentence." }, 400);
  }
  if (isCardNumber(message) || isCardNumber(email)) {
    return json({ ok: false, error: "Please do not send card numbers. Include only the charge date and amount." }, 400);
  }
  const now = new Date().toISOString();
  await db
    .prepare("INSERT INTO contact_messages (email, message, created_at) VALUES (?, ?, ?)")
    .bind(email, message.slice(0, 4000), now)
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
