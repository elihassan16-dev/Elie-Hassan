// 🏠 Actual Holding Costs pop-up (Elie 12/17/26): everything from QuickBooks
// EXCEPT property taxes and insurance, which are worked out from the dates
// (yearly amount × months from purchase to the selling date). Every QuickBooks
// holding line is listed under Taxes / Insurance / Everything else, and Elie can
// switch any line. Math lives in lib/holdSplit.js (shared with finProfit).
import { useEffect, useMemo, useState } from "react";
import { T } from "./theme";
import { acHoldingOf, holdLinesFrom, holdLineCat, compactMemo } from "../lib/holdSplit.js";

const money = (v) => `${v < 0 ? "−" : ""}$${Math.round(Math.abs(Number(v) || 0)).toLocaleString("en-US")}`;
const cents = (v) => `${v < 0 ? "−" : ""}$${Math.abs(Number(v) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const shortDate = (d) => { if (!d) return ""; const x = new Date(d + "T00:00:00"); return isNaN(x) ? d : x.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" }); };
const CATS = [["tax", "Tax"], ["ins", "Insurance"], ["other", "Other"]];

const cleanMemo = (m) => compactMemo(m);

// Which QuickBooks screen opens a transaction (qbo.intuit.com/app/<page>?txnId=).
const QBO_PAGE = (t) => { const s = String(t || "").toLowerCase();
  if (s.includes("journal")) return "journal"; if (s.includes("bill payment")) return "billpayment"; if (s.includes("bill")) return "bill";
  if (s.includes("deposit")) return "deposit"; if (s.includes("check")) return "check"; if (s.includes("credit card")) return "creditcardcredit";
  if (s.includes("transfer")) return "transfer"; if (s.includes("vendor credit")) return "vendorcredit"; return "expense"; };
const txIdOf = (l) => String(l.k || "").split("#")[0].replace(/[^0-9]/g, "");
// What to call a line that has no payee or memo (closing-statement journal entries).
const lineTitle = (l) => l.v || cleanMemo(l.m) || (l.t ? `${/journal/i.test(l.t) ? "Journal entry" : l.t}${l.n ? ` #${l.n}` : ""}` : "QuickBooks entry");

export function ActualHoldingSheet({ f, projectId, fetchTx, fetchTxn, isHolding, isMobile, onSave, onClose }) {
  const [fix, setFix] = useState(() => ({ ...(f.acHoldFix || {}) }));
  const [taxYr, setTaxYr] = useState(f.acHoldTaxYr ?? "");
  const [insYr, setInsYr] = useState(f.acHoldInsYr ?? "");
  const [calcOff, setCalcOff] = useState(!!f.acHoldCalcOff);
  const [lines, setLines] = useState(f.acHoldQb ? f.acHoldQb.lines || [] : null);
  const [fresh, setFresh] = useState(null);        // lines just pulled from QuickBooks
  const [loading, setLoading] = useState(false);
  const [typed, setTyped] = useState(String(f.actualHoldingCosts ?? ""));
  const [open, setOpen] = useState({ tax: true, ins: true, other: false });
  const [txOpen, setTxOpen] = useState(null);         // line key whose whole QuickBooks entry is shown
  const [txData, setTxData] = useState({});           // txnId → {loading|error|entity,docNumber,date,lines}
  const showTx = (l) => {
    if (txOpen === l.k) { setTxOpen(null); return; }
    setTxOpen(l.k);
    const id = txIdOf(l);
    if (!id || !fetchTxn || txData[id]) return;
    setTxData((d) => ({ ...d, [id]: { loading: true } }));
    fetchTxn(id, l.t || "Journal Entry").then((r) => setTxData((d) => ({ ...d, [id]: r || { lines: [] } })))
      .catch(() => setTxData((d) => ({ ...d, [id]: { error: true } })));
  };
  const [src, setSrc] = useState(f.acHoldSrc);        // "qb" | "manual" | undefined (older deals)

  // Pull the project's holding lines (server-cached) so the list is current.
  useEffect(() => {
    if (!projectId || !fetchTx) return;
    let alive = true; setLoading(true);
    fetchTx(projectId).then((items) => {
      if (!alive) return;
      const l = holdLinesFrom(items, isHolding);
      setFresh(l); setLines(l);
    }).catch(() => {}).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const draft = useMemo(() => ({
    ...f, acHoldSrc: src, acHoldFix: fix, acHoldTaxYr: taxYr, acHoldInsYr: insYr, acHoldCalcOff: calcOff,
    ...(lines ? { acHoldQb: { at: Date.now(), lines } } : {}),
  }), [f, src, fix, taxYr, insYr, calcOff, lines]);
  const h = acHoldingOf(draft);
  const hOn = acHoldingOf({ ...draft, acHoldCalcOff: false });   // the split, even while switched off
  const canSplit = hOn.canSplit;

  const save = () => {
    const vals = { acHoldFix: fix, acHoldTaxYr: taxYr, acHoldInsYr: insYr, acHoldCalcOff: calcOff };
    if (fresh) vals.acHoldQb = { at: Date.now(), lines: fresh };
    if (canSplit) {
      // From QuickBooks: keep the saved total in step with its lines (new bills since the last import).
      vals.acHoldSrc = "qb";
      const q = String(Math.round(hOn.lineSum));
      if (q !== String(f.actualHoldingCosts ?? "")) vals.actualHoldingCosts = q;
    } else {
      if (src !== f.acHoldSrc) vals.acHoldSrc = src;
      if (typed !== String(f.actualHoldingCosts ?? "")) { vals.actualHoldingCosts = typed; vals.acHoldSrc = "manual"; }
    }
    onSave(vals); onClose();
  };

  const months = hOn.months ?? h.months ?? 0;
  const groups = { tax: [], ins: [], other: [] };
  (hOn.lines || []).forEach((l) => groups[l.cat].push(l));
  const sum = (arr) => arr.reduce((s, l) => s + l.a, 0);

  const card = { background: T.card, borderRadius: 14, border: `1px solid ${T.border}`, overflow: "hidden" };
  const rowS = (last) => ({ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderBottom: last ? "none" : `1px solid ${T.border}` });
  const yrIn = { width: 86, padding: "7px 8px", borderRadius: 8, border: `1px solid ${T.border}`, background: T.bg, color: T.text, fontSize: 14, textAlign: "right", fontFamily: "inherit", outline: "none", boxSizing: "border-box" };
  const seg = (on) => ({ border: "none", borderRadius: 20, padding: "6px 12px", minHeight: 30, fontSize: 12.5, fontWeight: on ? 700 : 500, cursor: "pointer", fontFamily: "inherit", background: on ? T.card : "transparent", color: on ? T.text : T.textSub, boxShadow: on ? "0 1px 3px rgba(0,0,0,0.12)" : "none" });
  const segWrap = { display: "inline-flex", background: "rgba(118,118,128,0.12)", borderRadius: 22, padding: 2, gap: 2 };

  const partRow = (icon, title, sub, amt, input, last) => (
    <div style={rowS(last)}>
      <span style={{ fontSize: 20, width: 26, textAlign: "center", flexShrink: 0 }}>{icon}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 650, color: T.text }}>{title}</div>
        <div style={{ fontSize: 12.5, color: T.textSub, marginTop: 2, lineHeight: 1.35 }}>{sub}</div>
        {input}
      </div>
      <div style={{ fontSize: 16, fontWeight: 750, color: T.text, fontVariantNumeric: "tabular-nums" }}>{money(amt)}</div>
    </div>
  );
  const yearlyInput = (label, val, set, fromItems) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
      <span style={{ fontSize: 12.5, color: T.textSub }}>{label} per year</span>
      <input value={val} inputMode="decimal" placeholder={fromItems > 0 ? String(Math.round(fromItems)) : "0"}
        onChange={(e) => set(e.target.value.replace(/[^\d.]/g, ""))} style={yrIn} />
      {val !== "" && <button onClick={() => set("")} style={{ border: "none", background: "none", color: T.blue, fontSize: 12.5, cursor: "pointer", fontFamily: "inherit", padding: "6px 2px" }}>Use plan amount</button>}
    </div>
  );

  const txDetail = (l) => {
    const id = txIdOf(l); const d = txData[id] || { loading: true };
    const isClosing = (d.lines || []).some((x) => /purchase price/i.test(x.account)) || (f.purchaseDate && l.d === f.purchaseDate && /journal/i.test(l.t || ""));
    const kind = /journal/i.test(l.t || "") ? "Journal entry" : (l.t || "Transaction");
    return (
      <div style={{ marginTop: 10, background: T.bg, borderRadius: 12, padding: "10px 12px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{kind}{(d.docNumber || l.n) ? ` #${d.docNumber || l.n}` : ""} · {shortDate(d.date || l.d)}</span>
          {id && <a href={`https://qbo.intuit.com/app/${QBO_PAGE(l.t)}?txnId=${id}`} target="_blank" rel="noreferrer" style={{ fontSize: 13, color: T.blue, textDecoration: "none", padding: "8px 0" }}>Open in QuickBooks ↗</a>}
        </div>
        {isClosing && <div style={{ fontSize: 12.5, color: T.text, background: T.goldLight, borderRadius: 8, padding: "8px 10px", margin: "6px 0 4px", lineHeight: 1.45 }}>📄 This is the closing-statement entry from the purchase. QuickBooks has no description on this line — the settlement statement shows what it is (usually the property-tax or insurance part).</div>}
        {d.loading ? <div style={{ fontSize: 12.5, color: T.textTert, padding: "6px 0" }}>Loading the entry from QuickBooks…</div>
          : d.error ? <div style={{ fontSize: 12.5, color: T.textTert, padding: "6px 0" }}>Couldn't load it — try Open in QuickBooks.</div>
          : (d.lines || []).length === 0 ? <div style={{ fontSize: 12.5, color: T.textTert, padding: "6px 0" }}>No other lines.</div>
          : <div style={{ marginTop: 4 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: T.textTert, letterSpacing: "0.04em", padding: "4px 0" }}>EVERY LINE IN THIS ENTRY</div>
              {d.lines.map((x, i) => {
                const mine = /holding/i.test(x.account) && Math.abs(Math.abs(x.amount) - Math.abs(l.a)) < 0.01;
                const credit = /credit/i.test(x.postingType || "");
                return (
                  <div key={i} style={{ display: "flex", gap: 10, alignItems: "baseline", padding: "6px 0", borderTop: i ? `1px solid ${T.border}` : "none" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: mine ? 750 : 500, color: mine ? T.gold : T.text }}>{x.account || "—"}{mine ? "  ← this line" : ""}</div>
                      {(x.description || x.customer) && <div style={{ fontSize: 12, color: T.textTert, marginTop: 1 }}>{[x.description, x.customer].filter(Boolean).join(" · ")}</div>}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: mine ? 750 : 550, color: T.text, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{credit ? "−" : ""}{cents(x.amount)}</div>
                  </div>
                );
              })}
            </div>}
      </div>
    );
  };
  const lineRow = (l, last) => (
    <div key={l.k} style={{ padding: "10px 14px", borderBottom: last ? "none" : `1px solid ${T.border}` }}>
      <button onClick={() => showTx(l)} style={{ display: "flex", alignItems: "baseline", gap: 10, width: "100%", background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", fontFamily: "inherit", minHeight: 40 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{lineTitle(l)}</div>
          <div style={{ fontSize: 12, color: T.textTert, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{shortDate(l.d)}{l.m ? ` · ${cleanMemo(l.m)}` : ""}{f.purchaseDate && l.d === f.purchaseDate ? " · closing day" : ""}</div>
        </div>
        <div style={{ fontSize: 14, fontWeight: 650, color: l.a < 0 ? T.green : T.text, fontVariantNumeric: "tabular-nums" }}>{cents(l.a)} <span style={{ color: T.textTert, fontWeight: 500, fontSize: 12 }}>{txOpen === l.k ? "▾" : "▸"}</span></div>
      </button>
      {txOpen === l.k && txDetail(l)}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 7, gap: 8 }}>
        <span style={{ fontSize: 11.5, color: l.auto ? T.textTert : T.gold, fontWeight: l.auto ? 500 : 650 }}>{l.auto ? "Sorted automatically" : "You sorted this"}</span>
        <span style={segWrap}>
          {CATS.map(([k, lbl]) => (
            <button key={k} onClick={() => setFix((x) => { const nx = { ...x }; if (holdLineCat(l) === k) delete nx[l.k]; else nx[l.k] = k; return nx; })} style={seg(l.cat === k)}>{lbl}</button>
          ))}
        </span>
      </div>
    </div>
  );
  const groupBlock = (key, title, note) => {
    const arr = groups[key];
    return (
      <div style={{ marginTop: 16 }}>
        <button onClick={() => setOpen((o) => ({ ...o, [key]: !o[key] }))} style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", background: "none", border: "none", padding: "6px 4px", cursor: "pointer", fontFamily: "inherit", minHeight: 44 }}>
          <span style={{ textAlign: "left" }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: T.textSub, letterSpacing: "0.02em" }}>{title} ({arr.length})</span>
            <span style={{ display: "block", fontSize: 12, color: T.textTert, marginTop: 1 }}>{note}</span>
          </span>
          <span style={{ fontSize: 14, fontWeight: 700, color: T.textSub, fontVariantNumeric: "tabular-nums" }}>{cents(sum(arr))} <span style={{ color: T.textTert, fontWeight: 500 }}>{open[key] ? "▾" : "▸"}</span></span>
        </button>
        {open[key] && arr.length > 0 && <div style={card}>{arr.map((l, i) => lineRow(l, i === arr.length - 1))}</div>}
      </div>
    );
  };

  const taxSub = calcOff ? "From QuickBooks" : hOn.taxCalc ? `${money(hOn.taxYr)}/yr × ${months} months · worked out from the dates` : "No yearly amount yet — using what QuickBooks shows";
  const insSub = calcOff ? "From QuickBooks" : hOn.insCalc ? `${money(hOn.insYr)}/yr × ${months} months · worked out from the dates` : "No yearly amount yet — using what QuickBooks shows";
  const planTax = (f.holdingCostItems || []).filter((i) => /tax/i.test(i.title || "")).reduce((s, i) => s + (i.perYear ? Number(i.amount) || 0 : (Number(i.amount) || 0) * 12), 0);
  const planIns = (f.holdingCostItems || []).filter((i) => /insur/i.test(i.title || "")).reduce((s, i) => s + (i.perYear ? Number(i.amount) || 0 : (Number(i.amount) || 0) * 12), 0);

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: isMobile ? "flex-end" : "center", justifyContent: "center", zIndex: 300 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: T.bg, borderRadius: isMobile ? "22px 22px 0 0" : 22, width: isMobile ? "100%" : "min(620px,94vw)", maxHeight: isMobile ? "92vh" : "90vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: T.shadowMd }}>
        <div style={{ padding: "18px 20px 14px", background: T.card, borderBottom: `1px solid ${T.border}`, display: "flex", alignItems: "flex-start", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 19, fontWeight: 750, color: T.text }}>Holding Costs · Actual</div>
            <div style={{ fontSize: 13, color: T.textSub, marginTop: 3 }}>
              {f.purchaseDate && f.sellingDate ? <>Bought {shortDate(f.purchaseDate)} → selling {shortDate(f.sellingDate)} · <strong style={{ color: T.text }}>{months} months</strong></> : <>Hold period <strong style={{ color: T.text }}>{months} months</strong> (add the purchase + selling dates to use the real dates)</>}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" style={{ width: 44, height: 44, margin: "-8px -10px 0 0", border: "none", background: "none", fontSize: 24, color: T.textTert, cursor: "pointer" }}>×</button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: isMobile ? "14px 14px 20px" : "18px 22px 22px" }}>
          {!canSplit ? (
            <div>
              <div style={card}>
                <div style={{ ...rowS(true), flexWrap: "wrap" }}>
                  <div style={{ flex: 1, fontSize: 15, fontWeight: 650, color: T.text }}>Total holding costs</div>
                  <input value={typed} inputMode="decimal" onChange={(e) => setTyped(e.target.value.replace(/[^\d.-]/g, ""))} style={{ ...yrIn, width: 120 }} />
                </div>
              </div>
              {lines && lines.length > 0 ? (
                <div style={{ ...card, marginTop: 14, padding: "14px 16px" }}>
                  <div style={{ fontSize: 15, fontWeight: 650, color: T.text }}>QuickBooks has {money(hOn.lineSum)} in holding bills for this property</div>
                  <div style={{ fontSize: 13, color: T.textSub, marginTop: 4, lineHeight: 1.45 }}>
                    {src === "manual"
                      ? "The number above was typed in by hand, so it's used as-is."
                      : `The ${money(Number(f.actualHoldingCosts) || 0)} above doesn't match it — it's an older QuickBooks number from before newer bills came in, or it was typed in.`}
                    {" "}Switch to QuickBooks to take the bills from there and work out taxes and insurance from the dates.
                  </div>
                  <button onClick={() => setSrc("qb")} style={{ marginTop: 12, minHeight: 44, width: "100%", borderRadius: 12, border: "none", background: T.gold, color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Use QuickBooks + work out taxes & insurance</button>
                </div>
              ) : (
                <div style={{ fontSize: 13, color: T.textSub, marginTop: 12, lineHeight: 1.45 }}>
                  {loading ? "Checking QuickBooks for this property's holding bills…"
                    : projectId ? "QuickBooks has no holding bills on this project yet, so the number above is used as-is."
                    : "Link this property to its QuickBooks project (QuickBooks tab) to take the bills from QuickBooks and work out taxes and insurance from the dates."}
                </div>
              )}
            </div>
          ) : (
            <>
              <div style={card}>
                {partRow("🧾", "Bills from QuickBooks", "Utilities, water & sewer and everything else", hOn.other, null, false)}
                {partRow("🏛", "Property taxes", taxSub, calcOff ? hOn.qbTax : hOn.tax, calcOff ? null : yearlyInput("Taxes", taxYr, setTaxYr, planTax), false)}
                {partRow("🛡", "Insurance", insSub, calcOff ? hOn.qbIns : hOn.ins, calcOff ? null : yearlyInput("Insurance", insYr, setInsYr, planIns), false)}
                <div style={{ ...rowS(true), background: T.cardAlt }}>
                  <div style={{ flex: 1, fontSize: 15, fontWeight: 750, color: T.text }}>Total holding costs</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: T.gold, fontVariantNumeric: "tabular-nums" }}>{money(h.total)}</div>
                </div>
              </div>
              <div style={{ fontSize: 12.5, color: T.textSub, marginTop: 10, lineHeight: 1.45, padding: "0 4px" }}>
                QuickBooks shows {money(hOn.qbTotal)} in total.{!calcOff && <> Its tax lines ({money(hOn.qbTax)}) and insurance lines ({money(hOn.qbIns)}) are left out and worked out from the dates instead.</>}
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginTop: 14, padding: "0 4px" }}>
                <span style={{ fontSize: 14, color: T.text }}>Work out taxes & insurance from the dates</span>
                <span style={segWrap}>
                  <button onClick={() => setCalcOff(false)} style={seg(!calcOff)}>Yes</button>
                  <button onClick={() => setCalcOff(true)} style={seg(calcOff)}>No — use QuickBooks</button>
                </span>
              </div>

              <div style={{ fontSize: 12, fontWeight: 700, color: T.textTert, letterSpacing: "0.05em", marginTop: 22, padding: "0 4px" }}>QUICKBOOKS HOLDING LINES{loading ? " · updating…" : ""}</div>
              {groupBlock("tax", "Taxes", calcOff ? "Counted" : "Left out — worked out from the dates")}
              {groupBlock("ins", "Insurance", calcOff ? "Counted" : "Left out — worked out from the dates")}
              {groupBlock("other", "Everything else", "Counted from QuickBooks")}
              <div style={{ fontSize: 12, color: T.textTert, marginTop: 12, padding: "0 4px", lineHeight: 1.45 }}>Tap a line to see the whole QuickBooks entry behind it. Wrong group? Tap Tax / Insurance / Other — the app remembers it for this property.</div>
              <button onClick={() => { setSrc("manual"); setTyped(String(Math.round(h.total))); }} style={{ marginTop: 8, minHeight: 44, border: "none", background: "none", color: T.blue, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit", padding: "0 4px" }}>Type my own number instead</button>
            </>
          )}
        </div>

        <div style={{ padding: "12px 20px calc(12px + env(safe-area-inset-bottom))", background: T.card, borderTop: `1px solid ${T.border}`, display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={onClose} style={{ minHeight: 44, padding: "0 20px", borderRadius: 12, border: "none", background: T.bg, color: T.textSub, fontSize: 15, cursor: "pointer", fontFamily: "inherit" }}>Cancel</button>
          <button onClick={save} style={{ minHeight: 44, padding: "0 26px", borderRadius: 12, border: "none", background: T.gold, color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Save</button>
        </div>
      </div>
    </div>
  );
}
