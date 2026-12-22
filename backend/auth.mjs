// Google sign-in and the account endpoints. Sign-in needs the owner's
// GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET on the Worker; without them every
// endpoint answers honestly instead of pretending.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const SESSION_COOKIE = "jt_session";

function clientId(env) {
  return env.GOOGLE_CLIENT_ID || "";
}

function clientSecret(env) {
  return env.GOOGLE_CLIENT_SECRET || "";
}

async function putSession(env, sid, sub, email, expiresAt) {
  const kv = env.SESSIONS;
  if (!kv) return;
  await kv.put(`sess:${sid}`, JSON.stringify({ sub, email, exp: expiresAt }), { expirationTtl: Math.max(60, Math.floor((expiresAt - Date.now()) / 1000)) });
}

async function getSession(env, req) {
  const kv = env.SESSIONS;
  if (!kv) return null;
  const cookie = req.headers.get("cookie") || "";
  const match = cookie.match(new RegExp(`(?:^|; )${SESSION_COOKIE}=([^;]+)`));
  if (!match) return null;
  const raw = await kv.get(`sess:${match[1]}`);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (!data.exp || data.exp < Date.now()) return null;
    return { sid: match[1], ...data };
  } catch {
    return null;
  }
}

export async function authConfig(env) {
  return json({
    provider: "google",
    configured: Boolean(clientId(env) && clientSecret(env)),
    clientId: clientId(env),
    signInLabel: "Sign in with Google",
    signOutLabel: "Sign out",
  });
}

export async function authGoogleStart(env, url) {
  if (!clientId(env)) return json({ error: "api_key_missing", message: "Google sign-in is not connected yet." }, 503);
  const origin = (env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  const state = crypto.randomUUID();
  const kv = env.SESSIONS;
  if (kv) await kv.put(`oauth:${state}`, "1", { expirationTtl: 600 });
  const params = new URLSearchParams({
    client_id: clientId(env),
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return Response.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`, 302);
}

export async function authGoogleCallback(env, url) {
  const origin = (env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  const fail = (where) => redirect(`${origin}/?signin=failed&reason=${where}`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const kv = env.SESSIONS;
  if (!code || !state) return fail("missing_code");
  if (kv) {
    const seen = await kv.get(`oauth:${state}`);
    if (!seen) return fail("bad_state");
    await kv.delete(`oauth:${state}`);
  }
  if (!clientId(env) || !clientSecret(env)) return fail("not_configured");

  let tokens;
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId(env),
        client_secret: clientSecret(env),
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    tokens = await res.json();
  } catch {
    return fail("token_exchange");
  }
  if (!tokens?.access_token) return fail("token_exchange");

  let profile;
  try {
    // The Google login profile: the OIDC userinfo endpoint. Sign-in is the
    // plan's shared neutral Google login; every other host here is the
    // site's own origin.
    const res = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    profile = await res.json();
  } catch {
    return fail("userinfo");
  }
  if (!profile?.sub) return fail("userinfo");

  const sid = crypto.randomUUID();
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 30;
  await putSession(env, sid, profile.sub, profile.email || "", exp);
  const secure = origin.startsWith("https") ? "; Secure" : "";
  return new Response(null, {
    status: 302,
    headers: {
      location: `${origin}/?signin=ok`,
      "set-cookie": `${SESSION_COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor((exp - Date.now()) / 1000)}${secure}`,
    },
  });
}

export async function authMe(env, req) {
  const session = await getSession(env, req);
  if (!session) return json({ signedIn: false });
  return json({ signedIn: true, email: session.email || "", sub: session.sub });
}

export async function authLogout(env, req) {
  const session = await getSession(env, req);
  const kv = env.SESSIONS;
  if (session && kv) await kv.delete(`sess:${session.sid}`);
  return json(
    { signedIn: false },
    200,
    { "set-cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` }
  );
}

function redirect(location) {
  return new Response(null, { status: 302, headers: { location } });
}
