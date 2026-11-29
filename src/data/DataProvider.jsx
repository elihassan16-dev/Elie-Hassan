import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "../supabaseClient";
import { useAuth } from "../auth/AuthProvider";
import { INIT_PROPS, INIT_LEADS, DEFAULT_CONTACTS } from "../seed";
import { readSnap, writeSnap } from "../snapshot";
import { merge3 } from "./merge3";

export const DataCtx = createContext(null);
export const useData = () => useContext(DataCtx);

// ── Row <-> app-object mapping ────────────────────────────────────────────────
// Each table keeps the rich nested app object in a `data` JSONB column, plus a
// few denormalized scalar columns for querying/sorting. The app always reads the
// full object back out of `data`, so objects round-trip byte-for-byte.
const propToRow = (p) => ({
  id: String(p.id), address: p.address || "", city: p.city || "", state: p.state || "", zip: p.zip || "", status: p.status || "", data: p,
});
const leadToRow = (l) => ({
  id: String(l.id), address: l.address || "", city: l.city || "", state: l.state || "", zip: l.zip || "", lead_status: l.leadStatus || "New Leads", data: l,
});
const contactToRow = (c) => ({ id: String(c.id), name: c.name || "", role: c.role || "", phone: c.phone || "", email: c.email || "", data: c });
const autoToRow = (a) => ({ id: String(a.id), trigger: a.trigger || "", data: a });
// Financial Section (admin-only): funders + draws are stored whole in `data`.
const idToRow = (x) => ({ id: String(x.id), data: x });

const rowData = (row, fallback) => (row && row.data ? row.data : fallback(row));

const mapProps = (data) => data.map((r) => rowData(r, (row) => ({ id: Number(row.id), address: row.address, city: row.city, state: row.state, zip: row.zip, status: row.status, financials: {}, propertyInfo: {}, tasks: [], contacts: [] })));
const mapLeads = (data) => data.map((r) => rowData(r, (row) => ({ id: Number(row.id), address: row.address, city: row.city, state: row.state, zip: row.zip, leadStatus: row.lead_status })));
const mapAutos = (data) => data.map((r) => rowData(r, (row) => ({ id: row.id, trigger: row.trigger, tasks: [] })));
const mapContacts = (data) => data.map((r) => rowData(r, (row) => ({ id: Number(row.id), name: row.name, role: row.role, phone: row.phone, email: row.email })));
const mapData = (data) => data.map((r) => (r && r.data ? r.data : r)).filter(Boolean);

// app_settings rows written ONLY by the server (webhook captures, call logs,
// comp caches). They grow to megabytes and no client screen reads them — keep
// them out of the client sync entirely so phones never download them, never
// re-diff them, and never reload everything because a server cache churned.
// Rows one screen reads/writes directly (big, or per-user) — also kept out of
// the shared sync so a write there doesn't make every device reload settings.
// uprefs_<uid> = growing per-user prefs (userBigPrefs.js); appfolio = Platinum
// owner statements (platinum.jsx).
// mcp_* = the Claude connector's sign-in records (hashed codes/tokens, client
// registrations — lib/mcpAuth.js); server-only, never synced to devices.
const DIRECT_SETTINGS = ["appfolio", "deal_history"];
const SERVER_ONLY_SETTINGS = ["jivetel_events", "jivetel_call_events", "jivetel_msgs", "jivetel_calls", "jivetel_alerts", "jivetel_text_alerts", "rentcast_cache", "chatarv_cache", "chatarv_cfg", "qb_cache"];

// ── A Supabase-backed collection with safe, coalesced, in-order writes ────────
// - Edits update local state immediately, then a single debounced flush writes
//   only the changed rows (in order, never overlapping). Rapid edits collapse to
//   one write carrying the latest values → no out-of-order overwrite.
// - A realtime refresh never reverts a row with unsaved local edits ("dirty").
// A save that failed because the connection dropped (iPhone froze the app
// mid-save, weak signal, the database briefly overloaded) — not a real
// rejection. Those are retried quietly instead of popping an error.
const isNetErr = (e) => /load failed|failed to fetch|networkerror|network request|fetch|aborted|timed? ?out|timeout|upstream|gateway|50[234]|52[0-4]|57014|jwt expired|PGRST301/i.test(`${(e && e.message) || ""} ${(e && e.code) || ""}`);

