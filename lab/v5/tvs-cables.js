// FineTune V5 lab — what the TVs with the brands hang by, all the way down (tvs.js): the steel line and the cable of each
// one, the wiring from one to the next, what hangs under them, vines that run the whole way down between them, and a few that
// cross from side to side. They are the same cables as those of the screens behind (tower-cables.js), in the same space.
//
// No cable goes through a TV: each is of those that pass behind all of them, or of those that pass in front (`clear`), and
// none of these over a picture, from wherever it is seen (`covers`).

import * as THREE from "three/webgpu";
import { weaver } from "./tower-cables.js";

const ROOM = 0.15; // how far from a TV a cable stays (they all swing, and not together)
const ease = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * sets: { x, y, z, s, ph, apex: where its sling ends, box: a THREE.Box3 that it is all in, sling left out }, from the top
 * down; tan: of half the lens, aspect: of the view; lean: for a phone, only some of them. Gives the geometry.
 */
export function hangAll(sets, { tan, aspect }, rnd, high, lean) {
  const rr = (a, b) => a + (b - a) * rnd(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const weave = weaver(high ? 6 : 4), step = high ? 1 : lean ? 0.8 : 0.6, soft = lean ? 1 : 0.5; // (soft: how long a cable takes to get out of the way)
  const line = (n, f) => { const m = Math.max(4, Math.round(n * step)); return Array.from({ length: m + 1 }, (_, i) => f(i / m)); };
  const STEEL = [0.5, 0.5, 0.52], DARK = [0.28, 0.28, 0.29], RUBBER = [0.5, 0.5, 0.52];
  const tone = () => { const k = rnd(); return k < 0.6 ? RUBBER : k < 0.75 ? [1, 0.13, 0.1] : k < 0.88 ? [1, 0.66, 0.12] : [0.12, 0.7, 0.75]; };
  const LEVER = 3.4, small = Math.min(1, Math.max(0.55, aspect * tan * 2)); // (on a phone it is all closer, and thinner)

  /** the points of a cable, moved out of the way of every TV: to behind it (side −1) or in front of it (side 1; or that by TV). `but`: not of this one */
  function clear(pts, side, but) {
    for (const p of pts) for (const o of sets) {
      if (o === but) continue;
      const far = Math.hypot(Math.max(o.box.min.x - p.x, 0, p.x - o.box.max.x), Math.max(o.box.min.y - p.y, 0, p.y - o.box.max.y));
      const k = 1 - ease(ROOM, ROOM + soft, far);
      if (k > 0) p.z += (((side.get?.(o) ?? side) < 0 ? Math.min(p.z, o.box.min.z - ROOM) : Math.max(p.z, o.box.max.z + ROOM)) - p.z) * k;
    }
    return pts;
  }
  const behind = (pts, but) => clear(pts, -1, but);
  /** whether a cable is seen over the face of a TV, from any of the places the view goes by it */
  function covers(pts) {
    return sets.some((o) => {
      const z = o.box.max.z - 0.12 * o.s, reach = tan * -z, near = pts.filter((p) => p.z > z && Math.abs(p.y - o.y) < reach + o.s);
      for (let c = -1; c <= 1; c += 0.1) for (const x of [-0.25, 0, 0.25]) { // (the mouse moves it sideways)
        const y = o.y + c * reach;
        if (near.some((p) => Math.abs(x + ((p.x - x) * z) / p.z - o.x) < 0.42 * o.s && Math.abs(y + ((p.y - y) * z) / p.z - o.y) < 0.46 * o.s)) return true;
      }
      return false;
    });
  }
  /** in front of the TVs, if it covers none of them; or behind */
  const before = (pts, sides = 1) => {
    const front = clear(pts.map((p) => p.clone()), sides);
    return covers(front) || front.some((p) => sets.some((o) => o.box.containsPoint(p))) ? behind(pts) : front;
  };
  const cable = (pts, r, sway, col = tone(), tech = 0) => weave.cable(pts, r, sway, col, tech, rnd());
  /** between two points, with some slack and a little disorder */
  const slack = (A, B, sag, n = 24) => {
    const a = rr(0, 9), b = rr(0, 9), w = rr(0.02, 0.05);
    return line(n, (s) => {
      const free = Math.sin(s * Math.PI);
      return V(A.x + (B.x - A.x) * s + Math.sin(s * 9 + a) * w * free, A.y + (B.y - A.y) * s - sag * 4 * s * (1 - s) + Math.sin(s * 14 + b) * w * 0.5 * free, A.z + (B.z - A.z) * s);
    });
  };
  const wind = (pts, r, turns, ph) => pts.map((p, i) => { const g = (i / (pts.length - 1)) * turns * Math.PI * 2 + ph; return V(p.x + Math.cos(g) * r, p.y, p.z + Math.sin(g) * r); });

  const close = Math.max(...sets.map((o) => o.box.max.z));
  // where the wires of each leave: the back of it
  for (const o of sets) o.back = V(o.x + rr(-0.22, 0.22) * o.s, o.y - 0.1 * o.s, o.box.min.z - ROOM);
  for (const o of sets) {
    // what holds it
    const side = rr(-0.5, 0.5), hold = (s) => [o.ph, LEVER * (1 - s), 0, 0];
    const up = (n) => behind(line(n, (s) => V(o.apex.x + side * s * s, o.apex.y + 9 * s * (0.3 + 0.7 * s), o.apex.z)), o);
    cable(up(54), 0.011 * small, hold, STEEL);
    if (!lean) cable(wind(up(high ? 100 : 80), 0.028 * small, rr(16, 24), rr(0, 6)), 0.009 * small, hold);
    // what feeds it: light runs down it
    cable(behind(slack(V(o.x + rr(-0.6, 0.6), o.y + rr(5, 8), o.z), o.back, 0, 54)), rr(0.012, 0.02) * small, (s) => [o.ph, LEVER * s, 0, 0], RUBBER, (s) => 0.3 + 0.5 * s);
    // its wiring to the nearest ones
    const near = sets.filter((p) => p !== o).sort((p, q) => Math.hypot(p.x - o.x, p.y - o.y) - Math.hypot(q.x - o.x, q.y - o.y));
    for (let j = 0; j < (lean ? 1 : 2) && near[j]; j++) {
      const p = near[j], d = o.back.distanceTo(p.back);
      cable(behind(slack(o.back, p.back, rr(0.15, 0.4) * d, 32)), rr(0.01, 0.018) * small, (s) => [o.ph, LEVER * (1 - s), p.ph, LEVER * s]);
    }
    // under it: a loop, and ends that hang (a phone sees so much of them from below that where they start shows)
    if (lean) continue;
    const A = o.back.clone(), B = o.back.clone();
    A.x -= rr(0.25, 0.45) * o.s; B.x += rr(0.25, 0.45) * o.s;
    cable(behind(slack(A, B, rr(0.55, 0.85) * o.s, 24)), 0.013 * small, () => [o.ph, LEVER, 0, 0]);
    for (let j = 0; j < 3; j++) {
      const x = o.x + rr(-0.5, 0.5) * o.s, low = rr(0.75, 1.25) * o.s, bend = rr(-0.4, 0.4), ph = rr(0, 50);
      cable(behind(line(24, (s) => V(x + Math.sin(s * 5 + ph) * 0.04 + Math.max(0, s - 0.8) ** 1.6 * bend * 6, o.back.y - low * s, o.back.z - 0.2 * s))), rr(0.008, 0.014) * small, (s) => [o.ph, LEVER + s, 0, 0]);
    }
  }

  // the vines, between the lanes: from over the first one to under the last, some of them lit; one in front of them all
  const top = sets[0].y + 4.5, foot = sets[sets.length - 1].y - 2.4, tall = top - foot;
  const wide = (z) => -z * tan * aspect;
  for (const [u, z, n, way] of aspect < 0.62 ? [[0.0, close - 0.1, 3, behind], [-1, close - 0.5, 2, behind], [1, close + 0.2, 2, before]]
    : [[0.03, close - 0.2, 3, behind], [0.505, close - 0.4, 3, behind], [-0.5, close - 0.3, 3, behind], [1, close + 0.1, 2, before]]) {
    const x0 = u * wide(z), ph = rr(0, 9), amp = rr(0.05, 0.1) * small, turns = tall * rr(0.28, 0.42);
    for (let j = 0; j < (high ? n : lean ? 1 : 2); j++) {
      const g0 = (j / n) * 6.283, r = rr(0.02, 0.06) * small, mine = ph + j;
      cable(way(line(tall * 12, (s) => {
        const y = top - s * tall, g = g0 + s * turns * 6.283, w = 1 + 0.6 * Math.sin(y * 0.9 + ph);
        return V(x0 + Math.sin(y * 0.8 + ph) * amp + Math.sin(y * 0.29 + ph) * amp * 1.4 + Math.cos(g) * r * w, y, z + Math.cos(y * 0.6 + ph) * amp + Math.sin(g) * r * w);
      })), 0.016 * small * (j ? 1 : 1.7), () => [mine, 0.8, 0, 0], j ? tone() : DARK, j === 1 || (lean && !u) ? 0.75 : 0); // (j = 1: lit)
    }
  }
  // across: from one side to the other, behind some of the TVs and over a corner of others
  const many = Math.round(tall / (lean ? 9 : 3));
  for (let j = 0; j < many; j++) {
    const z = close + rr(0.25, 0.5), w = wide(z) * 1.25, y = top - 2 - ((j + rr(0, 0.8)) / many) * (tall - 2), ph = rr(0, 50), tilt = rr(-1.3, 1.3);
    const path = slack(V(-w, y + tilt, z), V(w, y - tilt, z), rr(0.15, 0.6), 120), over = new Map();
    for (const o of sets) {
      const p = path.reduce((a, b) => (Math.abs(b.x - o.x) < Math.abs(a.x - o.x) ? b : a));
      over.set(o, Math.abs(p.y - o.y - 0.05 * o.s) < 0.42 * o.s ? -1 : 1);
    }
    cable(before(path, over), rr(0.008, 0.014) * small, (s) => [ph, Math.sin(s * Math.PI) * 3, 0, 0], j % 3 ? DARK : RUBBER);
  }
  return weave.geometry();
}
