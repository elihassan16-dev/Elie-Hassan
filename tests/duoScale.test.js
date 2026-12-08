import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const src = fs.readFileSync(new URL("../src/duoScale.js", import.meta.url), "utf8");
const i = src.indexOf("export function duoDecide"); const j = src.indexOf("\n}\n", i) + 2;
const duoDecide = new Function(`${src.slice(i, j).replace("export ", "")}; return duoDecide;`)();
test("only the open Duo gets the smaller size", () => {
  assert.equal(duoDecide(393, 852, false), false);  // regular iPhone
  assert.equal(duoDecide(440, 956, false), false);  // Pro Max
  assert.equal(duoDecide(932, 430, false), false);  // regular iPhone sideways
  assert.equal(duoDecide(458, 667, false), false);  // Duo folded
  assert.equal(duoDecide(669, 951, false), true);   // Duo open standing
  assert.equal(duoDecide(951, 669, false), true);   // Duo open sideways
});
test("stays on with the keyboard up, off when folded", () => {
  assert.equal(duoDecide(951, 330, true), true);
  assert.equal(duoDecide(669, 600, true), true);
  assert.equal(duoDecide(458, 667, true), false);
  assert.equal(duoDecide(667, 458, true), false);
});
