// 🤖 Claude connector — round 5 (Elie 12/8/26): the weekly goals and the
// property Notes tab, so Claude can "write up the call I just had about
// 13 Winding Way" or "make these three tasks this week's goals".
// Same data the app uses:
//   app_settings "weekly_goals" {items:[{id,text,propId|null,who,week,taskRef?,done…}]}
//     (src/weeklyGoals.jsx — week = the Monday, NY date; task-linked goals follow the task)
//   property p.meetingNotes [{id,date,title,who[],discussed,by,at}] +
//            p.planItems [{id,text,done,taskId?,noteId,at,by}] (src/propertyNotes.jsx)
import { fail, norm, addrOf, first, nowIso, newId, nyDate, loadProps, findProp, saveProp, locate, findTask, loadTeam, resolvePerson, isDone } from "./mcpTools.js";
import { notifyFanout } from "./notify.js";

const OFFICE = "__office_task__";
const ROW = "weekly_goals";
const S = (props, required = []) => ({ type: "object", properties: props, required, additionalProperties: false });
const str = (d) => ({ type: "string", description: d });
const P = str('Property address (part is fine), or "company".');
const teamOnly = (me) => { if (me.role === "contractor") fail("Only the Goldstone team can do that."); };

// Monday of this week (New York) as YYYY-MM-DD — same rule as weekStartOf in the app.
export function mondayOf(ymd) {
  const d = new Date(`${ymd}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
const weekLabel = (wk) => { const a = new Date(`${wk}T12:00:00Z`); const b = new Date(a); b.setUTCDate(a.getUTCDate() + 6); const f = (x) => x.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); return `${f(a)} – ${f(b)}`; };
const gid = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const sid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function loadGoals(db) {
  const { data } = await db.from("app_settings").select("data").eq("id", ROW).maybeSingle();
  return ((data && data.data && data.data.items) || []).filter(Boolean);
}
async function saveGoals(db, fn) {
  const cur = await loadGoals(db);
  const items = fn(cur);
  const { error } = await db.from("app_settings").upsert({ id: ROW, data: { id: ROW, items }, updated_at: nowIso() }, { onConflict: "id" });
  if (error) fail(`Couldn't save the goals: ${error.message}`);
  return items;
}
// All open + done tasks across properties and Company, keyed "propId|taskId".
async function allTasks(db) {
  const props = await loadProps(db);
  const map = new Map();
  props.forEach(({ p }) => (p.tasks || []).filter((t) => t && !t.deleted).forEach((t) => map.set(`${p.id}|${t.id}`, { t, label: addrOf(p) })));
  const { data } = await db.from("office_tasks").select("data");
  (data || []).map((r) => r.data).filter((t) => t && !t.deleted).forEach((t) => map.set(`${OFFICE}|${t.id}`, { t, label: "Company" }));
  return { props, map };
}
const goalDone = (g, map) => { const hit = g.taskRef ? map.get(`${g.taskRef.propId}|${g.taskRef.taskId}`) : null; return hit ? isDone(hit.t) : !!g.done; };
export function goalsThisWeek(items, wk, doneOf) {
  return (items || []).filter((g) => g && !g.removed && (g.week === wk || (g.week < wk && !doneOf(g))));
}
function findGoal(list, q) {
  const s = String(q || "").trim(); if (!s) fail("Which goal?");
  const byId = list.find((g) => g.id === s || g.id === s.replace(/^#/, ""));
  if (byId) return byId;
  const nq = norm(s);
  const hits = list.filter((g) => norm(g.text).includes(nq));
  if (!hits.length) fail(`No goal this week matching "${s}".`);
  if (hits.length > 1) fail(`"${s}" matches ${hits.length} goals: ${hits.map((g) => `${g.id} ${g.text}`).join(" | ")}. Use the id.`);
  return hits[0];
}
async function setTaskDone(db, propId, taskId, done, me) {
  const loc = await locate(db, propId === OFFICE ? "company" : String(propId));
  return loc.update(taskId, (t) => (done ? { ...t, status: "Completed", completedAt: nowIso(), completedBy: me.name } : { ...t, status: "Not Started", completedAt: null, completedBy: null }));
}

export const MORE3_TOOLS = [
  { name: "weekly_goals", title: "This week's goals", description: "The team's goals for this week (the 🎯 box on the app's Dashboard): each goal's id, text, Company or property, who, done or not, whether it's linked to a task, and whether it carried over unfinished from an earlier week. who = \"everyone\" (default), \"me\" or a teammate.",
    inputSchema: S({ who: str('"everyone" (default), "me" or a teammate\'s name.') }) },
  { name: "add_goals", title: "Add goals for this week", description: "Add one or more goals to THIS week's goals. A goal can come from an existing task (give property + task — the goal then stays in step with the task: ticking one ticks the other) or be written fresh (give text, and property or \"company\", optional who). To help the user pick, first list the tasks with list_tasks (property=…, who=everyone) and let them choose.",
    inputSchema: S({ goals: { type: "array", minItems: 1, maxItems: 25, items: S({ property: P, task: str("Task #id or words — makes the goal from that task (optional)."), text: str("The goal, when not from a task."), who: str("Teammate it's for (optional; default: the task's person, or me).") }) } }, ["goals"]) },
  { name: "update_goal", title: "Tick or remove a goal", description: 'Mark a goal of this week done / not done, or remove it from the goals (a linked task stays). goal = its id or words from it.',
    inputSchema: S({ goal: str("The goal's id (from weekly_goals) or words from it."), action: { type: "string", enum: ["done", "not_done", "remove"] } }, ["goal", "action"]) },
  { name: "property_notes", title: "A property's notes + plan", description: "Read a property's 📝 Notes tab: the pinned 'plan going forward' steps (done or not, linked task) and the meeting / call notes, newest first.",
    inputSchema: S({ property: P, limit: { type: "integer", minimum: 1, maximum: 30, description: "How many notes (default 10)." } }, ["property"]) },
  { name: "add_property_note", title: "Write a note on a property", description: "Add a note to a property's 📝 Notes tab — e.g. after a call or meeting ('I just got off the phone with Shia about 13 Winding Way…'). Write `discussed` as a clear, plain summary in the user's words (who said what, what was decided). Put concrete next steps in plan_steps (they go on the pinned 'plan going forward'); make_tasks=true also turns each step into a task on the property assigned to the user. Show the user the note before saving if they asked to review it.",
    inputSchema: S({ property: P, discussed: str("What was discussed / decided."), title: str('What it was, e.g. "Call with Shia", "Weekly meeting" (optional).'), date: str("YYYY-MM-DD (default today)."), who: { type: "array", items: { type: "string" }, description: "Teammates who were there (default: me)." }, plan_steps: { type: "array", items: { type: "string" }, description: "Next steps for the plan (optional)." }, make_tasks: { type: "boolean", description: "Also make each plan step a task (default false)." } }, ["property", "discussed"]) },
  { name: "update_plan_step", title: "Update a plan step", description: "On a property's 'plan going forward': mark a step done / not done, turn it into a task, add a new step, or remove one.",
    inputSchema: S({ property: P, step: str("Words from the step, or its id (for action add: the new step's text)."), action: { type: "string", enum: ["done", "not_done", "make_task", "add", "remove"] } }, ["property", "step", "action"]) },
];

export async function runMore3(db, name, a, me) {
  teamOnly(me);
  switch (name) {
    case "weekly_goals": {
      const wk = mondayOf(nyDate());
      const [items, { props, map }] = await Promise.all([loadGoals(db), allTasks(db)]);
      const doneOf = (g) => goalDone(g, map);
      let list = goalsThisWeek(items, wk, doneOf);
      const w = String(a.who || "everyone").trim();
      if (!/^everyone$/i.test(w)) {
        const team = await loadTeam(db); const person = resolvePerson(team, me, w);
        list = list.filter((g) => { const hit = g.taskRef ? map.get(`${g.taskRef.propId}|${g.taskRef.taskId}`) : null; const who = g.who || (hit && (hit.t.delegate || hit.t.assignee)) || ""; return first(who).toLowerCase() === first(person).toLowerCase() || (hit && [hit.t.assignee, hit.t.delegate].some((n) => first(n).toLowerCase() === first(person).toLowerCase())); });
      }
      if (!list.length) return `No goals for ${weekLabel(wk)}${/^everyone$/i.test(w) ? "" : ` for ${w}`} yet.`;
      const pname = (pid) => { if (pid == null || pid === OFFICE) return "Company"; const r = props.find((x) => String(x.p.id) === String(pid)); return r ? addrOf(r.p) : "Property"; };
      const lines = list.map((g) => {
        const hit = g.taskRef ? map.get(`${g.taskRef.propId}|${g.taskRef.taskId}`) : null;
        const who = g.who || (hit && (hit.t.delegate || hit.t.assignee)) || "";
        return `${doneOf(g) ? "✓" : "○"} [${g.id}] ${g.text || (hit && hit.t.text)} — ${pname(g.taskRef ? g.taskRef.propId : g.propId)}${who ? ` · ${first(who)}` : ""}${g.taskRef ? ` · linked to task #${g.taskRef.taskId}` : ""}${g.week < wk ? " · ↻ carried over" : ""}`;
      });
      const nDone = list.filter(doneOf).length;
      return `This week's goals (${weekLabel(wk)}) — ${nDone} of ${list.length} done:\n${lines.join("\n")}`;
    }
    case "add_goals": {
      const wk = mondayOf(nyDate());
      const team = await loadTeam(db);
      const props = await loadProps(db);
      const cur = await loadGoals(db);
      const taken = new Set(cur.filter((g) => g.taskRef && (g.week === wk || !g.done)).map((g) => `${g.taskRef.propId}|${g.taskRef.taskId}`));
      const add = []; const notes = [];
      for (const x of a.goals || []) {
        if (x.task) {
          const loc = await locate(db, x.property || "company");
          const t = findTask(loc.tasks, x.task, loc.label);
          const key = `${loc.pid}|${t.id}`;
          if (taken.has(key)) { notes.push(`"${t.text}" is already a goal`); continue; }
          taken.add(key);
          add.push({ id: gid(), text: t.text, propId: loc.pid === OFFICE ? null : loc.pid, who: x.who ? resolvePerson(team, me, x.who) : (t.delegate || t.assignee || ""), taskRef: { propId: loc.pid, taskId: t.id }, week: wk, createdBy: me.name, createdAt: nowIso() });
          if (isDone(t)) notes.push(`"${t.text}" — that task is already done`);
        } else {
          const text = String(x.text || "").trim();
          if (!text) fail("Each goal needs a task or a text.");
          let propId = null;
          if (x.property && !/^(company|office|general)$/i.test(String(x.property).trim())) propId = findProp(props, x.property).p.id;
          add.push({ id: gid(), text, propId, who: x.who ? resolvePerson(team, me, x.who) : me.name, week: wk, createdBy: me.name, createdAt: nowIso() });
        }
      }
      if (add.length) await saveGoals(db, (items) => [...items, ...add]);
      const pname = (pid) => { if (pid == null || pid === OFFICE) return "Company"; const r = props.find((y) => String(y.p.id) === String(pid)); return r ? addrOf(r.p) : "Property"; };
      return `${add.length ? `Added ${add.length} goal${add.length === 1 ? "" : "s"} for ${weekLabel(wk)}:\n${add.map((g) => `• [${g.id}] ${g.text} — ${pname(g.propId)}${g.who ? ` · ${first(g.who)}` : ""}${g.taskRef ? " · linked to its task" : ""}`).join("\n")}` : "No goals added."}${notes.length ? `\nNote: ${notes.join("; ")}.` : ""}`;
    }
    case "update_goal": {
      const wk = mondayOf(nyDate());
      const [items, { map }] = await Promise.all([loadGoals(db), allTasks(db)]);
      const g = findGoal(goalsThisWeek(items, wk, (x) => goalDone(x, map)).concat(items.filter((x) => x.week === wk)), a.goal);
      if (a.action === "remove") { await saveGoals(db, (all) => all.filter((x) => x.id !== g.id)); return `Removed "${g.text}" from this week's goals${g.taskRef ? " (the task itself is still there)" : ""}.`; }
      const done = a.action === "done";
      const hit = g.taskRef ? map.get(`${g.taskRef.propId}|${g.taskRef.taskId}`) : null;
      if (hit) { await setTaskDone(db, g.taskRef.propId, g.taskRef.taskId, done, me); return `${done ? "Done" : "Reopened"}: "${g.text}" — its task on ${hit.label} too.`; }
      await saveGoals(db, (all) => all.map((x) => (x.id !== g.id ? x : done ? { ...x, done: true, doneAt: nowIso(), doneBy: me.name } : { ...x, done: false, doneAt: null, doneBy: null })));
      return `${done ? "Done" : "Not done"}: "${g.text}".`;
    }
    case "property_notes": {
      const { p } = findProp(await loadProps(db), a.property);
      const tasks = (p.tasks || []).filter((t) => t && !t.deleted);
      const plan = (p.planItems || []).filter((s) => s && !s.removed);
      const stepLine = (s) => { const t = s.taskId ? tasks.find((x) => String(x.id) === String(s.taskId)) : null; const done = t ? isDone(t) : !!s.done; return `${done ? "✓" : "○"} [${s.id}] ${s.text}${t ? ` · task #${t.id}` : ""}`; };
      const notes = [...(p.meetingNotes || [])].sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")) || String(y.at || "").localeCompare(String(x.at || ""))).slice(0, a.limit || 10);
      return `📝 ${addrOf(p)}\n\n📌 Plan going forward:\n${plan.length ? plan.map(stepLine).join("\n") : "(none yet)"}\n\nNotes (${(p.meetingNotes || []).length}):\n${notes.length ? notes.map((n) => `— ${n.date}${n.title ? ` · ${n.title}` : ""}${(n.who || []).length ? ` · ${n.who.map(first).join(", ")}` : ""}${n.by ? ` (by ${first(n.by)})` : ""}\n${n.discussed || ""}`).join("\n\n") : "(no notes yet)"}`;
    }
    case "add_property_note": {
      const props = await loadProps(db);
      const r = findProp(props, a.property);
      const team = await loadTeam(db);
      const who = (a.who && a.who.length ? a.who.map((n) => resolvePerson(team, me, n)) : [me.name]);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(a.date || "")) ? a.date : nyDate();
      const discussed = String(a.discussed || "").trim();
      if (!discussed) fail("What was discussed?");
      const note = { id: sid("n"), date, title: String(a.title || "").trim(), who, discussed, by: me.name, at: nowIso(), via: "claude" };
      const steps = (a.plan_steps || []).map((s) => String(s || "").trim()).filter(Boolean);
      const base = Date.now();
      const planNew = steps.map((text, i) => ({ id: sid("s"), text, done: false, noteId: note.id, at: nowIso(), by: me.name, ...(a.make_tasks ? { taskId: base + i } : {}) }));
      const newTasks = a.make_tasks ? planNew.map((s) => ({ id: s.taskId, text: s.text, status: "Not Started", assignee: me.name, assignedAt: Date.now(), assignedBy: me.name, fromPlan: s.id })) : [];
      await saveProp(db, r.rowId, (p) => ({ ...p, meetingNotes: [...(p.meetingNotes || []), note], planItems: [...(p.planItems || []), ...planNew], tasks: [...(p.tasks || []), ...newTasks] }));
      // 📝 Same push the app sends for a new note (src/notesFeed.jsx notePushText).
      try { await notifyFanout(db, me.id, { toTeam: true, title: `📝 New note — ${r.p.address || addrOf(r.p)}`, body: `${first(me.name)}: ${note.title ? `${note.title} — ` : ""}${discussed.replace(/\s+/g, " ").slice(0, 140)}`, url: "/?goto=notesfeed", tag: `note-${note.id}` }); } catch { /* best effort */ }
      return `Saved a note on ${addrOf(r.p)} (${date}${note.title ? ` · ${note.title}` : ""}).${planNew.length ? `\nAdded ${planNew.length} step${planNew.length === 1 ? "" : "s"} to the plan${a.make_tasks ? " and made each one a task for you" : ""}: ${steps.join("; ")}.` : ""}`;
    }
    case "update_plan_step": {
      const props = await loadProps(db);
      const r = findProp(props, a.property);
      const p = r.p;
      if (a.action === "add") {
        const text = String(a.step || "").trim(); if (!text) fail("What's the step?");
        await saveProp(db, r.rowId, (x) => ({ ...x, planItems: [...(x.planItems || []), { id: sid("s"), text, done: false, at: nowIso(), by: me.name }] }));
        return `Added to the plan on ${addrOf(p)}: ${text}`;
      }
      const plan = (p.planItems || []).filter((s) => s && !s.removed);
      const q = String(a.step || "").trim();
      let s = plan.find((x) => x.id === q);
      if (!s) { const hits = plan.filter((x) => norm(x.text).includes(norm(q))); if (!hits.length) fail(`No plan step matching "${q}" on ${addrOf(p)}.`); if (hits.length > 1) fail(`"${q}" matches ${hits.length} steps: ${hits.map((x) => `[${x.id}] ${x.text}`).join(" | ")}. Use the id.`); s = hits[0]; }
      const tasks = (p.tasks || []).filter((t) => t && !t.deleted);
      const t = s.taskId ? tasks.find((x) => String(x.id) === String(s.taskId)) : null;
      if (a.action === "remove") { await saveProp(db, r.rowId, (x) => ({ ...x, planItems: (x.planItems || []).filter((y) => y.id !== s.id) })); return `Removed from the plan: ${s.text}${t ? " (its task is still there)" : ""}.`; }
      if (a.action === "make_task") {
        if (t) return `"${s.text}" is already task #${t.id}.`;
        const id = newId();
        await saveProp(db, r.rowId, (x) => ({ ...x, tasks: [...(x.tasks || []), { id, text: s.text, status: s.done ? "Completed" : "Not Started", assignee: me.name, assignedAt: Date.now(), assignedBy: me.name, fromPlan: s.id }], planItems: (x.planItems || []).map((y) => (y.id === s.id ? { ...y, taskId: id } : y)) }));
        return `Made it a task on ${addrOf(p)} (#${id}): ${s.text}`;
      }
      const done = a.action === "done";
      if (t) { await setTaskDone(db, p.id, t.id, done, me); return `${done ? "Done" : "Reopened"}: ${s.text} (and its task).`; }
      await saveProp(db, r.rowId, (x) => ({ ...x, planItems: (x.planItems || []).map((y) => (y.id !== s.id ? y : done ? { ...y, done: true, doneAt: nowIso(), doneBy: me.name } : { ...y, done: false, doneAt: null, doneBy: null })) }));
      return `${done ? "Done" : "Not done"}: ${s.text}`;
    }
    default: fail(`Unknown tool ${name}`);
  }
}
