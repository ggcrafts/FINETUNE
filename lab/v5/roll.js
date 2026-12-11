// FineTune V5 lab — how the page scrolls with a mouse, down to the LED wall (from there on: steps.js). One turn of the wheel is
// one step: wherever the scroll stops, it settles on the next place that way. In the list, which is one project after another, the
// words go under the picture, the list has a needle that goes with the scroll, and the pointer says what a click does. (On a phone
// it all scrolls freely.)
import { BRANDS_AT, at, dwell, roll, smooth, viewportsForIndex } from "./timeline.js";
import { frameHeight } from "./framing.js";
import { t } from "./lang.js";

const PICTURE = 16 / 9;
export const IDLE = 110;   // ms without a wheel event: the gesture is over
const NUDGE = 60;   // px of scroll: less than this, and it goes back
export const MORE = 220;   // px of the wheel, on the way to a place: less than this does not send it on to the one after
const PULL = 4.4;   // how hard it is pulled to a project: 4.7 / PULL seconds, and it is all but there

const PLACES = 2;   // the stops before the first project: the hero, and the reel all over the view

/** scrolls there (px): starts as fast as the scroll already goes (speed: px a second), and slows down into it */
export function glide(lenis, to, unit, speed) {
  const far = to - lenis.animatedScroll;
  if (Math.abs(far) < 2) return;
  const pull = PULL / (1 + 0.28 * Math.max(0, Math.abs(far) / (unit * 0.8) - 1)), lasts = 8 / pull;
  const push = pull - Math.max(-pull, Math.min(pull, speed / far));
  const at = (s) => 1 - (1 + push * s) * Math.exp(-pull * s), end = at(lasts);
  lenis.scrollTo(to, { programmatic: false, duration: lasts, easing: (t) => at(t * lasts) / end });
}

/**
 * state: the page's (main.js). p: where the pointer is (chip.js). free(): the list is on show, and nothing over it. unit(): a viewport in px.
 * open(i): opens a project. end(): where the LED wall is (viewports); beyond(): is it there already, or on its way? off: none of this
 */
