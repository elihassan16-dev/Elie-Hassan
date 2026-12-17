import test from "node:test";
import assert from "node:assert/strict";
import { holdLineCat, acHoldingOf, holdLinesFrom } from "../lib/holdSplit.js";
import { finProfit } from "../lib/dealMath.js";

const L = (k, v, m, a) => ({ k, d: "2026-10-01", v, m, a });

test("sorts QuickBooks holding lines into tax / insurance / other", () => {
  assert.equal(holdLineCat(L(1, "Tapco Insurance", "INSPREMIUM", 1)), "ins");
  assert.equal(holdLineCat(L(1, "Goldstone Properties", "ORIG CO NAME:TAPCOEPAY DRAFTS", 1)), "ins");
  assert.equal(holdLineCat(L(1, "American Modern Insurance Group", "AmModern Insurance OH", 1)), "ins");
  assert.equal(holdLineCat(L(1, "610 Bayview Ave", "ATM CHECK DEPOSIT/Hartord fire insurance company", -1)), "ins");
  assert.equal(holdLineCat(L(1, "Pemberton Township", "IND NAME:GOLDST ONE PROPERTIES L PembTWPTax TRN", 1)), "tax");
  assert.equal(holdLineCat(L(1, "Withdrawal", "WITHDRAWAL 12/14/taxes due, certified funds pymt", 1)), "tax");
  assert.equal(holdLineCat(L(1, "Pemberton Township", "IND NAME:GOLDST ONE PROPERTIES L PembTWPSewer TRN", 1)), "other");
  assert.equal(holdLineCat(L(1, "Woodbury Heights", "WdbyHtsW/S", 1)), "other");
  assert.equal(holdLineCat(L(1, "PSE&G", "PSEG DIRECT DEBITING", 1)), "other");
  assert.equal(holdLineCat(L(1, "Highland Park", "HighlandParkBoro", 1)), "other");
});

const base = {
  holdingCostItems: [{ title: "Property Taxes", amount: "6000", perYear: true }, { title: "Insurance", amount: "1200", perYear: true }],
  purchaseDate: "2026-01-01", sellingDate: "2026-07-02", holdPeriod: "6",
  actualHoldingCosts: "4000", acHoldSrc: "qb",
  acHoldQb: { at: 1, lines: [L("a", "Pemberton Township", "PembTWPTax", 2500), L("b", "Tapco Insurance", "", 900), L("c", "PSE&G", "", 600)] },
};

test("taxes + insurance come from the dates, the rest from QuickBooks", () => {
  const h = acHoldingOf(base);
  assert.equal(h.split, true);
  assert.equal(h.other, 600);
  assert.equal(h.months, 6);
  assert.equal(h.tax, 3000);
  assert.equal(h.ins, 600);
  assert.equal(h.total, 4200);
  // moving the selling date moves the number
  assert.ok(acHoldingOf({ ...base, sellingDate: "2026-10-01" }).total > h.total);
});

test("Elie's own sorting, typed yearly amounts, switch off", () => {
  assert.equal(acHoldingOf({ ...base, acHoldFix: { c: "tax" } }).other, 0);
  assert.equal(acHoldingOf({ ...base, acHoldTaxYr: "1200" }).tax, 600);
  assert.equal(acHoldingOf({ ...base, acHoldCalcOff: true }).total, 4000);
  // no yearly amount → keep QuickBooks' amount for that part
  const noIns = acHoldingOf({ ...base, holdingCostItems: [base.holdingCostItems[0]] });
  assert.equal(noIns.ins, 900);
});

test("typed numbers stay as typed; old unstamped QuickBooks numbers still split", () => {
  assert.equal(acHoldingOf({ ...base, acHoldSrc: "manual" }).total, 4000);
  assert.equal(acHoldingOf({ ...base, acHoldSrc: undefined }).split, true);
  assert.equal(acHoldingOf({ ...base, acHoldSrc: undefined, actualHoldingCosts: "9999" }).split, false);
  assert.equal(acHoldingOf({ actualHoldingCosts: "5000" }).total, 5000);
});

test("finProfit uses the split holding number", () => {
  const f = { ...base, actualSalePrice: "300000", actualPurchasePrice: "200000" };
  assert.equal(finProfit(f, "Sold").actual.holding, 4200);
});

test("holdLinesFrom keeps only the holding account lines", () => {
  const out = holdLinesFrom([{ lineKey: "x#0", account: "Holding Costs", vendor: "PSEG", memo: "m", amount: 12.345, date: "2026-01-02T00" }, { account: "Rehab Costs", amount: 5 }], (a) => /holding/i.test(a));
  assert.deepEqual(out, [{ k: "x#0", d: "2026-01-02", v: "PSEG", m: "m", a: 12.35 }]);
});

test("older import from before new bills: not split until switched, months still known", () => {
  const old = { ...base, acHoldSrc: undefined, actualHoldingCosts: "3000" };
  const h = acHoldingOf(old);
  assert.equal(h.split, false);
  assert.equal(h.qbDiffers, true);
  assert.equal(h.lineSum, 4000);
  assert.equal(h.total, 3000);
  assert.equal(h.months, 6);
  // stamped QuickBooks with a stale saved total → the lines win
  assert.equal(acHoldingOf({ ...base, actualHoldingCosts: "3000" }).total, 4200);
});