function useSyncedCollection(table, toRow, mapRows, reportError) {
  // Hydrate from the last on-device snapshot so launch paints instantly; the
  // snapshot doubles as the last-known DB state, so the flush diff stays exact.
  const [boot] = useState(() => {
    const snap = readSnap(table);
    const items = Array.isArray(snap) ? snap : [];
    return { items, map: new Map(items.map((x) => [String(x.id), JSON.stringify(x)])) };
  });
  const [items, setItems] = useState(boot.items);
  const ref = useRef(boot.items);    // latest items (sync source of truth for flush)
  const synced = useRef(boot.map);   // id -> JSON string of last-known DB state
  const dirty = useRef(new Set());   // ids with local changes not yet saved
  const timer = useRef(null);
  const flushing = useRef(false);
  const again = useRef(false);
  const netFails = useRef(0);
  const retryT = useRef(null);

  const flush = useCallback(async () => {
    if (flushing.current) { again.current = true; return; }
    flushing.current = true;
    clearTimeout(retryT.current);
    let netFail = false, saved = false;
    const failed = (op, error) => { if (isNetErr(error)) netFail = true; else reportError(table, op, error); };
    try {
      const cur = ref.current;
      const curIds = new Set(cur.map((x) => String(x.id)));
      const changed = cur.filter((x) => JSON.stringify(x) !== synced.current.get(String(x.id)));
      const removed = [...synced.current.keys()].filter((id) => !curIds.has(id));

      for (const x of changed) {
        const id = String(x.id);
        const existed = synced.current.has(id);
        let out = x;
        let error;
        if (existed) {
          // 🔀 Someone else (another device or teammate) may have written this
          // row since we last loaded it. A blind whole-row update would erase
          // their changes — the "lead status went back to default" bug. So:
          // fetch the freshest copy, and if it moved, three-way-merge our edits
          // onto it before saving.
          // If that read FAILS we no longer save at all (the edit stays on this
          // device and the save retries): supabase reports a failed read as an
          // error, not a throw, so it used to fall through to the blind write —
          // a phone holding an old copy un-ticked 9 mortgage items Esti had
          // ticked a week earlier (Elie 10/22/26).
          let freshRow = null, readErr = null;
          for (let i = 0; i < 2; i++) {
            try { ({ data: freshRow, error: readErr } = await supabase.from(table).select("data").eq("id", id).maybeSingle()); }
            catch (e) { readErr = e || new Error("read failed"); }
            if (!readErr) break;
          }
          if (readErr) { netFail = true; continue; }
          const baseStr = synced.current.get(id);
          const fresh = freshRow && freshRow.data ? freshRow.data : null;
          if (fresh && baseStr && JSON.stringify(fresh) !== baseStr) {
            try { out = merge3(JSON.parse(baseStr), x, fresh); } catch { /* keep ours */ }
          }
          const { id: _omit, ...rest } = toRow(out);
          ({ error } = await supabase.from(table).update(rest).eq("id", id));
        } else {
          ({ error } = await supabase.from(table).insert(toRow(x)));
          // Duplicate key: another device created this row between our load and
          // this save (common now that settings sync across devices). The row
          // exists — write ours as an update instead of surfacing an error.
          if (error && (error.code === "23505" || /duplicate key/i.test(error.message || ""))) {
            const { id: _omit2, ...rest2 } = toRow(x);
            ({ error } = await supabase.from(table).update(rest2).eq("id", id));
          }
        }
        if (error) failed(existed ? "update" : "insert", error);
        else {
          saved = true;
          synced.current.set(id, JSON.stringify(out));
          dirty.current.delete(id);
          if (out !== x) {
            // We saved a merged row. Adopt it locally so the next flush doesn't
            // push our stale copy back over it — unless a NEWER local edit
            // landed mid-flight, in which case re-dirty and merge again.
            const local = ref.current.find((r) => String(r.id) === id);
            if (JSON.stringify(local) === JSON.stringify(x)) {
              const nextItems = ref.current.map((r) => (String(r.id) === id ? out : r));
              ref.current = nextItems;
              setItems(nextItems);
            } else { dirty.current.add(id); again.current = true; }
          }
        }
      }
      if (removed.length) {
        const { error } = await supabase.from(table).delete().in("id", removed);
        if (error) failed("delete", error);
        else removed.forEach((id) => { synced.current.delete(id); dirty.current.delete(id); });
      }
    } finally {
      flushing.current = false;
      if (netFail) {
        // Keep the edit (still dirty) and try again: 2s, 4s, 8s… up to 30s.
        // Only after ~a minute of failing does the person hear about it.
        netFails.current += 1;
        if (netFails.current === 5) reportError(table, "save", { message: "no connection right now — your change is kept on this device and will save by itself" });
        retryT.current = setTimeout(() => flush(), Math.min(30000, 2000 * 2 ** (netFails.current - 1)));
      } else if (saved && netFails.current) {
        netFails.current = 0;
        reportError(table, null, null); // saved after all — clear the warning
      }
      if (again.current) { again.current = false; flush(); }
    }
  }, [table, toRow, reportError]);

  // Back online / back on screen with unsaved edits → save them now.
  useEffect(() => {
    const kick = () => { if (dirty.current.size && document.visibilityState !== "hidden") { netFails.current = Math.min(netFails.current, 1); flush(); } };
    window.addEventListener("online", kick);
    document.addEventListener("visibilitychange", kick);
    return () => { window.removeEventListener("online", kick); document.removeEventListener("visibilitychange", kick); clearTimeout(retryT.current); };
  }, [flush]);

  const schedule = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(flush, 500); }, [flush]);

  const set = useCallback((updater) => {
    setItems((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      ref.current = next;
      const nextIds = new Set(next.map((x) => String(x.id)));
      next.forEach((x) => { const id = String(x.id); if (JSON.stringify(x) !== synced.current.get(id)) dirty.current.add(id); });
      [...synced.current.keys()].forEach((id) => { if (!nextIds.has(id)) dirty.current.add(id); }); // pending deletes
      schedule();
      return next;
    });
  }, [schedule]);

  // Load from DB, but keep any locally-dirty (unsaved) rows so a refresh can't
  // revert an edit — or resurrect a locally-deleted row — before it's saved.
  const load = useCallback(async () => {
    const query = () => {
      let q = supabase.from(table).select("*");
      if (table === "app_settings") q = q.not("id", "in", `(${SERVER_ONLY_SETTINGS.join(",")})`).not("id", "like", "qb\\_cache%").not("id", "like", "alert\\_once\\_%").not("id", "like", "uprefs\\_%").not("id", "like", "mcp\\_%").not("id", "like", "badge\\_%").not("id", "in", `(${DIRECT_SETTINGS.join(",")})`);
      return q;
    };
    // Supabase returns at most 1,000 rows per request — page through so a big
    // table never silently loses rows (a missing row here would also look
    // "deleted" to the merge below). One page = the old single query.
    const data = [];
    for (let from = 0; from < 200000; from += 1000) {
      const { data: page, error } = await query().order("id").range(from, from + 999);
      if (error || !page) return;
      data.push(...page);
      if (page.length < 1000) break;
    }
    const rows = mapRows(data);
    const dbIds = new Set(rows.map((r) => String(r.id)));
    // Rows that didn't change keep their existing object, and a reload that
    // changed nothing doesn't touch state at all. Every realtime echo and every
    // return to the window used to hand the app brand-new copies of every row,
    // so the whole app (the Financial Section's money math included)
    // recomputed from scratch and a multi-MB offline copy was re-written —
    // the freezes and white flashes on desktop (Elie 9/24/26).
    const prev = new Map(ref.current.map((x) => [String(x.id), x]));
    const merged = [];
    rows.forEach((r) => {
      const id = String(r.id);
      if (dirty.current.has(id)) {
        const local = prev.get(id);
        if (local) merged.push(local); // keep unsaved edit; if deleted locally (no local) → omit
      } else {
        const js = JSON.stringify(r);
        const old = prev.get(id);
        if (old && synced.current.get(id) === js) merged.push(old); // same as what we hold
        else { merged.push(r); synced.current.set(id, js); }
      }
    });
    ref.current.forEach((x) => { const id = String(x.id); if (!dbIds.has(id) && dirty.current.has(id)) merged.push(x); }); // locally-created, unsaved
    [...synced.current.keys()].forEach((id) => { if (!dbIds.has(id) && !dirty.current.has(id)) synced.current.delete(id); });
    const cur = ref.current;
    if (merged.length === cur.length && merged.every((x, i) => x === cur[i])) return; // nothing new
    ref.current = merged;
    setItems(merged);
    writeSnap(table, merged); // next launch paints instantly with this (written when idle)
  }, [table, mapRows]);

  const flushNow = useCallback(() => { clearTimeout(timer.current); return flush(); }, [flush]);

  // Refresh ONE row in place (realtime told us which). The walkthrough's
  // walk_<pid> settings rows carry every punch-list photo (a megabyte or more
  // each), and re-fetching the whole settings table for each of their saves
  // - every few seconds while a list compiles on another device - was
  // re-rendering the entire app in a loop (Elie 9/9, the 579 Coral flicker).
  const loadOne = useCallback(async (id) => {
    const key = String(id);
    if (dirty.current.has(key)) return;
    const { data, error } = await supabase.from(table).select("*").eq("id", key).maybeSingle();
    if (error) return;
    const row = data ? mapRows([data])[0] : null;
    const cur = ref.current;
    const have = cur.findIndex((x) => String(x.id) === key);
    let next;
    if (!row) { if (have < 0) return; next = cur.filter((x) => String(x.id) !== key); synced.current.delete(key); }
    else {
      const js = JSON.stringify(row);
      if (have >= 0 && synced.current.get(key) === js && JSON.stringify(cur[have]) === js) return; // nothing new
      next = have >= 0 ? cur.map((x) => (String(x.id) === key ? row : x)) : [...cur, row];
      synced.current.set(key, js);
    }
    ref.current = next;
    setItems(next);
    writeSnap(table, next);
  }, [table, mapRows]);

  return { items, set, load, flushNow, loadOne };
}

