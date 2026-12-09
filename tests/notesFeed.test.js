import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const src = fs.readFileSync(new URL("../src/notesFeed.jsx", import.meta.url), "utf8");
const pick = (name) => { const i = src.indexOf(`export function ${name}`); let d = 0, j = src.indexOf("{", src.indexOf(")", i)); for (let k = j; k < src.length; k++) { if (src[k] === "{") d++; else if (src[k] === "}" && --d === 0) return src.slice(i, k + 1).replace("export ", ""); } };
const { allNotes, newNotesFor } = new Function(`const DAY=86400000;const first=(n)=>String(n||"").split(" ")[0];const ms=(iso)=>{const t=Date.parse(iso||"");return isNaN(t)?0:t;};${pick("allNotes")};${pick("newNotesFor")};return {allNotes,newNotesFor};`)();

const NOW = Date.parse("2026-12-09T15:00:00Z");
const props = [
  { id: 1, meetingNotes: [{ id: "a", by: "Moshe Hamaoui", at: "2026-12-09T14:00:00Z" }, { id: "b", by: "Elie Hassan", at: "2026-12-09T14:30:00Z" }] },
  { id: 2, archived: true, meetingNotes: [{ id: "c", by: "Moshe Hamaoui", at: "2026-12-09T14:00:00Z" }] },
  { id: 3, meetingNotes: [{ id: "d", by: "Estie Ungar", at: "2026-12-01T10:00:00Z" }] },
];
test("newest first, archived properties left out", () => {
  assert.deepEqual(allNotes(props).map((x) => x.n.id), ["b", "a", "d"]);
});
test("new = someone else's note after my last look; first time = last 3 days", () => {
  const all = allNotes(props);
  assert.deepEqual(newNotesFor(all, "Elie Hassan", "2026-12-09T13:00:00Z", NOW).map((x) => x.n.id), ["a"]);
  assert.deepEqual(newNotesFor(all, "Elie Hassan", "2026-12-09T14:10:00Z", NOW).map((x) => x.n.id), []);
  assert.deepEqual(newNotesFor(all, "Elie Hassan", undefined, NOW).map((x) => x.n.id), ["a"]);
  assert.deepEqual(newNotesFor(all, "Moshe", undefined, NOW).map((x) => x.n.id), ["b"]);
});
