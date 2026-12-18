// Preview-harness network layer for the MAIN app — no backend, no Supabase.
// qbAuthFetch answers the app's API routes with safe, realistic canned shapes
// so pages render instead of erroring. Aliased in by vite.appdemo.config.js.
export const attachmentKind = (mime = "") => mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : "file";
export const sanitizeName = (n = "file") => n;
// Same labels as the real net.js — the harness broke on this missing export.
export const attLabel = (a) => {
  if (!a) return "";
  const k = a.kind || attachmentKind(a.mime || "");
  if (k === "images") { const n = (a.items || []).length; return n > 1 ? `📷 ${n} photos sent` : "📷 Photo sent"; }
  if (k === "image") return "📷 Photo sent";
  if (k === "video") return "🎥 Video sent";
  if (k === "audio") return "🎤 Voice note sent";
  return "📎 Attachment sent";
};
export const STREAM_VIDEO_CAP = 200 * 1024 * 1024;
export const urgentPing = { until: 0 };
export async function notify(recipients, opts = {}) { try { (window.__notifs = window.__notifs || []).push({ recipients, ...opts, urgent: urgentPing.until > Date.now() }); } catch { /* preview */ } }
export async function compressImage(file) { return file; }
export async function waitStreamReady() { return true; }
// window.__uploadDelay (ms) lets the preview show the "Sending…" state.
export async function uploadAttachment(file) {
  const ms = (typeof window !== "undefined" && window.__uploadDelay) || 0;
  if (ms) await new Promise((r) => setTimeout(r, ms));
  const out = { url: URL.createObjectURL(file), name: file.name || "file", mime: file.type || "", kind: attachmentKind(file.type || "") };
  if (out.kind === "image") { const d = await imageDims(file); if (d) Object.assign(out, d); }
  return out;
}
export async function imageDims(file) { try { const b = await createImageBitmap(file); const d = { w: b.width, h: b.height }; b.close(); return d; } catch { return null; } }
export async function streamDims() { return null; }
export async function uploadStreamVideo(file) { return uploadAttachment(file); }

// Demo ShowingTime feed for the On-Market property — shared with appMockData
// so saved lead statuses key to the same showings (key = start-minute + agent).
const shAt = (n, h) => { const x = new Date(); x.setDate(x.getDate() + n); x.setHours(h, 0, 0, 0); return x.toISOString(); };
const HANOVER = "1030 Hanover Blvd, Browns Mills, NJ 08015";
export const DEMO_SHOWINGS = [
  { agent: "Dominique Bell", phone: "(609) 555-0177", broker: "Keller Williams Premier", d: -6, h: 10 },
  { agent: "Marc Rivera", phone: "(732) 555-0164", broker: "RE/MAX Central", d: -4, h: 13 },
  { agent: "Sarah Chen", phone: "(848) 555-0102", broker: "Compass NJ", d: -4, h: 15 },
  { agent: "Dominique Bell", phone: "(609) 555-0177", broker: "Keller Williams Premier", d: -2, h: 11 },
  { agent: "Yosef Adler", phone: "(917) 555-0139", broker: "eXp Realty", d: -1, h: 16 },
  { agent: "Tanya Brooks", phone: "(609) 555-0155", broker: "Century 21 Action", d: 2, h: 14 },
].map((s, i) => ({ uid: `demo-sh-${i}`, start: shAt(s.d, s.h), end: shAt(s.d, s.h + 1), summary: `Showing — ${HANOVER}`, location: HANOVER, status: "CONFIRMED", agent: s.agent, phone: s.phone, broker: s.broker, email: "" }));
export const demoShowingKey = (s) => `${String(s.start).slice(0, 16)}|${s.agent.trim().toLowerCase().replace(/\s+/g, " ")}`;

