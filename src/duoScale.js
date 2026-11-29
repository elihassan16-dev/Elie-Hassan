// 📱 iPhone Duo, open (Elie 11/29/26 — "the lettering is still way too big"):
// iOS gives the big unfolded screen few points for its size, so the app looked
// ~20% oversized. When an iPhone's screen is tablet-sized (open Duo), draw the
// whole page at 80% through the viewport scale — like zooming out a web page,
// so pop-ups, the bars and the safe areas all shrink together. Folded (a normal
// iPhone width) stays at 100%. Adds html.gs-duo while scaled.
export const DUO_SCALE = 0.8;

function isBigIphone() {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (!/iPhone/.test(ua)) return false;
  const s = window.screen || {};
  return Math.min(s.width || 0, s.height || 0) >= 560;
}

let applied = null;
function apply() {
  const big = isBigIphone();
  if (big === applied) return;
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
