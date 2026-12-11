// FineTune V5 lab — what hangs all the way down a shaft (tower.js, tvs.js), and of which only a stretch is ever in view:
// only that is drawn.

import * as THREE from "three/webgpu";

const TALL = 1; // of a row

/**
 * Puts the triangles of a geometry in rows, from the top down. Gives show(top, low): from then on only what is between
 * those two heights is drawn (no heights: all of it).
 */
export function inRows(geometry) {
  const at = geometry.attributes.position.array, idx = geometry.index.array, n = idx.length / 3, row = new Int16Array(n), y = (i) => at[idx[i] * 3 + 1];
  let first = Infinity, last = -Infinity, reach = 0;
  for (let i = 0; i < n; i++) {
    const a = y(i * 3), b = y(i * 3 + 1), c = y(i * 3 + 2);
    row[i] = Math.floor(-(a + b + c) / 3 / TALL);
    reach = Math.max(reach, (Math.max(a, b, c) - Math.min(a, b, c)) * 0.67);
    if (row[i] < first) first = row[i];
    if (row[i] > last) last = row[i];
  }
  // (within a row they stay as they were: a cable's, one after another, share their corners)
  const start = new Uint32Array(last - first + 2);
  for (let i = 0; i < n; i++) start[row[i] - first + 1]++;
  for (let k = 1; k < start.length; k++) start[k] += start[k - 1];
  const next = start.slice(), into = new idx.constructor(idx.length);
  for (let i = 0; i < n; i++) into.set(idx.subarray(i * 3, i * 3 + 3), next[row[i] - first]++ * 3);
  geometry.index = new THREE.BufferAttribute(into, 1);
  const rows = start.length - 1, clamp = (k) => Math.max(0, Math.min(rows, k));
  return (top, low) => {
    if (top === undefined) { geometry.setDrawRange(0, Infinity); return; }
    const a = start[clamp(Math.floor(-(top + reach) / TALL) - first)], b = start[clamp(Math.floor(-(low - reach) / TALL) - first + 1)];
    geometry.setDrawRange(a * 3, Math.max(0, b - a) * 3);
  };
}
