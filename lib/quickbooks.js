// Server-side QuickBooks Online helpers (run only inside Vercel serverless
// functions — never imported by the browser bundle). The client SECRET and the
// Supabase service-role key live here via env vars and never reach the client.
import { createClient } from "@supabase/supabase-js";

const CLIENT_ID = process.env.QB_CLIENT_ID;
const CLIENT_SECRET = process.env.QB_CLIENT_SECRET;
const QB_ENV = (process.env.QB_ENV || "production").toLowerCase();

const SUPABASE_URL = process.env.SUPABASE_URL || "https://wtmsukjnuqsprtvfytin.supabase.co";
const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const AUTHORIZE_URL = "https://appcenter.intuit.com/connect/oauth2";
export const TOKEN_URL = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
export const API_BASE =
  QB_ENV === "sandbox" ? "https://sandbox-quickbooks.api.intuit.com" : "https://quickbooks.api.intuit.com";
export const SCOPE = "com.intuit.quickbooks.accounting";

export function config() {
  return { CLIENT_ID, hasSecret: !!CLIENT_SECRET, QB_ENV, hasServiceRole: !!SERVICE_ROLE };
}

export function redirectUri(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const proto = req.headers["x-forwarded-proto"] || "https";
  return `${proto}://${host}/api/quickbooks/callback`;
}
export function appUrl(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const proto = req.headers["x-forwarded-proto"] || "https";
  return `${proto}://${host}`;
}

export function admin() {
  if (!SERVICE_ROLE) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY env var.");
  return createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
}

function basicAuth() {
  return "Basic " + Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64");
}

// Intuit stamps every response with an `intuit_tid` transaction id. Capturing it
// is critical for troubleshooting: it's the trace id Intuit support uses to look
// up a specific failed request.
function tid(r) {
  return r.headers.get("intuit_tid") || r.headers.get("intuit-tid") || "n/a";
}

// Log to the serverless function logs (Vercel captures console output) and return
// the same message to throw, so every failure is both logged and surfaced.
function qbError(context, r, bodyText) {
  const msg = `${context} (status ${r.status}, intuit_tid ${tid(r)}): ${bodyText}`;
  console.error("[quickbooks]", msg);
  return new Error(msg);
}

export async function exchangeCode(code, redirect) {
  if (!CLIENT_SECRET) throw new Error("Missing QB_CLIENT_SECRET env var.");
  const body = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirect });
  const r = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Authorization: basicAuth(), "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
  });
  if (!r.ok) throw qbError("Token exchange failed", r, await r.text());
  return r.json();
}

async function refresh(refreshToken) {
  const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken });
  const r = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Authorization: basicAuth(), "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
  });
  if (!r.ok) throw qbError("Token refresh failed", r, await r.text());
  return r.json();
}

export async function saveConnection(realmId, tok) {
  const db = admin();
  const expiresAt = new Date(Date.now() + (tok.expires_in - 60) * 1000).toISOString();
  await db.from("quickbooks_connection").upsert({
    id: "default",
    realm_id: realmId,
    access_token: tok.access_token,
    refresh_token: tok.refresh_token,
    expires_at: expiresAt,
    updated_at: new Date().toISOString(),
  });
}

export async function getConnection() {
  const db = admin();
  const { data } = await db.from("quickbooks_connection").select("*").eq("id", "default").maybeSingle();
  return data || null;
}

export async function disconnect() {
  const db = admin();
  await db.from("quickbooks_connection").delete().eq("id", "default");
}

// Returns a valid access token + realmId, refreshing (and persisting) if expired.
export async function getValidToken() {
  const conn = await getConnection();
  if (!conn) throw new Error("QuickBooks is not connected.");
  if (new Date(conn.expires_at).getTime() > Date.now()) {
    return { accessToken: conn.access_token, realmId: conn.realm_id };
  }
  const tok = await refresh(conn.refresh_token);
  const db = admin();
  const expiresAt = new Date(Date.now() + (tok.expires_in - 60) * 1000).toISOString();
  await db.from("quickbooks_connection").update({
    access_token: tok.access_token,
    refresh_token: tok.refresh_token || conn.refresh_token,
    expires_at: expiresAt,
    updated_at: new Date().toISOString(),
  }).eq("id", "default");
  return { accessToken: tok.access_token, realmId: conn.realm_id };
}

export async function qbApi(path) {
  const { accessToken, realmId } = await getValidToken();
  const sep = path.includes("?") ? "&" : "?";
  const url = `${API_BASE}/v3/company/${realmId}${path}${sep}minorversion=70`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } });
  if (!r.ok) throw qbError(`QuickBooks API ${path} failed`, r, await r.text());
  await bumpUsage(); // Intuit meters successful data-out calls — count what they count
  return r.json();
}