export function createRoll({ root, lenis, state, unit, p, free, open, end, beyond, off }) {
  if (off) return { on: false, update: () => "", click: () => false, lay() {}, go: () => false };
  const $ = (s) => document.querySelector(s);
  const cap = $(".caption"), index = $(".index");
  root.classList.add("rolls");

  // ---- where the picture in focus is in the window ----
  const pic = { x: 0, y: 0, w: 0, h: 0, dx: 0, dy: 0 }, lean = { x: 0, y: 0 };
  function lay() {
    const W = innerWidth, H = innerHeight, portrait = W < H;
    pic.h = H / frameHeight(W / H); pic.w = pic.h * PICTURE;
    pic.x = (portrait ? 0.5 : 0.585) * W - pic.w / 2; pic.y = (portrait ? 0.4 : 0.5) * H - pic.h / 2;
    root.style.setProperty("--pic-x", `${pic.x.toFixed(1)}px`); root.style.setProperty("--pic-w", `${pic.w.toFixed(1)}px`);
    root.style.setProperty("--pic-b", `${(pic.y + pic.h).toFixed(1)}px`);
  }

  // ---- it settles ----
  /** where, in viewports, from the top */
  const stops = () => [0, at("dive", 1), ...Array.from({ length: state.count }, (_, i) => viewportsForIndex(i, state.count)), ...BRANDS_AT, end()];
  let timer = 0, way = 0, was = 0, speed = 0, goal = -1, since = 0; // (speed: in px a second; goal: the place it is on its way to, −1: none)
  function travel(v) {
    const y = v * unit();
    if (Math.abs(y - lenis.animatedScroll) < 2) return;
    goal = v; since = performance.now();
    if (calm()) lenis.scrollTo(y, { immediate: true, force: true }); else glide(lenis, y, unit(), speed);
  }
  /** to a project */
  function go(i) {
    if (!free()) return false;
    travel(viewportsForIndex(i, state.count));
    return true;
  }
  function settle() {
    const d = way;
    way = timer = 0;
    if (!free()) return;
    const v = lenis.targetScroll / unit(), S = stops(), last = S.at(-1), nudge = NUDGE / unit();
    if (v >= last || (d > 0 && v >= last - 0.5)) return; // (steps.js takes it from here)
    if (goal >= 0 && Math.abs(d) < MORE && d * (goal * unit() - lenis.animatedScroll) > 0) return travel(goal);
    travel(d > 0 ? S.find((s) => s >= v - nudge) : S.findLast((s) => s <= v + nudge) ?? 0);
  }
  addEventListener("wheel", (e) => {
    if (e.ctrlKey || !free()) return;
    way += e.deltaY;
    clearTimeout(timer);
    timer = setTimeout(settle, IDLE);
  }, { passive: true });
  addEventListener("keydown", (e) => {
    if (!free() || e.target.closest?.("input,textarea,dialog") || e.altKey || e.ctrlKey || e.metaKey) return;
    const step = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, " ": e.target.closest?.("a,button") ? 0 : e.shiftKey ? -1 : 1 }[e.key];
    if (step) {
      const v = lenis.targetScroll / unit(), S = stops(), far = 0.02;
      if (step > 0 ? beyond() : v > S.at(-1) + far) return;
      const to = step > 0 ? S.findIndex((s) => s > v + far) : S.findLastIndex((s) => s < v - far);
      if (to < 0) return;
      e.preventDefault(); travel(S[to]);
      if (index.contains(document.activeElement)) index.querySelectorAll("button")[to - PLACES]?.focus({ preventScroll: true });
    } else if (e.key === "Enter" && root.classList.contains("sel-on") && document.activeElement === document.body && state.active > 0) open(state.active);
  });

  // ---- the pointer ----
  /** what is under it: { to: a project, open: it is the one in focus } or null */
  function under() {
    const i = state.slot, n = state.count;
    if (!free() || !root.classList.contains("sel-on") || i < 0 || i >= n) return null;
    const x = (p.x - pic.x - pic.dx) / pic.w, y = (p.y - pic.y - pic.dy) / pic.h;
    if (x < 0 || x > 1) return null;
    if (y >= 0 && y <= 1) return i > 0 && !state.items[i].soon ? { to: i, open: true } : null;
    if (x < 0.08 || x > 0.92) return null;
    if (y < -0.04 && i > 0) return { to: i - 1 };
    return y > 1.3 && i < n - 1 ? { to: i + 1 } : null;
  }
  /** a click in the list: did it do something? */
  function click(e) {
    p.x = e.clientX; p.y = e.clientY;
    const it = under();
    if (!it) return false;
    if (it.open) open(it.to); else go(it.to);
    return true;
  }

  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** returns what a click there does, in words */
  function update(v, dt) {
    if (dt > 0) speed = ((v - was) * unit()) / dt;
    was = v;
    if (goal >= 0 && (performance.now() - since > 2000 || Math.abs(goal - v) < 0.28)) goal = -1; // (as good as there)
    // (the view leans after the pointer: scene.js, layout)
    const lag = 1 - Math.exp(-dt * 3.5), leans = !calm();
    lean.x += ((leans ? state.px : 0) - lean.x) * lag; lean.y += ((leans ? state.py : 0) - lean.y) * lag;
    pic.dx = -lean.x * pic.h * 0.25; pic.dy = lean.y * pic.h * (lean.y > 0 ? 0.12 : 0.173); // (the foot of the window is near)
    const n = state.count, r = Math.min(n, Math.max(0, roll(v, n))), k = Math.min(n - 1, Math.round(r)), d = (r <= n - 1 ? dwell(r) : r) - k;
    // the words leave and come with their picture
    if (state.slot < n) {
      const far = Math.abs(d);
      cap.style.setProperty("--near", (1 - smooth(0.12, 0.4, far)).toFixed(3));
      cap.style.transform = `translate3d(${pic.dx.toFixed(1)}px,${(-d * 150 + pic.dy).toFixed(1)}px,0)`;
    } else cap.style.transform = "";
    index.style.setProperty("--at", Math.min(n - 1, r <= n - 1 ? dwell(r) : r).toFixed(3));
    const it = p.over && performance.now() - p.at < 2200 && !root.hasAttribute("data-play") && (Math.abs(d) < 0.3) ? under() : null;
    return !it ? "" : it.open ? `${t("Open case")} →` : `${state.items[it.to].short} ${it.to < k ? "↑" : "↓"}`;
  }

  lay();
  return { on: true, update, click, lay, go };
}
