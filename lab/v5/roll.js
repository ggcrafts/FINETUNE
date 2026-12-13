// FineTune V5 lab — how the page scrolls with a mouse, down to the LED wall (from there on: steps.js). One turn of the wheel is
// one step (gesture.js): it sets off to the next place that way at its first event, and the rest of that turn does not scroll the
// page; a small turn that does not get that far settles back. In the list, which is one project after another, the
// words go under the picture, the list has a needle that goes with the scroll, and the pointer says what a click does. (On a phone
// it all scrolls freely.)
import { BRANDS_AT, at, dwell, roll, smooth, viewportsForIndex } from "./timeline.js";
import { frameHeight, listPictureY } from "./framing.js";
import { t } from "./lang.js";
import { AGAIN, createGesture } from "./gesture.js";
import { calm } from "./quality.js";

const PICTURE = 16 / 9;
const NUDGE = 60;   // px of the wheel: less than this, and it goes back
export const MORE = 220;   // px of the wheel, on the way to a place: less than this does not send it on to the one after
const PULL = 4.4;   // how hard it is pulled to a project: 4.7 / PULL seconds, and it is all but there
const START = 1.4;  // from rest, a travel sets off at least this fast (of the way, a second): it does not creep out of a stop

const PLACES = 1;   // the stops before the first project: the hero (the dive into the projection is the way from it, not a stop)

/** scrolls there (px): starts as fast as the scroll already goes (speed: px a second), or as `floor` says, and slows down into it.
 *  done(): it got there */
export function glide(lenis, to, unit, speed, floor = 0, done = undefined) {
  const far = to - lenis.animatedScroll;
  if (Math.abs(far) < 2) return;
  if (floor) speed = Math.sign(far) * Math.max(speed * Math.sign(far), floor * Math.abs(far));
  const pull = PULL / (1 + 0.28 * Math.max(0, Math.abs(far) / (unit * 0.8) - 1)), lasts = 8 / pull;
  const push = pull - Math.max(-pull, Math.min(pull, speed / far));
  const at = (s) => 1 - (1 + push * s) * Math.exp(-pull * s), end = at(lasts);
  lenis.scrollTo(to, { programmatic: false, duration: lasts, easing: (t) => at(t * lasts) / end, onComplete: done });
}

const DIVE = at("dive", 1); // (viewports) the end of the dive: the projection fills the window
const HOLD = 0.6;  // s: a glide down across it drifts through the full projection this long before it pulls back to the list
/** a glide down from the hero across the end of the dive (glide(), with the same start): it slows into the full projection, drifts
 *  through it for about HOLD s, then goes on and slows down into `to`. Still one gesture and no stop: only the timing changes */
function diveGlide(lenis, to, unit, speed, done) {
  const a = lenis.animatedScroll, b = to, d = 0.025 * unit, m0 = DIVE * unit - d, m1 = DIVE * unit + d, drift = (m1 - m0) / HOLD;
  const t1 = Math.min(0.8, Math.max(0.4, (m0 - a) / (unit * 1.5))), t3 = Math.min(1.2, Math.max(0.6, ((b - m1) / unit) * 1.4));
  const v0 = Math.min(2.5 * (m0 - a) / t1, Math.max(speed, START * (b - a))); // (px a second; under 3x the mean, so it never runs back)
  const herm = (s, p0, p1, w0, w1, T) => { const s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * T * w0 + (-2 * s3 + 3 * s2) * p1 + (s3 - s2) * T * w1; };
  const lasts = t1 + HOLD + t3;
  const pos = (s) => s < t1 ? herm(s / t1, a, m0, v0, drift, t1) : s < t1 + HOLD ? m0 + (s - t1) * drift : herm((s - t1 - HOLD) / t3, m1, b, drift, 0, t3);
  lenis.scrollTo(to, { programmatic: false, duration: lasts, easing: (t) => (pos(t * lasts) - a) / (b - a), onComplete: done });
}

/** where the picture in focus of the list is in the window, as the renderer frames it (scene.js: on a tall window the camera
 *  stands lower, so the picture is above the middle: framing.js, listPictureY); the page lays words round it. { x, y, w, h } in px */
export function layPicture(root) {
  const W = innerWidth, H = innerHeight, portrait = W < H;
  const h = H / frameHeight(W / H), w = h * PICTURE, x = (portrait ? 0.5 : 0.585) * W - w / 2, y = listPictureY(W, H) * H - h / 2;
  root.style.setProperty("--pic-x", `${x.toFixed(1)}px`); root.style.setProperty("--pic-w", `${w.toFixed(1)}px`);
  root.style.setProperty("--pic-b", `${(y + h).toFixed(1)}px`);
  return { x, y, w, h };
}

/**
 * state: the page's (main.js). p: where the pointer is (chip.js). free(): the list is on show, and nothing over it. unit(): a viewport in px.
 * open(i): opens a project. end(): where the LED wall is (viewports); beyond(): is it there already, or on its way? off: none of this
 */