export function DataProvider({ children }) {
  const { user, isAdmin, displayName } = useAuth();

  const [team, setTeam] = useState(() => readSnap("team") || []);
  // Contractor-portal logins (name + org), so external chats can @-tag them.
  const [ctrUsers, setCtrUsers] = useState(() => readSnap("ctr-users") || []);
  // With snapshots on this device the shell renders immediately (data refreshes
  // in place); the "Loading Goldstone…" gate only holds on a truly first launch.
  const [loading, setLoading] = useState(() => !readSnap("properties"));
  // True once this session's first load from the database finished (the
  // offline snapshot can be stale) — background writers wait for it.
  const [fresh, setFresh] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const seededRef = useRef(false);

  const reportError = useCallback((table, op, error) => {
    if (!error) { setSaveError((cur) => (cur && cur.includes(` ${table})`) ? null : cur)); return; }
    console.error(`[${table}] ${op} failed:`, error.message);
    setSaveError(`Couldn't save your change (${op} ${table}): ${error.message}`);
  }, []);

  const propsC = useSyncedCollection("properties", propToRow, mapProps, reportError);
  const leadsC = useSyncedCollection("leads", leadToRow, mapLeads, reportError);
  const autosC = useSyncedCollection("automations", autoToRow, mapAutos, reportError);
  const contactsC = useSyncedCollection("contacts", contactToRow, mapContacts, reportError);
  const fundersC = useSyncedCollection("funders", idToRow, mapData, reportError);
  const drawsC = useSyncedCollection("draws", idToRow, mapData, reportError);
  const officeC = useSyncedCollection("office_messages", idToRow, mapData, reportError);
  const officeTasksC = useSyncedCollection("office_tasks", idToRow, mapData, reportError);
  const bankC = useSyncedCollection("bank_accounts", idToRow, mapData, reportError);
  // Shared, admin-editable app configuration (e.g. status-change checklists).
  const settingsC = useSyncedCollection("app_settings", idToRow, mapData, reportError);
  // Rental Portfolio — buy-and-hold properties (units, leases, mortgage, ledger).
  const rentalsC = useSyncedCollection("rentals", idToRow, mapData, reportError);

  const loadTeam = useCallback(async () => {
    const { data, error } = await supabase.from("users").select("*").order("name");
    // Contractor-portal logins are NOT teammates: keep them out of the roster so
    // they never show in assign/delegate/mention pickers or get internal tasks —
    // contractors get work through their portal jobs instead. They're kept
    // separately (name + org only) so EXTERNAL threads can tag them.
    if (!error && data) {
      // Team = admin/member only — unapproved sign-ups never show up as teammates.
      const t = data.filter((u) => u.role === "admin" || u.role === "member");
      setTeam(t); writeSnap("team", t);
      const c = data.filter((u) => u.role === "contractor").map((u) => ({ id: u.id, name: u.name || u.email, orgId: u.contractor_org_id }));
      setCtrUsers(c); writeSnap("ctr-users", c);
    }
  }, []);

  // Admin-only: mute/unmute a teammate's notifications (RLS lets admins update any user row).
  const setUserMuted = useCallback(async (userId, muted) => {
    const { error } = await supabase.from("users").update({ notify_muted: muted }).eq("id", userId);
    if (error) return error;
    await loadTeam();
    return null;
  }, [loadTeam]);

  // Admin-only: set (or clear) a teammate's email→SMS gateway address, e.g.
  // "6095551234@vtext.com" — /api/notify/send uses it to text them for free.
  const setUserSms = useCallback(async (userId, smsEmail) => {
    const { error } = await supabase.from("users").update({ sms_email: smsEmail || null }).eq("id", userId);
    if (error) return error;
    await loadTeam();
    return null;
  }, [loadTeam]);

  // Admin-only: which channels a user gets — {push,email,sms}, missing = on.
  const setUserChannels = useCallback(async (userId, channels) => {
    const { error } = await supabase.from("users").update({ notify_channels: channels || null }).eq("id", userId);
    if (error) return error;
    await loadTeam();
    return null;
  }, [loadTeam]);

  const seedIfEmpty = useCallback(async () => {
    if (!isAdmin || seededRef.current) return;
    seededRef.current = true;
    const { count, error } = await supabase.from("properties").select("id", { count: "exact", head: true });
    if (error || count !== 0) return;
    await supabase.from("properties").insert(INIT_PROPS.map(propToRow));
    await supabase.from("leads").insert(INIT_LEADS.map(leadToRow));
    await supabase.from("contacts").insert(DEFAULT_CONTACTS.map(contactToRow));
  }, [isAdmin]);

  // Key the load/subscribe effect on the stable user id (not the whole user object),
  // so background token refreshes and preference saves — which mint a new user object
  // reference with the same id — don't reload all data or flip loading (which would
  // briefly unmount the whole app).
  const userId = user?.id;
  // Every collection's pending edits, saved now. Used by the hide/unload safety
  // net below and by the idle sign-out (nothing typed in the last two hours
  // may be lost to the sign-out itself).
  const flushAll = useCallback(() => Promise.all([propsC.flushNow(), leadsC.flushNow(), autosC.flushNow(), contactsC.flushNow(), fundersC.flushNow(), drawsC.flushNow(), officeC.flushNow(), officeTasksC.flushNow(), bankC.flushNow(), settingsC.flushNow(), rentalsC.flushNow()]),
    [propsC.flushNow, leadsC.flushNow, autosC.flushNow, contactsC.flushNow, fundersC.flushNow, drawsC.flushNow, officeC.flushNow, officeTasksC.flushNow, bankC.flushNow, settingsC.flushNow, rentalsC.flushNow]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    (async () => {
      await seedIfEmpty();
      await Promise.all([propsC.load(), leadsC.load(), contactsC.load(), autosC.load(), fundersC.load(), drawsC.load(), officeC.load(), officeTasksC.load(), bankC.load(), settingsC.load(), rentalsC.load(), loadTeam()]);
      if (!cancelled) { setLoading(false); setFresh(true); }
    })();

    const timers = {};
    const debounce = (key, fn) => { clearTimeout(timers[key]); timers[key] = setTimeout(fn, 250); };
    // Fetch only the row realtime says changed. Re-reading the WHOLE table on
    // every save, on every open device (the saver's own echo included), was
    // draining the database's Disk IO budget (Supabase warning 10/21/26). A
    // burst touching many rows (an import) still reloads the table once.
    const pend = {};
    const changed = (key, coll) => (payload) => {
      const id = (payload && payload.new && payload.new.id) ?? (payload && payload.old && payload.old.id);
      const ids = (pend[key] = pend[key] || new Set());
      ids.add(id == null || id === "" ? "*" : String(id));
      debounce(key, () => {
        const list = [...ids]; ids.clear();
        if (list.includes("*") || list.length > 12) coll.load(); else list.forEach((i) => coll.loadOne(i));
      });
    };

    const channel = supabase
      .channel("goldstone-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "properties" }, changed("p", propsC))
      .on("postgres_changes", { event: "*", schema: "public", table: "leads" }, changed("l", leadsC))
      .on("postgres_changes", { event: "*", schema: "public", table: "contacts" }, changed("c", contactsC))
      .on("postgres_changes", { event: "*", schema: "public", table: "automations" }, changed("a", autosC))
      .on("postgres_changes", { event: "*", schema: "public", table: "funders" }, changed("f", fundersC))
      .on("postgres_changes", { event: "*", schema: "public", table: "draws" }, changed("d", drawsC))
      .on("postgres_changes", { event: "*", schema: "public", table: "office_messages" }, changed("o", officeC))
      .on("postgres_changes", { event: "*", schema: "public", table: "office_tasks" }, changed("ot", officeTasksC))
      .on("postgres_changes", { event: "*", schema: "public", table: "bank_accounts" }, changed("b", bankC))
      .on("postgres_changes", { event: "*", schema: "public", table: "app_settings" }, (payload) => {
        // Server-only cache rows churn constantly (webhook captures, comp
        // caches) — don't refetch every client's settings for those.
        const rid = String((payload && ((payload.new && payload.new.id) || (payload.old && payload.old.id))) || "");
        if (rid && (SERVER_ONLY_SETTINGS.includes(rid) || DIRECT_SETTINGS.includes(rid) || rid.startsWith("qb_cache") || rid.startsWith("alert_once_") || rid.startsWith("uprefs_") || rid.startsWith("mcp_") || rid.startsWith("badge_"))) return;
        // Punch-list rows are big and change often while a list compiles —
        // refresh just that row rather than every setting for every client.
        if (rid.startsWith("walk_")) { debounce("s:" + rid, () => settingsC.loadOne(rid)); return; }
        changed("s", settingsC)(payload);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "rentals" }, changed("r", rentalsC))
      .on("postgres_changes", { event: "*", schema: "public", table: "users" }, () => debounce("u", loadTeam))
      .subscribe();

    // Safety net: flush any pending edits when the tab is hidden or the page is
    // being unloaded/backgrounded (covers a PWA refresh or app switch).
    const onHide = () => { if (document.visibilityState === "hidden") flushAll(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flushAll);

    // Coming BACK from the background: iOS kills the realtime WebSocket while the
    // PWA sleeps, so anything sent meanwhile (messages, tasks, edits) was missed
    // and no event will ever announce it — the app looked frozen until a full
    // restart. On resume, reconnect the socket (channels re-join automatically)
    // and refetch every collection in place (no loading flip, dirty rows are
    // skipped by useSyncedCollection so unsaved local edits are never reverted).
    const reloadAll = () => { propsC.load(); leadsC.load(); contactsC.load(); autosC.load(); fundersC.load(); drawsC.load(); officeC.load(); officeTasksC.load(); bankC.load(); settingsC.load(); rentalsC.load(); loadTeam(); };
    // On a desktop, "focus" fires every time you click back into the browser
    // window. Only catch up when we were really away (a minute+) or the live
    // connection dropped — while it's connected, realtime already delivered
    // everything that changed.
    let awayAt = 0;
    const onAway = () => { if (!awayAt) awayAt = Date.now(); };
    const onShow = () => {
      if (document.visibilityState !== "visible") return;
      const away = awayAt ? Date.now() - awayAt : 0;
      awayAt = 0;
      let live = true;
      try { live = supabase.realtime.isConnected(); if (!live) supabase.realtime.connect(); } catch { /* ignore */ }
      if (live && away < 60000) return;
      debounce("resume", reloadAll);
    };
    const onHideAway = () => { if (document.visibilityState === "hidden") onAway(); };
    document.addEventListener("visibilitychange", onHideAway);
    window.addEventListener("blur", onAway);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);

    return () => {
      cancelled = true;
      Object.values(timers).forEach(clearTimeout);
      document.removeEventListener("visibilitychange", onHide);
      document.removeEventListener("visibilitychange", onShow);
      document.removeEventListener("visibilitychange", onHideAway);
      window.removeEventListener("blur", onAway);
      window.removeEventListener("focus", onShow);
      window.removeEventListener("pagehide", flushAll);
      supabase.removeChannel(channel);
    };
  }, [userId, seedIfEmpty, propsC.load, leadsC.load, autosC.load, contactsC.load, fundersC.load, drawsC.load, officeC.load, officeTasksC.load, bankC.load, settingsC.load, rentalsC.load, propsC.flushNow, leadsC.flushNow, autosC.flushNow, contactsC.flushNow, fundersC.flushNow, drawsC.flushNow, officeC.flushNow, officeTasksC.flushNow, bankC.flushNow, settingsC.flushNow, rentalsC.flushNow, loadTeam, flushAll]);

  const teamMembers = Array.from(new Set([...team.map((u) => u.name || u.email).filter(Boolean), displayName].filter(Boolean)));

  const value = {
    loading,
    fresh,
    sharedProps: propsC.items,
    setSharedProps: propsC.set,
    flushProps: propsC.flushNow,
    flushAll,
    leads: leadsC.items,
    setLeads: leadsC.set,
    contacts: contactsC.items,
    setContacts: contactsC.set,
    flushContacts: contactsC.flushNow,
    automations: autosC.items,
    setAutomations: autosC.set,
    funders: fundersC.items,
    setFunders: fundersC.set,
    flushFunders: fundersC.flushNow,
    draws: drawsC.items,
    setDraws: drawsC.set,
    flushDraws: drawsC.flushNow,
    officeMessages: officeC.items,
    setOfficeMessages: officeC.set,
    flushOffice: officeC.flushNow,
    officeTasks: officeTasksC.items,
    setOfficeTasks: officeTasksC.set,
    flushOfficeTasks: officeTasksC.flushNow,
    bankAccounts: bankC.items,
    setBankAccounts: bankC.set,
    flushBank: bankC.flushNow,
    appSettings: settingsC.items,
    setAppSettings: settingsC.set,
    flushAppSettings: settingsC.flushNow,
    rentals: rentalsC.items,
    setRentals: rentalsC.set,
    flushRentals: rentalsC.flushNow,
    team,
    ctrUsers,
    teamMembers,
    setUserMuted,
    setUserSms,
    setUserChannels,
    currentUser: displayName,
    saveError,
    clearSaveError: () => setSaveError(null),
  };

  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}