// ── Monthly usage gauge ──────────────────────────────────────────────────────
// Intuit meters every successful read under the 500K/month CorePlus cap. We
// count our own calls (row qb_cache_usage) so the app can warn at 80% and
// stretch cache lifetimes instead of ever hitting the wall blind again. The
// gauge is approximate (concurrent lambdas can race an increment) — it's an
// early-warning meter, not an invoice.
export const QB_LIMIT = 500000;
let _use = { month: "", n: 0, at: 0 };
export async function qbUsage() {
  const month = new Date().toISOString().slice(0, 7);
  if (_use.at && Date.now() - _use.at < 30000 && _use.month === month) return _use.n;
  try {
    const hit = await qbCacheGet("usage");
    const n = hit && hit.data && hit.data.month === month ? Number(hit.data.n) || 0 : 0;
    _use = { month, n, at: Date.now() };
    return n;
  } catch { return _use.month === month ? _use.n : 0; }
}
async function bumpUsage() {
  try {
    const month = new Date().toISOString().slice(0, 7);
    const n = (await qbUsage()) + 1;
    _use = { month, n, at: Date.now() };
    await qbCacheSet("usage", { month, n });
  } catch { /* gauge is best-effort */ }
}

// ── Durable shared cache (app_settings row "qb_cache") ───────────────────────
// Intuit caps unpublished apps at 500K calls per MONTH — the balance poll,
// per-project P&L scans and the transaction-search fan-out burned through it.
// Serverless instances are throwaway, so warm-memory caches re-spend calls on
// every cold start; this row is the durable copy every instance shares. On any
// QuickBooks failure (throttle included) callers serve the stale copy instead
// of erroring, so the app keeps showing last-known numbers.
// One row PER cache key ("qb_cache_<key>") — reading a small row per request
// instead of one big shared map keeps Supabase egress tiny (the attribution
// map alone can be ~1MB; re-reading it for every accounts poll would burn the
// bandwidth quota we're also trying to protect).
let _qbMem = {}; // key -> {at, hit} warm-instance mirror
export async function qbCacheGet(key) {
  const m = _qbMem[key];
  if (m && Date.now() - m.at < 15000) return m.hit;
  try {
    const { data } = await admin().from("app_settings").select("data").eq("id", `qb_cache_${key}`).maybeSingle();
    const hit = (data && data.data && data.data.hit) || null;
    _qbMem[key] = { at: Date.now(), hit };
    return hit;
  } catch { return (m && m.hit) || null; }
}
export async function qbCacheSet(key, data) {
  const hit = { at: Date.now(), data };
  _qbMem[key] = { at: Date.now(), hit };
  try {
    await admin().from("app_settings").upsert({ id: `qb_cache_${key}`, data: { id: `qb_cache_${key}`, hit } });
  } catch { /* cache is best-effort */ }
}
// "Daily" means every MORNING, not a rolling 24 hours (Elie 9/9: a 7:35 PM
// pull was still "fresh" at 8:35 the next morning). A day starts at 5 AM
// Eastern; a copy pulled before that boundary is stale the first time anyone
// looks after it. daysBack=1 gives the "every other day" tier its boundary.
export function etDayStart(daysBack = 0, hour = 5) {
  const now = Date.now();
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  const sinceMidnight = ((Number(parts.hour) % 24) * 3600 + Number(parts.minute) * 60 + Number(parts.second)) * 1000;
  let start = now - sinceMidnight + hour * 3600000;
  if (start > now) start -= 86400000;            // before 5 AM: today's window began yesterday
  return start - daysBack * 86400000;
}
// How old a stored copy may be for a request: 0 = force a live pull.
export function qbMaxAge(tier, fresh) {
  if (fresh) return 0;
  if (tier === "sold") return 30 * 86400000;
  return Date.now() - etDayStart(tier === "slow" ? 1 : 0);
}
export const isThrottle = (e) => /ThrottleExceeded|status 429|003001/.test(String((e && e.message) || ""));
export const THROTTLE_MSG = "QuickBooks has hit Intuit's monthly API-call limit, so live numbers are paused. It resets on the 1st of the month — reconnecting won't help. Where the app has recent numbers it keeps showing them.";

