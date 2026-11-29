// Shared notification fan-out: Web Push + email + SMS. Used by /api/notify/send
// (client-triggered pings) and called directly by API routes whose notification
// must never be lost — e.g. change orders, where the old client-side ping died
// silently if the contractor's app closed right after submitting.
import webpush from "web-push";
import { sameFirst } from "./jivetel.js";
import { sendNative, isNativeSub } from "./nativePush.js";
import { bumpBadges } from "./badge.js";

// db: a service-role Supabase client. senderId: excluded from targets.
// Targeting: recipients (display names), toAdmins, or toOrg — same as the API.
// pushOnly: skip the email and SMS channels entirely — for high-frequency
// pings (call alerts) where an inbox copy is just noise.
// toSelf: target ONLY the sender — the desktop→phone handoff pings yourself.
// toTeam: every Goldstone login (admins AND members) — never contractors.
// recipientsFirst: target by FIRST name, spelling-tolerant ("esti" finds
// "Estie Unsdorfer") — used when a call/text belongs to one person's line.
// Push delivery (Elie 10/16/26 — banners arriving late or not at all): without
// these, web-push sends "normal" urgency and a 4-week TTL, and Apple/Google hold
// normal pushes while a phone sleeps or is in Low Power mode. Chat messages
// are time-sensitive → high urgency; after a day they're stale.
export const PUSH_OPTS = { TTL: 86400, urgency: "high" };
const esc = (x) => String(x || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ── Claim an alert ONCE, atomically (Elie 9/24/26: some alerts buzzed twice) ─
// The phone system can deliver the same text / ring / missed call several
// times at the same instant (two encodings, one record per call leg). The old
// guards read a log, checked it, then wrote it — parallel deliveries all read
// before any wrote, so each one notified. Here the database decides: the first
// insert of the alert's id wins, every other copy hits the primary key and
// skips. windowMs buckets the key in time (the same text sent again later is a
// new alert); a claim in the previous bucket also counts, so copies that
// straddle a bucket edge still collapse. Fails OPEN — a hiccup here must never
// cost a real alert. Rows (alert_once_*) are server-only and pruned after a day.
const hashKey = (s) => { let h = 5381; for (const ch of String(s)) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0; return h.toString(36); };
export const alertTag = (prefix, key) => `${prefix}-${hashKey(key)}`.slice(0, 64);
export async function claimAlert(db, key, { windowMs = 0, at = Date.now() } = {}) {
  const h = hashKey(key);
  let id = `alert_once_${h}`;
  try {
    if (windowMs > 0) {
      const b = Math.floor(at / windowMs);
      id = `alert_once_${h}_${b}`;
      const { data: prev } = await db.from("app_settings").select("id").eq("id", `alert_once_${h}_${b - 1}`).maybeSingle();
      if (prev) return false;
    }
    const now = new Date().toISOString();
    const { error } = await db.from("app_settings").insert({ id, data: { id, k: String(key).slice(0, 120), at: now }, updated_at: now });
    if (error) return !(error.code === "23505" || /duplicate key/i.test(error.message || ""));
    if (Math.random() < 0.05) {
      db.from("app_settings").delete().like("id", "alert\\_once\\_%").lt("updated_at", new Date(Date.now() - 86400000).toISOString()).then(() => {}, () => {});
    }
    return true;
  } catch { return true; }
}

export async function notifyFanout(db, senderId, { recipients = [], recipientsFirst = [], toAdmins = false, toTeam = false, toOrg = null, toSelf = false, title, body, url, tag, pushOnly = false } = {}) {
  const { data: users } = await db.from("users").select("id,email,name,role,contractor_org_id,notify_muted,sms_email,notify_channels");
  // Admin-set per-user channels: {push,email,sms} — a missing object or key means ON.
  const chanOn = (u, k) => { const c = u && u.notify_channels; return !c || c[k] !== false; };
  let targets;
  if (toSelf) {
    targets = (users || []).filter((u) => u.id === senderId); // you asked for it — mute doesn't apply
  } else if (recipientsFirst && recipientsFirst.length) {
    targets = (users || []).filter((u) => (u.role === "admin" || u.role === "member") && !u.notify_muted && recipientsFirst.some((n) => sameFirst(n, u.name || u.email)));
  } else if (toTeam) {
    targets = (users || []).filter((u) => (u.role === "admin" || u.role === "member") && u.id !== senderId && !u.notify_muted);
  } else if (toAdmins) {
    targets = (users || []).filter((u) => u.role === "admin" && u.id !== senderId && !u.notify_muted);
  } else if (toOrg) {
    targets = (users || []).filter((u) => u.contractor_org_id === toOrg && u.id !== senderId && !u.notify_muted);
    // Per-job crew: a job ping (its url deep-links to the job) restricted to
    // some of the company's people only notifies those people.
    const m = /[?&]goto=job:([^&]+)/.exec(url || "");
    if (m && targets.length) {
      try {
        const { data: jrow } = await db.from("contractor_jobs").select("data").eq("id", decodeURIComponent(m[1])).maybeSingle();
        const crew = jrow && jrow.data ? jrow.data.crew : null;
        if (Array.isArray(crew) && crew.length) targets = targets.filter((u) => crew.includes(u.id));
      } catch { /* best-effort — fall back to the whole company */ }
    }
  } else {
    const wanted = new Set((recipients || []).map((n) => String(n).trim().toLowerCase()).filter(Boolean));
    targets = (users || []).filter((u) => u.name && wanted.has(u.name.toLowerCase()) && u.id !== senderId && !u.notify_muted);
  }
  if (!targets.length) return { pushed: 0, mailed: 0, texted: 0 };
  const ids = targets.filter((u) => chanOn(u, "push")).map((u) => u.id);

  const payload = JSON.stringify({ title: title || "Goldstone Properties", body: body || "", url: url || "/", tag: tag || undefined });
  // Relative URLs ("/") are useless outside the app — build an absolute link for
  // the email and SMS channels.
  const base = process.env.APP_URL || "https://gpflips.com";
  const link = url && /^https?:/i.test(url) ? url : `${base}${url && String(url).startsWith("/") ? url : "/"}`;
  let pushed = 0, mailed = 0, texted = 0;

  // ── Web Push ──────────────────────────────────────────────────────────────
  const VAPID_PUBLIC = process.env.VAPID_PUBLIC_KEY, VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY;
  if (ids.length) {
    try {
      const webOk = !!(VAPID_PUBLIC && VAPID_PRIVATE);
      if (webOk) webpush.setVapidDetails(process.env.NOTIFY_CONTACT || "mailto:elihassan16@gmail.com", VAPID_PUBLIC, VAPID_PRIVATE);
      const { data: subs } = await db.from("push_subscriptions").select("*").in("user_id", ids);
      const msg = JSON.parse(payload);
      // 🔴 One more for the red number on each person's app icon.
      const badges = await bumpBadges(db, (subs || []).map((s) => s.user_id));
      // Every device at once — one slow push service no longer delays the rest.
      await Promise.all((subs || []).map(async (s) => {
        const badge = badges[String(s.user_id)];
        // 📱 iPhone/Android app devices go through Apple / Google directly.
        if (isNativeSub(s.endpoint)) {
          const r = await sendNative(s, { ...msg, badge });
          if (r.ok) pushed++;
          else if (r.gone) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
          return;
        }
        if (!webOk) return;
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, badge ? JSON.stringify({ ...msg, badge }) : payload, PUSH_OPTS);
          pushed++;
        } catch (e) {
          // A gone/expired subscription (404/410) is dead — prune it.
          if (e && (e.statusCode === 404 || e.statusCode === 410)) {
            await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
          }
        }
      }));
    } catch (e) { console.error("[notify] push failed:", e.message); }
  }

  // ── Email (Resend) ──────────────────────────────────────────────────────────
  const RESEND = process.env.RESEND_API_KEY, FROM = process.env.NOTIFY_FROM_EMAIL;
  if (RESEND && FROM && !pushOnly) {
    const emails = [...new Set(targets.filter((u) => chanOn(u, "email")).map((u) => u.email).filter(Boolean))];
    for (const to of emails) {
      try {
        // Every notification email shares one subject and a stable References
        // anchor (per recipient), so mail clients — Gmail especially — thread
        // them into a single "Goldstone Updates" conversation instead of
        // scattering one email per ping. The real notification moves to the body.
        const anchor = `<goldstone-notify-${String(to).toLowerCase().replace(/[^a-z0-9@.\-_+]/g, "")}@gpflips.com>`;
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: FROM, to,
            subject: "Goldstone Updates",
            text: `${title || "Goldstone Properties"}\n${body || ""}\n\nOpen it here: ${link}`,
            // Rich version: what happened + where, and a gold button that
            // deep-links straight to the thing (e.g. the exact task, highlighted).
            html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;color:#1C1C1E;line-height:1.6;padding:4px 2px"><div style="font-weight:700;font-size:16px">${esc(title || "Goldstone Properties")}</div><div style="margin:6px 0 16px;color:#3A3A3C">${esc(body || "")}</div><a href="${link}" style="display:inline-block;background:#C9A227;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:11px 20px;border-radius:12px">Open in Goldstone →</a><div style="margin-top:14px;font-size:12px;color:#8E8E93">The button takes you right to it in the app.</div></div>`,
            headers: { "In-Reply-To": anchor, "References": anchor },
          }),
        });
        if (r.ok) mailed++;
      } catch (e) { console.error("[notify] email failed:", e.message); }
    }
  }

  // ── Text message ─────────────────────────────────────────────────────────────
  // Preferred transport: a Zapier Catch-Hook that feeds Nextiva's "Send an SMS"
  // action — real SMS from the office number (already 10DLC-registered), immune to
  // the carrier filtering that eats email-gateway texts. Set ZAPIER_SMS_HOOK_URL
  // in Vercel to turn it on. The 10-digit number is parsed off users.sms_email
  // (the part before the @), so the in-app 📱 editor keeps working unchanged.
  const ZAP = process.env.ZAPIER_SMS_HOOK_URL;
  if (ZAP && !pushOnly) {
    const nums = [...new Set(targets.filter((u) => chanOn(u, "sms")).map((u) => String(u.sms_email || "").split("@")[0].replace(/\D/g, "")).filter((d) => d.length === 10))];
    const sms = `${title || "Goldstone"}: ${body || ""}`.slice(0, 130) + `\n${link}`;
    for (const num of nums) {
      try {
        const r = await fetch(ZAP, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: `+1${num}`, message: sms }),
        });
        if (r.ok) texted++;
      } catch (e) { console.error("[notify] zapier sms failed:", e.message); }
    }
  }
  // Fallback transport: carrier email→SMS gateways via the same Resend key.
  // Free but best-effort: carriers throttle these and some (AT&T) have retired
  // their gateway. Keep it short — gateways hard-truncate around 160 chars — and
  // link-free: URLs (especially https://) are the top reason gateways silently
  // spam-drop these, so mention the bare domain in words instead.
  else if (RESEND && FROM && !pushOnly) {
    const cells = [...new Set(targets.filter((u) => chanOn(u, "sms")).map((u) => (u.sms_email || "").trim()).filter((x) => x.includes("@")))];
    const domain = base.replace(/^https?:\/\//i, "");
    const sms = `${title || "Goldstone"}: ${body || ""}`.slice(0, 110) + ` - open ${domain}`;
    for (const to of cells) {
      try {
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
          // Gateways render the subject in parens before the body; keep it tiny.
          body: JSON.stringify({ from: FROM, to, subject: "Goldstone", text: sms }),
        });
        if (r.ok) texted++;
      } catch (e) { console.error("[notify] sms failed:", e.message); }
    }
  }

  return { pushed, mailed, texted };
}
