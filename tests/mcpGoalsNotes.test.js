import { test } from "node:test";
import assert from "node:assert/strict";
import { mondayOf, goalsThisWeek, MORE3_TOOLS } from "../lib/mcpMore3.js";

test("connector week starts Monday (same as the Dashboard box)", () => {
  assert.equal(mondayOf("2026-12-08"), "2026-12-07");
  assert.equal(mondayOf("2026-12-13"), "2026-12-07");
  assert.equal(mondayOf("2026-12-14"), "2026-12-14");
  assert.equal(mondayOf("2027-01-01"), "2026-12-28");
});
test("this week's goals + unfinished carry-overs only", () => {
  const items = [{ id: "a", week: "2026-12-07" }, { id: "b", week: "2026-11-30", done: true }, { id: "c", week: "2026-11-30" }, { id: "d", week: "2026-12-14" }];
  const got = goalsThisWeek(items, "2026-12-07", (g) => !!g.done).map((g) => g.id);
  assert.deepEqual(got, ["a", "c"]);
});
test("tool names are unique and have schemas", () => {
  const names = MORE3_TOOLS.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  MORE3_TOOLS.forEach((t) => assert.equal(t.inputSchema.type, "object"));
});