// Wrap a QuickBooks fetch in the shared cache: serve a fresh-enough copy
// without spending an API call; refresh and store when it's aged out; and on
// ANY failure fall back to the stale copy (flagged) rather than erroring.
// Past 80% of the monthly quota, cached copies are treated as fresh 6x longer
// so the remaining budget stretches to the 1st (manual ↻ still bypasses via
// maxAgeMs 0).
export async function qbCached(key, maxAgeMs, fetcher) {
  const hit = await qbCacheGet(key);
  if (hit && maxAgeMs > 0) {
    const used = await qbUsage().catch(() => 0);
    const stretch = used > QB_LIMIT * 0.8 ? 6 : 1;
    if (Date.now() - hit.at <= maxAgeMs * stretch) return { data: hit.data, cachedAt: hit.at };
  }
  try {
    const data = await fetcher();
    await qbCacheSet(key, data);
    return { data, cachedAt: Date.now() };
  } catch (e) {
    if (hit) return { data: hit.data, cachedAt: hit.at, stale: true, throttled: isThrottle(e) };
    if (isThrottle(e)) throw new Error(THROTTLE_MSG);
    throw e;
  }
}

// A QuickBooks "project" is a sub-customer, and one property's costs often
// split between the parent customer and its project twin ("610 Bayview Ave"
// vs "610 Bayview Ave:610 Bayview Ave" — running bills tagged to one, the
// closing COGS re-book to the other). Report filters scope to EXACTLY the
// ids given, so per-property pulls ask for the whole family: the linked id,
// all its descendants, and a parent that shares the same leaf name (a
// same-named parent is the same property, not a grouping).
export async function qbCustomerFamily(customerId) {
  const id = String(customerId);
  try {
    // Include INACTIVE customers: a sold property's project twin is often
    // marked completed/inactive in QBO — exactly the one whose entries the
    // family must still cover. Own cache key, 6h, stale-tolerated.
    const hit = await qbCacheGet("projects_all");
    let list = hit && Date.now() - hit.at < 6 * 3600000 && hit.data?.QueryResponse ? hit.data.QueryResponse.Customer || [] : null;
    if (!list) {
      try {
        const q = "select Id, DisplayName, FullyQualifiedName, Job, ParentRef from Customer where Active in (true, false) maxresults 1000";
        const data = await qbApi(`/query?query=${encodeURIComponent(q)}`);
        await qbCacheSet("projects_all", data);
        list = data.QueryResponse?.Customer || [];
      } catch (e) {
        if (hit && hit.data?.QueryResponse) list = hit.data.QueryResponse.Customer || [];
        else throw e;
      }
    }
    const rows = list.map((c) => ({ id: String(c.Id), name: c.FullyQualifiedName || c.DisplayName || "", parentId: c.ParentRef ? String(c.ParentRef.value) : null }));
    const ids = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      rows.forEach((r) => { if (r.parentId && ids.has(r.parentId) && !ids.has(r.id)) { ids.add(r.id); grew = true; } });
    }
    const leaf = (s) => String(s || "").split(":").pop().trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    const me = rows.find((r) => r.id === id);
    if (me && me.parentId) {
      const par = rows.find((r) => r.id === me.parentId);
      if (par && leaf(par.name) === leaf(me.name)) ids.add(par.id);
    }
    return [...ids];
  } catch { return [id]; }
}

// Verify the caller is a signed-in Goldstone user (Supabase JWT in Authorization header).
export async function requireAppUser(req) {
  const authz = req.headers.authorization || "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return null;
  const anon = process.env.SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind0bXN1a2pudXFzcHJ0dmZ5dGluIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI4NTE4OTUsImV4cCI6MjA5ODQyNzg5NX0.Ul2Vly-p_KzMuiNCkRIhyv0JYP8vLPTtPKp3mXAEjOk";
  const client = createClient(SUPABASE_URL, anon, { auth: { persistSession: false } });
  const { data } = await client.auth.getUser(token);
  const user = data?.user || null;
  if (!user) return null;
  // Only logins Goldstone made: team (admin/member) or contractor portal.
  try {
    const { data: prof } = await admin().from("users").select("role").eq("id", user.id).maybeSingle();
    if (!prof || !["admin", "member", "contractor"].includes(prof.role)) return null;
  } catch { return null; }
  return user;
}

// Team-only gate. A contractor's portal login is a real Supabase user, so
// requireAppUser alone would let it call these routes directly. Financials,
// leads and texting are never for contractors (Elie's standing rule) — a
// contractor account, or any account whose role can't be confirmed, is
// treated as signed-out here.
export async function requireTeamUser(req) {
  const user = await requireAppUser(req);
  if (!user) return null;
  try {
    const { data } = await admin().from("users").select("role").eq("id", user.id).maybeSingle();
    if (!data || !["admin", "member"].includes(data.role)) return null;
  } catch { return null; }
  return user;
}
