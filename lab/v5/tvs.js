// FineTune V5 lab — the brands: on TVs that hang in the cables, on the way down from the list to the computer. Each shows three
// of them, one after another, as the scroll takes it up the view. One with a project opens it: the camera goes into its glass.
//
// They hang in the same shaft as the screens behind the list (tower.js), and are seen from its camera, so that they go by as
// what is round them does; but they are drawn here, in front of that picture, sharp. They have more detail than the sets
// there (source/tvs): tvs.pak, the meshes; tvs-set, their colours; tvs-shape, which way their surface looks, and where it is
// metal; tvs-wear, how open it is, how rough, and how much of its own screen's light it gets. They are under the same green
// light, and each is lit by those around it (and tvs-cables.js: what they hang by). Where each one hangs, and what is
// on it, comes from the page (framing.js, brandDrop), which lays its buttons over them. The brands are one picture (brands.js);
// the pictures and the video of the project are those of the list's last screen (`ix` in scene.js), and come from there.
//
// On a phone (quality.lean) they have a quarter of the triangles (tvs-lite.pak, source/tvs/lite.mjs), and each is drawn in two
// parts, the set and its glass, so that no pixel works out both.

import * as THREE from "three/webgpu";
import {
  Fn, Loop, uniform, uniformArray, attribute, texture, uv, vec2, vec3, float, varying, varyingProperty, positionLocal, normalLocal, floor, fract,
  cross, dot, normalize, reflect, length, max, min, abs, mix, pow, exp, smoothstep, step, sin, cos, mod, hash, time, color, fwidth, If, screenUV,
} from "three/tsl";
import { PAL } from "./screen.js";
import { CARD } from "./framing.js";
import { damp, smooth } from "./timeline.js";
import { portalDistance } from "./portal.js";
import { hangAll } from "./tvs-cables.js";
import { inRows } from "./rows.js";
import { model, picture } from "./load.js";

// the sets (source/tvs/make.py): how wide and how deep each is, its glass (its height, and where its middle is), how much of
// a 16:9 picture that shows, and how big it is here
const SETS = {
  0: { w: 1.4, d: 0.72, h: 0.66, x: -0.2, y: 0.02, z: 0.06, crop: 0.75, s: 0.95 },   // wood
  1: { w: 1.2, d: 0.62, h: 0.7, x: 0, y: 0.085, z: 0.06, crop: 0.78, s: 1.04 },      // black plastic
  2: { w: 1.06, d: 0.55, h: 0.52, x: -0.1, y: 0.06, z: 0.08, crop: 0.7, s: 1.12 },    // portable
  3: { w: 1.14, d: 0.75, h: 0.645, x: 0, y: 0.11, z: 0.04, crop: 0.75, s: 1.06 },     // computer monitor
  4: { w: 1.36, d: 0.5, h: 0.68, x: 0, y: 0.085, z: 0.03, crop: 0.75, s: 0.97 },     // flat tube
  6: { w: 1.0, d: 0.86, h: 0.66, x: 0, y: 0, z: 0.05, crop: 0.75, s: 1.2 },          // bare tube
};
const BARS = 1.11;                            // the pictures are wider than the glass: black over and under them, as in a film on TV
const MOST = 30;                              // TVs at the most
const BRAND = 100;                            // what a TV shows: a project by its place, a brand from here on
const KIND = [2, 1, 6, 0, 3, 1, 4, 6, 4, 2, 3, 1, 3, 0, 1, 6, 2, 4, 1, 6, 3, 0, 4, 1, 2, 3, 6, 0, 4, 1];
const SHELL = [[1, 0.42, 0.14], [0.2, 0.5, 0.48], [0.85, 0.2, 0.13], [0.95, 0.72, 0.22]]; // the portables' colours
const KEY = [0.62, 1, 0.78], HAZE = [0.06, 0.75, 0.32], HAZE2 = [0.02, 0.4, 0.46]; // the light on them, as behind the list here
const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));

/** the glass of a TV (or all but that), as a geometry of its own */
function partOf(geo, glass) {
  const g = new THREE.BufferGeometry(), is = geo.attributes.glass, idx = geo.index.array, kept = [];
  for (const k of ["position", "normal", "uv"]) g.setAttribute(k, geo.attributes[k]);
  for (let i = 0; i < idx.length; i += 3) if (is.getX(idx[i]) > 0.5 === glass) kept.push(idx[i], idx[i + 1], idx[i + 2]);
  g.setIndex(new THREE.BufferAttribute(idx.constructor.from(kept), 1));
  return g;
}

