// FineTune V5 lab — makes the models small for the web:  node tools/pack.mjs <in.bin> <out.pak>
// The Blender scripts write plain .bin files (hero, tower, core). GitHub Pages sends those as they are, so here they
// are rearranged into something that compresses well, and gzipped. The browser undoes it in load.js (unpack).
//
// Per mesh: vertices in the order the triangles use them; positions and texture coordinates as the difference from the
// vertex before; indices as "how far back" (0 = a new vertex); then low bytes first, high bytes after.

import fs from "node:fs";
import zlib from "node:zlib";

const [, , src, dst] = process.argv;
const file = fs.readFileSync(src), buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const n = new DataView(buf).getUint32(0, true), base = 4 + n;
const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
const POS_BITS = 15, UV_BITS = 14;

const out = []; let at = 0;
const push = (bytes) => { out.push(bytes); at += bytes.length; };
/** values (0..2^32) as byte planes */
function planes(values, bytes) {
  for (let b = 0; b < bytes; b++) { const p = new Uint8Array(values.length); for (let i = 0; i < p.length; i++) p[i] = (values[i] >>> (8 * b)) & 255; push(p); }
}
const zig = (d) => ((d << 1) ^ (d >> 31)) >>> 0;
const deltas = (v) => { let last = 0; return v.map((x) => { const d = x - last; last = x; return zig(d); }); };

function mesh(h, tower) {
  const wide = !!h.wide, raw = new (wide ? Uint32Array : Uint16Array)(buf, base + h.idx, h.tris * 3);
  const order = [], now = new Int32Array(h.verts).fill(-1), code = new Array(raw.length);
  raw.forEach((v, i) => {
    if (now[v] < 0) { now[v] = order.length; order.push(v); code[i] = 0; } else code[i] = order.length - now[v];
  });
  const m = { ...h, verts: order.length, wide, at };
  for (const k of ["pos", "uv", "idx", "col"]) delete m[k];
  // positions, 0..2^POS_BITS over the mesh's own box
  let comps;
  if (tower) { // metres, and a fourth number: is it the glass of the screen?
    const p = new Float32Array(buf, base + h.pos, h.verts * 4);
    m.lo = [0, 1, 2].map((k) => Math.min(...order.map((v) => p[v * 4 + k]))); m.hi = [0, 1, 2].map((k) => Math.max(...order.map((v) => p[v * 4 + k])));
    comps = [0, 1, 2].map((k) => order.map((v) => Math.round(((p[v * 4 + k] - m.lo[k]) / (m.hi[k] - m.lo[k] || 1)) * ((1 << POS_BITS) - 1))));
    m.flag = true;
  } else {
    const p = new Uint16Array(buf, base + h.pos, h.verts * 4);
    comps = [0, 1, 2].map((k) => order.map((v) => Math.round((p[v * 4 + k] / 65535) * ((1 << POS_BITS) - 1))));
  }
  for (const c of comps) planes(deltas(c), 2);
  if (tower) { const p = new Float32Array(buf, base + h.pos, h.verts * 4); push(Uint8Array.from(order, (v) => Math.round(p[v * 4 + 3]))); }
  if (h.uv !== undefined) {
    m.uv = true;
    const t = new Uint16Array(buf, base + h.uv, h.verts * 2);
    for (const k of [0, 1]) planes(deltas(order.map((v) => Math.round((t[v * 2 + k] / 65535) * ((1 << UV_BITS) - 1)))), 2);
  }
  if (h.col !== undefined) {
    m.col = true;
    const c = new Uint8Array(buf, base + h.col, h.verts * 4);
    for (let k = 0; k < 4; k++) { let last = 0; push(Uint8Array.from(order, (v) => { const x = c[v * 4 + k], d = (x - last) & 255; last = x; return d; })); }
  }
  planes(code, wide ? 4 : 2);
  return m;
}

const H = { pos: POS_BITS, uv: UV_BITS };
if (head.types) H.types = head.types.map((h) => mesh(h, true));
for (const [k, h] of Object.entries(head)) {
  if (k === "types") continue;
  if (k === "glow") { // quads: 12 floats, and a number
    H.glow = { n: h.n, at };
    push(new Uint8Array(buf.slice(base + h.at, base + h.at + h.n * 48))); push(new Uint8Array(buf.slice(base + h.kind, base + h.kind + h.n * 4)));
  } else if (h && h.tris) H[k] = mesh(h, false);
  else H[k] = h;
}
const js = Buffer.from(JSON.stringify(H)), len = Buffer.alloc(4); len.writeUInt32LE(js.length);
const z = zlib.gzipSync(Buffer.concat([len, js, ...out.map((b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength))]), { level: 9 });
fs.writeFileSync(dst, z);
console.log(`${dst.split(/[\\/]/).pop()}: ${(file.length / 1024).toFixed(0)} kB -> ${(z.length / 1024).toFixed(0)} kB`);
