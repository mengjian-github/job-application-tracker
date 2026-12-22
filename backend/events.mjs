// POST /api/_site/events — the kit's single event sink. In aggregate mode
// (no sid) nothing identifying is stored; with a sid only the session id the
// kit itself generated is kept, never an attempt id or a checkout reference.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const KNOWN = new Set([
  "page_view",
  "task_start",
  "task_complete",
  "task_error",
  "tool_start",
  "tool_complete",
  "tool_error",
  "cta_click",
  "paywall_shown",
  "first_paid_use",
  "price_view",
  "checkout_started",
  "purchase",
  "refund",
]);

export async function handleEvents(req, env) {
  let body;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false }, 400);
  }
  const name = typeof body?.name === "string" ? body.name : "";
  if (!KNOWN.has(name)) return json({ ok: false, error: "unknown_event" }, 400);
  const path = typeof body?.path === "string" ? body.path.slice(0, 300) : "/";
  const sid = typeof body?.sid === "string" && body.sid ? body.sid.slice(0, 64) : "";
  const props = body?.props && typeof body.props === "object" ? body.props : {};

  const version = env.SHIPSITE_EVENT_VERSION || "";
  const record = {
    name,
    path,
    props: { ...props, ...(version ? { site_version_id: version } : {}) },
    sid: sid || "",
    created_at: new Date().toISOString(),
  };

  const db = env.DB;
  if (db) {
    try {
      await db
        .prepare(
          "INSERT INTO events (name, path, props_json, sid, site_version_id, created_at) VALUES (?, ?, ?, ?, ?, ?)"
        )
        .bind(record.name, record.path, JSON.stringify(record.props), record.sid, version, record.created_at)
        .run();
    } catch {
      // A missing table must never break a page; the event is dropped.
    }
  }
  return json({ ok: true });
}