export function createTvs(quality) {
  const high = quality.tier === "high", lean = !!quality.lean;
  const LAMPS = lean ? 8 : 14; // the screens that light what is around them
  const group = new THREE.Group();
  group.visible = false;
  const u = {
    eye: uniform(new THREE.Vector3()), move: uniform(1), cut: uniform(0), gust: uniform(0), sway: uniform(new THREE.Vector4()), near: uniform(0), veil: uniform(-1), down: uniform(1),
    tile: uniform(-9), feat: uniform(0), blend: uniform(0), lod: uniform(2), fitA: uniform(new THREE.Vector2(1, 1)), fitB: uniform(new THREE.Vector2(1, 1)),
  };
  const clock = time.mul(u.move);
  // (one each: nodes that start on the same texture become one. Linear: or the shader would read single pixels, and none from a video)
  const blank = () => Object.assign(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1), { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true });

  // ---- the colour of what they show: the light they throw ----
  const tint = [], jobIs = new THREE.Color(0.1, 0.1, 0.1), GREY = new THREE.Color(0.1, 0.1, 0.11);
  const eye = new OffscreenCanvas(4, 3).getContext("2d", { willReadFrequently: true });
  function average(into, ...src) {
    eye.drawImage(...src, 0, 0, 4, 3);
    const d = eye.getImageData(0, 0, 4, 3).data, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += linear[d[i + k]] / 12;
    return into.setRGB(...sum);
  }

  // ---- what they show ----
  const slots = [u.fitA, u.fitB].map((fit) => { const node = texture(blank()); node.mergeable = false; return { fit, node }; });
  const cards = texture(blank());
  cards.mergeable = false;
  const slotAt = (sl, st) => {
    const g = st.sub(0.5).mul(sl.fit).add(0.5);
    return sl.node.sample(vec2(g.x, g.y.oneMinus())).level(u.lod).rgb;
  };
  const uncut = u.cut.lessThan(0.5).or(portalDistance().greaterThan(0)); // (a project opening: only outside its frame)
  // swinging, and the light of the screens, worked out at the vertices (as in tower.js)
  const lampAt = Array.from({ length: LAMPS }, () => new THREE.Vector4()), lampIs = Array.from({ length: LAMPS }, () => new THREE.Vector4());
  const uLampAt = uniformArray(lampAt), uLampIs = uniformArray(lampIs);
  const vNor = varyingProperty("vec3", "vTvNor"), vSpill = varyingProperty("vec3", "vTvSpill"), vAt = varyingProperty("vec3", "vTvAt"), vTo = varyingProperty("vec3", "vTvTo");
  const swing = (ph) => vec3(sin(clock.mul(fract(ph.mul(7.3)).mul(0.35).add(0.5)).add(ph)), 0, cos(clock.mul(fract(ph.mul(3.1)).mul(0.3).add(0.36)).add(ph.mul(2))).mul(0.6)).mul(0.009).mul(u.gust.mul(4).add(1))
    .add(vec3(mix(u.sway.x, u.sway.z, fract(ph.mul(1.7))), 0, mix(u.sway.y, u.sway.w, fract(ph.mul(1.7)))).mul(0.6)); // (the mouse)
  /** round: the light from all round it, and where most of that comes from (a surface that has its own relief does the rest) */
  const shade = (p, n, round) => {
    vAt.assign(p);
    vNor.assign(n);
    const sum = vec3(0).toVar(), from = vec3(0).toVar();
    Loop(LAMPS, ({ i }) => {
      const to = uLampAt.element(i).xyz.sub(p).toVar(), d2 = dot(to, to).add(0.02).toVar(), dir = to.div(d2.sqrt()).toVar();
      const got = uLampIs.element(i).xyz.div(d2.mul(2.4).add(0.7)).toVar();
      if (round) { from.addAssign(dir.mul(dot(got, vec3(0.34)))); sum.addAssign(got); }
      else sum.addAssign(got.mul(dot(n, dir).mul(0.65).add(0.35).max(0)));
    });
    vSpill.assign(sum);
    if (round) vTo.assign(from);
  };
  const rimLight = () => pow(abs(normalize(vNor).z).oneMinus(), 2.6); // (the camera is far, straight ahead)
  /** what is far down the shaft is lost in the fog */
  const clear = () => smoothstep(-9, -4.4, vAt.z).mul(0.5).add(0.5);
  const haze = () => mix(vec3(...HAZE), vec3(...HAZE2), smoothstep(-0.4, 0.4, vNor.x));
  // what is written for each TV each frame: place (x, y, z, size), turn (a quaternion), state (power, static, what it shows, pointed
  // at), glow (the colour it throws; its phase), paint (the colour it is; how much of a picture it shows)
  const turned = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
  const placed = (swings = true, round = false, lit = true) => Fn(() => {
    const at = attribute("place", "vec4"), q = attribute("turn", "vec4"), ph = attribute("glow", "vec4").w, hot = attribute("state", "vec4").w;
    const p = turned(q, positionLocal).mul(at.w).add(at.xyz).toVar();
    if (swings) p.addAssign(swing(ph).mul(at.y.sub(p.y).add(3.4)).mul(hot.oneMinus()));
    if (lit) shade(p, turned(q, normalLocal), round);
    return p;
  })();
  /** what is round them, as a surface has it in its reflection: the lamp far above, the fog to both sides, the other screens */
  const around = (R, rough) => {
    const w = rough.mul(0.7).add(0.08).toVar(), side = R.x.mul(R.z.max(0).oneMinus());
    const lamp = smoothstep(w.mul(-1), w, R.y.sub(0.5)), fog = smoothstep(w.mul(-1), w.add(0.6), abs(side).sub(0.25));
    const near = pow(max(dot(R, normalize(vTo.add(vec3(0, 0, 1e-4)))), 0), mix(float(26), float(3), rough));
    return vec3(...KEY).mul(lamp.mul(1.5).add(0.04)).add(mix(vec3(...HAZE2), vec3(...HAZE), step(0, side)).mul(fog).mul(0.5)).add(vSpill.mul(near.mul(3).add(0.14)));
  };

  // (on a phone, `cut`: for while a project opens. One that does not ask, pixel by pixel, whether it is there, is drawn faster)
  /** part: "glass", or "set" (all but that); neither: all of it */
  function setMaterial([set, shape, wear], part, cut = true) {
    const m = new THREE.MeshBasicNodeMaterial();
    m.positionNode = placed(true, true, part !== "glass");
    if (cut) m.maskNode = uncut;
    const glass = part ? null : varying(attribute("glass", "float")), paint = varying(attribute("paint", "vec4")), state = varying(attribute("state", "vec4")), glowing = varying(attribute("glow", "vec4")), turn = varying(attribute("turn", "vec4"));
    const power = state.x, noise = state.y, tile = state.z, hot = state.w, seed = fract(glowing.w), crop = paint.w;
    const pictureAt = (st, V) => {
      const c = st.sub(0.5).toVar(), tick = floor(clock.mul(24)).toVar();
      // a bad signal: lines slide sideways (and always a little)
      const row = floor(st.y.mul(22)).add(mod(tick, 97).mul(31)).add(floor(seed.mul(997)));
      const torn = hash(row).sub(0.5).mul(noise.mul(0.3).add(0.0016));
      const bend = dot(c, c).toVar();
      const s = c.mul(bend.mul(0.14).add(0.95)).mul(vec2(crop, 1)).mul(BARS).add(0.5).add(vec2(torn, 0)).toVar();
      const grain = hash(floor(st.x.mul(88)).add(floor(st.y.mul(66)).mul(151)).add(mod(tick, 256).mul(131)).add(floor(seed.mul(7919)))).toVar();
      const snow = vec3(grain.mul(grain).mul(0.34)).toVar();
      const t = floor(tile.add(0.5)).toVar(), k = t.sub(BRAND).max(0), cell = vec2(mod(k, CARD.across), floor(k.div(CARD.across)));
      const card = s.sub(0.5).div(vec2(0.75, 1)).div(BARS).add(0.5).toVar(); // (a card is as wide as the glass, and fills it)
      const read = (x, edge) => cards.sample(cell.add(vec2(card.x.add(x), card.y.oneMinus()).clamp(edge, 1 - edge)).div(vec2(CARD.across, u.down)));
      // its three beams do not quite meet, less so towards the sides; what is bright glows in the glass
      const apart = c.x.mul(0.006).add(0.0012).toVar();
      const pic = (lean ? read(0, 0.015).rgb : vec3(read(apart, 0.015).r, read(0, 0.015).g, read(apart.negate(), 0.015).b)).mul(0.86).toVar();
      const haloed = read(0, 0.08).level(4.2).rgb.toVar();
      pic.addAssign(haloed.mul(haloed.x.max(haloed.y).max(haloed.z).oneMinus().max(0).pow(2)).mul(0.34)); // (not where the picture is all bright: what is dark in it stays dark)
      const job = step(abs(t.sub(u.tile)), 0.5).mul(u.feat), brand = step(BRAND - 0.5, t);
      const film = () => mix(slotAt(slots[0], s), slotAt(slots[1], s), u.blend).mul(smoothstep(0.505, 0.495, abs(s.y.sub(0.5))));
      if (lean) If(job.greaterThan(0.001), () => { pic.assign(mix(pic, film(), job)); }); else pic.assign(mix(pic, film(), job));
      const luma = dot(pic, vec3(0.2126, 0.7152, 0.0722));
      pic.assign(max(mix(vec3(luma), pic, 1.16), 0).mul(grain.sub(0.5).mul(0.07).add(1)));
      pic.assign(mix(pic, snow, max(max(brand, job).oneMinus(), smoothstep(0.2, 0.55, noise))));
      // the tube: its lines and its dots (where they are big enough to be seen), darker towards the corners, black at the
      // rim; a bar of light that rolls; switched on, it opens from a line
      const rows = st.y.mul(60), lines = sin(rows.mul(6.2832)).mul(0.14).mul(smoothstep(0.5, 0.25, fwidth(rows)));
      const dots = st.x.mul(170), dot3 = mod(floor(dots.mul(3)), 3), seen = smoothstep(0.34, 0.16, fwidth(dots)).mul(0.3);
      const mask = vec3(step(abs(dot3), 0.5), step(abs(dot3.sub(1)), 0.5), step(abs(dot3.sub(2)), 0.5)).mul(1.9).add(0.36);
      const q = abs(c).sub(vec2(0.395, 0.385)), rim = length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(0.095).toVar();
      const tube = bend.mul(-1.25).add(1.1).mul(lines.add(1)).mul(fract(st.y.mul(0.6).add(clock.mul(0.13)).add(seed)).mul(0.12).add(0.91)).mul(smoothstep(0.002, -0.012, rim)).mul(smoothstep(0, -0.1, rim).mul(0.35).add(0.65));
      const gap = power.mul(1.3).sub(abs(c.y).mul(2));
      const lit = smoothstep(0, 0.06, gap).mul(smoothstep(0.25, 0, gap).mul(power.oneMinus()).mul(3).add(1));
      // and the glass over it: a lamp in it, bent; the fog, and the other screens, towards its edges
      const tubeLamp = smoothstep(0.035, 0.0, abs(c.y.sub(0.36).add(c.x.mul(c.x).mul(0.55)))).mul(smoothstep(0.34, 0.1, abs(c.x.add(0.06)))).mul(0.034);
      const lamps = vec3(...KEY).mul(tubeLamp.add(smoothstep(0.62, 0.2, length(st.sub(vec2(0.2, 0.85)))).mul(0.012)));
      if (lean) return pic.mul(tube).mul(lit).add(lamps).add(vec3(...HAZE2).mul(bend.mul(bend).mul(0.1).add(0.004))); // (its dots are too small to be seen)
      const ng = normalize(normalize(vNor).add(turned(turn, vec3(c.x, c.y, 0).mul(0.75)))), nv0 = max(dot(ng, V), 0);
      const sheen = around(reflect(V.negate(), ng), float(0.22)).mul(pow(nv0.oneMinus(), 3).mul(0.5).add(0.035)).add(lamps);
      return pic.mul(mix(vec3(1), mask, seen)).mul(tube).mul(lit).add(sheen);
    };
    const setAt = (st, V) => {
      const worn = texture(wear, st).rgb.toVar(), open = worn.x, rough = worn.y, own = worn.z.mul(worn.z);
      const made = texture(shape, st).rgb.toVar(), flat = made.xy.mul(2).sub(1), metal = made.z;
      const n = normalize(turned(turn, vec3(flat, dot(flat, flat).oneMinus().max(0).sqrt()))).toVar();
      const raw = texture(set, st).rgb.toVar(), pale = smoothstep(0.12, 0.34, dot(raw, vec3(0.34))).mul(metal.oneMinus());
      const base = raw.mul(mix(vec3(1), paint.xyz, pale)).toVar();
      // under a faint lamp from above, in the light of the screens, its own and those around it
      const high = dot(n, normalize(vec3(-0.42, 0.78, 0.5))).mul(0.5).add(0.5), from = normalize(vTo.add(vec3(0, 0, 1e-4)));
      const diffuse = vec3(...KEY).mul(high.mul(high).mul(0.44).add(0.016)).mul(open.mul(open)).add(vSpill.mul(dot(n, from).mul(0.6).add(0.4).max(0)).mul(open.mul(0.6).add(0.4)).mul(1.5)).add(glowing.xyz.mul(own).mul(1.15));
      const nv = max(dot(n, V), 0.02), f0 = mix(vec3(0.045), base, metal), f = f0.add(max(vec3(rough.oneMinus().mul(0.9)), f0).sub(f0).mul(pow(nv.oneMinus(), 5)));
      const shine = around(reflect(V.negate(), n), rough).add(glowing.xyz.mul(own).mul(1.6)).mul(f).mul(open).mul(rough.mul(-0.55).add(1));
      const edge = pow(abs(n.z).oneMinus(), 2.6);
      const body = base.mul(metal.oneMinus()).mul(diffuse).add(shine).add(haze().mul(edge).mul(open).mul(0.1)).add(color(PAL.green).mul(hot).mul(edge.mul(0.9).add(dot(base, vec3(0.34)).mul(0.2))));
      return body.mul(clear());
    };
    m.colorNode = Fn(() => {
      const st = uv().toVar();
      if (part === "glass") return pictureAt(st);
      const V = normalize(u.eye.sub(vAt)).toVar();
      if (part) return setAt(st, V);
      const screen = pictureAt(st, V).toVar();
      return mix(setAt(st, V), screen, step(0.5, glass));
    })();
    return m;
  }
  const HALO = lean ? 0.78 : 1; // (how much of it is drawn)
  /** the light of a screen in the air behind it */
  function haloMaterial(cut = true) {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    m.positionNode = placed(false, false, !lean);
    if (cut) m.maskNode = uncut;
    const glow = varying(attribute("glow", "vec4").xyz);
    m.colorNode = Fn(() => {
      const d = length(uv().sub(0.5)).mul(2 * HALO);
      return glow.mul(exp(d.mul(d).mul(-4.5)).sub(Math.exp(-4.5 * HALO * HALO)).max(0)).mul(0.075);
    })();
    return m;
  }
  function cableMaterial(cut = true) {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: !lean });
    const sway = attribute("sway", "vec4"), tint = varying(attribute("tint", "vec3")), flow = varying(attribute("flow", "vec3"));
    m.positionNode = Fn(() => {
      const p = positionLocal.add(swing(sway.x).mul(sway.y)).add(swing(sway.z).mul(sway.w)).toVar();
      shade(p, normalLocal);
      return p;
    })();
    if (cut) m.maskNode = uncut.and(vAt.z.lessThan(u.near)); // (none across the glass that the camera goes into)
    // the view goes down into them: they come out of the dark from the foot of it up
    if (!lean) m.opacityNode = smoothstep(u.veil, u.veil.add(0.4), screenUV.y);
    m.colorNode = Fn(() => {
      const n = normalize(vNor), l = normalize(vec3(-0.5, 0.7, 0.5)), wet = pow(max(dot(n, normalize(l.add(vec3(0, 0, 1)))), 0), 34);
      const rgb = tint.mul(vec3(...KEY).mul(max(dot(n, l), 0).mul(0.045).add(0.004)).add(vSpill.mul(0.2)))
        .add(vec3(...KEY).mul(wet).mul(0.05)).add(vSpill.mul(wet.mul(0.4))).add(haze().mul(rimLight()).mul(0.1)).toVar();
      // light running down the wires that feed them
      const own = flow.z, run = fract(flow.x.mul(0.16).sub(clock.mul(own.mul(0.25).add(0.32))).add(own.mul(9)));
      const pulse = exp(run.oneMinus().mul(-11)).add(0.03).mul(0.7);
      rgb.addAssign(mix(vec3(0.16, 1, 0.42), vec3(0.1, 0.72, 1), step(0.62, own)).mul(pulse).mul(flow.y).mul(abs(n.z).mul(0.6).add(0.4)));
      return rgb.mul(clear()).mul(smoothstep(-3, -4.6, vAt.z).mul(0.5).add(0.5)); // (and those close to the eye are shapes against the light)
    })();
    return m;
  }

  // ---- the TVs ----
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const TVS = Array.from({ length: MOST }, (_, i) => ({
    i, kind: KIND[i], set: SETS[KIND[i]], brand: -1, x: 0, y: 0, z: -5, s: 1, used: false, seed: rnd(), ph: rnd() * 60, up: 9, // (how high in the view it is: −1..1)
    roll: (rnd() - 0.5) * 0.26, turn: (rnd() - 0.5) * 0.44, yaw: 0, pitch: rnd() * 0.06, q: new THREE.Quaternion(),
    shown: -1, noise: 0, power: 0, hot: 0, come: 0, hit: 0, jolt: 0, wait: rnd(), glow: new THREE.Color(),
  }));
  const shaft = { cells: [], tan: 1, aspect: 1 };
  let meshes = [], cables = null, strands = null, warm = 0, loading = null, laid = "", lastDown = 0;
  // the one pointed at (its place, −1: none) and what it has: a project (or −1) and a brand. last: the last one pointed at
  const F = { tv: -1, tile: -1, brand: -1, last: 0, age: 9, colour: -1, glitch: 2 };
  const all = () => TVS.filter((t) => t.used);

  function lay() {
    for (const t of TVS) {
      const c = shaft.cells[t.i];
      t.used = !!c;
      if (c) Object.assign(t, { x: c.x, y: c.y, z: c.z, s: c.s * t.set.s, yaw: t.turn - c.x * 0.07 }); // (a little towards the middle)
    }
    hang();
  }
  /** the cables, for the TVs as they are */
  function hang() {
    const how = all().map((t) => `${t.x},${t.y}`).join();
    if (!meshes.length || !how || how === laid) return;
    laid = how;
    seed = 5;
    const sets = all().map((t) => {
      const q = Q.setFromEuler(E.set(t.pitch, t.yaw, t.roll, "YXZ")), at = (x, y, z) => new THREE.Vector3(x, y, z).multiplyScalar(t.s).applyQuaternion(q).add(at3.set(t.x, t.y, t.z));
      const { w, d } = t.set, box = new THREE.Box3(); // (0.12: knobs, and the bulge of the glass)
      for (const x of [-w / 2, w / 2]) for (const y of [-0.5, 0.5]) for (const z of [-d, 0.12]) box.expandByPoint(at(x, y, z));
      return { x: t.x, y: t.y, z: t.z, s: t.s, ph: t.ph, apex: at(...t.apex), box };
    });
    const geometry = hangAll(sets, shaft, rnd, high, quality.lean);
    api.sets = sets;
    strands = inRows(geometry);
    if (cables) { cables.geometry.dispose(); cables.geometry = geometry; return; }
    cables = new THREE.Mesh(geometry, cableMaterial(!lean));
    cables.userData.looks = lean && [cables.material, cableMaterial()];
    cables.frustumCulled = false;
    cables.renderOrder = -1; // (before the list's screens, which are in front)
    group.add(cables);
  }
  /** instances, one for each of these TVs, of what `parts` make up: [geometry, material, (on a phone) its material while a project opens].
   *  write(t): what is written for them each frame */
  function instances(parts, list, write) {
    const data = new THREE.InstancedInterleavedBuffer(new Float32Array(list.length * 20), 20).setUsage(THREE.DynamicDrawUsage); // (one buffer: WebGPU allows only eight)
    const made = parts.map(([geo, mat, cut]) => {
      const g = new THREE.InstancedBufferGeometry();
      for (const k of ["position", "normal", "uv", "glass"]) if (geo.attributes[k]) g.setAttribute(k, geo.attributes[k]);
      g.setIndex(geo.index);
      g.instanceCount = list.length;
      ["place", "turn", "state", "glow", "paint"].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      mesh.userData.looks = cut && [mat, cut];
      return mesh;
    });
    made[0].userData.write = () => {
      let i = 0;
      for (const t of list) {
        if (warm >= 3 && !t.seen) continue;
        const p = t.used ? t.at : [0, 1e4, 0, 1], o = write(t);
        data.array.set([...(t.used && o.place || p), ...(o.turn || t.q).toArray(), t.power, t.noise, t.shown, t.hot, t.glow.r, t.glow.g, t.glow.b, t.ph, ...o.paint], i++ * 20);
      }
      for (const mesh of made) { mesh.geometry.instanceCount = i; mesh.visible = i > 0; }
      data.needsUpdate = true;
    };
    return made;
  }
  /** on a phone: as they are while a project opens (1), or at any other time (0) */
  function dress(k) { for (const m of cables ? [...meshes, cables] : meshes) if (m.userData.looks) m.material = m.userData.looks[k]; }
  async function start() {
    const small = high ? "" : "-s", map = (name, more) => picture(`tvs-${name}${quality.lean && name === "set" ? "" : small}.webp`, { ...more, widest: quality.map });
    const [head, set, shape, wear] = await Promise.all([model(lean ? "tvs-lite.pak" : "tvs.pak"), map("set", { anisotropy: lean ? 2 : 4 }), map("shape", { anisotropy: lean ? 1 : 2 }), map("wear")]);
    const types = {};
    for (const h of head.types) { types[h.kind] = h; h.geo.computeVertexNormals(); }
    shape.colorSpace = wear.colorSpace = THREE.NoColorSpace;
    const maps = [set, shape, wear], mats = lean ? ["set", "glass"].map((part) => [setMaterial(maps, part, false), setMaterial(maps, part)]) : [[setMaterial(maps)]];
    for (const t of TVS) {
      t.apex = types[t.kind].apex;
      // (the portables come in colours; what is pale in the others, a little lighter or darker)
      t.paint = [...(t.kind === 2 ? SHELL[t.i % SHELL.length] : Array(3).fill(0.8 + 0.3 * t.seed)), t.set.crop];
    }
    meshes = Object.keys(SETS).flatMap((kind) => {
      const { geo } = types[kind], parts = lean ? [partOf(geo, false), partOf(geo, true)] : [geo];
      return instances(parts.map((g, i) => [g, ...mats[i]]), TVS.filter((t) => t.kind === +kind), (t) => ({ paint: t.paint }));
    });
    const air = new THREE.PlaneGeometry(3.4 * HALO, 3 * HALO).translate(0, 0, -0.75);
    meshes.push(...instances([[air, haloMaterial(!lean), lean && haloMaterial()]], TVS, () => ({ paint: [0, 0, 0, 0] })));
    for (const m of meshes) group.add(m);
    hang();
    if (api.build) { await api.build(group); dress(1); await api.build(group); dress(0); }
    api.ready = true;
  }
  const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), at3 = new THREE.Vector3(), up3 = new THREE.Vector3();
  const D = { tile: -1, x: 0, y: 0, z: 0, h: 1 }; // the one the camera goes into: where the middle of its glass is now, and how tall (it travels from one to the next)
  const FORTH = { z: 0.35, s: 1.1 }; // how that one comes forward: nearer, bigger
  /** the middle of a TV's glass, and how tall it is (there: as it is when it has come forward) */
  function glassOf(t, there) {
    const at = there ? [t.x, t.y, t.z + FORTH.z, t.s * FORTH.s] : t.at || [t.x, t.y, t.z, t.s], v = at3.set(t.set.x, t.set.y, t.set.z).multiplyScalar(at[3]);
    if (!there) v.applyQuaternion(t.q);
    return { x: at[0] + v.x, y: at[1] + v.y, z: at[2] + v.z, h: t.set.h * at[3] };
  }
  const api = {
    group, ready: false,
    build: null, // (on a phone: has the shaders ready before they are needed)
    load() { return (loading ||= start().catch((e) => console.warn("TVs unavailable", e))); },
    /** where each one hangs (framing.js, brandDrop), and the lens they are laid out for: tan (of half of it), aspect */
    setDrop(g) { Object.assign(shaft, g); lay(); },
    /** the brands: one picture, with their cards; now: the one on each TV */
    setBrands(bitmap, n, now) {
      cards.value.dispose();
      cards.value = Object.assign(new THREE.Texture(bitmap), { flipY: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: lean ? 2 : 4, needsUpdate: true });
      u.down.value = Math.ceil(n / CARD.across);
      // (all their colours in one look: each has the browser fetch the whole picture from the GPU)
      const w = CARD.across * 4, small = new OffscreenCanvas(w, u.down.value * 3).getContext("2d", { willReadFrequently: true });
      small.imageSmoothingQuality = "high";
      small.drawImage(bitmap, 0, 0, w, u.down.value * 3);
      const d = small.getImageData(0, 0, w, u.down.value * 3).data;
      for (let k = 0; k < n; k++) {
        const x0 = (k % CARD.across) * 4, y0 = Math.floor(k / CARD.across) * 3, sum = [0, 0, 0];
        for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) sum[j] += linear[d[((y0 + Math.floor(i / 4)) * w + x0 + (i % 4)) * 4 + j]] / 12;
        tint[k] = new THREE.Color(...sum);
      }
      for (const t of TVS) t.brand = now[t.i] ?? -1;
    },
    /** a TV changes to another brand */
    setBrand(k, b) { if (TVS[k]) TVS[k].brand = b; },
    /** this one is pointed at, and that is the project on it (shown once the camera goes into it) */
    feature({ tv, tile, brand }) {
      if (tv === F.tv && tile === F.tile && brand === F.brand) return;
      if (tile >= 0 && tile !== u.tile.value) { F.age = 0; F.colour = -1; u.tile.value = tile; u.feat.value = 0; }
      Object.assign(F, { tv, tile, brand });
      if (tv >= 0) F.last = tv;
    },
    get tile() { return F.tile; },
    sway: u.sway.value, // how far the mouse has them swing (x, z, of one half of them and of the other)
    /** a click: they lose their signal one after the other, from there */
    shock(px, py, camera) {
      if (!group.visible) return;
      group.updateMatrixWorld();
      for (const t of all()) {
        const c = at3.set(t.x, t.y, t.z).applyMatrix4(group.matrixWorld).project(camera);
        t.hit = 0.02 + 0.3 * Math.hypot((c.x - px) * shaft.aspect, c.y - py);
      }
    },
    /** the list's last screen, which has the pictures of the one they all show: `good` once it does */
    follow(s, good, dt) {
      u.feat.value = good && F.age > 0.15 ? damp(u.feat.value, 1, 9, dt) : u.feat.value;
      u.blend.value = s.u.blend.value;
      const pic = s.slides[s.slide]?.tex;
      if (good && pic && F.colour !== pic.id) { F.colour = pic.id; try { average(jobIs, pic.image); } catch { jobIs.copy(GREY); } }
      [s.A, s.B].forEach((sl, k) => {
        slots[k].fit.value.copy(sl.fit.value);
        if (sl.tex && slots[k].node.value !== sl.tex) slots[k].node.value = sl.tex;
      });
    },
    /** the camera is on its way into that one (−1: into none). True once it stands right before it */
    aim(tile, dt, still) {
      if (tile < 0) { D.tile = -1; return false; }
      const t = TVS[F.last], k = D.tile < 0 || still ? 1 : 1 - Math.exp(-12 * dt), g = glassOf(t, 1);
      D.tile = tile;
      for (const c of ["x", "y", "z", "h"]) D[c] += (g[c] - D[c]) * k;
      return Math.hypot(g.x - D.x, g.y - D.y) < 0.012;
    },
    /** the brightest of those in view, as lamps for what is round them (tower.js) */
    lamps: [],
    /**
     * on: the view is among them; eye: the camera that looks down the shaft (tower.js), camera: the one it is all drawn from;
     * far: how far from that the list's screens are (they stay in front); veil: above that height of the view (0: the top, 1: the foot)
     * their cables are not there yet; late: they hang this much lower than they will; dive: how far it is into one of them, yaw: how that
     * one then is turned; px, py: the pointer, which they turn to.
     */
    layout(dt, { on, eye, camera, far, veil, late = 0, dive, yaw, cut, calm, px, py }) {
      on &&= api.ready;
      const warming = api.ready && !on && warm < 3 && ++warm > 0; // (drawn once, unseen, so that its shaders are ready)
      group.visible = on || warming;
      api.lamps.length = 0;
      if (!group.visible) return false;
      const down = -eye.position.y - late, tan = Math.tan(THREE.MathUtils.degToRad(eye.fov / 2));
      u.move.value = calm ? 0 : 1;
      u.cut.value = cut ? 1 : 0;
      u.veil.value = warming ? -1 : Math.max(-1, veil);
      u.eye.value.copy(eye.position).setY(-down);
      u.lod.value = 2 - 1.4 * dive;
      F.age += dt;
      if (on && warm < 3) warm++;
      for (const t of TVS) {
        t.up = t.used ? (t.y + down) / (-t.z * tan) : 99;
        t.seen = Math.abs(t.up) < 1.05 + (1.6 * t.s) / (-t.z * tan); // (the light round it too)
      }
      const here = all().filter((t) => Math.abs(t.up) < 1.2).sort((p, q) => Math.abs(p.up) - Math.abs(q.up));
      // now and then one of them loses its signal for a moment
      F.glitch -= dt;
      if (F.glitch < 0 && !calm) { F.glitch = 1.2 + 3 * rnd(); const t = here[Math.floor(rnd() * here.length)]; if (t) t.noise = Math.max(t.noise, 0.18 + 0.2 * rnd()); }
      const hot = TVS[F.tv];
      for (const t of TVS) {
        const to = t === hot && dive > 0.02 && F.tile >= 0 ? F.tile : t.brand < 0 ? -1 : BRAND + t.brand;
        if (to !== t.shown) { if (!calm && t.shown >= 0) t.noise = 1; t.shown = to; }
        if (t.hit > 0 && (t.hit -= dt) <= 0 && !calm) { t.noise = 1.6; t.jolt = 1; }
        t.noise = Math.max(0, t.noise - dt * 3.6);
        t.jolt = t.jolt > 0.01 ? t.jolt * Math.exp(-dt * 3.4) : 0;
        const wanted = calm || (t.up > -1.1 + 0.3 * t.wait && t.up < 1.4) ? 1 : 0; // (each comes on as it gets near)
        t.power = calm ? wanted : wanted > t.power ? Math.min(1, t.power + dt * 4) : Math.max(0, t.power - dt * 5);
        t.hot = damp(t.hot, t === hot ? 1 : 0, 14, dt);
        t.come = damp(t.come, t === hot && dive > 0 ? 1 : 0, 14, dt);
        const c = t.noise > 0.4 || t.shown < 0 ? GREY : t.shown >= BRAND ? tint[t.shown - BRAND] || GREY : u.feat.value > 0.5 ? jobIs : GREY, k = 1 - Math.exp(-12 * dt);
        t.glow.r += (c.r * t.power - t.glow.r) * k; t.glow.g += (c.g * t.power - t.glow.g) * k; t.glow.b += (c.b * t.power - t.glow.b) * k;
      }
      // where each of them hangs: the one that the camera goes into comes forward, straight
      for (const t of all()) {
        const b = 1 - t.come;
        t.at = [t.x, t.y, t.z + FORTH.z * t.come, t.s * (1 + (FORTH.s - 1) * t.come)];
        const to = calm ? 0 : b, x = t.x / (-t.z * tan * eye.aspect), shake = Math.sin(F.age * 41 + t.ph) * 0.07 * t.jolt;
        t.q.setFromEuler(E.set((t.pitch + Math.max(-0.07, Math.min(0.07, (t.up - py) * 0.07)) * to) * b, (t.yaw + Math.max(-0.17, Math.min(0.17, (px - x) * 0.17)) * to) * b, (t.roll + shake) * b, "YXZ"));
      }
      // the screens are lamps
      for (let i = 0; i < LAMPS; i++) {
        const t = here[i];
        if (!t) { lampIs[i].set(0, 0, 0, 0); continue; }
        const k = 1.5 * t.s * t.s, g = glassOf(t);
        lampAt[i].set(g.x, g.y, g.z + 0.3, 0);
        lampIs[i].set(t.glow.r * k, t.glow.g * k, t.glow.b * k, 0);
        if (i < 5) api.lamps.push({ x: g.x, y: g.y, z: g.z - 0.6, r: t.glow.r * 0.9, g: t.glow.g * 0.9, b: t.glow.b * 0.9 });
      }
      // (the scroll stirs them)
      const rush = Math.min(1, (Math.abs(down - lastDown) / Math.max(dt, 0.001)) * 0.3);
      lastDown = down;
      u.gust.value = damp(u.gust.value, rush, rush > u.gust.value ? 4 : 0.9, dt);
      // the shaft, as its own camera sees it: in front of this one, through its lens
      camera.updateMatrixWorld();
      // (as big again as it is far away: that looks the same, from here)
      const off = Math.max(1, far / 2.7), k = (off * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / tan;
      M.copy(camera.matrixWorld).multiply(M2.makeScale(k, k, off)).multiply(eye.matrixWorldInverse).multiply(M2.makeTranslation(0, -late, 0)).decompose(group.position, group.quaternion, group.scale);
      u.near.value = 9;
      if (warming) group.scale.multiplyScalar(1e-4);
      else if (dive > 0) { // and into one of them, until the middle of its glass is where the list's thumbnail is
        const end = (0.97 * BARS) / D.h, f0 = group.scale.y;
        at3.set(D.x, D.y, D.z + 0.06);
        up3.copy(at3).multiply(group.scale).applyQuaternion(group.quaternion).add(group.position); // (where it is now)
        group.scale.set(group.scale.x * (end / group.scale.x) ** dive, f0 * (end / f0) ** dive, group.scale.z * (end / group.scale.z) ** dive);
        const f = (group.scale.y - f0) / (end - f0);
        group.quaternion.slerp(Q.setFromEuler(E.set(0, yaw, 0)), dive);
        group.position.copy(up3).multiplyScalar(1 - f).sub(at3.multiply(group.scale).applyQuaternion(group.quaternion));
        u.near.value = D.z + 1.6 * (1 - smooth(0, 0.35, dive));
      }
      for (const m of meshes) m.userData.write?.();
      if (lean) dress(cut || dive > 0 || warm === 2 ? 1 : 0);
      if (warm < 3 || dive > 0) strands?.(); else { const half = tan * (lean ? 7 : 15) + 0.6; strands?.(half - down, -half - down); }
      return on;
    },
    /** where each of them is in the window, for the page: x, y (its middle), w, h, all in pixels; w is 0 for those out of it */
    boxes(camera, w, h) {
      group.updateMatrixWorld();
      const out = new Float32Array(TVS.length * 4);
      for (const t of all()) {
        if (Math.abs(t.up) > 1.4) continue;
        const c = at3.set(t.x, t.y, t.z).applyMatrix4(group.matrixWorld).project(camera), x = c.x, y = c.y;
        const tall = (up3.set(t.x, t.y + t.s, t.z).applyMatrix4(group.matrixWorld).project(camera).y - y) * h * 0.5; // (a unit of it)
        out.set([Math.round((x + 1) * w) / 2, Math.round((1 - y) * h) / 2, Math.round(tall * 1.28), Math.round(tall * 1.06)], t.i * 4);
      }
      return out;
    },
  };
  return api;
}
