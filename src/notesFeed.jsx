// 📝 New notes (Elie approved the preview 12/9/26): a Dashboard box that counts
// property notes (p.meetingNotes) other teammates added since you last looked,
// and a pop-up with them grouped by property, newest first. "Seen" is ONE
// timestamp per user — prefs.notesSeenAt (BIG_KEYS → uprefs row, so it's the
// same on phone + computer). Closing the pop-up or "Mark all as read" stamps it.
// The push for a new note is sent where the note is saved (propertyNotes.jsx /
// MCP add_property_note) and deep-links to /?goto=notesfeed.
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { T } from "./theme";

const DAY = 86400000;
const first = (n) => String(n || "").split(" ")[0];
const ms = (iso) => { const t = Date.parse(iso || ""); return isNaN(t) ? 0 : t; };
const addrOf = (p) => `${p.address || ""}${p.city ? `, ${p.city}` : ""}`;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function whenLabel(iso, now = Date.now()) {
  const t = ms(iso); if (!t) return "";
  const d = new Date(t), n = new Date(now);
  const hm = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const day0 = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day0(n) - day0(d)) / DAY);
  if (diff === 0) return `today ${hm}`;
  if (diff === 1) return `yesterday ${hm}`;
  return `${MON[d.getMonth()]} ${d.getDate()}`;
}

// Every note on a live property, newest first. A note with no `at` (shouldn't
// happen) falls back to its date at noon so it still sorts.
export function allNotes(props) {
  const out = [];
  (props || []).forEach((p) => {
    if (!p || p.archived) return;
    (p.meetingNotes || []).forEach((n) => { if (n && n.id) out.push({ p, n, t: ms(n.at) || ms(`${n.date || ""}T12:00:00`) }); });
  });
  return out.sort((a, b) => b.t - a.t);
}
// New for me = someone else wrote it after my last look (first time ever: the
// last 3 days count as new).
export function newNotesFor(list, me, seenAt, now = Date.now()) {
  const since = ms(seenAt) || now - 3 * DAY;
  return list.filter((x) => x.t > since && first(x.n.by).toLowerCase() !== first(me).toLowerCase());
}

