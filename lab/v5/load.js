// FineTune V5 lab — files: the packed models (tools/pack.mjs makes them), pictures, and how far the opening has loaded.

import * as THREE from "three/webgpu";

const url = (name) => new URL(`./media/${name}`, import.meta.url).href;

// ---- the opening: what has to arrive before the projector can be switched on ----
const OPENING = { high: 1.03e6, medium: 0.89e6, phone: 0.67e6 }; // bytes, roughly (only for the count on the page)
let got = 0, tell = null;
/** calls fn(0..1) as the files of the opening arrive */
export function watchOpening(tier, fn) { got = 0; tell = () => fn(Math.min(1, got / (OPENING[tier] || OPENING.medium))); }

// What the opening waits for goes first; the rest (rooms, TVs, the core, fetched while the visitor is still on top) goes
// behind the reel's clips and the hero's files, so it does not slow them down
async function get(src, counted) {
  const r = await fetch(src, { priority: counted ? "high" : "low" });
  if (!r.ok) throw new Error(`${src.split("/").pop()} ${r.status}`);
  if (!counted || !r.body) return r;
  return new Response(r.body.pipeThrough(new TransformStream({
    transform(part, out) { got += part.byteLength; tell?.(); out.enqueue(part); },
  })));
}

/** a file's bytes, at the low priority above */
export async function bytes(src) { return (await get(src)).arrayBuffer(); }

/** a slow or metered connection (or Save-Data): only what the visitor goes to is fetched, nothing ahead of them */
export const thin = () => { const c = globalThis.navigator?.connection; return !!c && (c.saveData || /(^|-)(2g|3g)$/.test(c.effectiveType || "")); };

/** a packed model: its header, with every mesh in it unpacked */
export async function model(name, counted) {
  const r = await get(url(name), counted);
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true), base = 4 + n, bytes = new Uint8Array(buf, base);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  let p = 0;
  const values = (count, planes) => {
    const v = new Uint32Array(count);
    for (let b = 0; b < planes; b++) for (let i = 0; i < count; i++) v[i] |= bytes[p++] << (8 * b);
    return v;
  };
  const undelta = (v) => { let last = 0; for (let i = 0; i < v.length; i++) { const z = v[i]; last += (z >>> 1) ^ -(z & 1); v[i] = last; } return v; };
  const mesh = (h) => {
    p = h.at;
    const { verts, tris, lo, hi } = h, top = (1 << head.pos) - 1, pos = new Float32Array(verts * 3);
    for (let k = 0; k < 3; k++) { const c = undelta(values(verts, 2)); for (let i = 0; i < verts; i++) pos[i * 3 + k] = lo[k] + (c[i] / top) * (hi[k] - lo[k]); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    if (h.flag) { geo.setAttribute("glass", new THREE.BufferAttribute(Float32Array.from(bytes.subarray(p, p + verts)), 1)); p += verts; }
    if (h.uv) {
      const t = new Uint16Array(verts * 2), up = 65535 / ((1 << head.uv) - 1);
      for (let k = 0; k < 2; k++) { const c = undelta(values(verts, 2)); for (let i = 0; i < verts; i++) t[i * 2 + k] = Math.round(c[i] * up); }
      geo.setAttribute("uv", new THREE.BufferAttribute(t, 2, true));
    }
    if (h.col) {
      const c = new Uint8Array(verts * 4);
      for (let k = 0; k < 4; k++) { let last = 0; for (let i = 0; i < verts; i++) c[i * 4 + k] = last = (last + bytes[p++]) & 255; }
      geo.setAttribute("col", new THREE.BufferAttribute(c, 4, true));
    }
    const code = values(tris * 3, h.wide ? 4 : 2), idx = new (h.wide ? Uint32Array : Uint16Array)(tris * 3);
    let next = 0;
    for (let i = 0; i < idx.length; i++) idx[i] = code[i] ? next - code[i] : next++;
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    return geo;
  };
  for (const h of head.types || Object.values(head)) if (h?.tris) h.geo = mesh(h);
  if (head.glow) {
    const { n: m, at } = head.glow, raw = buf.slice(base + at, base + at + m * 52);
    head.glow.quads = new Float32Array(raw, 0, m * 12); head.glow.kinds = new Float32Array(raw, m * 48, m);
  }
  return head;
}

// those that have a smaller copy, for phones (source/phone.sh)
const SMALL = new Set(["core-light", "core-set", "hero-cloth", "hero-floor", "hero-light", "hero-set-m", "tower-set", "tower-stills", "tvs-set", "room-bravecto", "room-crane", "room-hbo", "room-yes", "room-ggcrafts"].map((n) => n + ".webp"));

/** a picture as a texture. Its name in media/, or a whole address; widest: pixels, never larger than that */
export async function picture(name, { counted = false, widest = Infinity, anisotropy = 1 } = {}) {
  if (widest <= 1280 && SMALL.has(name)) name = name.replace(".webp", "-p.webp");
  const r = await get(/^(https?:|blob:|data:|\/)/.test(name) ? name : url(name), counted);
  let bmp = await createImageBitmap(await r.blob());
  if (bmp.width > widest) {
    const small = await createImageBitmap(bmp, { resizeWidth: widest, resizeHeight: Math.round((bmp.height * widest) / bmp.width), resizeQuality: "high" }).catch(() => null);
    if (small) { bmp.close(); bmp = small; }
  }
  const t = new THREE.Texture(bmp);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}
