// 📝 Property Notes (Elie approved the preview 12/8/26): meeting / call notes
// per property plus a pinned "plan going forward" checklist.
//   p.meetingNotes = [{id, date "YYYY-MM-DD", title, who[], discussed, by, at}]
//   p.planItems    = [{id, text, done, doneAt, doneBy, taskId?, noteId, at, by}]
// "→ Task" turns a plan step into a real task on the property; after that the
// step is ticked when the task is done (and ticking the step completes it).
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { T } from "./theme";
import { useData } from "./data/DataProvider";
import { notify } from "./net";
import { notePushText } from "./notesFeed";

const pad = (n) => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const nice = (ymd) => { const d = new Date(`${ymd}T12:00:00`); return isNaN(d) ? "" : `${MON[d.getMonth()]} ${d.getDate()}`; };
const newId = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isTaskDone = (t) => !!t && (t.status === "Completed" || t.status === "N/A");
const first = (n) => String(n || "").split(" ")[0];
const circle = (on) => ({ width: 22, height: 22, minWidth: 22, borderRadius: 11, border: on ? "none" : "2px solid #C7C7CC", background: on ? "#34C759" : "transparent", color: "#fff", fontSize: 12, display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0, boxSizing: "border-box", marginTop: 1 });
const goldBtn = { minHeight: 44, padding: "0 18px", borderRadius: 22, border: "none", background: T.gold, color: "#fff", fontWeight: 600, fontSize: 15, cursor: "pointer", fontFamily: "inherit", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 };

