// Preview-harness stand-in for the main app's DataProvider — the REAL
// GoldstoneShell renders against this in-memory sample portfolio, so UI
// changes can be screenshotted here before anything ships. Mutations work
// (setX are real state setters); nothing persists. Aliased in by
// vite.appdemo.config.js only — never bundled into the real app.
import { useState, createContext, useContext } from "react";
import { DEMO_SHOWINGS, demoShowingKey } from "./appMockNet.js";

const days = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString(); };

const FIN = (over = {}) => ({
  purchasePrice: "205000", buyingCosts: "8400", buyingTransferTax: "0", transferTaxResp: "Seller Pays",
  rehabCosts: "85000", annualHoldingCosts: "9600", holdPeriod: "6", fundingSource: "", salePrice: "475000",
  sellingCosts: "21500", sellingTransferTax: "", actualPurchasePrice: "", actualBuyingCosts: "", actualRehabCosts: "",
  purchaseDate: "", sellingDate: "", locLoan: "", locInterest: "", hmLoan: "", hmInterest: "",
  actualSalePrice: "", actualSellingCosts: "", actualSellingTransferTax: "",
  buyingCostItems: [{ id: 1, title: "Title Cost", autoType: "title", auto: true, resp: "Buyer Pays" }, { id: 2, title: "Transfer Tax", autoType: "tax", auto: true, resp: "Seller Pays" }, { id: 3, title: "Miscellaneous", autoType: null, auto: false, resp: "Buyer Pays", amount: "1000" }],
  sellingCostItems: [{ id: 1, title: "Commission", autoType: "commission", auto: true, resp: "Seller Pays", commissionPct: "2" }, { id: 2, title: "Transfer Tax", autoType: "tax", auto: true, resp: "Seller Pays" }, { id: 3, title: "Miscellaneous", autoType: null, auto: false, resp: "Seller Pays", amount: "1000" }],
  holdingCostItems: [{ id: 1, title: "Property Taxes", amount: "6200", perYear: true, auto: false }, { id: 2, title: "Insurance", amount: "1800", perYear: true, auto: false }, { id: 3, title: "Utilities", amount: "150", perMonth: true, auto: true }],
  ...over,
});

