import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const src = fs.readFileSync(new URL("../src/weeklyGoals.jsx", import.meta.url), "utf8");
const pick = (name) => { const i = src.indexOf(`export function ${name}`); let d = 0, j = src.indexOf("{", i); for (let k = j; k < src.length; k++) { if (src[k] === "{") d++; else if (src[k] === "}" && --d === 0) return src.slice(i, k + 1).replace("export ", ""); } };
const isTaskDone = (t) => !!t && (t.status === "Completed" || t.status === "N/A");
const goalsForWeek = new Function("isTaskDone", `${pick("goalsForWeek")}; return goalsForWeek;`)(isTaskDone);
const weekStartOf = new Function(`const pad=(n)=>String(n).padStart(2,"0");const iso=(d)=>\`\${d.getFullYear()}-\${pad(d.getMonth()+1)}-\${pad(d.getDate())}\`;${pick("weekStartOf")}; return weekStartOf;`)();

test("week starts on Monday", () => {
  assert.equal(weekStartOf(new Date(2026, 11, 8)), "2026-12-07"); // Tue
  assert.equal(weekStartOf(new Date(2026, 11, 13)), "2026-12-07"); // Sun
  assert.equal(weekStartOf(new Date(2026, 11, 14)), "2026-12-14"); // Mon
});
test("unfinished goals carry over; finished old ones drop off; task-linked follow the task", () => {
  const tasks = { "p|1": { status: "Completed" }, "p|2": { status: "Not Started" } };
  const taskOf = (r) => tasks[`${r.propId}|${r.taskId}`];
  const items = [
    { id: "a", week: "2026-12-07" }, { id: "b", week: "2026-11-30", done: true }, { id: "c", week: "2026-11-30" },
    { id: "d", week: "2026-11-30", taskRef: { propId: "p", taskId: 1 } }, { id: "e", week: "2026-11-30", taskRef: { propId: "p", taskId: 2 } },
    { id: "f", week: "2026-12-14" },
  ];
  assert.deepEqual(goalsForWeek(items, "2026-12-07", taskOf).map((g) => g.id), ["a", "c", "e"]);
});