export function NotesTile({ properties, me, prefs, isMobile, span, onOpen }) {
  const n = useMemo(() => newNotesFor(allNotes(properties), me, prefs && prefs.notesSeenAt).length, [properties, me, prefs]);
  const hot = n > 0;
  return (
    <div onClick={onOpen} role="button" aria-label={`${n} new notes`} style={{ position: "relative", gridColumn: span ? "1 / -1" : undefined, background: T.card, borderRadius: 16, padding: isMobile ? "10px 12px" : "13px 16px", border: `2px solid ${hot ? T.gold : "transparent"}`, boxShadow: T.shadow, display: "flex", alignItems: "center", gap: 12, cursor: "pointer", minWidth: 0 }}>
      <span style={{ width: isMobile ? 34 : 40, height: isMobile ? 34 : 40, borderRadius: 12, background: "#EAF2FF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: isMobile ? 16 : 18, flexShrink: 0 }}>📝</span>
      <span style={{ minWidth: 0 }}>
        <div style={{ fontSize: isMobile ? 22 : 28, fontWeight: 650, letterSpacing: "-0.025em", fontVariantNumeric: "tabular-nums", color: hot ? "#1D4ED8" : T.text, lineHeight: 1.05 }}>{n}</div>
        <div style={{ fontSize: 10, fontWeight: 600, color: "#8E8E93", letterSpacing: "0.06em", lineHeight: 1.25, marginTop: 2 }}>NEW NOTES</div>
      </span>
      {hot && <span style={{ position: "absolute", top: -6, right: -5, minWidth: 21, height: 21, borderRadius: 11, background: "#FF3B30", color: "#fff", fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 6px", border: `2px solid ${T.bg}`, boxSizing: "border-box" }}>{n > 99 ? "99+" : n}</span>}
    </div>
  );
}

export function NotesFeedSheet({ properties, me, prefs, savePrefs, isMobile, onClose, onOpenProp }) {
  const seenAt = prefs && prefs.notesSeenAt;
  const all = useMemo(() => allNotes(properties), [properties]);
  const fresh = useMemo(() => newNotesFor(all, me, seenAt), [all, me, seenAt]);
  const freshIds = useMemo(() => new Set(fresh.map((x) => x.n.id)), [fresh]);
  const [view, setView] = useState(fresh.length ? "new" : "recent");
  const [open, setOpen] = useState({}); // note id → show the whole text
  const list = view === "new" ? fresh : all.filter((x) => x.t > Date.now() - 30 * DAY);
  const groups = useMemo(() => {
    const m = new Map();
    list.forEach((x) => { const k = String(x.p.id); if (!m.has(k)) m.set(k, { p: x.p, items: [] }); m.get(k).items.push(x); });
    return [...m.values()];
  }, [list]);
  const markRead = () => { if (savePrefs) savePrefs({ notesSeenAt: new Date().toISOString() }); };
  const close = () => { if (fresh.length) markRead(); onClose(); };
  useEffect(() => { const k = (e) => { if (e.key === "Escape") close(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }); // eslint-disable-line react-hooks/exhaustive-deps

  const seg = (on) => ({ flex: 1, minHeight: 32, border: "none", borderRadius: 15, background: on ? "#fff" : "transparent", boxShadow: on ? "0 1px 3px rgba(0,0,0,.12)" : "none", color: on ? T.text : "#3a3a3c", fontWeight: 600, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit" });
  return createPortal(
    <div onClick={close} style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: isMobile ? "flex-end" : "center", justifyContent: "center" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#F2F2F7", borderRadius: isMobile ? "20px 20px 0 0" : 18, width: isMobile ? "100%" : 560, maxHeight: isMobile ? "calc(100vh - 54px)" : "min(86vh, 860px)", display: "flex", flexDirection: "column", boxSizing: "border-box", boxShadow: "0 20px 60px rgba(0,0,0,.25)" }}>
        <div style={{ padding: "8px 14px 0" }}>
          {isMobile && <div style={{ width: 36, height: 5, borderRadius: 3, background: "#c7c7cc", margin: "0 auto 10px" }} />}
          <div style={{ display: "flex", alignItems: "center", gap: 8, margin: isMobile ? "2px 2px 10px" : "8px 2px 10px" }}>
            <span style={{ fontSize: 20 }}>📝</span>
            <b style={{ fontSize: 19, flex: 1, color: T.text }}>New notes</b>
            <button onClick={close} aria-label="Close" style={{ width: 44, height: 44, margin: -7, borderRadius: 22, border: "none", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><span style={{ width: 30, height: 30, borderRadius: 15, background: "rgba(118,118,128,.14)", display: "flex", alignItems: "center", justifyContent: "center", color: "#6e6e73", fontSize: 14, fontWeight: 700 }}>✕</span></button>
          </div>
          <div role="tablist" style={{ display: "flex", background: "rgba(118,118,128,.12)", borderRadius: 17, padding: 2, marginBottom: 4 }}>
            <button role="tab" aria-selected={view === "new"} onClick={() => setView("new")} style={seg(view === "new")}>New ({fresh.length})</button>
            <button role="tab" aria-selected={view === "recent"} onClick={() => setView("recent")} style={seg(view === "recent")}>Last 30 days</button>
          </div>
        </div>
        <div style={{ overflowY: "auto", padding: "0 14px calc(16px + env(safe-area-inset-bottom))", WebkitOverflowScrolling: "touch" }}>
          {!groups.length && <div style={{ textAlign: "center", color: T.textTert, fontSize: 14, padding: "34px 10px" }}>{view === "new" ? "You're all caught up — no new notes." : "No notes in the last 30 days."}</div>}
          {groups.map(({ p, items }) => (
            <div key={p.id}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, margin: "14px 4px 6px", fontSize: 12.5, fontWeight: 700, color: "#8a6d1f" }}>
                <span>🏠</span><span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textTransform: "uppercase", letterSpacing: ".02em" }}>{addrOf(p)}</span>
                <button onClick={() => { if (fresh.length) markRead(); onOpenProp(p.id); }} style={{ border: "none", background: "none", color: T.gold, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "inherit", minHeight: 32, padding: "0 2px" }}>Open ›</button>
              </div>
              {items.map(({ n }) => {
                const steps = (p.planItems || []).filter((s) => s && s.noteId === n.id && !s.removed);
                const others = (n.who || []).filter((w) => first(w).toLowerCase() !== first(n.by).toLowerCase());
                const long = String(n.discussed || "").length > 170;
                const isNew = freshIds.has(n.id);
                return (
                  <div key={n.id} style={{ background: "#fff", borderRadius: 14, padding: "11px 13px", marginBottom: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      {isNew && <span aria-label="new" style={{ width: 8, height: 8, borderRadius: 4, background: "#007AFF", flexShrink: 0 }} />}
                      <b style={{ fontSize: 14, color: T.text }}>{n.title || "Note"}</b>
                    </div>
                    <div style={{ fontSize: 12, color: T.textSub, marginTop: 3, marginLeft: isNew ? 15 : 0 }}>
                      {first(n.by) || "Someone"} · {whenLabel(n.at) || n.date}{n.via === "claude" ? " · 🤖 via Claude" : ""}{others.length ? ` · with ${others.map(first).join(", ")}` : ""}
                    </div>
                    <div onClick={() => long && setOpen((o) => ({ ...o, [n.id]: !o[n.id] }))} style={{ fontSize: 14, lineHeight: 1.38, marginTop: 6, color: T.text, whiteSpace: "pre-wrap", cursor: long ? "pointer" : "default", ...(open[n.id] ? {} : { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }) }}>{n.discussed}</div>
                    {long && <button onClick={() => setOpen((o) => ({ ...o, [n.id]: !o[n.id] }))} style={{ border: "none", background: "none", padding: "4px 0 0", color: T.gold, fontWeight: 600, fontSize: 12.5, cursor: "pointer", fontFamily: "inherit" }}>{open[n.id] ? "Show less" : "Read more"}</button>}
                    {steps.length > 0 && (
                      <div style={{ marginTop: 8, paddingTop: 7, borderTop: `1px solid ${T.border}`, fontSize: 12.5, color: "#3a3a3c" }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "#8e8e93", letterSpacing: ".05em" }}>ADDED TO THE PLAN</div>
                        {steps.map((s) => <div key={s.id} style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 3 }}><span style={{ width: 14, height: 14, borderRadius: 7, flexShrink: 0, border: s.done ? "none" : "1.5px solid #c7c7cc", background: s.done ? "#34C759" : "transparent", color: "#fff", fontSize: 9, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{s.done ? "✓" : ""}</span><span style={{ textDecoration: s.done ? "line-through" : "none", color: s.done ? T.textTert : "#3a3a3c" }}>{s.text}</span></div>)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
          {view === "new" && fresh.length > 0 && <button onClick={() => { markRead(); onClose(); }} style={{ display: "block", width: "100%", border: "none", background: "none", color: T.gold, fontWeight: 600, fontSize: 14.5, padding: "12px 0 4px", minHeight: 44, cursor: "pointer", fontFamily: "inherit" }}>✓ Mark all as read</button>}
        </div>
      </div>
    </div>,
    document.body
  );
}

// The push that goes out when a note is saved (app side).
export function notePushText(p, n) {
  const addr = p ? `${p.address || ""}` : "";
  const body = `${first(n.by)}: ${n.title ? `${n.title} — ` : ""}${String(n.discussed || "").replace(/\s+/g, " ").slice(0, 140)}`;
  return { title: `📝 New note${addr ? ` — ${addr}` : ""}`, body, url: "/?goto=notesfeed", tag: `note-${n.id}` };
}
