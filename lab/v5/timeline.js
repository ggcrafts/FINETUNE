// FineTune V5 lab — scroll timeline shared by the page (HTML overlay) and the render worker (3D).
// Scroll is measured in "viewports" (scrollY / innerHeight). The page is a sequence of stages;
// each stage owns a stretch of scroll and both sides read the same numbers, so text and 3D stay in step.

export const STAGES = [
  { id: "reel", length: 0.15 },  // the hero: the projector set, the reel on its screen, title beside it
  { id: "dive", length: 1.0 },  // the camera goes into the projected picture until it fills the view
  { id: "shrink", length: 0.7 }, // and pulls back: the reel is now the first screen of the list
  { id: "work", length: 4.2 },   // the arc of screens rolls by (one step per case)
  { id: "turn", length: 0.55 },  // the last one leaves, and the way down past the brands begins
  { id: "index", length: 1.32 },  // the brands, on TVs among the cables
  { id: "core", length: 1.5 },   // everything behind the list runs together, down to the computer with the brain
  { id: "wall", length: 0.9 },   // the LED wall, which that computer feeds: it asks to be clicked (steps.js)
  { id: "skills", length: 2.4 },  // the wall tunes in to one skill after another
  { id: "contact", length: 1.3 }, // the contact text, and the card on the LED wall
  { id: "tail", length: 0.3 },
];

export let TOTAL = 0;
function lay() {
  TOTAL = 0;
  for (const s of STAGES) { s.start = TOTAL; TOTAL += s.length; s.end = TOTAL; }
}
lay();

const byId = Object.fromEntries(STAGES.map((s) => [s.id, s]));
/** a point inside a stage, in viewports: at("shrink", 0.5) = halfway through the shrink */
export const at = (id, f = 0) => byId[id].start + f * byId[id].length;

/** On a touch screen there is nothing to click on the LED wall, and more to see on the way to it: the view rests on the brain,
 *  and then goes round to the wall with the finger. (Both sides have to be told, before anything else.) */
export function forTouch() { byId.wall.length = 1.5; lay(); }
/** where, in the "wall" stage, a tall view leaves the brain, and where it gets to the front of the wall */
export const AROUND = { touch: [0.2, 0.95], click: [0.02, 0.46] };

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** 0..1 progress of `v` (viewports) inside stage `id`. */
export function local(v, id) {
  const s = byId[id];
  return clamp01((v - s.start) / s.length);
}

/** Continuous position along the list of `count` screens (0 = first screen, n-1 = last, n = the index). */
export function roll(v, count) {
  return local(v, "work") * Math.max(0, count - 1) + local(v, "turn");
}

// How fast the view goes down the cables, in their units (tower.js): behind the list (from a project to the next, a viewport
// of scroll), and past the brands. It speeds up from one to the other in the "turn".
export const PACE = { list: 0.8, brands: 3.1 };
/** how far down it has gone since the list ended, up to where the brands do */
export function drop(v) {
  const { start, length } = byId.turn, x = Math.max(0, Math.min(v, byId.index.end) - start), a = Math.min(x, length);
  return PACE.list * a + ((PACE.brands - PACE.list) * a * a) / (2 * length) + PACE.brands * (x - a);
}
export const DROP = drop(Infinity);

/** where the scroll rests among the brands */
export const BRANDS_AT = [at("index", 0.2), at("index", 0.83)];
// The way from the brands to the computer is measured as if it took this many viewports (scene.js): the stage is shorter,
// and all of it goes by that much faster.
export const FASTER = 2.8 / byId.core.length;
/** how far along it, so measured (less than 0: not there yet) */
export const beyond = (v) => (v - byId.core.start) * FASTER;

/** the same place, held back where a screen is in the middle (roll.js) */
export const dwell = (r, hold = 0.7) => r - (hold * Math.sin(2 * Math.PI * r)) / (2 * Math.PI);

/** Scroll position (viewports) that centres screen `i` — used by the index links. */
export function viewportsForIndex(i, count) {
  const w = byId.work;
  if (i <= 0) return byId.shrink.end;
  return w.start + (i / Math.max(1, count - 1)) * w.length;
}

/** what the LED wall shows (led-wall.js): 0–3 a skill, 4 the card, 5 the invitation (over its show), 6 nothing, all dark */
export const CARD_PAGE = 4, START_PAGE = 5, DARK_PAGE = 6;

/** Scroll position (viewports) of step `k` of `n` in stage `id` (the skills). */
export const stepAt = (id, k, n) => at(id, (k + 0.5) / Math.max(1, n));
/** which of those steps it is on, and how far through it (0..1) */
export function stepOf(v, id, n) {
  const x = local(v, id) * n, k = Math.min(Math.max(0, n - 1), Math.floor(x));
  return { k, f: Math.min(1, x - k) };
}

/** Damped approach, frame-rate independent (same idea as THREE.MathUtils.damp). */
export const damp = (x, y, lambda, dt) => x + (y - x) * (1 - Math.exp(-lambda * dt));