const PROPS = [
  {
    id: 1001, bsBankAccount: 1, address: "417 Lakeview Ter", city: "Pemberton", state: "NJ", zip: "08068", status: "Under Construction", qbProjectId: "qb-1001",
    pinnedEmails: [{ id: "pin1", conversationId: "conv-16f", internetMessageId: "", subject: "Re: 16 Falmouth Contract review", from: "Martin Pankiewicz", fromAddr: "martin@pankiewiczlaw.com", date: days(-0.1), preview: "Attached is the revised rider signed by my client — please confirm…", ai: { cat: "Legal", party: "Pankiewicz Law", desc: "Contract rider" }, label: { kind: "general", note: "Legal" } },
      { id: "pin2", conversationId: "conv-title", internetMessageId: "", subject: "Re: 417 Lakeview Ter — closing docs", from: "Jane Doe", fromAddr: "jane@fidelitytitle.com", date: days(-0.05), preview: "Updated CD attached, please review and confirm the payoff figure before 3 PM.", ai: { cat: "Title", party: "Fidelity Title", desc: "Closing docs" }, label: { kind: "general", note: "Title" } }],
    financials: FIN({
      arvAi: {
        at: days(-1), plan: "Full gut — new kitchen, 2 baths, flooring, roof", provider: "ChatARV (MLS)",
        filters: { radius: 1, months: 12 }, arv: 475000, low: 455000, high: 495000, psf: 231, asIs: 426000,
        reasoning: "Full renovation, so the finished house competes with the best updated sales nearby. The strongest comps sold around $455–490k; at ~2,056 sqft we anchor near $231/sf and land mid-range to stay conservative.",
        subject: { sqft: 2056, beds: 4, baths: 2, yearBuilt: 1972, pool: false, garage: true },
        comps: [
          { address: "323 Dermody St", full: "323 Dermody St, Pemberton, NJ 08068", price: 495000, listPrice: 479000, date: days(-40).slice(0, 10), sqft: 1980, beds: 4, baths: 2, distance: 0.15, used: true, why: "renovated, near-identical size", priceSrc: "sold" },
          { address: "248 W 3rd Ave", full: "248 W 3rd Ave, Pemberton, NJ 08068", price: 450000, date: days(-90).slice(0, 10), sqft: 1890, beds: 3, baths: 2, distance: 0.32, used: true, why: "updated, $238/sf", priceSrc: "sold" },
          { address: "207 Clover St", full: "207 Clover St, Pemberton, NJ 08068", price: 275000, date: days(-60).slice(0, 10), sqft: 1510, beds: 3, baths: 1, distance: 0.02, used: false, why: "as-is estate sale, $182/sf", priceSrc: "sold" },
          { address: "399 Division St", full: "399 Division St, Pemberton, NJ 08068", price: 374999, date: days(-12).slice(0, 10), sqft: 1120, beds: 3, baths: 1, distance: 0.19, used: false, why: "deed not recorded yet", priceSrc: "list" },
        ],
      },
    }),
    propertyInfo: { type: "Single Family", beds: "4", baths: "2", sqft: "2056", yearBuilt: "1972", lot: "0.25 ac", parcel: "", lockboxCode: "4417", lockboxLocation: "Front door", notes: "" },
    tasks: [
      { id: 1, text: "Order dumpster for demo week", status: "In Progress", assignee: "Moshe Hamaoui", delegate: "", assignedAt: Date.now(), assignedBy: "Elie Hassan", messages: [{ id: 91, author: "Moshe Hamaoui", text: "Dumpster is booked for Monday 8 AM — 20 yard, $650", at: new Date(Date.now() - 40 * 60000).toISOString(), readBy: ["Moshe Hamaoui"] }] },
      { id: 2, text: "Follow up on the inspection at 417 Lakeview Ter — get the report / talk to the buyer's side", cat: "Inspections", status: "Not Started", assignee: "Moshe Hamaoui", delegate: "", autoId: "insp-fup:demo", assignedAt: Date.now(), assignedBy: "Elie Hassan" },
    ],
    contacts: [2001],
    meetingNotes: [{ id: "nd2", date: days(-1).slice(0, 10), title: "Call with the lender", who: ["Estie Ungar"], discussed: "Draw #3 approved — wire expected Thursday. Inspector wants photos of the roof before the next draw.", by: "Estie Ungar", at: new Date(Date.now() - 20 * 3600000).toISOString() }],
    customLeads: [{ id: 1, name: "Papa Pay", phone: "(908) 555-0142", buyer: true, at: days(-2) }],
    showingSnapshots: { "sh-1": { agent: "Dominique Bell", phone: "(609) 555-0177" } },
  },
  {
    id: 1002, address: "32 Oakland Ave", city: "Newfield", state: "NJ", zip: "08344", status: "Under Contract",
    financials: FIN({ purchasePrice: "180000", rehabCosts: "65000", salePrice: "365000", holdPeriod: "5" }),
    propertyInfo: { type: "Single Family", beds: "3", baths: "2", sqft: "1480", yearBuilt: "1965", lot: "", parcel: "", lockboxCode: "", lockboxLocation: "", notes: "Septic engineering with ICD in progress" },
    tasks: [{ id: 3, text: "Sign ICD site-evaluation contract", status: "Completed", assignee: "Elie Hassan", delegate: "", assignedAt: Date.now(), assignedBy: "Elie Hassan" }],
    contacts: [2002],
    meetingNotes: [{ id: "nd1", date: days(0).slice(0, 10), title: "Call with ICD (septic engineer)", who: ["Moshe Hamaoui"], discussed: "ICD finished the site evaluation. The septic can stay where it is, but the field needs a new design — about 3 weeks for the plans. Seller's attorney is OK pushing the inspection deadline by 2 weeks.", by: "Moshe Hamaoui", at: new Date(Date.now() - 50 * 60000).toISOString() }],
    planItems: [{ id: "sd1", text: "Get the septic design from ICD", done: false, noteId: "nd1" }, { id: "sd2", text: "Send the extension letter to the seller's attorney", done: false, noteId: "nd1" }],
  },
  {
    id: 1003, bsBankAccount: 1, address: "1030 Hanover Blvd", city: "Browns Mills", state: "NJ", zip: "08015", status: "In Closing", qbProjectId: "qb-1003", coBills: [{ id: 1, vendor: "Garden State Plumbing", amount: "4500", note: "final payment" }],
    walkVideos: [],
    media: [
      { id: "v:demowalk1", kind: "video", uid: "demowalk1", stream: true, url: "", thumb: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSczMDAnIGhlaWdodD0nMzAwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzEnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAnIHN0b3AtY29sb3I9JyM2ZjdjODknLz48c3RvcCBvZmZzZXQ9JzEnIHN0b3AtY29sb3I9JyMzZjRjNTgnLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0nMzAwJyBoZWlnaHQ9JzMwMCcgZmlsbD0ndXJsKCNnKScvPjwvc3ZnPg==", name: "Walkthrough — kitchen & baths.mp4", size: 61 * 1024 * 1024, dur: 168, at: Date.now() - 50 * 60000, by: "Elie Hassan", src: "record", punchAt: Date.now() - 20 * 60000 },
      { id: "v:demowalk2", kind: "video", uid: "demowalk2", stream: true, url: "", thumb: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSczMDAnIGhlaWdodD0nMzAwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzEnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAnIHN0b3AtY29sb3I9JyM4Yzk4YTQnLz48c3RvcCBvZmZzZXQ9JzEnIHN0b3AtY29sb3I9JyM1YTY2NzInLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0nMzAwJyBoZWlnaHQ9JzMwMCcgZmlsbD0ndXJsKCNnKScvPjwvc3ZnPg==", name: "IMG_4471.MOV", size: 487 * 1024 * 1024, dur: 252, at: Date.now() - 3 * 3600000, by: "Elie Hassan", src: "upload" },
      { id: "p:1", kind: "photo", url: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSczMDAnIGhlaWdodD0nMzAwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzEnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAnIHN0b3AtY29sb3I9JyNiOGE4OGYnLz48c3RvcCBvZmZzZXQ9JzEnIHN0b3AtY29sb3I9JyM4YTdhNjInLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0nMzAwJyBoZWlnaHQ9JzMwMCcgZmlsbD0ndXJsKCNnKScvPjwvc3ZnPg==", thumb: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSczMDAnIGhlaWdodD0nMzAwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzEnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAnIHN0b3AtY29sb3I9JyNiOGE4OGYnLz48c3RvcCBvZmZzZXQ9JzEnIHN0b3AtY29sb3I9JyM4YTdhNjInLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0nMzAwJyBoZWlnaHQ9JzMwMCcgZmlsbD0ndXJsKCNnKScvPjwvc3ZnPg==", name: "IMG_4460.jpg", size: 3 * 1024 * 1024, at: Date.now() - 4 * 3600000, by: "Elie Hassan", src: "upload" },
      { id: "p:2", kind: "photo", url: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSczMDAnIGhlaWdodD0nMzAwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzEnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAnIHN0b3AtY29sb3I9JyNjOWJmYWUnLz48c3RvcCBvZmZzZXQ9JzEnIHN0b3AtY29sb3I9JyM5YTkwODAnLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0nMzAwJyBoZWlnaHQ9JzMwMCcgZmlsbD0ndXJsKCNnKScvPjwvc3ZnPg==", thumb: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSczMDAnIGhlaWdodD0nMzAwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzEnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAnIHN0b3AtY29sb3I9JyNjOWJmYWUnLz48c3RvcCBvZmZzZXQ9JzEnIHN0b3AtY29sb3I9JyM5YTkwODAnLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0nMzAwJyBoZWlnaHQ9JzMwMCcgZmlsbD0ndXJsKCNnKScvPjwvc3ZnPg==", name: "IMG_4461.jpg", size: 3 * 1024 * 1024, at: Date.now() - 4 * 3600000, by: "Elie Hassan", src: "upload" },
      { id: "p:3", kind: "photo", url: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSczMDAnIGhlaWdodD0nMzAwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzEnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAnIHN0b3AtY29sb3I9JyNhNWFlYjgnLz48c3RvcCBvZmZzZXQ9JzEnIHN0b3AtY29sb3I9JyM3NjgwOGEnLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0nMzAwJyBoZWlnaHQ9JzMwMCcgZmlsbD0ndXJsKCNnKScvPjwvc3ZnPg==", thumb: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSczMDAnIGhlaWdodD0nMzAwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzEnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAnIHN0b3AtY29sb3I9JyNhNWFlYjgnLz48c3RvcCBvZmZzZXQ9JzEnIHN0b3AtY29sb3I9JyM3NjgwOGEnLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0nMzAwJyBoZWlnaHQ9JzMwMCcgZmlsbD0ndXJsKCNnKScvPjwvc3ZnPg==", name: "IMG_4390.jpg", size: 2 * 1024 * 1024, at: Date.now() - 26 * 3600000, by: "Moshe Hamaoui", src: "upload" },
      { id: "p:4", kind: "photo", url: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSczMDAnIGhlaWdodD0nMzAwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzEnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAnIHN0b3AtY29sb3I9JyM5YWE0YWUnLz48c3RvcCBvZmZzZXQ9JzEnIHN0b3AtY29sb3I9JyM2Yjc1ODAnLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0nMzAwJyBoZWlnaHQ9JzMwMCcgZmlsbD0ndXJsKCNnKScvPjwvc3ZnPg==", thumb: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSczMDAnIGhlaWdodD0nMzAwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzEnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAnIHN0b3AtY29sb3I9JyM5YWE0YWUnLz48c3RvcCBvZmZzZXQ9JzEnIHN0b3AtY29sb3I9JyM2Yjc1ODAnLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0nMzAwJyBoZWlnaHQ9JzMwMCcgZmlsbD0ndXJsKCNnKScvPjwvc3ZnPg==", name: "IMG_4391.jpg", size: 2 * 1024 * 1024, at: Date.now() - 27 * 3600000, by: "Moshe Hamaoui", src: "upload" },
    ],
    // Preview-only draws so the Construction popup's rows can be eyeballed
    qbDrawTxns: [
      { date: "2026-07-07", type: "Deposit", num: "", vendor: "FEDWIRE CREDIT VIA: BANK OF AMERICA, N.A./XXXXXX B/O: LOAN FUNDER LLC", memo: "", amount: 32275, lineKey: "dw1#0" },
      { date: "2026-07-21", type: "Deposit", num: "", vendor: "Loan Funder", memo: "", amount: 17241, lineKey: "dw2#0" },
      { date: "2026-08-10", type: "Deposit", num: "", vendor: "Loan Funder", memo: "", amount: 35631, lineKey: "dw3#0" },
      { date: "2026-09-08", type: "Deposit", num: "", vendor: "Loan Funder", memo: "", amount: 6874, lineKey: "dw4#0" },
    ],
    dmDrawCustom: [{ id: 1, label: "Bridge wire from Chase", amount: 4000 }],
    dmConstrSpentTxns: [
      { date: "2026-06-17", type: "Expense", num: "", vendor: "MCD Builds LLC", memo: "", amount: -15000, lineKey: "rh1#0" },
      { date: "2026-07-13", type: "Expense", num: "", vendor: "Flex Architecture LLC", memo: "", amount: -950, lineKey: "rh2#0" },
    ],
    financials: FIN({ purchasePrice: "150000", rehabCosts: "72000", salePrice: "329900", holdPeriod: "7", actualSalePrice: "335000", actualPurchasePrice: "150000", actualBuyingCosts: "6240", actualRehabCosts: "74850", actualHoldingCosts: "4341", acHoldSrc: "qb", purchaseDate: "2026-04-01", sellingDate: "2026-11-20", hmRate: "10.5",
      actualSellingCostItems: [{ id: "c1", title: "Commission", autoType: "commission", resp: "Seller Pays", commissionPct: "2.5" }, { id: "ih-flatfee", title: "Listing flat fee", autoType: "flatfee", resp: "Seller Pays" }, { id: "c2", title: "Transfer Tax", autoType: "tax", resp: "Seller Pays" }, { id: "ih-staging", title: "Staging", resp: "Seller Pays", amount: "2500" }, { id: "c3", title: "Attorney", resp: "Seller Pays", amount: "1200" }] }),
    // 💵 Cash-Out Analysis preview: a hard-money loan on the deal.
    qbLoanCustom: [{ id: "hm1", name: "Kiavi — hard money", amount: 204000 }],
    propertyInfo: { type: "Single Family", beds: "3", baths: "1.5", sqft: "1290", yearBuilt: "1958", lot: "", parcel: "", lockboxCode: "1030", lockboxLocation: "Side rail", notes: "", closingDateScheduled: "2026-11-20" },
    tasks: [{ id: 4, text: "Sign and lock box pickup", status: "Not Started", assignee: "Moshe Hamaoui", delegate: "", assignedAt: Date.now(), assignedBy: "Elie Hassan" }],
    contacts: [],
    // Internal chat next to the contractor's EXTERNAL thread — the messages
    // preview shows both languages side by side.
    messages: [
      { id: 9001, author: "Moshe Hamaoui", text: "Panel is in", at: new Date(Date.now() - 30 * 3600000).toISOString(), readBy: [], attachment: { kind: "image", url: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSczMDAnIGhlaWdodD0nMzAwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzEnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAnIHN0b3AtY29sb3I9JyNhYWIzYmQnLz48c3RvcCBvZmZzZXQ9JzEnIHN0b3AtY29sb3I9JyM3YTgzOGQnLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0nMzAwJyBoZWlnaHQ9JzMwMCcgZmlsbD0ndXJsKCNnKScvPjwvc3ZnPg==", name: "panel.jpg", mime: "image/jpeg" } },
      { id: 9101, author: "Moshe Hamaoui", text: "Sign went up this morning — showings start Thursday.", at: days(-0.6), readBy: ["Elie Hassan"] },
      { id: 9102, author: "Elie Hassan", text: "Beautiful. Keep me posted on the open house numbers.", at: days(-0.5), readBy: ["Moshe Hamaoui", "Esti Ungar"] },
    ],
    // Live ShowingTime demo data (mock feed in appMockNet) with saved lead
    // statuses so By property / Hot leads / By agent all render populated.
    showingSnapshots: Object.fromEntries(DEMO_SHOWINGS.map((s) => [demoShowingKey(s), { uid: s.uid, start: s.start, summary: s.summary, location: s.location, agent: s.agent, broker: s.broker, phone: s.phone, email: "", status: s.status }])),
    showingLeads: {
      [demoShowingKey(DEMO_SHOWINGS[0])]: "offer",
      [demoShowingKey(DEMO_SHOWINGS[1])]: "interest",
      [demoShowingKey(DEMO_SHOWINGS[2])]: "not",
      [demoShowingKey(DEMO_SHOWINGS[4])]: "received",
    },
    customLeads: [{ id: 2, name: "Papa Pay", phone: "(908) 555-0142", buyer: true, at: days(-2), lead: "interest" }],
  },
  {
    id: 1004, address: "19 Orchard St", city: "South Amboy", state: "NJ", zip: "08879", status: "Sold",
    financials: FIN({ purchasePrice: "231000", rehabCosts: "58000", salePrice: "410000", actualSalePrice: "418000", purchaseDate: "2026-01-12", sellingDate: "2026-07-28", holdPeriod: "6" }),
    propertyInfo: { type: "Single Family", beds: "3", baths: "2", sqft: "1410", yearBuilt: "1949", lot: "", parcel: "", lockboxCode: "", lockboxLocation: "", notes: "" },
    tasks: [], contacts: [],
  },
];

const TEAM = [
  { id: "demo-elie", email: "elie@goldstonepropertiesnj.com", name: "Elie Hassan", role: "admin", notify_muted: false, sms_email: "7326643836@vtext.com", notify_channels: null },
  { id: "demo-moshe", email: "moshe@goldstonepropertiesnj.com", name: "Moshe Hamaoui", role: "member", notify_muted: false, sms_email: "7326916416@vtext.com", notify_channels: { push: true, email: true, sms: false } },
  { id: "demo-esti", email: "esti@goldstonepropertiesnj.com", name: "Esti Ungar", role: "member", notify_muted: false, sms_email: "7322998137@vtext.com", notify_channels: null },
];

const CONTACTS = [
  { id: 2001, name: "Ray Demeters", role: "Septic", phone: "(609) 555-0132", email: "ray@demeterseptic.com", tags: ["Septic"] },
  { id: 2002, name: "Lisa LaScala", role: "Septic engineering", phone: "(856) 555-0177", email: "lisa@icdconnected.com", company: "ICD Connected", tags: ["Septic"] },
  { id: 2003, name: "Sam Cutler", role: "Attorney", phone: "(732) 555-0110", email: "sam@cutlerlaw.com", company: "Cutler Law", tags: ["Attorney"] },
  { id: 2004, name: "Shia Polak", role: "Owner", phone: "(848) 555-0133", email: "shia@polakconstruction.com", company: "Shia Polak Construction", tags: ["Contractor"] },
  { id: 2005, name: "Yanky Polak", role: "Foreman", phone: "(848) 555-0102", company: "Shia Polak Construction", tags: ["Contractor"] },
  { id: 2006, name: "Dana Whitfield", role: "Closer", phone: "(609) 555-0119", email: "dana@gstitle.com", company: "Garden State Title", tags: ["Title"] },
  { id: 2007, name: "Robert Ellis", role: "Post-closing", phone: "(609) 555-0121", email: "rob@gstitle.com", company: "Garden State Title", tags: ["Title"] },
];

const OFFICE_MSGS = [
  { id: 9001, author: "Moshe Hamaoui", text: "unit 5 paid their portion and we should be up to date", at: days(-0.2), propId: null },
  { id: 9002, author: "Esti Ungar", text: "sent it to you for signature", at: days(-0.1), propId: 1002 },
  { id: 9003, author: "Elie Hassan", text: "Got it — signing tonight 👍", at: days(-0.05), propId: 1002 },
];

const OFFICE_TASKS = [
  { id: 9101, text: "Reconcile line of credit", status: "Not Started", assignee: "Esti Ungar", delegate: "", autoId: "loc-reconcile", assignedAt: Date.now(), assignedBy: "Elie Hassan", locInfo: { funderName: "J. Klein", amount: 120000, dateFunded: "2026-08-01", ratePct: 15, custom: false, locTotal: 120000, drawId: 1 } },
];

// A REAL context (not a window global): edits made in the preview must
// re-render consumers exactly like the production DataProvider, otherwise a
// Save can look like it "didn't take" in the harness while working fine live.
const DemoCtx = createContext(null);
// 🛋 Showroom sample products (photos are tiny inline SVGs so the preview is offline).
const svgPhoto = (bg, fg) => "data:image/svg+xml;base64," + btoa(`<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><rect width='160' height='160' rx='20' fill='${bg}'/><circle cx='80' cy='70' r='30' fill='${fg}'/><rect x='40' y='112' width='80' height='14' rx='7' fill='${fg}'/></svg>`);
const pAt = (d) => new Date(Date.now() - d * 86400000).toISOString();
export const DEMO_PICKS = [
  { id: "p-l1", cat: "lighting", title: "Globe Electric 3-light vanity, matte black", desc: "24\" bar, frosted glass shades, E26 bulbs", link: "https://www.homedepot.com/p/globe-electric-3-light", photo: svgPhoto("#F3E6C4", "#E0C98A"), price: "$68", at: pAt(2), usedOn: ["1030 Hanover Blvd", "417 Lakeview Ter", "32 Oakland Ave"] },
  { id: "p-l2", cat: "lighting", title: "Hampton Bay 13\" LED flush mount", desc: "Bedrooms + hallway · 3000K, brushed nickel", link: "https://www.homedepot.com/p/hampton-bay-flush-mount", photo: svgPhoto("#E9EDC9", "#B7C36A"), price: "$24", at: pAt(9), usedOn: ["1030 Hanover Blvd", "417 Lakeview Ter", "19 Orchard St"] },
  { id: "p-l3", cat: "lighting", title: "Kichler black pendant, 8\" clear glass", desc: "Over kitchen island · 3 per island", link: "https://www.amazon.com/dp/B0KICHLER", photo: svgPhoto("#E4E0D4", "#9A9484"), price: "$89", at: pAt(20), usedOn: ["417 Lakeview Ter"] },
  { id: "p-l4", cat: "lighting", title: "Black exterior wall lantern, dusk-to-dawn", desc: "Front door + garage, 2 per house", link: "https://www.amazon.com/dp/B0LANTERN", photo: "", price: "$39", at: pAt(40), usedOn: ["19 Orchard St"] },
  { id: "p-l5", cat: "lighting", title: "6\" ultra-thin recessed LED, 12-pack", desc: "Kitchen + living · 5000K selectable", link: "https://www.amazon.com/dp/B0RECESS", photo: svgPhoto("#EEE9DD", "#C8BFA6"), price: "$79", at: pAt(55), usedOn: [] },
  { id: "p-f1", cat: "flooring", title: "Lifeproof Sterling Oak LVP 7mm", desc: "Whole house except baths · 22 sf/box", link: "https://www.homedepot.com/p/lifeproof-sterling-oak", photo: svgPhoto("#D9C4A8", "#A8896A"), price: "$3.10/sf", at: pAt(3), usedOn: ["1030 Hanover Blvd", "417 Lakeview Ter", "32 Oakland Ave", "19 Orchard St"] },
  { id: "p-p1", cat: "plumbing", title: "Moen Adler kitchen faucet, chrome", desc: "Single handle, pull-down sprayer", link: "https://www.lowes.com/pd/moen-adler", photo: svgPhoto("#DFE7EE", "#8F9BA5"), price: "$129", at: pAt(12), usedOn: ["1030 Hanover Blvd"] },
  { id: "p-p2", cat: "plumbing", title: "Delta Foundations bath faucet, chrome", desc: "Hallway + master baths", link: "https://www.homedepot.com/p/delta-foundations", photo: svgPhoto("#E3EAF0", "#A9B6C2"), price: "$59", at: pAt(30), usedOn: ["417 Lakeview Ter"] },
  { id: "p-t1", cat: "tile", title: "12x24 matte white porcelain, bath floors", desc: "Both baths · straight lay", link: "https://www.flooranddecor.com/tile-white-porcelain", photo: svgPhoto("#EDEDED", "#CFCFCF"), price: "$1.49/sf", at: pAt(15), usedOn: ["1030 Hanover Blvd"] },
];

export function useData() { return useContext(DemoCtx) || window.__appDemoData; }

export function DataProvider({ children }) {
  const [sharedProps, setSharedProps] = useState(PROPS);
  const [leads, setLeads] = useState([]);
  const [contacts, setContacts] = useState(CONTACTS);
  const [automations, setAutomations] = useState([]);
  const [funders, setFunders] = useState([{ id: 1, name: "J. Klein", ledger: [{ id: 1, type: "distribution", amount: 5000, date: "2026-08-01" }] }]);
  const [draws, setDraws] = useState([{ id: 1, funderId: 1, funderName: "J. Klein", amount: 60000, rate: 12, dateFunded: "2026-06-02", propertyId: 1003, payments: [] }, { id: 2, funderName: "Elie Hassan", amount: 25000, rate: 0, dateFunded: "2026-05-20", propertyId: 1001, payments: [] }]);
  const [officeMessages, setOfficeMessages] = useState(OFFICE_MSGS);
  const [officeTasks, setOfficeTasks] = useState(OFFICE_TASKS);
  const [bankAccounts, setBankAccounts] = useState([
    { id: 1, name: "Chase 3185 (GP Groner)", actual: "85210", adjustments: [{ id: 11, label: "1030 Hanover Blvd — floated until next draw", amount: -25000, propertyId: 1003, linkKind: "bridge", autoFloat: true }, { id: 12, label: "Small loan from Moshe", amount: -4000 }, { id: 13, label: "Held — funder money (J. Klein)", amount: 5000, heldFunderId: 1 }] },
    { id: 2, name: "TD Reserve 7701", actual: "", adjustments: [{ id: 21, label: "Opening cushion", amount: 2500 }] },
  ]);
  const [appSettings, setAppSettings] = useState([{ id: "features", flags: {}, who: {} }, { id: "followups", items: [] }, { id: "spec_picks", items: DEMO_PICKS }]);
  const [rentals, setRentals] = useState([]);
  const [team, setTeam] = useState(TEAM);
  const noop = () => {};
  const value = {
    loading: false,
    fresh: true,
    sharedProps, setSharedProps, flushProps: noop,
    leads, setLeads,
    contacts, setContacts, flushContacts: noop,
    automations, setAutomations,
    funders, setFunders, flushFunders: noop,
    draws, setDraws, flushDraws: noop,
    officeMessages, setOfficeMessages, flushOffice: noop,
    officeTasks, setOfficeTasks, flushOfficeTasks: noop,
    bankAccounts, setBankAccounts, flushBank: noop,
    appSettings, setAppSettings, flushAppSettings: noop,
    rentals, setRentals, flushRentals: noop,
    team,
    ctrUsers: [
      { id: "cu1", name: "Shia Polak", orgId: "org1" },
      { id: "cu2", name: "Moti Polak", orgId: "org1" },
      { id: "cu3", name: "Mendel Davids", orgId: "org2" },
    ],
    teamMembers: TEAM.map((u) => u.name),
    setUserMuted: (id, muted) => setTeam((t) => t.map((u) => (u.id === id ? { ...u, notify_muted: muted } : u))),
    setUserSms: (id, sms) => setTeam((t) => t.map((u) => (u.id === id ? { ...u, sms_email: sms } : u))),
    setUserChannels: (id, ch) => setTeam((t) => t.map((u) => (u.id === id ? { ...u, notify_channels: ch } : u))),
    currentUser: "Elie Hassan",
    saveError: null,
    clearSaveError: noop,
  };
  window.__appDemoData = value;
  return <DemoCtx.Provider value={value}>{children}</DemoCtx.Provider>;
}
