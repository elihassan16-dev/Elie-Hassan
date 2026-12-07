// 🛡 "Confirm we got insurance refunds" — every SOLD property is on it
// automatically (Elie 12/7/26: 307 Linderman, 33 Morris and 247 Tiller sold but
// never made it onto the hand-typed list). One Company task (assigned Elie →
// Esti); each newly sold property is added as a checklist item once. A task
// that was already finished reopens when a new sale is added. Items Elie or
// Esti delete are never added back (task.insSeen remembers every property that
// was ever on it). Mounted in the shell next to the mortgage checklist.
import { useEffect, useRef } from "react";
import { useData } from "./data/DataProvider";
import { notify } from "./net";
import { withSubs } from "./subtasks";

const AUTO_ID = "insurance_refunds";
const TEXT_RE = /insurance\s+refund/i;
const addrOf = (p) => `${String(p.address || "").trim()}${p.city ? `, ${p.city}` : ""}`;
// "307 Linderman Ave, Cherry Hill" → "307 linderman"
const addrKey = (s) => {
  const w = String(s || "").toLowerCase().split(",")[0].replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(Boolean);
  if (!/^\d/.test(w[0] || "")) return w.join(" ");
  return w.slice(0, /^(n|s|e|w|north|south|east|west)$/.test(w[1] || "") ? 3 : 2).join(" ");
};
const findMember = (team, re, fallback) => (team || []).find((n) => re.test(String(n || ""))) || fallback;
const newSubId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// Which sold properties still need adding to `task` (pure — exported for tests).
export function refundAdds(task, props) {
  const subs = (task && task.subtasks) || [];
  const seen = new Set(((task && task.insSeen) || []).map(String));
  const keys = new Set(subs.map((s) => addrKey(s.text)).filter(Boolean));
  const refs = new Set(subs.map((s) => s.ref && s.ref.id != null ? String(s.ref.id) : "").filter(Boolean));
  return (props || []).filter((p) => p && p.status === "Sold" && !p.archived && !p.deleted
    && !seen.has(String(p.id)) && !refs.has(String(p.id)) && !keys.has(addrKey(p.address)));
}

export function InsuranceRefundSync() {
  const d = useData() || {};
  const { sharedProps, officeTasks, setOfficeTasks, flushOfficeTasks, teamMembers, currentUser, fresh } = d;
  const busy = useRef(false);
  const elie = findMember(teamMembers, /^eli(e)?\b/i, "Elie Hassan");
  const esti = findMember(teamMembers, /^est(i|ie)\b/i, "Estie Ungar");
  const first = (n) => String(n || "").split(" ")[0].toLowerCase();
  const runsHere = !!currentUser && [elie, esti].some((n) => first(n) === first(currentUser));

  useEffect(() => {
    if (!runsHere || !fresh || !setOfficeTasks || !Array.isArray(officeTasks) || busy.current) return;
    const mine = officeTasks.filter((t) => t && (t.autoId === AUTO_ID || TEXT_RE.test(String(t.text || ""))));
    // Prefer the open one; else the newest.
    const task = mine.find((t) => t.status !== "Completed" && t.status !== "N/A") || mine.sort((a, b) => Number(b.id) - Number(a.id))[0] || null;
    const adds = refundAdds(task, sharedProps);
    // Everything already on the list counts as seen (so a deleted item never comes back).
    const subsNow = (task && task.subtasks) || [];
    const seenNow = new Set(((task && task.insSeen) || []).map(String));
    (sharedProps || []).forEach((p) => { if (p && subsNow.some((s) => (s.ref && String(s.ref.id) === String(p.id)) || addrKey(s.text) === addrKey(p.address))) seenNow.add(String(p.id)); });
    const seenChanged = task && seenNow.size !== ((task.insSeen || []).length);
    if (!adds.length && !seenChanged) return;
    busy.current = true;
    const newSubs = adds.map((p) => ({ id: newSubId(), text: addrOf(p), done: false, ref: { kind: "prop", id: p.id }, addedBy: "Automation", addedAt: new Date().toISOString() }));
    adds.forEach((p) => seenNow.add(String(p.id)));
    if (task) {
      setOfficeTasks((prev) => (prev || []).map((t) => {
        if (t.id !== task.id) return t;
        let next = withSubs({ ...t, autoId: AUTO_ID, insSeen: [...seenNow] }, [...(t.subtasks || []), ...newSubs]);
        if (newSubs.length && (next.status === "Completed" || next.status === "N/A")) next = { ...next, status: "Not Started", completedAt: null, completedBy: null, subAutoDone: false };
        return next;
      }));
    } else {
      const t = { id: Date.now(), text: "Confirm we got insurance refunds", status: "Not Started", assignee: elie, delegate: esti, assignedAt: Date.now(), assignedBy: "Automation", cat: "Automation", autoId: AUTO_ID, insSeen: [...seenNow], subtasks: newSubs };
      setOfficeTasks((prev) => [...(prev || []), t]);
    }
    if (flushOfficeTasks) setTimeout(flushOfficeTasks, 0);
    if (newSubs.length) Promise.resolve(notify([esti], { title: "Insurance refund to collect", body: `Sold: ${newSubs.map((s) => s.text).join(", ")} — added to "Confirm we got insurance refunds"`, tag: `ins-refunds-${Date.now()}`, url: task ? `/?goto=task:office:${task.id}` : "/" })).catch(() => {});
    setTimeout(() => { busy.current = false; }, 3000);
  }, [runsHere, fresh, officeTasks, sharedProps]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
