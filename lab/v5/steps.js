// FineTune V5 lab — the end of the page goes by clicks on the LED wall: its invitation, the four skills, the contact. A click
// sets off the wall (led-wall.js, BLASTS), which brings the next. The scroll does it too, one turn of the wheel at a time.
import { CARD_PAGE, START_PAGE, at, easeInOut, smooth, stepAt, stepOf } from "./timeline.js";
import { glide, MORE } from "./roll.js";
import { IDLE, wheelDelta } from "./gesture.js";
import { calm } from "./quality.js";
import { t } from "./lang.js";

const ONE = 1.2, LAST = 2.6; // seconds from one to the next; to the contact, which waits for the brain to cool down
const AGAIN = 600;           // ms before another click counts
const HOLD = 900;            // ms before the wheel goes on to the one after

/** state: the page's (main.js), with onWall: is the pointer on the wall. unit(): a viewport in px. names(): the skills'. free(): nothing
 *  is over it. press(): sets the wall off. wheel: does the scroll stop at each? touch: it is all done by scrolling, without the invitation */
export function createSteps({ lenis, state, unit, names, free, press, wheel, touch }) {
  const stops = () => { const n = names().length; return n ? [at("wall", touch ? 0.16 : 0.5), ...names().map((_, k) => stepAt("skills", k, n)), at("contact", 0.95)] : []; };
  let goal = -1, until = 0, last = -AGAIN, moved = -HOLD, cold = -1e5; // (goal: the step it is on its way to, −1: none; moved: when it set off, or got to the invitation; cold: when the brain began to cool down)

  /** the step it is at (−1: not there yet) */
  function here() {
    const v = state.v, n = names().length;
    if (goal >= 0 || !n) return goal;
    return v > at("contact", 0.1) ? n + 1 : v > at("skills") ? 1 + stepOf(v, "skills", n).k : v > at("wall", 0.1) ? 0 : -1;
  }
  function to(i, speed = null) {
    const y = stops()[i] * unit(), n = names().length, lasts = i > n ? LAST : ONE;
    if (i > n && here() === n) cold = performance.now();
    if (goal !== i) moved = performance.now();
    goal = i; until = performance.now() + lasts * 1000 + 400;
    if (calm()) lenis.scrollTo(y, { immediate: true, force: true });
    else if (speed !== null) glide(lenis, y, unit(), speed);
    else lenis.scrollTo(y, { duration: lasts, easing: easeInOut, force: true });
  }
  /** the wall has been clicked */
  function next() {
    const i = here();
    if (i < 0 || i > names().length || !free() || performance.now() - last < AGAIN) return;
    last = performance.now();
    to(i + 1);
  }

  // ---- the wheel ----
  let timer = 0, way = 0, low = -1, high = 0, was = 0, speed = 0; // (low, high: as far as this turn of it goes, in steps)
  function settle() {
    const d = way, S = stops(), v = lenis.targetScroll / unit(), n = S.length - 1;
    way = timer = 0;
    if (!free() || n < 0 || v < S[0] - 0.5 || v > S[n] || (v < S[0] && d < 0)) return;
    if (v < S[0]) return to(0, speed);
    if (goal >= 0 && Math.abs(d) < MORE && d * (S[goal] - lenis.animatedScroll / unit()) > 0) return to(goal, speed);
    let i = 0;
    while (i < n - 1 && S[i + 1] <= v) i++;
    const x = i + (v - S[i]) / (S[i + 1] - S[i]);
    to(Math.max(0, Math.min(n, d > 0 ? Math.ceil(x - 0.03) : Math.floor(x + 0.03))), speed);
  }
  if (wheel) addEventListener("wheel", (e) => {
    if (e.ctrlKey || !free() || !stops().length) return;
    const S = stops(), v = lenis.targetScroll / unit();
    if (!timer) {
      const i = goal < 0 && state.v < S[0] - 0.02 ? -1 : here();
      low = i - 1; high = i >= 0 && performance.now() - moved < HOLD ? i : i + 1;
    }
    const dy = wheelDelta(e, false); // (in px, whatever unit the browser counts in)
    way += dy;
    clearTimeout(timer);
    timer = setTimeout(settle, IDLE);
    const edge = dy > 0 ? (v > S[high] ? high : -1) : v < S[low] ? low : -1;
    if (edge >= 0) lenis.scrollTo(S[edge] * unit(), { programmatic: false });
  }, { passive: true });
  // ---- a finger: one swipe = one step (from the brain to the contact), and a fling from above stops at the brain ----
  let finger = false, mine = false, y0 = 0, v0 = 0, dir = 0, i0 = 0, caught = 0;
  const nearest = (v) => { const S = stops(); let k = 0; S.forEach((s, j) => { if (Math.abs(s - v) < Math.abs(S[k] - v)) k = j; }); return k; };
  if (touch) {
    addEventListener("touchstart", (e) => {
      finger = true; mine = false; dir = 0;
      const S = stops();
      if (!S.length || !free() || e.touches.length > 1) return;
      const v = lenis.animatedScroll / unit();
      if (v < S[0] - 0.12 || v > S.at(-1) + 0.03) return;
      mine = true; y0 = e.touches[0].clientY; v0 = v; i0 = goal >= 0 ? goal : nearest(v);
    }, { passive: true });
    addEventListener("touchmove", (e) => {
      if (!mine) return;
      const dy = y0 - e.touches[0].clientY, S = stops(); // (more than 0: down the page)
      if (!dir) {
        if (!dy) { if (e.cancelable) e.preventDefault(); return; } // (the first move decides: a browser that has begun to scroll no longer lets it be stopped)
        dir = Math.sign(dy);
        // out of it as before: up from the brain, down from the contact
        if ((dir < 0 && i0 === 0 && v0 <= S[0] + 0.03) || (dir > 0 && i0 === S.length - 1)) { mine = false; return; }
      }
      if (e.cancelable) e.preventDefault();
      const lo = S[Math.max(0, i0 - 1)], hi = S[Math.min(S.length - 1, i0 + 1)];
      goal = -1;
      lenis.scrollTo(Math.min(hi, Math.max(lo, v0 + dy / unit())) * unit(), { immediate: true, force: true });
    }, { passive: false });
    const end = (e) => {
      finger = e.touches?.length > 0;
      if (!mine) return;
      mine = false;
      if (!dir) return;
      const v = lenis.animatedScroll / unit(), S = stops(), far = Math.abs(v - v0) * unit();
      to(Math.max(0, Math.min(S.length - 1, far > 36 ? i0 + dir : i0)));
    };
    addEventListener("touchend", end, { passive: true });
    addEventListener("touchcancel", end, { passive: true });
  }
  /** a fling let go above the brain (or under the contact) would carry the page past the steps: it stops there */
  function catchFling(v) {
    const S = stops();
    if (!touch || finger || mine || goal >= 0 || !S.length || lenis.isScrolling !== "native" || Math.abs(v - was) > 0.4 || performance.now() - caught < 800) return; // (a jump is not a fling)
    const k = was < S[0] && v >= S[0] ? 0 : was > S.at(-1) && v <= S.at(-1) ? S.length - 1 : -1;
    if (k < 0) return;
    caught = performance.now();
    const html = document.documentElement;
    html.style.overflow = "hidden"; // (that is what ends the fling)
    requestAnimationFrame(() => { html.style.overflow = ""; to(k); });
  }

  addEventListener("keydown", (e) => {
    const i = here();
    if (i < 0 || !free() || e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.("input,textarea,dialog")) return;
    const control = e.target.closest?.("a,button");
    const step = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1, " ": control ? 0 : e.shiftKey ? -1 : 1, Enter: control ? 0 : 1 }[e.key];
    if (!step || i + step < 0 || i + step > names().length + 1) return;
    e.preventDefault();
    if (step > 0) { press(); next(); } else to(i - 1);
  });

  return {
    next, here,
    get on() { return goal; },
    /** 0..1: has it cooled down? (the contact comes after that) */
    get cooled() { return calm() ? 1 : smooth(2300, 3100, performance.now() - cold); },
    stop: (i) => stops()[i] ?? at("wall", 0.5),
    /** what the wall shows */
    page() { const i = here(), n = names().length; return i < 0 || (!i && touch) ? -1 : !i ? START_PAGE : i > n ? CARD_PAGE : i - 1; },
    /** does a click there go on to the next? */
    get can() { const i = here(); return state.onWall && i >= 0 && i <= names().length && free() && performance.now() - last > 900; },
    /** what that is, in words (the invitation has its own) */
    says() { const i = here(); return i > 0 ? `${names()[i] || t("Contact")} →` : ""; },
    update(v, dt) {
      if (dt > 0) speed = ((v - was) * unit()) / dt;
      catchFling(v);
      if (was < at("wall", 0.46) && v >= at("wall", 0.46)) moved = performance.now();
      was = v;
      if (goal >= 0 && (Math.abs(v - stops()[goal]) < 0.004 || performance.now() > until) && !timer) goal = -1;
    },
  };
}
