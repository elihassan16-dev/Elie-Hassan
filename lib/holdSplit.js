// 🏠 Actual holding costs = QuickBooks for everything EXCEPT property taxes and
// insurance, which the app works out from the dates (Elie 12/17/26: "the only
// numbers you should not take from the actuals in QuickBooks and just calculate
// yourself is insurance and property taxes").
//
// QuickBooks books every holding bill into ONE "Holding Costs" account, so the
// split is made line by line from who was paid + the memo (holdLineCat).
// Elie can switch any line (f.acHoldFix[lineKey] = "tax" | "ins" | "other").
//
// Stored on the deal's financials:
//   actualHoldingCosts  QuickBooks' Holding total (unchanged — the import writes it)
//   acHoldSrc           "qb" when that total came from QuickBooks, "manual" when typed
//   acHoldQb            {at, lines:[{k,d,v,m,a}]} — the project's Holding lines
//   acHoldFix           {lineKey: cat} — Elie's own sorting
//   acHoldTaxYr/InsYr   yearly amounts typed in the pop-up (else the Projected holding items)
//   acHoldCalcOff       true = use QuickBooks as-is (no calculation)
// Pure JS — used by lib/dealMath.js finProfit (app + Claude connector) and the
// Financial Overview pop-up, so every screen shows the same number.
/* eslint-disable */
const num = (v) => { const x = parseFloat(String(v ?? "").replace(/[$,\s]/g, "")); return isNaN(x) ? 0 : x; };

const INS_RE = /insur|tapco|ammodern|american modern|state ?farm|allstate|geico|progressive|hartford|hartord|elmsure|travelers|liberty mutual|nationwide|erie ins|homeowner|hazard|flood|premium|policy|lemonade|plymouth rock|nj manufacturers|njm\b|selective|chubb|foremost|safeco|farmers/;
const OTHER_RE = /sewer|water|\bw\/s\b|w\/s|wtr|\bmua\b|utilit|electric|\bgas\b|pseg|pse&g|public service|energy|firstenergy|jcp&l|jcpl|comcast|verizon|optimum|trash|garbage|propane|oil|lawn|snow|alarm|security/;
const TAX_RE = /tax|taxes|\btx\b/;

// Which bucket a QuickBooks holding line belongs to: "tax" | "ins" | "other".
function holdLineCat(line) {
  const s = `${line.v ?? line.vendor ?? ""} ${line.m ?? line.memo ?? ""}`.toLowerCase();
  if (INS_RE.test(s)) return "ins";
  if (OTHER_RE.test(s)) return "other";
  if (TAX_RE.test(s)) return "tax";
  return "other";
}

// Bank ACH memos are ~200 characters of codes; keep the parts that say what it
// was: company, entry description, and the biller's own tag before "TRN:"
// ("PEMBERTON TOWNSH · PembTWPTax", "TAPCO UNDERWRITE · INSPREMIUM").
function compactMemo(m) {
  const s = String(m || "").replace(/\s+/g, " ").trim();
  if (!/ORIG CO NAME:/i.test(s)) return s.slice(0, 120);
  const co = ((s.match(/ORIG CO NAME:\s*(.+?)\s+ORIG ID/i) || [])[1] || "").trim();
  const ent = ((s.match(/CO ENTRY DESCR:\s*(.+?)\s*SEC:/i) || [])[1] || "").replace(/X{3,}\d*/g, "").trim();
  const tag = ((s.match(/IND NAME\s*:.*?\s(\S+)\s+TRN:/i) || [])[1] || "").trim();
  return [co, ent, tag].filter((x, i, a) => x && a.indexOf(x) === i).join(" · ").slice(0, 120);
}

// Compact copy of the project's Holding lines from /api/quickbooks/transactions items.
function holdLinesFrom(items, isHolding) {
  return (items || []).filter((t) => isHolding(t.account)).map((t) => ({
    k: String(t.lineKey || t.id || `${t.date}|${t.vendor}|${t.amount}`),
    d: String(t.date || "").slice(0, 10),
    v: String(t.vendor || "").slice(0, 48),
    m: compactMemo(t.memo),
    a: Math.round(num(t.amount) * 100) / 100,
    ...(t.type ? { t: String(t.type).slice(0, 24) } : {}),   // "Journal Entry", "Expense", "Deposit"…
    ...(t.num ? { n: String(t.num).slice(0, 16) } : {}),     // its QuickBooks number (JE #614)
  }));
}

