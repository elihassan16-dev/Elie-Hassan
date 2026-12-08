// 📱 iPhone Duo, open (Elie 11/29/26 — "the lettering is still way too big"):
// iOS gives the big unfolded screen few points for its size, so the app looked
// ~20% oversized. When an iPhone's screen is tablet-sized (open Duo), draw the
// whole page at 80% through the viewport scale — like zooming out a web page,
// so pop-ups, the bars and the safe areas all shrink together. Folded (a normal
// iPhone width) stays at 100%. Adds html.gs-duo while scaled. The first switch
// happens in index.html's <head> (before layout); this keeps it right on fold/unfold.
export const DUO_SCALE = 0.9; // Elie 12/8/26: 80% was a bit too small

// The Duo reports its FOLDED screen in window.screen even when open (Elie's
// 📐 line 12/8/26: screen 466×678, page 669×951) — so decide from the page
// itself, in real points (page size × the scale we applied).
const isIphone = () => typeof navigator !== "undefined" && /iPhone/.test(navigator.userAgent || "");
export function duoDecide(wPts, hPts, on) {
  if (on) return !(wPts < 520 || (wPts < 720 && hPts < 520)); // stay on (keyboard shrinks height) until clearly folded
  return Math.min(wPts, hPts) >= 560; // open Duo: 669×951 or 951×669; regular iPhones max out at ~440 wide
}

// The <head> script in index.html may already have turned it on before the first layout.
let applied = typeof window !== "undefined" && window.__gsDuoK ? true : null;
const log = (msg) => { try { const k = "gs_duo_log"; const a = JSON.parse(sessionStorage.getItem(k) || "[]"); a.push(`${new Date().toLocaleTimeString()} ${msg}`); sessionStorage.setItem(k, JSON.stringify(a.slice(-8))); } catch { /* private mode */ } };
function apply() {
  if (!isIphone()) return;
  const k = applied ? DUO_SCALE : 1;
  const w = window.innerWidth * k, h = window.innerHeight * k;
  const big = duoDecide(w, h, !!applied);
  if (big === !!applied && applied !== null) return;
  if (!big && applied === null) { applied = false; return; }
  log(`${big ? "90%" : "100%"} · page ${Math.round(w)}×${Math.round(h)}pt`);
  applied = big;
  const meta = document.querySelector('meta[name="viewport"]');
  const kk = big ? DUO_SCALE : 1;
  if (meta) meta.setAttribute("content", `width=device-width, initial-scale=${kk}, minimum-scale=${kk}, maximum-scale=${kk}, viewport-fit=cover, user-scalable=no`);
  document.documentElement.classList.toggle("gs-duo", big);
  window.__gsDuoK = big ? DUO_SCALE : 0;
  // Let layouts re-measure once the new scale is in.
  setTimeout(() => { try { window.dispatchEvent(new Event("resize")); } catch { /* old browsers */ } }, 60);
}

export function initDuoScale() {
  if (typeof window === "undefined") return;
  try {
    apply();
    const again = () => { apply(); setTimeout(apply, 300); };
    window.addEventListener("resize", again);
    window.addEventListener("orientationchange", again);
  } catch { /* never block the app */ }
}

// Open Duo standing up = the big-phone layout even though it's now wider than 768.
export const duoPortrait = () =>
  typeof document !== "undefined" && document.documentElement.classList.contains("gs-duo") && window.innerHeight > window.innerWidth;
export const duoOn = () => typeof document !== "undefined" && document.documentElement.classList.contains("gs-duo");
