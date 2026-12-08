// 🎯 This week's goals (Elie approved the phone + desktop previews 12/8/26).
// A box on the Dashboard under the tiles. Goals live in app_settings
// "weekly_goals" {items:[goal]} (shared by the team):
//   goal = {id, text, propId|null (null = Company), who, week ("YYYY-MM-DD",
//           the Monday), taskRef?: {propId, taskId}, done?, doneAt?, doneBy?,
//           createdBy, createdAt}
// A goal picked from a task stays in step with it: ticking the goal completes
// the task and the other way around. Unfinished goals from earlier weeks carry
// over ("↻ from last week"); finished ones from earlier weeks drop off.
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { T } from "./theme";

const ROW = "weekly_goals";
const OFFICE = "__office_task__";
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function weekStartOf(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // Monday = 0
  x.setDate(x.getDate() - dow);
  return iso(x);
}
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const weekLabel = (wk) => {
  const a = new Date(`${wk}T12:00:00`); const b = new Date(a); b.setDate(a.getDate() + 6);
  return a.getMonth() === b.getMonth() ? `${MON[a.getMonth()]} ${a.getDate()} – ${b.getDate()}` : `${MON[a.getMonth()]} ${a.getDate()} – ${MON[b.getMonth()]} ${b.getDate()}`;
};
const isTaskDone = (t) => !!t && (t.status === "Completed" || t.status === "N/A");
const first = (n) => String(n || "").split(" ")[0];
const sameP = (a, b) => first(a).toLowerCase() === first(b).toLowerCase() && !!first(a);
const newId = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// Which goals show this week (pure — tests).
export function goalsForWeek(items, wk, taskOf) {
  return (items || []).filter((g) => {
    if (!g || g.removed) return false;
    if (g.week === wk) return true;
    if (g.week > wk) return false;
    const t = g.taskRef ? taskOf(g.taskRef) : null;
    const done = g.taskRef && t ? isTaskDone(t) : !!g.done;
    return !done;
  });
}

const chip = (company) => ({ background: company ? "#E8F0FE" : "#F5EFDF", color: company ? "#1D4ED8" : "#8a6d1f", borderRadius: 8, padding: "1px 7px", fontWeight: 600, fontSize: 11.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 220 });
const circle = (on) => ({ width: 24, height: 24, minWidth: 24, borderRadius: 12, border: on ? "none" : "2px solid #C7C7CC", background: on ? "#34C759" : "transparent", color: "#fff", fontSize: 13, display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0, boxSizing: "border-box" });
const segWrap = { display: "inline-flex", background: "rgba(118,118,128,0.12)", borderRadius: 16, padding: 2 };
const segBtn = (on) => ({ minHeight: 30, padding: "0 13px", border: "none", borderRadius: 14, background: on ? "#fff" : "transparent", boxShadow: on ? "0 1px 3px rgba(0,0,0,0.12)" : "none", fontSize: 13, fontWeight: 600, color: on ? T.text : "#3A3A3C", cursor: "pointer", fontFamily: "inherit" });
const goldBtn = { minHeight: 36, padding: "0 16px", borderRadius: 18, border: "none", background: T.gold, color: "#fff", fontWeight: 600, fontSize: 14, cursor: "pointer", fontFamily: "inherit", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 };