function actualHoldMonthsOf(f) {
  if (f.purchaseDate && f.sellingDate) return parseFloat(((new Date(f.sellingDate) - new Date(f.purchaseDate)) / (1000 * 60 * 60 * 24 * 30.44)).toFixed(1));
  return num(f.holdPeriod) || 0;
}
// Yearly amount from the Projected holding items whose title says tax / insurance.
function yearlyFromItems(f, which) {
  const re = which === "tax" ? /tax/i : /insur/i;
  return (f.holdingCostItems || []).filter((i) => re.test(i.title || "")).reduce((s, i) => s + (i.perYear ? num(i.amount) : num(i.amount) * 12), 0);
}

// The Actual "Holding Costs" number + how it was reached.
function acHoldingOf(f) {
  f = f || {};
  const saved = num(f.actualHoldingCosts);
  const lines = (f.acHoldQb && f.acHoldQb.lines) || [];
  const fix = f.acHoldFix || {};
  // From QuickBooks: stamped by the import, or (older deals, never stamped) the
  // saved Holding number IS the sum of QuickBooks' holding lines.
  const lineSum = lines.reduce((s, l) => s + num(l.a), 0);
  const canSplit = !!f.acHoldQb && lines.length > 0 && (f.acHoldSrc === "qb" || (!f.acHoldSrc && Math.abs(lineSum - saved) < 1.5));
  const months = actualHoldMonthsOf(f);
  // Lines on hand but the saved number isn't QuickBooks' (typed, or an older
  // import from before new bills came in) — the pop-up offers to switch over.
  const qbDiffers = lines.length > 0 && !canSplit && Math.abs(lineSum - saved) >= 1.5;
  if (!canSplit || f.acHoldCalcOff) return { total: canSplit ? Math.round(lineSum) : saved, split: false, canSplit, qbTotal: canSplit ? Math.round(lineSum * 100) / 100 : saved, lineSum: Math.round(lineSum * 100) / 100, qbDiffers, months, lines: [] };
  // The lines are QuickBooks' Holding account for this project, so their sum IS the QuickBooks total.
  const qbTotal = Math.round(lineSum * 100) / 100;
  const sorted = lines.map((l) => ({ ...l, cat: fix[l.k] || holdLineCat(l), auto: !fix[l.k] }));
  const qbTax = sorted.filter((l) => l.cat === "tax").reduce((s, l) => s + l.a, 0);
  const qbIns = sorted.filter((l) => l.cat === "ins").reduce((s, l) => s + l.a, 0);
  const typed = (v) => v !== undefined && v !== null && String(v) !== "";
  const taxYr = typed(f.acHoldTaxYr) ? num(f.acHoldTaxYr) : yearlyFromItems(f, "tax");
  const insYr = typed(f.acHoldInsYr) ? num(f.acHoldInsYr) : yearlyFromItems(f, "ins");
  // No yearly amount → keep what QuickBooks shows for that part (never drop it to $0).
  const tax = taxYr > 0 ? Math.round(taxYr * months / 12) : Math.round(qbTax);
  const ins = insYr > 0 ? Math.round(insYr * months / 12) : Math.round(qbIns);
  const other = Math.round(qbTotal - qbTax - qbIns);
  return {
    total: other + tax + ins, split: true, canSplit, qbTotal, lineSum: qbTotal, qbDiffers: false, other, tax, ins, taxYr, insYr,
    taxCalc: taxYr > 0, insCalc: insYr > 0, qbTax: Math.round(qbTax), qbIns: Math.round(qbIns), months, lines: sorted,
  };
}

export { compactMemo, holdLineCat, holdLinesFrom, acHoldingOf, actualHoldMonthsOf, yearlyFromItems };