// Demo call history for the 📞 phone popup — numbers match the showing agents
// and the Papa Pay buyer above so names/roles/properties resolve. Rows carry
// the same shape the webhook writes to sms_messages (kind:"call").
const cAt = (mins) => new Date(Date.now() - mins * 60000).toISOString();
export const DEMO_CALLS = [
  { phone: "(609) 555-0177", dir: "call-in", m: 95, missed: true, ext: "101" },            // Dominique Bell — missed, Elie's line
  { phone: "(609) 555-0123", dir: "call-in", m: 260, missed: true, ext: "102" },           // unknown number — missed, Moshe's line
  { phone: "(908) 555-0142", dir: "call-in", m: 320, talk: 312, ext: "101" },              // Papa Pay (buyer) — answered
  { phone: "(732) 555-0164", dir: "call-out", m: 1500, talk: 233, ext: "101" },            // Marc Rivera — outgoing
  { phone: "(848) 555-0102", dir: "call-in", m: 1560, talk: 141, ext: "103" },             // Sarah Chen — Esti answered
  { phone: "(917) 555-0139", dir: "call-out", m: 1720, talk: 0, ext: "102" },              // Yosef Adler — out, no answer
  { phone: "(609) 555-0155", dir: "call-in", m: 2890, talk: 372, ext: "101" },             // Tanya Brooks — answered
  { phone: "(609) 555-0177", dir: "call-out", m: 3050, talk: 64, ext: "101" },             // Dominique Bell — call back
  { phone: "(732) 555-0198", dir: "call-in", m: 11000, missed: true, ext: "103" },         // unknown — missed on Esti's line (old, off the badge)
].map((c, i) => ({ id: "demo-call-" + i, phone: c.phone, data: { kind: "call", direction: c.dir, at: cAt(c.m), talkSecs: c.talk || 0, missed: !!c.missed, ext: c.ext } }));

// Demo text threads for the Showings → 💬 Messages column. Outgoing rows carry
// prop so smsThreadForProp files each chat under 1030 Hanover; the mock auth
// user's smsRead stamps (mockSupabase) mark everything but Dominique read.
const tAt = (mins) => new Date(Date.now() - mins * 60000).toISOString();
export const DEMO_TEXTS = [
  { phone: "(609) 555-0177", dir: "out", m: 2000, text: "Hi Dominique, thanks for showing 1030 Hanover — any feedback from your buyers?" },
  { phone: "(609) 555-0177", dir: "in", m: 1900, text: "They loved it! Thinking it over this weekend." },
  { phone: "(609) 555-0177", dir: "out", m: 300, text: "Great — happy to hold Sunday afternoon for a second look." },
  { phone: "(609) 555-0177", dir: "in", m: 95, text: "My buyers want to come back Sunday with their parents — does 1pm work?" },
  { phone: "(609) 555-0177", dir: "in", m: 80, text: "Also, is the seller open on price at all?" },
  { phone: "(908) 555-0142", dir: "in", m: 1560, text: "Hi, following up on my offer for 1030 Hanover." },
  { phone: "(908) 555-0142", dir: "out", m: 1500, text: "The seller reviewed your offer — call me when you're free." },
  { phone: "(732) 555-0164", dir: "out", m: 12100, text: "Marc, any word from your clients on 1030 Hanover?" },
  { phone: "(732) 555-0164", dir: "in", m: 12000, text: "Clients liked it, weighing another listing. Will circle back." },
  { phone: "(848) 555-0102", dir: "out", m: 7300, text: "Hi Sarah, any feedback from Monday's showing at 1030 Hanover?" },
  { phone: "(609) 555-0155", dir: "in", m: 14500, text: "Confirming Sunday 2 PM — lockbox code same as last time?" },
  { phone: "(609) 555-0177", dir: "out", m: 60, kind: "cell", by: "Elie Hassan", text: "Hi Dominique — Sunday 1pm works, see you there." },
].map((t, i) => ({ id: "demo-sms-" + i, phone: t.phone, data: { direction: t.dir, at: tAt(t.m), text: t.text, ...(t.kind ? { kind: t.kind, by: t.by } : {}), ...(t.dir === "out" ? { prop: "1030 Hanover Blvd" } : {}) } }));