export function WeeklyGoals({ isMobile, wide, appSettings, setAppSettings, flushAppSettings, tasks, props, team, me, onSetTaskStatus, onOpenTask, Avatar }) {
  const wk = weekStartOf();
  const items = (((appSettings || []).find((x) => x && x.id === ROW) || {}).items) || [];
  const taskOf = (ref) => (tasks || []).find((t) => String(t.propId) === String(ref.propId) && String(t.id) === String(ref.taskId)) || null;
  const [scope, setScope] = useState(() => { try { return localStorage.getItem("gs_goals_scope") || "everyone"; } catch { return "everyone"; } });
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(null);
  const save = (next) => {
    setAppSettings((prev) => [...(prev || []).filter((x) => x && x.id !== ROW), { id: ROW, items: next }]);
    if (flushAppSettings) setTimeout(flushAppSettings, 0);
  };
  const propName = (pid) => { if (pid == null || pid === OFFICE) return null; const p = (props || []).find((x) => String(x.id) === String(pid)); return p ? p.address : "Property"; };

  const shown = useMemo(() => goalsForWeek(items, wk, taskOf), [items, wk, tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const view = shown.map((g) => {
    const t = g.taskRef ? taskOf(g.taskRef) : null;
    const done = g.taskRef && t ? isTaskDone(t) : !!g.done;
    const who = g.who || (t && (t.delegate || t.assignee)) || "";
    const mine = sameP(who, me) || (t && (sameP(t.assignee, me) || sameP(t.delegate, me)));
    return { g, t, done, who, mine };
  });
  const list = scope === "mine" ? view.filter((v) => v.mine) : view;
  const ordered = [...list.filter((v) => !v.done), ...list.filter((v) => v.done)];
  const nDone = list.filter((v) => v.done).length;

  const toggle = (v) => {
    if (v.g.taskRef && v.t) { onSetTaskStatus(v.g.taskRef.propId, v.g.taskRef.taskId, v.done ? "Not Started" : "Completed"); return; }
    save(items.map((g) => (g.id !== v.g.id ? g : v.done ? { ...g, done: false, doneAt: null, doneBy: null } : { ...g, done: true, doneAt: new Date().toISOString(), doneBy: me })));
  };
  const remove = (id) => save(items.filter((g) => g.id !== id));
  const addGoals = (newOnes) => save([...items, ...newOnes.map((x) => ({ id: newId(), week: wk, createdBy: me, createdAt: new Date().toISOString(), ...x }))]);

  const setScopeSaved = (s) => { setScope(s); try { localStorage.setItem("gs_goals_scope", s); } catch { /* ignore */ } };
  const two = wide && !isMobile;

  return (
    <div style={{ background: T.card, borderRadius: 16, boxShadow: T.shadow, overflow: "hidden", marginBottom: 14, maxWidth: 1160 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: isMobile ? "12px 14px 10px" : "13px 18px", borderBottom: `1px solid ${T.border}`, flexWrap: "wrap" }}>
        <span style={{ fontSize: 19 }}>🎯</span>
        <b style={{ fontSize: isMobile ? 16 : 17, color: T.text }}>This week's goals</b>
        <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 10, background: "#F5EFDF", color: "#8a6d1f", whiteSpace: "nowrap" }}>{weekLabel(wk)}</span>
        {!isMobile && list.length > 0 && <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontSize: 12.5, color: T.textSub, marginLeft: 6 }}><b style={{ color: T.text }}>{nDone} of {list.length}</b> done<span style={{ width: 150, height: 6, borderRadius: 3, background: "#EEE8D7", overflow: "hidden", display: "inline-block" }}><span style={{ display: "block", height: "100%", width: `${list.length ? (100 * nDone) / list.length : 0}%`, background: T.gold }} /></span></span>}
        <span style={{ flex: 1 }} />
        <div style={segWrap} role="tablist" aria-label="Whose goals">
          <button onClick={() => setScopeSaved("everyone")} style={segBtn(scope !== "mine")}>Everyone</button>
          <button onClick={() => setScopeSaved("mine")} style={segBtn(scope === "mine")}>Mine</button>
        </div>
        {!isMobile && <button onClick={() => setAdding(true)} style={goldBtn}>＋ Add a goal</button>}
      </div>
      {isMobile && list.length > 0 && (
        <div style={{ padding: "9px 14px 4px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: T.textSub, marginBottom: 6 }}><span><b style={{ color: T.text }}>{nDone} of {list.length}</b> done</span><span>{list.length - nDone ? `${list.length - nDone} to go` : "All done 🎉"}</span></div>
          <div style={{ height: 6, borderRadius: 3, background: "#EEE8D7", overflow: "hidden" }}><div style={{ height: "100%", width: `${(100 * nDone) / list.length}%`, background: T.gold }} /></div>
        </div>
      )}
      {list.length === 0 && <div style={{ padding: "18px 16px", fontSize: 13.5, color: T.textTert, textAlign: "center" }}>{scope === "mine" ? "No goals for you this week yet." : "No goals set for this week yet — add the few things that matter most."}</div>}
      <div style={{ display: "grid", gridTemplateColumns: two ? "1fr 1fr" : "1fr" }}>
        {ordered.map((v, i) => {
          const pn = propName(v.g.taskRef ? v.g.taskRef.propId : v.g.propId);
          const carried = v.g.week < wk;
          return (
            <div key={v.g.id} style={{ display: "flex", alignItems: "center", gap: 11, padding: isMobile ? "11px 14px" : "12px 18px", borderTop: `1px solid ${T.border}`, borderRight: two && i % 2 === 0 ? `1px solid ${T.border}` : "none", minWidth: 0 }}>
              <button onClick={() => toggle(v)} aria-label={v.done ? "Mark not done" : "Mark done"} style={circle(v.done)}>{v.done ? "✓" : ""}</button>
              <div onClick={() => setMenu(v)} style={{ flex: 1, minWidth: 0, cursor: "pointer" }}>
                <div style={{ fontSize: 14.5, fontWeight: 550, color: v.done ? T.textTert : T.text, textDecoration: v.done ? "line-through" : "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.g.text || (v.t && v.t.text) || "(goal)"}</div>
                <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 3, fontSize: 12, color: T.textSub, minWidth: 0, flexWrap: "wrap" }}>
                  <span style={chip(!pn)}>{pn ? `🏠 ${pn}` : "🏢 Company"}</span>
                  {v.g.taskRef && <span>🔗 from a task</span>}
                  {carried && !v.done && <span style={{ color: "#E06A00" }}>↻ from last week</span>}
                </div>
              </div>
              {v.who && Avatar && <Avatar name={v.who} size={26} />}
            </div>
          );
        })}
        {!isMobile && list.length > 0 && two && list.length % 2 === 1 && (
          <button onClick={() => setAdding(true)} style={{ border: "none", borderTop: `1px solid ${T.border}`, background: "none", color: T.gold, fontWeight: 600, fontSize: 14, cursor: "pointer", fontFamily: "inherit", minHeight: 56 }}>＋ Add a goal</button>
        )}
      </div>
      {isMobile && <div style={{ padding: "10px 14px 13px" }}><button onClick={() => setAdding(true)} style={{ ...goldBtn, width: "100%", minHeight: 42, borderRadius: 21 }}>＋ Add a goal</button></div>}
      {adding && <AddGoalSheet isMobile={isMobile} tasks={tasks} props={props} team={team} me={me} taken={new Set(shown.filter((g) => g.taskRef).map((g) => `${g.taskRef.propId}|${g.taskRef.taskId}`))} onAdd={(n) => { addGoals(n); setAdding(false); }} onClose={() => setAdding(false)} />}
      {menu && createPortal(
        <div onClick={() => setMenu(null)} style={{ position: "fixed", inset: 0, zIndex: 330, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: isMobile ? "flex-end" : "center", justifyContent: "center" }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#F2F2F7", borderRadius: isMobile ? "20px 20px 0 0" : 18, width: isMobile ? "100%" : 400, padding: "14px 14px calc(14px + env(safe-area-inset-bottom))", boxSizing: "border-box" }}>
            <div style={{ fontSize: 15, fontWeight: 700, padding: "2px 6px 10px", color: T.text }}>{menu.g.text || (menu.t && menu.t.text)}</div>
            <div style={{ background: "#fff", borderRadius: 14, overflow: "hidden" }}>
              {menu.g.taskRef && menu.t && <button onClick={() => { const t = menu.t; setMenu(null); onOpenTask(t); }} style={mItem}>🔗 Open the task</button>}
              <button onClick={() => { toggle(menu); setMenu(null); }} style={mItem}>{menu.done ? "↺ Not done yet" : "✓ Mark done"}</button>
              <button onClick={() => { remove(menu.g.id); setMenu(null); }} style={{ ...mItem, color: T.red }}>🗑 Remove from goals{menu.g.taskRef ? " (the task stays)" : ""}</button>
            </div>
            <button onClick={() => setMenu(null)} style={{ ...mItem, marginTop: 10, background: "#fff", borderRadius: 14, justifyContent: "center", fontWeight: 600 }}>Cancel</button>
          </div>
        </div>, document.body)}
    </div>
  );
}
const mItem = { display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 48, padding: "0 16px", border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", background: "none", fontSize: 15, color: T.text, cursor: "pointer", fontFamily: "inherit", textAlign: "left", boxSizing: "border-box" };

function AddGoalSheet({ isMobile, tasks, props, team, me, taken, onAdd, onClose }) {
  const [mode, setMode] = useState("task");
  const [q, setQ] = useState("");
  const [pick, setPick] = useState(() => new Set());
  const [text, setText] = useState("");
  const [forId, setForId] = useState("company");
  const [who, setWho] = useState(me || "");
  const open = (tasks || []).filter((t) => !isTaskDone(t) && !taken.has(`${t.propId}|${t.id}`) && (t.text || "").trim());
  const ql = q.trim().toLowerCase();
  const hits = open.filter((t) => !ql || `${t.text} ${t.propAddr || ""} ${t.assignee || ""} ${t.delegate || ""}`.toLowerCase().includes(ql));
  const groups = {};
  hits.forEach((t) => { const k = t.propId === OFFICE ? "Company" : (t.propAddr || "Property").split(",")[0]; (groups[k] = groups[k] || []).push(t); });
  const keys = Object.keys(groups).sort((a, b) => (a === "Company" ? -1 : b === "Company" ? 1 : a.localeCompare(b, undefined, { numeric: true })));
  const flip = (t) => setPick((p) => { const k = `${t.propId}|${t.id}`; const n = new Set(p); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const activeProps = (props || []).filter((p) => p && !p.archived).sort((a, b) => String(a.address || "").localeCompare(String(b.address || ""), undefined, { numeric: true }));
  const submit = () => {
    if (mode === "task") {
      const chosen = open.filter((t) => pick.has(`${t.propId}|${t.id}`));
      if (!chosen.length) return;
      onAdd(chosen.map((t) => ({ text: t.text, propId: t.propId === OFFICE ? null : t.propId, who: t.delegate || t.assignee || "", taskRef: { propId: t.propId, taskId: t.id } })));
    } else {
      if (!text.trim()) return;
      onAdd([{ text: text.trim(), propId: forId === "company" ? null : forId, who }]);
    }
  };
  const field = { width: "100%", boxSizing: "border-box", padding: "11px 12px", borderRadius: 12, border: "none", background: "#fff", fontSize: 16, fontFamily: "inherit", color: T.text, outline: "none" };
  return createPortal(
    <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 320, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: isMobile ? "flex-end" : "center", justifyContent: "center" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#F2F2F7", borderRadius: isMobile ? "20px 20px 0 0" : 20, width: isMobile ? "100%" : 520, maxHeight: isMobile ? "88vh" : "84vh", display: "flex", flexDirection: "column", boxSizing: "border-box", boxShadow: "0 12px 40px rgba(0,0,0,0.25)" }}>
        <div style={{ padding: "14px 16px 0", flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "center" }}><b style={{ fontSize: 18, flex: 1, color: T.text }}>Add a goal for this week</b><button onClick={onClose} style={{ background: "none", border: "none", color: T.gold, fontWeight: 600, fontSize: 15, cursor: "pointer", fontFamily: "inherit", minHeight: 40 }}>Cancel</button></div>
          <div style={{ ...segWrap, display: "flex", margin: "10px 0 12px" }}>
            <button onClick={() => setMode("task")} style={{ ...segBtn(mode === "task"), flex: 1, minHeight: 34 }}>From a task</button>
            <button onClick={() => setMode("write")} style={{ ...segBtn(mode === "write"), flex: 1, minHeight: 34 }}>Write one</button>
          </div>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "0 16px" }}>
          {mode === "task" ? (<>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Search tasks" style={{ ...field, background: "rgba(118,118,128,0.12)", marginBottom: 6 }} />
            {!keys.length && <div style={{ padding: 20, textAlign: "center", color: T.textTert, fontSize: 13.5 }}>No open tasks match.</div>}
            {keys.map((k) => (
              <div key={k}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#8E8E93", letterSpacing: "0.05em", textTransform: "uppercase", margin: "12px 4px 5px" }}>{k}</div>
                <div style={{ background: "#fff", borderRadius: 14, overflow: "hidden" }}>
                  {groups[k].map((t, i) => { const on = pick.has(`${t.propId}|${t.id}`); return (
                    <button key={t.id} onClick={() => flip(t)} style={{ display: "flex", alignItems: "center", gap: 11, width: "100%", minHeight: 50, padding: "9px 13px", border: "none", borderTop: i ? "1px solid rgba(0,0,0,0.06)" : "none", background: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
                      <span style={{ width: 22, height: 22, minWidth: 22, borderRadius: 11, boxSizing: "border-box", border: on ? `7px solid ${T.gold}` : "2px solid #C7C7CC" }} />
                      <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontSize: 14.5, color: T.text }}>{t.urgent ? "🚨 " : ""}{t.text}</span>{(t.assignee || t.delegate) && <span style={{ display: "block", fontSize: 12, color: "#8E8E93" }}>{first(t.assignee)}{t.delegate ? ` → ${first(t.delegate)}` : ""}</span>}</span>
                    </button>); })}
                </div>
              </div>
            ))}
            <div style={{ fontSize: 12.5, color: "#8E8E93", margin: "12px 4px 6px", lineHeight: 1.4 }}>Ticking the goal ticks the task too — and the other way around.</div>
          </>) : (<>
            <div style={{ fontSize: 12, color: T.textSub, fontWeight: 600, margin: "4px 4px 5px" }}>The goal</div>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="e.g. Get 13 Winding Way listed" style={{ ...field, resize: "none" }} />
            <div style={{ fontSize: 12, color: T.textSub, fontWeight: 600, margin: "12px 4px 5px" }}>For</div>
            <select value={forId} onChange={(e) => setForId(e.target.value)} style={{ ...field, appearance: "auto" }}>
              <option value="company">🏢 Company</option>
              {activeProps.map((p) => <option key={p.id} value={p.id}>🏠 {p.address}</option>)}
            </select>
            <div style={{ fontSize: 12, color: T.textSub, fontWeight: 600, margin: "12px 4px 5px" }}>Who</div>
            <select value={who} onChange={(e) => setWho(e.target.value)} style={{ ...field, appearance: "auto" }}>
              {(team || []).map((n) => <option key={n} value={n}>{n}</option>)}
              <option value="">Everyone</option>
            </select>
          </>)}
        </div>
        <div style={{ padding: "12px 16px calc(14px + env(safe-area-inset-bottom))", flexShrink: 0 }}>
          <button onClick={submit} disabled={mode === "task" ? !pick.size : !text.trim()} style={{ ...goldBtn, width: "100%", minHeight: 46, borderRadius: 23, opacity: (mode === "task" ? pick.size : text.trim()) ? 1 : 0.45 }}>
            {mode === "task" ? `Add ${pick.size || ""} goal${pick.size === 1 ? "" : "s"}`.replace("  ", " ") : "Add goal"}
          </button>
        </div>
      </div>
    </div>, document.body);
}
