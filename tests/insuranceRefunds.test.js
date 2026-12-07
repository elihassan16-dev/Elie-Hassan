import { test } from "node:test";
import assert from "node:assert/strict";

const load = async () => {
  // refundAdds is pure; stub the React/data imports by importing the source text.
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../src/insuranceRefunds.jsx", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("const addrOf"), src.indexOf("export function InsuranceRefundSync"));
  return new Function(`${body.replace("export function refundAdds", "function refundAdds")}; return refundAdds;`)();
};

test("adds sold properties missing from the list, by address", async () => {
  const refundAdds = await load();
  const task = { subtasks: [{ text: "20 Blackwell Ln, Willingboro" }, { text: "114 Oneida Little Egg Harbor" }] };
  const props = [
    { id: 1, address: "20 Blackwell Ln", status: "Sold" },
    { id: 2, address: "307 Linderman Ave", status: "Sold" },
    { id: 3, address: "114 Oneida Lake Dr", status: "Sold" },
    { id: 4, address: "33 Morris Ave", status: "In Closing" },
    { id: 5, address: "9 Old St", status: "Sold", archived: true },
  ];
  assert.deepEqual(refundAdds(task, props).map((p) => p.id), [2]);
});

test("never re-adds a property that was on the list before", async () => {
  const refundAdds = await load();
  const task = { subtasks: [], insSeen: ["2"] };
  assert.deepEqual(refundAdds(task, [{ id: 2, address: "307 Linderman Ave", status: "Sold" }]), []);
});