export function createRoll({ root, lenis, state, unit, p, free, open, end, beyond, off }) {
  if (off) { // (where the picture is, the page still wants to know: the words under it on a phone)
    const lay = () => { layPicture(root); };
    lay();
    return { on: false, update: () => "", click: () => false, lay, go: () => false, holds: () => false };
  }
  const $ = (s) => document.querySelector(s);
  const cap = $(".caption"), index = $(".index");
  root.classList.add("rolls");

  // ---- where the picture in focus is in the window ----
  const pic = { x: 0, y: 0, w: 0, h: 0, dx: 0, dy: 0 }, lean = { x: 0, y: 0 };
  function lay() { Object.assign(pic, layPicture(root)); }

  // ---- it settles ----
  /** where, in viewports, from the top */
  const stops = () => [0, ...Array.from({ length: state.count }, (_, i) => viewportsForIndex(i, state.count)), ...BRANDS_AT, end()];
  let was = 0, speed = 0, toward = -1, since = -1e9, way = 0; // (speed: in px a second; toward: the place it is on its way to, −1: none; since, way: when it set off, and which way)
  function travel(v) {
    const y = v * unit();
    if (Math.abs(y - lenis.animatedScroll) < 2) return;
    toward = v; since = performance.now(); way = Math.sign(y - lenis.animatedScroll);
    const done = () => { if (toward === v) toward = -1; };
    const dives = way > 0 && lenis.animatedScroll < (DIVE - 0.1) * unit() && v > DIVE + 0.1; // (down from the hero, past the full projection)
    if (calm()) { lenis.scrollTo(y, { immediate: true, force: true }); toward = -1; } else if (dives) diveGlide(lenis, y, unit(), speed, done); else glide(lenis, y, unit(), speed, START, done);
  }
  /** to a project */
  function go(i) {
    if (!free()) return false;
    travel(viewportsForIndex(i, state.count));
    return true;
  }
  /** one turn of the wheel: on to the next place that way, at once. Counted from where it is going, if it is on its way: a second
   *  turn that soon (AGAIN) after the first is the same intention, and keeps the place; later, it goes one further */
  function step(dir, e, began) {
    const S = stops(), last = S.at(-1), here = lenis.animatedScroll / unit(), from = toward >= 0 ? toward : here;
    if (here > last + 0.02 || (dir > 0 && (from >= last - 0.02 || (toward < 0 && here >= last - 0.5)))) return; // (past the wall, or down onto it: steps.js takes it from here; up from the wall is still the list's)
    e.preventDefault(); // (with reduced motion the browser itself would scroll on)
    if (way === dir && began - since < AGAIN) return; // (with reduced motion, where it is there at once, as well)
    const to = dir > 0 ? S.find((s) => s > from + 0.02) : S.findLast((s) => s < from - 0.02);
    if (to !== undefined) travel(to);
  }
  /** a turn too small to step: the page goes back to the place it was on (or on to the next one that way, if it got near it) */
  function settle(d, stepped) {
    if (stepped || toward >= 0 || !free()) return;
    const v = lenis.targetScroll / unit(), S = stops(), last = S.at(-1), nudge = NUDGE / unit();
    if (v >= last || (d > 0 && v >= last - 0.5)) return; // (steps.js takes it from here)
    travel(d > 0 ? S.find((s) => s >= v - nudge) : S.findLast((s) => s <= v + nudge) ?? 0);
  }
  const turn = createGesture({ on: () => free(), start: NUDGE, step, end: settle, sideways: false }); // (the list goes down, as the page does)
  /** while a turn that has stepped goes on, or the list is on its way to a place, the wheel does not also scroll the page (main.js, Lenis) */
  const holds = (e) => e.type === "wheel" && !e.ctrlKey && free() && (toward >= 0 || (turn.busy && lenis.targetScroll / unit() < stops().at(-1) - 0.02));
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
    } else if (e.key === "Enter" && root.classList.contains("sel-on") && document.activeElement === document.body && state.active >= 0) {
      e.preventDefault(); // (else the same key goes on to the player, once it is open, and presses its Close)
      open(state.active);
    }
  });

  // ---- the pointer ----
  /** what is under it: { to: a project, open: it is the one in focus } or null */
  function under() {
    const i = state.slot, n = state.count;
    if (!free() || !root.classList.contains("sel-on") || i < 0 || i >= n) return null;
    const x = (p.x - pic.x - pic.dx) / pic.w, y = (p.y - pic.y - pic.dy) / pic.h;
    if (x < 0 || x > 1) return null;
    // (the reel plays, when there is a film of it)
    if (y >= 0 && y <= 1) return (i > 0 && !state.items[i].soon) || (i === 0 && state.items[0].films?.length) ? { to: i, open: true } : null;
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

  /** returns what a click there does, in words */
  function update(v, dt) {
    if (dt > 0) speed = ((v - was) * unit()) / dt;
    was = v;
    if (toward >= 0 && (performance.now() - since > 4000 || Math.abs(lenis.targetScroll - toward * unit()) > 2)) toward = -1; // (something else took the scroll)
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
    return !it ? "" : it.open ? (it.to === 0 ? `${t("Watch reel")} ▶` : `${t("Open case")} →`) : `${state.items[it.to].short} ${it.to < k ? "↑" : "↓"}`;
  }

  lay();
  return { on: true, update, click, lay, go, holds };
}
