// FineTune V5 lab — the cables the old screens hang in (tower.js): what holds each set, the wiring from one to the
// next, bundles twisted like vines, long ones across the shaft, cut ones that spark, and a few close to the eye.
// Further down there are more and more of them, and newer: ribbon cables, then fibre with light running through it, all
// drawn together into one trunk, which goes to the computer (core.js).

import * as THREE from "three/webgpu";
import { DROP } from "./timeline.js";

/**
 * One mesh of many cables: position, normal, "tint" (its colour), "sway" (phase, lever, phase 2, lever 2: how each point
 * swings; the end of a cable swings with the set it is tied to) and "flow" (metres along it, how much light runs in it
 * (0..1), a random number of its own).
 */
export function weaver(sides) {
  const P = [], N = [], T = [], W = [], L = [], I = [];
  const t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), zed = new THREE.Vector3(0, 0, 1), ex = new THREE.Vector3(1, 0, 0);
  const still = [0, 0, 0, 0];
  return {
    /** a cable along points; sway(s, p) and tech(s, p) at s (0..1) along it */
    cable(pts, r, sway, col, tech = 0, own = 0) {
      const base = P.length / 3, n = pts.length;
      let run = own * 40;
      pts.forEach((p, i) => {
        if (i) run += p.distanceTo(pts[i - 1]);
        t.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
        a.crossVectors(t, Math.abs(t.z) > 0.9 ? ex : zed).normalize(); b.crossVectors(t, a);
        const s = i / (n - 1), w = sway ? sway(s, p) : still, lit = typeof tech === "function" ? tech(s, p) : tech, rad = typeof r === "function" ? r(s, p) : r;
        for (let k = 0; k < sides; k++) {
          const g = (k / sides) * Math.PI * 2, c = Math.cos(g), q = Math.sin(g);
          const nx = a.x * c + b.x * q, ny = a.y * c + b.y * q, nz = a.z * c + b.z * q;
          N.push(nx, ny, nz);
          P.push(p.x + nx * rad, p.y + ny * rad, p.z + nz * rad);
          T.push(...col); W.push(...w); L.push(run, lit, own);
          if (i < n - 1) { const A = base + i * sides + k, B = base + i * sides + ((k + 1) % sides); I.push(A, B, A + sides, B, B + sides, A + sides); }
        }
      });
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      for (const [name, list, size] of [["position", P, 3], ["normal", N, 3], ["tint", T, 3], ["sway", W, 4], ["flow", L, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
      g.setIndex(I);
      return g;
    },
  };
}

/** how much longer the shaft is than what was first built: the way down past the brands (tvs.js) */
export const LONGER = DROP - 0.75;
/** where the cables come together at the end */
export const TRUNK = { x: -1.7, y: -8.2 - LONGER, z: -8.6 };

/**
 * sets: what hangs, { layer, apex: where its sling ends, back: where its wires leave, x, y, s: size, ph: phase }.
 * loose: the same, for the LED modules. rnd: the random numbers.
 */
export function layCables(sets, loose, rnd, high, lean) {
  const rr = (a, b) => a + (b - a) * rnd();
  const ends = [], weave = weaver(high ? 5 : lean ? 3 : 4), more = 1 + LONGER / 25; // (the bundles: that many times as long)
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const line = (n, f) => { const m = Math.round(lean ? n * 0.75 : n); return Array.from({ length: m + 1 }, (_, i) => f(i / m)); };
  const DARK = [0.25, 0.25, 0.26], STEEL = [0.4, 0.4, 0.42];
  // rubber, mostly; some red, yellow, teal
  const tone = () => { const k = rnd(); return k < 0.72 ? [0.5, 0.5, 0.52] : k < 0.83 ? [1, 0.13, 0.1] : k < 0.92 ? [1, 0.66, 0.12] : [0.12, 0.7, 0.75]; };

  // the lower it is, the newer: light runs in it
  const newer = (s, p) => Math.min(1, Math.max(0, (-2.6 - p.y) / 2.2)) * 0.22 + Math.min(1, Math.max(0, (-2.6 - LONGER - p.y) / 2.2)) * 0.58;
  const cable = (pts, r, sway, col = tone(), tech = newer) => weave.cable(pts, r, sway, col, tech, rnd());
  /** hanging between two points, with some slack and a little disorder */
  function slack(A, B, sag, n = 26) {
    const w = [rr(0, 9), rr(0, 9), rr(0.03, 0.09), rr(-0.4, 0.4)];
    return line(n, (s) => {
      const free = Math.sin(s * Math.PI);
      return V(
        A.x + (B.x - A.x) * s + Math.sin(s * 9 + w[0]) * w[2] * free,
        A.y + (B.y - A.y) * s - sag * 4 * s * (1 - s) + Math.sin(s * 14 + w[1]) * w[2] * 0.5 * free,
        A.z + (B.z - A.z) * s + w[3] * free);
    });
  }
  const wind = (pts, r, turns, ph) => pts.map((p, i) => { const g = (i / (pts.length - 1)) * turns * Math.PI * 2 + ph; return V(p.x + Math.cos(g) * r, p.y, p.z + Math.sin(g) * r); });

  // each set hangs from its own, with another wound round it, and is wired to its neighbours
  for (const o of [...sets, ...loose]) {
    const top = V(o.apex.x + rr(-0.5, 0.5), o.apex.y + 13, o.apex.z + rr(-0.4, 0.4)), k = Math.max(0.6, o.s);
    const up = (n) => line(n, (s) => V().lerpVectors(o.apex, top, s * s));
    const sway = (s, p) => [o.ph, Math.max(0, o.apex.y - p.y + 3), 0, 0];
    if (o.kind === 7) { // the potato: by its two wires
      cable(up(high ? 90 : 50).map((p, i) => V(p.x + Math.cos(i * 0.9) * 0.025, p.y, p.z + Math.sin(i * 0.9) * 0.025)), 0.015, sway, [1, 0.06, 0.04], 0);
      cable(up(high ? 90 : 50).map((p, i) => V(p.x - Math.cos(i * 0.9) * 0.025, p.y, p.z - Math.sin(i * 0.9) * 0.025)), 0.015, sway, [0.06, 0.2, 1], 0);
      continue;
    }
    cable(up(12), 0.017 * k, sway, STEEL);
    if (o.layer !== "far" && rnd() < 0.75) cable(wind(up(high ? 90 : 50), 0.05 * k, rr(9, 16), rr(0, 6)), 0.011 * k, sway);
    if (o.layer === "led" || o.layer === "prop") continue;
    const near = sets.filter((p) => p !== o && p.layer === o.layer).sort((p, q) => Math.hypot(p.x - o.x, p.y - o.y) - Math.hypot(q.x - o.x, q.y - o.y));
    for (let j = 0; j < (o.layer === "mid" || o.layer === "hive" ? 2 : 1) && near[j]; j++) {
      const p = near[j], d = o.back.distanceTo(p.back);
      cable(slack(o.back, p.back, rr(0.12, 0.42) * d), rr(0.012, 0.026) * k, (s) => [o.ph, 3 * (1 - s), p.ph, 3 * s]);
    }
    if (o.layer === "mid" && rnd() < 0.6) { // a loop under it
      const A = o.back.clone(), B = o.back.clone();
      A.x -= 0.3 * o.s; B.x += 0.35 * o.s;
      cable(slack(A, B, rr(0.35, 0.8) * o.s, 20), 0.016 * k, () => [o.ph, 3.4, 0, 0]);
    }
  }
  // bundles, twisted like vines
  for (const [x, z, n] of [[-5.1, -8.8, 6], [-2.75, -10.4, 5], [1.5, -11, 5], [4.75, -8.2, 6], [-7.5, -14, 5], [7.4, -13, 6], [2.35, -6.2, 3]]) {
    const ph = rr(0, 9), amp = rr(0.15, 0.4), turns = rr(5, 9) * more;
    for (let j = 0; j < (high ? n : 3); j++) {
      const g0 = (j / n) * Math.PI * 2, r = rr(0.05, 0.13), mine = ph + j;
      cable(line((high ? 100 : 55) * more, (s) => {
        const y = 9 - s * (25 + LONGER), g = g0 + s * turns * Math.PI * 2 + Math.sin(y * 1.3 + j) * 0.6, w = 1 + 0.5 * Math.sin(y * 0.8 + ph);
        return V(x + Math.sin(y * 0.45 + ph) * amp + Math.cos(g) * r * w, y, z + Math.cos(y * 0.4 + ph) * amp + Math.sin(g) * r * w);
      }), rr(0.018, 0.045), () => [mine, 0.7, 0, 0]);
    }
  }
  // long ones across the shaft
  for (let j = 0; j < (high ? 17 + LONGER / 0.85 : 9 + LONGER / 1.6); j++) {
    const y = 5.5 - j * (high ? 0.85 : 1.6), z = -rr(6.4, 12), w = -z * 0.75 + 1.5, ph = rr(0, 50);
    cable(slack(V(-w, y + rr(-0.6, 1.6), z), V(w, y + rr(-0.6, 1.6), z + rr(-2, 2)), rr(0.5, 1.7), 44), rr(0.012, 0.034), (s) => [ph, Math.sin(s * Math.PI) * 4, 0, 0]);
  }
  // cut ones
  const cut = Math.round((high ? 18 : 9) * (1 + LONGER / 14));
  for (let j = 0; j < cut; j++) {
    const x = rr(-5, 5.4), z = -rr(5.6, 11), y = 2.2 - (j / cut) * (8.6 + LONGER), ph = rr(0, 50), bend = rr(-0.35, 0.35);
    const pts = line(30, (s) => V(x + Math.sin(s * 5 + ph) * 0.06 + Math.max(0, s - 0.86) ** 1.6 * bend * 12, y + (1 - s) * 11, z));
    cable(pts, rr(0.012, 0.026), (s, p) => [ph, Math.max(0, Math.min(6, (y + 11 - p.y) * 0.6)), 0, 0]);
    ends.push(pts[pts.length - 1].clone());
  }
  // close to the eye, dark
  for (const [x, z] of [[-1.5, -3.6], [1.72, -3.9], [-1.9, -4.4], [2.2, -4.2]]) {
    const ph = rr(0, 50), w = rr(0.03, 0.07);
    cable(line(60 + LONGER * 3, (s) => { const y = 7 - s * (18 + LONGER); return V(x + Math.sin(y * 0.9 + ph) * w * 2 + Math.sin(y * 0.33 + ph) * 0.12, y, z); }), rr(0.02, 0.036), () => [ph, 1.2, 0, 0], DARK);
  }
  for (const [y, z] of [[1.3, -4], [-2.5, -3.7], [-5.1 - LONGER, -4.2]]) {
    const ph = rr(0, 50);
    cable(slack(V(-3.2, y + rr(0, 0.9), z), V(3.2, y + rr(0, 0.9), z), rr(0.5, 0.9), 40), 0.02, (s) => [ph, Math.sin(s * Math.PI) * 3, 0, 0], DARK);
  }

  // ribbon cables, from the age of the computers on
  const RIBBON = [[0.62, 0.1, 0.07], [0.7, 0.3, 0.05], [0.65, 0.55, 0.08], [0.12, 0.5, 0.16], [0.1, 0.25, 0.62], [0.4, 0.16, 0.5], [0.5, 0.5, 0.52]];
  const hive = sets.filter((o) => o.layer === "hive" || (o.layer === "mid" && o.y < -0.4 && o.y > -5.5 - LONGER));
  for (let j = 0; j < (high ? 26 : 10); j++) {
    const p = hive[Math.floor(rnd() * hive.length)], q = hive[Math.floor(rnd() * hive.length)];
    if (!p || !q || p === q || Math.hypot(p.x - q.x, p.y - q.y) > 5) continue;
    const pts = slack(p.back, q.back, rr(0.5, 1.2), 22), grey = rnd() < 0.5;
    RIBBON.forEach((c, i) => cable(pts.map((v) => V(v.x, v.y + i * 0.017, v.z + i * 0.012)), 0.0095, (s) => [p.ph, 3 * (1 - s), q.ph, 3 * s], grey ? (i ? [0.42, 0.42, 0.44] : [0.6, 0.08, 0.06]) : c, 0));
  }
  // and at last everything is drawn together into one trunk, full of light
  const soft = (from, to, x) => { const k = Math.min(1, Math.max(0, (x - from) / (to - from))); return k * k * (3 - 2 * k); };
  // (on the way down, past the brands, some of them meet in a knot, and part again)
  const KNOTS = [[-3.4, 0.22, -9.4, 1.7], [3.5, 0.42, -10, 1.9], [-2.2, 0.62, -9, 1.6], [2.9, 0.84, -9.8, 1.5]].map(([x, f, z, tall]) => ({ x, y: -3 - f * LONGER, z, tall }));
  for (let j = 0; j < (high ? 58 : 24); j++) {
    const x0 = rr(-5.6, 5.6), z0 = -rr(6.6, 12.5), top = rr(-2.2, 3.5), g = rnd() * Math.PI * 2, wide = rr(0.1, 0.8), ph = rr(0, 50), r = j % 9 === 0 ? rr(0.06, 0.09) : rr(0.016, 0.042);
    const from = -0.6 + top * 0.4 - LONGER * rr(0.45, 0.85), knots = KNOTS.filter(() => rnd() < 0.55);
    const pts = line(high ? 110 : 64, (s) => {
      const y = top + 5 - s * (top + 5 + 18 + LONGER), k = soft(from, TRUNK.y, y), turn = g + y * 0.42, rad = wide * (1.15 - 0.75 * soft(TRUNK.y + 3.2, TRUNK.y - 2, y));
      let x = x0 + Math.sin(y * 0.7 + ph) * 0.2, z = z0 + Math.cos(y * 0.6 + ph) * 0.2;
      for (const o of knots) { const n = 0.94 * Math.exp(-(((y - o.y) / o.tall) ** 2)); x += (o.x + Math.cos(turn) * rad * 0.8 - x) * n; z += (o.z + Math.sin(turn) * rad * 0.8 - z) * n; }
      return V(x + (TRUNK.x + Math.cos(turn) * rad - x) * k, y, z + (TRUNK.z + Math.sin(turn) * rad - z) * k);
    });
    cable(pts, r, (s, p) => [ph, 1.6 * (1 - soft(TRUNK.y + 5.2, TRUNK.y + 1.2, p.y)), 0, 0], undefined, j % 4 ? (s, p) => 0.22 * soft(-1.6, -4.6, p.y) + 0.78 * soft(-1.6 - LONGER, -4.6 - LONGER, p.y) : 0);
  }
  return { geometry: weave.geometry(), ends };
}
