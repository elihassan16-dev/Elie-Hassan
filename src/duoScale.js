// 📱 iPhone Duo, open (Elie 11/29/26 — "the lettering is still way too big"):
// iOS gives the big unfolded screen few points for its size, so the app looked
// ~20% oversized. When an iPhone's screen is tablet-sized (open Duo), draw the
// whole page at 80% through the viewport scale — like zooming out a web page,
// so pop-ups, the bars and the safe areas all shrink together. Folded (a normal
// iPhone width) stays at 100%. Adds html.gs-duo while scaled. The first switch
// happens in index.html's <head> (before layout); this keeps it right on fold/unfold.
export const DUO_SCALE = 0.8;

function isBigIphone() {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (!/iPhone/.test(ua)) return false;
  const s = window.screen || {};
  return Math.min(s.width || 0, s.height || 0) >= 560;
}

// The <head> script in index.html may already have turned it on before the first layout.
let applied = typeof window !== "undefined" && window.__gsDuoK ? true : null;
const log = (msg) => { try { const k = "gs_duo_log"; const a = JSON.parse(sessionStorage.getItem(k) || "[]"); a.push(`${new Date().toLocaleTimeString()} ${msg}`); sessionStorage.setItem(k, JSON.stringify(a.slice(-8))); } catch { /* private mode */ } };
function apply() {
  let big = isBigIphone();
  // Sticky (Elie 12/8/26 — "it was small, then it blew up"): once on, only turn
  // it off when the page is clearly a folded-phone width again.
  if (applied && !big && window.innerWidth * DUO_SCALE >= 520) big = true;
  if (big === applied) return;
  log(`${big ? "80%" : "100%"} · screen ${screen.width}×${screen.height} · page ${window.innerWidth}×${window.innerHeight}`);
  applied = big;
  const meta = document.querySelector('meta[name="viewport"]');
  const k = big ? DUO_SCALE : 1;
  if (meta) meta.setAttribute("content", `width=device-width, initial-scale=${k}, minimum-scale=${k}, maximum-scale=${k}, viewport-fit=cover, user-scalable=no`);
  document.documentElement.classList.toggle("gs-duo", big);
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