export async function qbAuthFetch(path) {
  const p = String(path);
  // 🛋 Showroom: product-link reader + picture mirror answer instantly offline.
  // Change-order sends answer like a slow phone connection, and are counted,
  // so the preview can prove a double tap files one request.
  if (p.includes("/api/contractors/co-request")) { try { window.__coPosts = (window.__coPosts || 0) + 1; } catch { /* no window */ } await new Promise((r) => setTimeout(r, 900)); return { ok: true }; }
  if (p.includes("/api/spec/link")) return { ok: true, image: "", title: "Sample product from the store page", desc: "Preview mode — the live site reads the real page.", price: "$49" };
  if (p.includes("/api/spec/img")) { const u = decodeURIComponent((p.split("url=")[1] || "")); return { url: u, mirrored: true }; }
  if (p.includes("/api/showings/status")) return { configured: true, feeds: [{ id: 1, label: "ShowingTime" }] };
  if (p.includes("/api/showings/save")) return { ok: true };
  if (p.includes("/api/showings")) return { configured: true, showings: DEMO_SHOWINGS };
  if (p.includes("/api/jivetel/send")) return { connected: true, from: "+17325550100", lines: {} };
  if (p.includes("/api/jivetel/call")) {
    if (p.includes("cap=1")) return { enabled: true, from: "+17325550100", me: "Elie", exts: { elie: "101", moshe: "102", esti: "103" } };
    return { ok: true };
  }
  if (p.includes("/api/team/roster")) return { names: ["Elie Hassan", "Moshe Hamaoui", "Esti Ungar"] };
  // 📌 Pin by project preview: a rental project with debt service lines.
  if (p.includes("/api/quickbooks/projects")) return { items: [
    { id: "p516", name: "Rentals:516-518 High St", isProject: true, parent: "Rentals" },
    { id: "p420", name: "Rentals:420 Philadelphia", isProject: true, parent: "Rentals" },
    { id: "c1", name: "Rentals", isProject: false, parent: null },
  ] };
  if (p.includes("/api/quickbooks/transactions") && p.includes("customerId=p516")) return { items: [
    { id: "d1", lineKey: "d1#0", date: "2026-09-01", vendor: "Fulton Bank", memo: "Mortgage interest", account: "Debt Service", section: "Expenses", type: "Check", amount: 1180.5 },
    { id: "d2", lineKey: "d2#0", date: "2026-08-01", vendor: "Fulton Bank", memo: "Mortgage interest", account: "Debt Service", section: "Expenses", type: "Check", amount: 1185.2 },
    { id: "d3", lineKey: "d3#0", date: "2026-08-07", vendor: "Millville Housing Authority", memo: "HAP", account: "Rental Income:516 High St", section: "Income", type: "Deposit", amount: 2047 },
    { id: "d4", lineKey: "d4#0", date: "2026-09-12", vendor: "City of Millville", memo: "Water & sewer", account: "Utilities", section: "Expenses", type: "Bill Payment", amount: 214.4 },
  ] };
  if (p.includes("/api/quickbooks/txn-lines") && p.includes("id=16577")) return { entity: "JournalEntry", docNumber: "614", date: "2026-04-01", lines: [
    { account: "Purchase Price", amount: 150000, postingType: "Debit", description: "", customer: "1030 Hanover Blvd" },
    { account: "Property Deposit Account", amount: 5000, postingType: "Credit", description: "", customer: "1030 Hanover Blvd" },
    { account: "Mortgage Payable:Mortgage (1030 Hanover)", amount: 135000, postingType: "Credit", description: "", customer: "1030 Hanover Blvd" },
    { account: "Holding Costs", amount: 138.42, postingType: "Credit", description: "", customer: "1030 Hanover Blvd" },
    { account: "Debt Service", amount: 2210.4, postingType: "Debit", description: "", customer: "1030 Hanover Blvd" },
    { account: "Holding Costs", amount: 1378.6, postingType: "Debit", description: "", customer: "1030 Hanover Blvd" },
    { account: "Buying Costs", amount: 6240, postingType: "Debit", description: "", customer: "1030 Hanover Blvd" },
    { account: "Checking (3185)", amount: 19690.58, postingType: "Credit", description: "", customer: "1030 Hanover Blvd" },
  ] };
  // 🏠 Actual holding split preview: 1030 Hanover's QuickBooks holding lines.
  if (p.includes("/api/quickbooks/transactions") && p.includes("customerId=qb-1003")) return { items: [
      { id: "h1", lineKey: "h1#0", date: "2026-04-02", vendor: "Elmsure Insurance", memo: "homeowners insurance elmsure", account: "Holding Costs", section: "COGS", type: "Expense", amount: 1980.0 },
      { id: "16577", lineKey: "16577#0", date: "2026-04-01", vendor: "", memo: "", num: "614", account: "Holding Costs", section: "COGS", type: "Journal Entry", amount: 1378.60 },
      { id: "16577", lineKey: "16577#1", date: "2026-04-01", vendor: "", memo: "", num: "614", account: "Holding Costs", section: "COGS", type: "Journal Entry", amount: -138.42 },
      { id: "h3", lineKey: "h3#0", date: "2026-05-15", vendor: "Pemberton Township", memo: "ORIG CO NAME:PEMBERTON TOWNSH ORIG ID:XXXXXX9161 IND NAME:GOLDST ONE PROPERTIES L PembTWPTax TRN: XXXXXX9164 TC", account: "Holding Costs", section: "COGS", type: "Expense", amount: 176.73 },
      { id: "h4", lineKey: "h4#0", date: "2026-05-15", vendor: "Pemberton Township", memo: "ORIG CO NAME:PEMBERTON TOWNSH ORIG ID:XXXXXX9161 IND NAME:GOLDST ONE PROPERTIES L PembTWPSewer TRN: XXXXXX9171 TC", account: "Holding Costs", section: "COGS", type: "Expense", amount: 189.78 },
      { id: "h5", lineKey: "h5#0", date: "2026-06-15", vendor: "Atlantic City Electric", memo: "ORIG CO NAME:AC Electric SDPY ORIG ID:XXXXXX6001 IND NAME :GOLDSTONE PROPERTIES TELEPHONE TRN: XXXXXX0200 TC", account: "Holding Costs", section: "COGS", type: "Expense", amount: 212.4 },
      { id: "h6", lineKey: "h6#0", date: "2026-07-15", vendor: "Atlantic City Electric", memo: "ORIG CO NAME:AC Electric SDPY ORIG ID:XXXXXX6001 IND NAME :GOLDSTONE PROPERTIES TELEPHONE TRN: XXXXXX0201 TC", account: "Holding Costs", section: "COGS", type: "Expense", amount: 188.1 },
      { id: "h7", lineKey: "h7#0", date: "2026-08-10", vendor: "Pemberton Township", memo: "ORIG CO NAME:PEMBERTON TOWNSH ORIG ID:XXXXXX9161 IND NAME:GOLDST ONE PROPERTIES L PembTWPTax TRN: XXXXXX3703 TC", account: "Holding Costs", section: "COGS", type: "Expense", amount: 176.73 },
      { id: "h8", lineKey: "h8#0", date: "2026-08-15", vendor: "South Jersey Gas", memo: "ORIG CO NAME:B2P*SOUTH JERSEY ORIG ID:XXXXXX5574 IND NAME:goldsto ne properties XXXXXX9900 TRN: XXXXXX2375 TC", account: "Holding Costs", section: "COGS", type: "Expense", amount: 34.2 },
      { id: "h9", lineKey: "h9#0", date: "2026-09-02", vendor: "Highland Park", memo: "ORIG CO NAME:Highland Park ORIG ID:XXXXXX9161 IND NAME:GOLDSTONE PROPERTIES L HighlandParkBoro TRN: XXXXXX3823 TC", account: "Holding Costs", section: "COGS", type: "Expense", amount: 90.39 },
      { id: "h10", lineKey: "h10#0", date: "2026-10-15", vendor: "Pemberton Township", memo: "ORIG CO NAME:PEMBERTON TOWNSH ORIG ID:XXXXXX9161 IND NAME:elie h assan PembTWPTax TRN: XXXXXX0168 TC", account: "Holding Costs", section: "COGS", type: "Expense", amount: 95.37 },
      { id: "h11", lineKey: "h11#0", date: "2026-11-10", vendor: "Pemberton Township", memo: "ORIG CO NAME:PEMBERTON TOWNSH ORIG ID:XXXXXX9161 IND NAME:GOLDST ONE PROPERTIES L PembTWPSewer TRN: XXXXXX4131 TC", account: "Holding Costs", section: "COGS", type: "Expense", amount: 189.78 },
      { id: "h12", lineKey: "h12#0", date: "2026-11-13", vendor: "American Modern Insurance Group", memo: "AmModern Insurance XXX-XXX2644 OH 11/13", account: "Holding Costs", section: "COGS", type: "Expense", amount: 129.98 },
      { id: "h13", lineKey: "h13#0", date: "2026-11-18", vendor: "1030 Hanover Blvd", memo: "ATM CHECK DEPOSIT 11/18 332 N COUNTY LINE RD JACKSON NJ/Hartord fire insurance company", account: "Holding Costs", section: "COGS", type: "Expense", amount: -362.3 }
  ] };
  if (p.includes("/api/quickbooks/transactions")) {
    const qd = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return x.toISOString().slice(0, 10); };
    return { items: [
      { id: "tx1", date: qd(2), vendor: "Shia Polak Construction", memo: "Wire — draw 3", account: "Construction", type: "Expense", amount: -15000, project: "1030 Hanover Blvd" },
      { id: "tx6", date: qd(4), vendor: "Garden State Lumber", memo: "Wire — lumber package (two jobs)", account: "Materials", type: "Expense", amount: -12000, project: "1030 Hanover Blvd" },
      { id: "tx6", date: qd(4), vendor: "Garden State Lumber", memo: "Wire — lumber package (two jobs)", account: "Materials", type: "Expense", amount: -8000, project: "417 Lakeview Ter" },
      { id: "tx2", date: qd(6), vendor: "", memo: "A/C: SHIA POLAK CONST — wire out", account: "Construction", type: "Transfer", amount: -8000, project: "1030 Hanover Blvd" },
      { id: "tx3", date: qd(9), vendor: "Home Depot", memo: "Materials", account: "Materials", type: "Expense", amount: -1240, project: "417 Lakeview Ter" },
      { id: "tx4", date: qd(14), vendor: "Shia Polak Construction", memo: "Check #1188 — draw 2", account: "Construction", type: "Check", amount: -17500, project: "1030 Hanover Blvd" },
      { id: "tx5", date: qd(20), vendor: "PSE&G", memo: "Utilities", account: "Utilities", type: "Expense", amount: -212, project: "" },
      { id: "tx7", date: qd(3), vendor: "Shia Polak Construction", memo: "Returned materials — credit", account: "Construction", type: "Vendor Credit", amount: 2300, project: "1030 Hanover Blvd" },
    ] };
  }
  // Preview shows a connected book with a same-day 10:45 AM Eastern vintage so
  // the financial section's "Numbers as of" caption renders in screenshots.
  if (p.includes("/api/quickbooks/status")) return { configured: true, connected: true };
  // 📌 Pin from QuickBooks preview: a few accounts + their transactions.
  if (p.includes("/api/quickbooks/accounts") && p.includes("class=All")) return { items: [
    { id: "acct-loan", name: "Loan #4471 – 420 Philadelphia", type: "Long Term Liability", subType: "NotesPayable", classification: "Liability", balance: 212400 },
    { id: "acct-chk", name: "Operating Checking", type: "Bank", subType: "Checking", classification: "Asset", balance: 48210 },
    { id: "acct-amex", name: "Amex Business", type: "Credit Card", subType: "CreditCard", classification: "Liability", balance: 3120 },
    { id: "acct-ins", name: "Insurance Expense", type: "Expense", subType: "Insurance", classification: "Expense", balance: 0 },
    { id: "acct-rent", name: "Rental Income – direct", type: "Income", subType: "ServiceFeeIncome", classification: "Revenue", balance: 0 },
  ] };
  if (p.includes("/api/quickbooks/account-txns")) {
    if (p.includes("acct-loan")) return { items: ["2026-05-01", "2026-06-01", "2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01"].map((d, i) => ({ id: `ml${i}`, date: d, type: "Check", vendor: "Mortgage payment", memo: "loan #4471", amount: -2401, lineKey: `ml${i}#0` })) };
    if (p.includes("acct-rent")) return { items: [
      { id: "r1", date: "2026-09-04", type: "Deposit", vendor: "Tyla Bailey", memo: "Sept rent paid direct (Zelle)", amount: 753, lineKey: "r1#0" },
      { id: "r2", date: "2026-10-03", type: "Deposit", vendor: "Tina Hammer", memo: "October rent cash", amount: 1200, lineKey: "r2#0" },
    ] };
    if (p.includes("acct-chk")) return { items: [
      { id: "c1", date: "2026-07-14", type: "Check", vendor: "Hartford", memo: "policy renewal — 420 Philadelphia", amount: -1284, lineKey: "c1#0" },
      { id: "c2", date: "2026-08-01", type: "Check", vendor: "Egg Harbor City tax collector", memo: "Q3 taxes", amount: -1912, lineKey: "c2#0" },
      { id: "c3", date: "2026-09-03", type: "Deposit", vendor: "Platinum Management", memo: "owner draw", amount: 4200, lineKey: "c3#0" },
      { id: "c4", date: "2026-09-01", type: "Check", vendor: "Lakeside Mortgage Servicing", memo: "mortgage — 420 Philadelphia", amount: -2401, lineKey: "c4#0" },
      { id: "c5", date: "2026-10-01", type: "Check", vendor: "Lakeside Mortgage Servicing", memo: "mortgage — 420 Philadelphia", amount: -2401, lineKey: "c5#0" },
    ] };
    return { items: [] };
  }
  if (p.includes("/api/quickbooks/accounts")) {
    const et = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    return { items: [], cachedAt: new Date(`${et}T10:45:00-04:00`).getTime() };
  }
  // 🌉 preview: 1030 Hanover has spent past its draws (auto-float demo).
  if (p.includes("/api/quickbooks/pnl") && p.includes("qb-1003")) return { connected: true, rows: [{ section: "Expenses", name: "Rehab — contractor", amount: 114261 }, { section: "Expenses", name: "Staging", amount: 2500 }], income: 0, cogs: 0, expenses: 114261, netIncome: -114261 };
  if (p.includes("/api/quickbooks")) return { connected: false, rows: [], income: 0, cogs: 0, expenses: 0, netIncome: 0 };
  if (p.includes("/api/boldtrail")) return { leads: [] };
  if (p.includes("/api/rentcast/value")) {
    const d = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return x.toISOString().slice(0, 10); };
    return {
      at: new Date().toISOString(), filters: { radius: 1, months: 12 },
      value: { price: 426000, low: 400000, high: 452000 },
      subject: { sqft: 2056, beds: 4, baths: 2, yearBuilt: 1972, lotSize: 10890, type: "Single Family", pool: false, garage: true, garageSpaces: 2, county: "Burlington", zoning: "R-2", apn: "05076-103-0500", heating: "Forced Air", cooling: "Central", architecture: "Colonial", owner: "Goldstone Properties LLC" },
      comps: [
        { address: "323 Dermody St", full: "323 Dermody St, Pemberton, NJ 08068", price: 495000, priceSrc: "sold", sqft: 1980, beds: 4, baths: 2, distance: 0.15, daysOld: 22, date: d(22) },
        { address: "248 W 3rd Ave", full: "248 W 3rd Ave, Pemberton, NJ 08068", price: 450000, priceSrc: "sold", sqft: 1890, beds: 3, baths: 2, distance: 0.32, daysOld: 95, date: d(95) },
        { address: "207 Clover St", full: "207 Clover St, Pemberton, NJ 08068", price: 275000, priceSrc: "sold", sqft: 1510, beds: 3, baths: 1, distance: 0.02, daysOld: 60, date: d(60) },
        { address: "88 Maple Ave", full: "88 Maple Ave, Pemberton, NJ 08068", price: 610000, priceSrc: "sold", sqft: 3120, beds: 5, baths: 3, distance: 0.6, daysOld: 130, date: d(130) },
        { address: "399 Division St", full: "399 Division St, Pemberton, NJ 08068", price: 474999, priceSrc: "list", sqft: 2120, beds: 4, baths: 2, distance: 0.19, daysOld: 12, date: d(12), dom: 34, recNote: "off-market:" + d(12) + "·34dom" },
        { address: "61 Juliustown Rd", full: "61 Juliustown Rd, Pemberton, NJ 08068", price: 439000, priceSrc: "sold", sqft: 2010, beds: 4, baths: 2, distance: 0.44, daysOld: 210, date: d(210) },
      ],
    };
  }
  if (p.includes("/api/ai/arv")) {
    return { arv: 476000, low: 458000, high: 494000, psf: 232, reasoning: "Preview-mode sample underwrite built from your checked comps — the live site runs the real AI.", used: [{ i: 0, why: "renovated, near-identical size" }, { i: 1, why: "updated, $238/sf" }], skipped: [{ i: 2, why: "as-is estate sale" }] };
  }
  if (p.includes("/api/rentcast")) throw new Error("Preview mode — RentCast runs on the live site.");
  if (p.includes("/api/ai/")) throw new Error("Preview mode — AI runs on the live site.");
  return { ok: true };
}

// Route Planner preview: deterministic fake coordinates around Burlington
// County so routes render offline — same address always lands the same spot.
export async function geocodeAddress(q) {
  let h = 0;
  for (const ch of String(q)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { lat: 39.85 + ((h % 1000) / 1000) * 0.45, lng: -75.05 + (((h >> 10) % 1000) / 1000) * 0.55 };
}

// The QuickBooks connected-probe goes through bare fetch(), not qbAuthFetch,
// so the preview shims that one path — otherwise the dev server 404s it and
// every financial screen renders as "not connected".
if (typeof window !== "undefined" && window.fetch && !window.__gsDemoFetch) {
  const real = window.fetch.bind(window);
  window.__gsDemoFetch = true;
  window.fetch = (input, init) => {
    const u = String(typeof input === "string" ? input : (input && input.url) || "");
    if (u.includes("/api/quickbooks/status")) return Promise.resolve(new Response(JSON.stringify({ configured: true, connected: true }), { status: 200, headers: { "Content-Type": "application/json" } }));
    return real(input, init);
  };
}