export function PropertyNotes({ property, onUpdate, isMobile }) {
  const { teamMembers, currentUser } = useData() || {};
  const me = currentUser || "";
  const notes = [...(property.meetingNotes || [])].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.at || "").localeCompare(String(a.at || "")));
  const plan = (property.planItems || []).filter((s) => s && !s.removed);
  const tasks = property.tasks || [];
  const taskOf = (s) => (s.taskId ? tasks.find((t) => String(t.id) === String(s.taskId) && !t.deleted) : null);
  const stepDone = (s) => { const t = taskOf(s); return t ? isTaskDone(t) : !!s.done; };
  const [edit, setEdit] = useState(null); // note being written/edited, or "new"
  const [newStep, setNewStep] = useState("");

  const setPlan = (next) => onUpdate(property.id, "planItems", next);
  const toggleStep = (s) => {
    const t = taskOf(s);
    const done = stepDone(s);
    if (t) {
      onUpdate(property.id, "tasks", tasks.map((x) => (x.id !== t.id ? x : done ? { ...x, status: "Not Started", completedAt: null, completedBy: null } : { ...x, status: "Completed", completedAt: new Date().toISOString(), completedBy: me })));
      return;
    }
    setPlan((property.planItems || []).map((x) => (x.id !== s.id ? x : done ? { ...x, done: false, doneAt: null, doneBy: null } : { ...x, done: true, doneAt: new Date().toISOString(), doneBy: me })));
  };
  const makeTask = (s) => {
    const id = Date.now();
    onUpdate(property.id, "tasks", [...tasks, { id, text: s.text, status: s.done ? "Completed" : "Not Started", assignee: me, assignedAt: id, assignedBy: me, fromPlan: s.id }]);
    setPlan((property.planItems || []).map((x) => (x.id === s.id ? { ...x, taskId: id } : x)));
  };
  const removeStep = (s) => setPlan((property.planItems || []).filter((x) => x.id !== s.id));
  const addStep = () => { const v = newStep.trim(); if (!v) return; setPlan([...(property.planItems || []), { id: newId("s"), text: v, done: false, at: new Date().toISOString(), by: me }]); setNewStep(""); };

  const latestWithPlan = notes.find((n) => plan.some((s) => s.noteId === n.id));
  const saveNote = (n, steps) => {
    const list = property.meetingNotes || [];
    const exists = list.some((x) => x.id === n.id);
    onUpdate(property.id, "meetingNotes", exists ? list.map((x) => (x.id === n.id ? n : x)) : [...list, n]);
    // 📝 New notes (Elie 12/9/26): everyone else gets a push for a NEW note.
    if (!exists) notify(null, { toTeam: true, ...notePushText(property, n) });
    if (steps.length) setPlan([...(property.planItems || []), ...steps.map((t) => ({ id: newId("s"), text: t, done: false, noteId: n.id, at: new Date().toISOString(), by: me }))]);
    setEdit(null);
  };
  const delNote = (n) => { if (window.confirm("Delete this note?")) onUpdate(property.id, "meetingNotes", (property.meetingNotes || []).filter((x) => x.id !== n.id)); };

  return (
    <div style={{ padding: isMobile ? "12px 12px 90px" : "18px 24px", maxWidth: 860 }}>
      <div style={{ background: "#FFFBF0", border: "1px solid #EADFC0", borderRadius: 16, padding: "13px 15px", marginBottom: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "#8a6d1f" }}>📌 The plan going forward</div>
        {latestWithPlan && <div style={{ fontSize: 12, color: "#8E8E93", margin: "2px 0 4px" }}>From the {nice(latestWithPlan.date)} {latestWithPlan.title ? latestWithPlan.title.toLowerCase() : "notes"}{(latestWithPlan.who || []).length ? ` · ${latestWithPlan.who.map(first).join(", ")}` : ""}</div>}
        {!plan.length && <div style={{ fontSize: 13.5, color: T.textSub, margin: "6px 0" }}>No plan yet — add the next steps here, or write them in a note.</div>}
        {plan.map((s) => { const done = stepDone(s); const t = taskOf(s); return (
          <div key={s.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "9px 0" }}>
            <button onClick={() => toggleStep(s)} aria-label={done ? "Not done" : "Done"} style={circle(done)}>{done ? "✓" : ""}</button>
            <div style={{ flex: 1, minWidth: 0, fontSize: 14.5, color: done ? T.textTert : T.text, textDecoration: done ? "line-through" : "none", lineHeight: 1.35 }}>{s.text}</div>
            {t ? <span style={{ fontSize: 11.5, fontWeight: 700, color: done ? "#34C759" : T.gold, whiteSpace: "nowrap", paddingTop: 2 }}>{done ? "Task ✓" : "In Tasks"}</span>
              : <button onClick={() => makeTask(s)} title="Make it a task on this property" style={{ background: "none", border: "none", color: T.gold, fontWeight: 700, fontSize: 12, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap", padding: "2px 0", minHeight: 28 }}>→ Task</button>}
            <button onClick={() => removeStep(s)} aria-label="Remove step" title="Remove" style={{ background: "none", border: "none", color: "#C7C7CC", fontSize: 15, cursor: "pointer", padding: "0 2px", minHeight: 28 }}>✕</button>
          </div>); })}
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <input value={newStep} onChange={(e) => setNewStep(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addStep(); }} placeholder="＋ Add a step" style={{ flex: 1, minWidth: 0, minHeight: 38, borderRadius: 10, border: "1px solid #EADFC0", background: "#fff", padding: "0 11px", fontSize: isMobile ? 16 : 14, fontFamily: "inherit", outline: "none", color: T.text }} />
          {newStep.trim() && <button onClick={addStep} style={{ ...goldBtn, minHeight: 38, fontSize: 13.5, padding: "0 14px" }}>Add</button>}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", margin: "4px 2px 10px" }}>
        <b style={{ fontSize: 17, color: T.text, flex: 1 }}>Notes</b>
        {!isMobile && <button onClick={() => setEdit("new")} style={{ ...goldBtn, minHeight: 36, fontSize: 14 }}>＋ New note</button>}
      </div>
      {!notes.length && <div style={{ background: T.card, borderRadius: 16, padding: "22px 16px", textAlign: "center", color: T.textTert, fontSize: 13.5, boxShadow: T.shadow }}>No notes yet. After a meeting or a call about this house, write down what you discussed and the plan.</div>}
      {notes.map((n) => (
        <div key={n.id} style={{ background: T.card, borderRadius: 16, padding: "13px 15px", marginBottom: 10, boxShadow: T.shadow }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
            <b style={{ fontSize: 15, color: T.text }}>{nice(n.date)}{n.title ? ` · ${n.title}` : ""}</b>
            <span style={{ flex: 1 }} />
            <span style={{ fontSize: 12, color: "#8E8E93" }}>{(n.who || []).map(first).join(", ")}</span>
          </div>
          {n.discussed && <><div style={{ fontSize: 11, fontWeight: 700, color: "#8E8E93", letterSpacing: "0.05em", textTransform: "uppercase", margin: "6px 0 3px" }}>What we discussed</div>
            <div style={{ fontSize: 14, lineHeight: 1.5, color: "#3A3A3C", whiteSpace: "pre-wrap" }}>{n.discussed}</div></>}
          <div style={{ display: "flex", gap: 14, marginTop: 8 }}>
            <button onClick={() => setEdit(n)} style={{ background: "none", border: "none", color: T.gold, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "inherit", padding: 0, minHeight: 30 }}>Edit</button>
            <button onClick={() => delNote(n)} style={{ background: "none", border: "none", color: T.textTert, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "inherit", padding: 0, minHeight: 30 }}>Delete</button>
            {n.by && <span style={{ marginLeft: "auto", fontSize: 11.5, color: T.textTert, alignSelf: "center" }}>by {first(n.by)}</span>}
          </div>
        </div>
      ))}
      {isMobile && <button onClick={() => setEdit("new")} style={{ ...goldBtn, width: "100%", marginTop: 6 }}>＋ New note</button>}
      {edit && <NoteSheet isMobile={isMobile} note={edit === "new" ? null : edit} team={teamMembers || []} me={me} onSave={saveNote} onClose={() => setEdit(null)} />}
    </div>
  );
}

function NoteSheet({ isMobile, note, team, me, onSave, onClose }) {
  const [date, setDate] = useState(note ? note.date : today());
  const [title, setTitle] = useState(note ? note.title || "" : "");
  const [who, setWho] = useState(() => new Set(note ? note.who || [] : [me].filter(Boolean)));
  const [discussed, setDiscussed] = useState(note ? note.discussed || "" : "");
  const [steps, setSteps] = useState("");
  const [listening, setListening] = useState(false);
  const recRef = useRef(null);
  const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
  useEffect(() => () => { try { recRef.current && recRef.current.stop(); } catch { /* ignore */ } }, []);
  const dictate = () => {
    if (!SR) return;
    if (listening) { try { recRef.current && recRef.current.stop(); } catch { /* ignore */ } return; }
    const r = new SR(); r.lang = "en-US"; r.continuous = true; r.interimResults = false;
    r.onresult = (e) => { let txt = ""; for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) txt += e.results[i][0].transcript; if (txt) setDiscussed((d) => (d ? `${d.replace(/\s+$/, "")} ` : "") + txt.trim()); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    recRef.current = r; setListening(true); try { r.start(); } catch { setListening(false); }
  };
  const flip = (n) => setWho((s) => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x; });
  const field = { width: "100%", boxSizing: "border-box", padding: "11px 12px", borderRadius: 12, border: "none", background: "#fff", fontSize: 16, fontFamily: "inherit", color: T.text, outline: "none" };
  const lbl = { fontSize: 12, color: T.textSub, fontWeight: 600, margin: "12px 4px 5px" };
  const can = discussed.trim() || steps.trim();
  const save = () => {
    if (!can) return;
    onSave({ id: note ? note.id : `n${Date.now().toString(36)}`, date: date || today(), title: title.trim(), who: [...who], discussed: discussed.trim(), by: note ? note.by : me, at: note ? note.at : new Date().toISOString(), editedAt: note ? new Date().toISOString() : undefined },
      steps.split("\n").map((s) => s.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim()).filter(Boolean));
  };
  return createPortal(
    <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 320, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: isMobile ? "flex-end" : "center", justifyContent: "center" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#F2F2F7", borderRadius: isMobile ? "20px 20px 0 0" : 20, width: isMobile ? "100%" : 560, maxHeight: isMobile ? "92vh" : "88vh", display: "flex", flexDirection: "column", boxSizing: "border-box", boxShadow: "0 12px 40px rgba(0,0,0,0.25)" }}>
        <div style={{ display: "flex", alignItems: "center", padding: "14px 16px 4px", flexShrink: 0 }}>
          <button onClick={onClose} style={{ background: "none", border: "none", color: T.gold, fontSize: 15, cursor: "pointer", fontFamily: "inherit", minHeight: 40, padding: 0 }}>Cancel</button>
          <b style={{ flex: 1, textAlign: "center", fontSize: 16.5, color: T.text }}>{note ? "Edit note" : "New note"}</b>
          <button onClick={save} disabled={!can} style={{ background: "none", border: "none", color: can ? T.gold : T.textTert, fontWeight: 700, fontSize: 15, cursor: can ? "pointer" : "default", fontFamily: "inherit", minHeight: 40, padding: 0 }}>Save</button>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "0 16px calc(18px + env(safe-area-inset-bottom))" }}>
          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ flex: "0 0 150px" }}><div style={lbl}>Date</div><input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={field} /></div>
            <div style={{ flex: 1, minWidth: 0 }}><div style={lbl}>What was it?</div><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Weekly meeting, call with Shia…" style={field} /></div>
          </div>
          <div style={lbl}>Who was there</div>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            {team.map((n) => { const on = who.has(n); return <button key={n} onClick={() => flip(n)} style={{ minHeight: 34, padding: "0 13px", borderRadius: 17, border: "none", background: on ? T.text : "rgba(118,118,128,0.12)", color: on ? "#fff" : T.text, fontSize: 13.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>{on ? "✓ " : ""}{first(n)}</button>; })}
          </div>
          <div style={{ ...lbl, display: "flex", alignItems: "center" }}><span style={{ flex: 1 }}>What we discussed</span>
            {SR && <button onClick={dictate} style={{ background: listening ? "#FFE9E7" : "rgba(118,118,128,0.12)", color: listening ? T.red : T.text, border: "none", borderRadius: 14, minHeight: 30, padding: "0 11px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{listening ? "■ Stop" : "🎤 Dictate"}</button>}
          </div>
          <textarea value={discussed} onChange={(e) => setDiscussed(e.target.value)} rows={6} placeholder="What did we talk about and decide?" style={{ ...field, resize: "vertical", lineHeight: 1.45 }} />
          {!note && <><div style={lbl}>Plan going forward <span style={{ fontWeight: 400, color: T.textTert }}>— one step per line, added to the 📌 plan</span></div>
            <textarea value={steps} onChange={(e) => setSteps(e.target.value)} rows={4} placeholder={"Engineer out Tuesday\nDrywall the garage after the report"} style={{ ...field, resize: "vertical", lineHeight: 1.45 }} /></>}
        </div>
      </div>
    </div>, document.body);
}
