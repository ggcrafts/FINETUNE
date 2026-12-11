// FineTune V5 lab — the hero: an old computer wired to a projector, throwing the reel onto a tripod screen.
//
// Built from the Blender scene (lab/v5/source/hero-projector: build.py bakes it, hero-projector-mockup.blend is
// the copy it reads). Local units are Blender metres with Y up: (x, y, z) here = (x, z, −y) there.
//   hero.pak         the meshes, packed (load.js): "set" (everything the cameras can see) and "cloth" (the front of the screen)
//   hero-set.webp    the set under the scene's own lights, baked in Cycles
//   hero-light.webp  the same set lit only by a white picture on the screen: times the reel's average colour
//   hero-floor.webp  the floor, both of those side by side; its reflections are live
//   hero-cloth.webp  the cloth under the projector's lamp: folds, stains, fall-off
//
// The picture is thrown from the lens through a projective map, with the faults of an old projector: a warm lamp
// that flickers and takes a moment to light and focus, a hot spot, colour fringes, dust on the lens, specks,
// light leaking through the blacks, and, close up, the pixels of its panel.

import * as THREE from "three/webgpu";
import {
  Fn, uniform, attribute, texture, uv, vec2, vec3, vec4, float, varying, positionGeometry, positionWorld, cameraPosition, cameraWorldMatrix,
  screenUV, screenSize, fwidth, floor, fract, length, dot, max, min, abs, mix, smoothstep, exp, sin, clamp, hash, interleavedGradientNoise, time,
  select, step, reflector,
} from "three/tsl";
import { model, picture as load } from "./load.js";
import { sparing } from "./quality.js";
import { ofFilm } from "./screen.js";

const FLOOR = -1.1057;
const LENS = [11.36, 0.32, 23.325];
const PIC = { x: 15.96, y: 8.9, z: 3.85, w: 9.4 * 16 / 9, h: 9.4 };   // the projected picture
const FRONT = 4.02;                                                    // the nearest fold of the cloth
const PATCH = { x: -14, z: -12, size: 60 };                            // the floor that was baked
const BOUNCE = 0.0329, FLOOR_BOUNCE = 0.0362;                          // what full white means in those two bakes
const SCALE = 1 / PIC.h;                                               // the picture ends up one unit tall

// the mockup's camera
const CAM = {
  pos: new THREE.Vector3(23.2696, 0.5976, 41.2473),
  quat: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0.9163, 0.0428, -0.3982), new THREE.Vector3(0.0006, 0.9941, 0.1082), new THREE.Vector3(0.4005, -0.0994, 0.9109))),
  tanV: 0.3375, tanH: 0.6, // half the view, at 16:9
};
// on a phone held upright: from behind the computer, the screen over the projector
const TALL = { pos: new THREE.Vector3(16.5, 1.9, 53), look: new THREE.Vector3(14.4, 4.4, 4), tanV: 0.36, tanH: 0.245 };
const PIVOT = new THREE.Vector3(PIC.x, PIC.y, PIC.z); // the mouse turns the camera around the picture

const ROOM = 1.05;     // the room's lights, over what the Blender scene has

const BW = 16, BH = 9; // the picture as the beam sees it

const loadMap = (name, more) => load(name, { counted: true, anisotropy: 4, ...more });

/** what sits on the lens: soft dust and a couple of hairs (white = clean) */
function lensDirt() {
  const W = 512, H = 288, c = new OffscreenCanvas(W, H), g = c.getContext("2d");
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = r() * H, s = 3 + r() ** 2 * 22, a = 0.05 + r() * 0.13;
    const d = g.createRadialGradient(x, y, 0, x, y, s);
    d.addColorStop(0, `rgba(30,22,12,${a})`); d.addColorStop(0.6, `rgba(30,22,12,${a * 0.7})`); d.addColorStop(1, "rgba(30,22,12,0)");
    g.fillStyle = d; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  g.lineCap = "round";
  for (const [x, y, dx, dy, b] of [[96, 60, 34, 22, 14], [395, 214, -26, 30, -12], [300, 40, 16, -10, 6]]) {
    for (const [w, a] of [[5, 0.05], [3, 0.09], [1.4, 0.16]]) {
      g.lineWidth = w; g.strokeStyle = `rgba(20,15,8,${a})`;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + dx / 2 + b, y + dy / 2 - b, x + dx, y + dy); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  return t;
}

/** smooth tiling noise, for the haze in the beam */
function hazeTexture() {
  const N = 64, G = 8, d = new Uint8Array(N * N * 4), grid = Float32Array.from({ length: G * G }, () => Math.random());
  const f = (t) => t * t * (3 - 2 * t), at = (x, y) => grid[(y % G) * G + (x % G)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const gx = (x / N) * G, gy = (y / N) * G, x0 = Math.floor(gx), y0 = Math.floor(gy), tx = f(gx - x0), ty = f(gy - y0);
    const a = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx, b = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
    d[(y * N + x) * 4] = 255 * (a * (1 - ty) + b * ty);
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createHero(quality) {
  const high = quality.tier === "high", small = { widest: quality.map };
  const group = new THREE.Group();
  group.visible = false;
  group.scale.setScalar(SCALE);
  const shift = new THREE.Vector3(-PIC.x, -PIC.y, -FRONT).multiplyScalar(SCALE); // the cloth stands at z = 0
  group.position.copy(shift);

  const u = {
    power: uniform(0),                          // the room's own lights
    lamp: uniform(0),                           // the projector's (flickers)
    beam: uniform(1),                           // how much of its light hangs in the air
    focus: uniform(1),                          // how far out of focus it is
    weave: uniform(new THREE.Vector2()),        // the picture never sits quite still
    slip: uniform(0),                           // how far the film has slipped in the gate (0..1 of a picture: a click)
    fit: uniform(new THREE.Vector2(1, 1)),
    avg: uniform(new THREE.Color(0, 0, 0)),     // the picture's average colour (linear)
  };
  const LAMP = vec3(1.04, 0.975, 0.86); // an old lamp is warm

  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  let picture = null;   // [texture, aspect]
  const pics = [];      // every place the shaders read it
  const picAt = (st) => { const n = texture(picture?.[0] || blank, vec2(st.x, st.y.oneMinus())); pics.push(n); return n; };

  const beamData = new Uint8Array(BW * BH * 4);
  const beamTex = new THREE.DataTexture(beamData, BW, BH);
  beamTex.colorSpace = THREE.SRGBColorSpace;
  beamTex.magFilter = beamTex.minFilter = THREE.LinearFilter;
  beamTex.needsUpdate = true;
  const dirt = lensDirt(), haze = hazeTexture();

  // ---- the picture on the cloth ----
  const ASPECT = PIC.w / PIC.h;
  function pictureMaterial(cloth) {
    const mat = new THREE.MeshBasicNodeMaterial();
    const P = varying(positionGeometry);
    mat.colorNode = Fn(() => {
      // from the lens, through this point of the cloth, to the plane where the picture is square
      const k = float(PIC.z - LENS[2]).div(P.z.sub(LENS[2]));
      const p = vec2(P.x.sub(LENS[0]).mul(k).add(LENS[0] - PIC.x).div(PIC.w), P.y.sub(LENS[1]).mul(k).add(LENS[1] - PIC.y).div(PIC.h)).add(u.weave).toVar();
      const r2 = dot(p, p).toVar();

      // the panel's pixels, once the camera is close enough to make them out
      const cells = vec2(480, 270);
      const gone = fract(p.y.add(0.5).add(u.slip)).toVar(), gap = select(u.slip.greaterThan(0), smoothstep(0.02, 0.028, min(gone, gone.oneMinus())), float(1)).toVar(); // (the line between two pictures)
      const here = vec2(p.x, select(u.slip.greaterThan(0), gone.sub(0.5), p.y)).toVar();
      const cell = here.add(0.5).mul(cells).toVar();
      const px = max(fwidth(cell.x), fwidth(cell.y));
      const near = smoothstep(0.34, 0.2, px).toVar();
      const f = abs(fract(cell).sub(0.5));
      const grid = float(1).sub(smoothstep(0.33, 0.5, max(f.x, f.y)).mul(0.42).mul(near)).mul(near.mul(0.12).add(1));
      const at = mix(here, floor(cell).add(0.5).div(cells).sub(0.5), near.mul(0.85)).toVar();

      // out of focus, more towards the corners, and the three colours not quite on top of each other
      const blur = u.focus.mul(0.03).add(r2.mul(0.0045)).add(0.0006).mul(near.mul(0.6).oneMinus());
      const fringe = vec2(0.0009, 0.0003).add(p.mul(r2).mul(0.004));
      const sum = vec3(0).toVar();
      const TAPS = high
        ? [[0, 0], [1, 0], [0.5, 0.87], [-0.5, 0.87], [-1, 0], [-0.5, -0.87], [0.5, -0.87], [0.3, 0.45], [-0.45, -0.2]]
        : [[0, 0], [0.8, 0.5], [-0.5, 0.8], [-0.8, -0.5], [0.5, -0.8]];
      for (const [x, y] of TAPS) {
        const q = at.add(vec2(x, y).mul(blur).mul(vec2(1 / ASPECT, 1)));
        const st = (o) => clamp(q.add(o).mul(u.fit).add(0.5), 0.001, 0.999);
        sum.addAssign(vec3(picAt(st(fringe)).r, picAt(st(vec2(0))).g, picAt(st(fringe.negate())).b));
      }
      const raw = ofFilm(sum.div(TAPS.length).toVar());
      const luma = dot(raw, vec3(0.2126, 0.7152, 0.0722));
      const pic = max(mix(vec3(luma), raw, 1.15), 0).mul(gap).toVar();

      // dust and scratches running through
      const n = floor(time.mul(15));
      const marks = float(1).toVar();
      for (let i = 0; i < 3; i++) {
        const c = vec2(hash(n.add(i * 131)), hash(n.add(i * 377 + 59))).sub(0.5);
        const size = hash(n.add(i * 211 + 17)).mul(0.005).add(0.0015);
        marks.subAssign(smoothstep(size, size.mul(0.4), length(p.sub(c).mul(vec2(ASPECT, 1)))).mul(step(0.7, hash(n.add(i * 97 + 5)))).mul(0.75));
      }
      const era = floor(time.mul(0.9));
      const line = abs(p.x.sub(hash(era.add(3)).sub(0.5)).sub(sin(time.mul(9)).mul(0.0007)));
      const scratch = smoothstep(0.0011, 0.0002, line).mul(step(0.62, hash(era.add(41)))).mul(0.1).mul(hash(n.add(7)).mul(0.6).add(0.4));

      const hot = float(1.1).sub(r2.mul(0.95));                         // brighter in the middle
      const hum = sin(p.y.mul(7).add(time.mul(1.7))).mul(0.018).add(1);   // a slow band rolling up
      const dust = texture(dirt, vec2(p.x.add(0.5), float(0.5).sub(p.y))).r;
      const leak = vec3(0.0085, 0.0088, 0.0105);                        // no lamp like this does black
      const light = pic.mul(marks).add(scratch.mul(luma.add(0.15))).mul(dust).mul(grid).mul(hum).mul(hot).add(leak).toVar();

      // its edge, fringed like the rest; past it, stray light
      const soft = u.focus.mul(0.025).add(0.0022);
      const inside = (o) => { const q = abs(p.add(o)).sub(0.5); return smoothstep(soft, soft.negate(), max(q.x.mul(ASPECT), q.y)); };
      const lit = light.mul(vec3(inside(fringe), inside(vec2(0)), inside(fringe.negate())));
      const out = max(max(abs(p.x).sub(0.5).mul(ASPECT), abs(p.y).sub(0.5)), 0);
      const stray = vec3(u.avg).mul(exp(out.mul(-9))).mul(0.055);

      const fabric = texture(cloth, uv()).rgb;
      return fabric.mul(1.08).mul(lit.add(stray).mul(LAMP).mul(u.lamp).add(vec3(0.0038, 0.0046, 0.0039).mul(u.power)));
    })();
    return mat;
  }

  // ---- the beam: light caught by the haze between the lens and the picture ----
  const L = vec3(...LENS);
  const local = (w) => w.sub(vec3(shift.x, shift.y, shift.z)).div(SCALE); // world to the set's metres
  const beamColor = (a, b) => texture(beamTex, vec2(a.add(0.5), float(0.5).sub(b))).level(0).rgb;
  function beamMesh() {
    const hw = PIC.w / 2, hh = PIC.h / 2, z = PIC.z + 0.5;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([...LENS,
      PIC.x - hw, PIC.y - hh, z, PIC.x + hw, PIC.y - hh, z, PIC.x + hw, PIC.y + hh, z, PIC.x - hw, PIC.y + hh, z], 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1, 1, 3, 2, 1, 4, 3]);
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending });
    const STEPS = high ? 18 : 9;
    const depth = LENS[2] - z;
    mat.colorNode = Fn(() => {
      const ro = local(cameraPosition).toVar();
      const end = local(positionWorld).toVar();
      const far = length(end.sub(ro)).toVar();
      const rd = end.sub(ro).div(far).toVar();
      const s0 = float(0).toVar(), s1 = far.toVar();
      // the four sides, then the lens end: each one cuts the ray (f0 + s·f1 ≤ 0 is inside)
      const cut = (f0, f1) => {
        const s = f0.negate().div(f1.add(select(f1.lessThan(0), float(-1e-6), float(1e-6)))).toVar();
        s1.assign(select(f1.greaterThan(0), min(s1, s), s1));
        s0.assign(select(f1.greaterThan(0), s0, max(s0, s)));
      };
      // how far down the beam a point is: 0 at the lens, 1 at the screen
      const t0 = float(LENS[2]).sub(ro.z).div(depth).toVar(), t1 = rd.z.negate().div(depth).toVar();
      for (const side of [1, -1]) {
        cut(ro.x.sub(L.x).mul(side).sub(t0.mul((PIC.x - LENS[0]) * side + hw)), rd.x.mul(side).sub(t1.mul((PIC.x - LENS[0]) * side + hw)));
        cut(ro.y.sub(L.y).mul(side).sub(t0.mul((PIC.y - LENS[1]) * side + hh)), rd.y.mul(side).sub(t1.mul((PIC.y - LENS[1]) * side + hh)));
      }
      cut(float(0.015).sub(t0), t1.negate());
      const ds = max(s1.sub(s0), 0).div(STEPS).toVar();
      const jitter = interleavedGradientNoise(screenUV.mul(screenSize).floor().add(time.mul(60).floor().mod(64).mul(5.588238))).toVar();
      const sum = vec3(0).toVar();
      for (let i = 0; i < STEPS; i++) {
        const X = ro.add(rd.mul(s0.add(ds.mul(jitter.add(i))))).toVar();
        const t = max(float(LENS[2]).sub(X.z).div(depth), 0.015).toVar();
        const a = X.x.sub(L.x).div(t).sub(PIC.x - LENS[0]).div(PIC.w), b = X.y.sub(L.y).div(t).sub(PIC.y - LENS[1]).div(PIC.h);
        const smoke = texture(haze, vec2(X.x.mul(0.035).add(time.mul(0.011)), X.y.mul(0.05).add(X.z.mul(0.03)).sub(time.mul(0.016)))).level(0).r
          .mul(texture(haze, vec2(X.z.mul(0.045).sub(time.mul(0.007)), X.y.mul(0.11).add(time.mul(0.013)))).level(0).r).mul(2.6).add(0.3);
        // brightest where it is still narrow, gone by the time it reaches the cloth
        const dens = float(1).div(t.mul(t).mul(9).add(0.16)).mul(smoothstep(1, 0.55, t));
        sum.addAssign(beamColor(a, b).add(0.02).mul(smoke).mul(dens));
      }
      return sum.mul(ds).mul(0.026).mul(LAMP).mul(u.lamp).mul(u.beam);
    })();
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = 3;
    return m;
  }

  // ---- dust drifting through the beam ----
  function motes(count) {
    const flat = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", flat.attributes.position); g.setAttribute("uv", flat.attributes.uv); g.setIndex(flat.index);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = count;
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const sd = attribute("seed", "vec4");
    const t = sd.z.mul(0.82).add(0.1);
    const a = fract(sd.x.add(time.mul(sd.w.sub(0.5)).mul(0.016))).sub(0.5), b = fract(sd.y.add(time.mul(sd.x.sub(0.35)).mul(0.013))).sub(0.5);
    const at = L.add(vec3(a.mul(PIC.w).add(PIC.x - LENS[0]), b.mul(PIC.h).add(PIC.y - LENS[1]), float(PIC.z - LENS[2])).mul(t))
      .add(vec3(sin(time.mul(0.31).add(sd.y.mul(40))), sin(time.mul(0.23).add(sd.x.mul(50))), 0).mul(0.14));
    const size = sd.w.mul(sd.w).mul(0.05).add(0.018);
    mat.positionNode = at.add(positionGeometry.mul(size));
    const glint = varying(sin(time.mul(sd.x.mul(1.4).add(0.5)).add(sd.z.mul(60))).mul(0.5).add(0.5));
    const edge = varying(smoothstep(0.5, 0.4, max(abs(a), abs(b))));
    const where = varying(vec2(a, b)), along = varying(t);
    mat.colorNode = Fn(() => {
      const d = length(uv().sub(0.5)).mul(2);
      return beamColor(where.x, where.y).add(0.03).mul(smoothstep(1, 0.2, d)).mul(glint.mul(glint)).mul(edge)
        .mul(float(0.95).div(along.mul(along).mul(2).add(0.3))).mul(LAMP).mul(u.lamp).mul(u.beam);
    })();
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = 4;
    return m;
  }

  // ---- and through the whole room: specks far off, soft discs close to the camera ----
  function airDust(count) {
    const flat = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", flat.attributes.position); g.setAttribute("uv", flat.attributes.uv); g.setIndex(flat.index);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = count;
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const sd = attribute("seed", "vec4");
    const a = fract(sd.x.add(time.mul(sd.w.sub(0.4)).mul(0.004))), b = fract(sd.y.add(time.mul(sd.z.sub(0.6)).mul(0.005)));
    const ends = (x) => smoothstep(0, 0.06, x).mul(smoothstep(1, 0.94, x)); // (they go round: out before they jump)
    const at = vec3(a.mul(28).add(3), b.mul(12.5).add(FLOOR + 0.1), sd.z.mul(42).add(5))
      .add(vec3(sin(time.mul(0.19).add(sd.y.mul(40))), sin(time.mul(0.23).add(sd.x.mul(50))).mul(0.6), sin(time.mul(0.13).add(sd.w.mul(30)))).mul(0.35));
    const d = length(at.sub(local(cameraPosition)));
    // out of focus away from the middle of the room: wider, and fainter for it
    const base = sd.w.mul(sd.w).mul(0.026).add(0.013);
    const wide = abs(float(1).sub(d.div(26))).mul(0.13).mul(smoothstep(1, 0.5, d.div(26)).add(0.2));
    const size = base.add(wide);
    mat.positionNode = at.add(cameraWorldMatrix.mul(vec4(positionGeometry.xy.mul(size.mul(2)), 0, 0)).xyz);
    const disc = varying(smoothstep(1.5, 5, size.div(base)));
    // lit by the beam and the picture, more the nearer it floats to them, and a little by the room
    const along = clamp(float(LENS[2]).sub(at.z).div(LENS[2] - PIC.z), 0, 1);
    const axis = L.add(vec3(PIC.x - LENS[0], PIC.y - LENS[1], PIC.z - LENS[2]).mul(along));
    const lamp = exp(length(at.sub(axis)).sub(along.mul(5)).max(0).mul(-0.16));
    const light = varying(vec3(u.avg).mul(LAMP).mul(u.lamp).mul(lamp).mul(1.1).add(vec3(0.19, 0.15, 0.098).mul(u.power)));
    const turn = sin(time.mul(sd.x.mul(0.9).add(0.25)).add(sd.z.mul(60))).mul(0.5).add(0.5); // flakes turning over
    const glint = varying(turn.mul(turn).mul(0.8).add(0.2).mul(ends(a)).mul(ends(b)).mul(smoothstep(1.4, 3.5, d)).mul(base.div(size).pow(1.02)));
    mat.colorNode = Fn(() => {
      const q = length(uv().sub(0.5)).mul(2);
      const shape = mix(smoothstep(1, 0.1, q), smoothstep(1, 0.6, q).mul(q.mul(q).mul(0.35).add(0.6)), disc);
      return light.mul(shape).mul(glint).mul(u.power).mul(1.15);
    })();
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = 5;
    return m;
  }

  /** a soft light: around the picture on its cloth, or at the lens */
  function glow(x, y, z, w, h, node) {
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    mat.colorNode = node(uv().sub(0.5));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.renderOrder = 2;
    return m;
  }

  // ---- the floor: baked light, and a live reflection of everything above ----
  function floorMesh(map) {
    const refl = sparing(reflector({ resolutionScale: high ? 0.5 : 0.35, generateMipmaps: true, bounces: false }), quality.mirror);
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true });
    const CX = 16, CZ = 20;
    const vP = varying(positionGeometry.xy);
    mat.colorNode = Fn(() => {
      const p = vec2(vP.x.add(CX), float(CZ).sub(vP.y)).toVar();
      const st = clamp(p.sub(vec2(PATCH.x, PATCH.z)).div(PATCH.size), 0.003, 0.997);
      const room = texture(map, vec2(st.x.mul(0.5), st.y)).rgb, screen = texture(map, vec2(st.x.mul(0.5).add(0.5), st.y)).rgb;
      // sharp at the foot of the screen, blurrier towards the viewer
      const away = smoothstep(2, 44, p.y).toVar();
      const lod = away.mul(2.6).add(0.4);
      const sum = vec3(0).toVar();
      let total = 0;
      const taps = quality.lean ? [[0, 0, 1], [0.5, -1.2, 1], [-0.5, 1.2, 1]] : [[0, 0, 2], [0.45, -0.8, 1.4], [-0.45, 0.8, 1.4], [-0.6, -1.5, 1], [0.6, 1.5, 1], [0.5, 2.4, 0.6], [-0.5, -2.4, 0.6]];
      for (const [x, y, w] of taps) {
        sum.addAssign(refl.sample(screenUV.flipX().add(vec2(x, y).mul(away.mul(0.0095).add(0.0008)))).level(lod).rgb.mul(w));
        total += w;
      }
      const far = smoothstep(40, 15, abs(p.x.sub(CX)).add(abs(p.y.sub(CZ)).mul(0.4)));
      return room.mul(u.power).mul(ROOM).add(screen.mul(FLOOR_BOUNCE * 2.4).mul(vec3(u.avg)).mul(u.lamp)).mul(far.mul(0.75).add(0.25)).add(sum.div(total).mul(mix(float(0.46), float(0.36), away)));
    })();
    mat.opacityNode = smoothstep(86, 48, length(vP));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(CX, FLOOR, CZ);
    m.add(refl.target);
    m.renderOrder = -2;
    return m;
  }

  const api = { group, u, ready: false, failed: false, loaded: null };
  api.loaded = (async () => {
    const [geo, set, light, floorMap, cloth] = await Promise.all([
      model("hero.pak", true), loadMap(high ? "hero-set.webp" : "hero-set-m.webp", small), loadMap("hero-light.webp", small), loadMap("hero-floor.webp", small), loadMap("hero-cloth.webp", small),
    ]);
    const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    mat.colorNode = texture(set, uv()).rgb.mul(u.power).mul(ROOM).add(texture(light, uv()).rgb.mul(BOUNCE * 3.2).mul(vec3(u.avg)).mul(u.lamp));
    const halo = glow(PIC.x, PIC.y, PIC.z + 0.3, PIC.w * 2, PIC.h * 2.4, (p) => Fn(() => {
      const q = abs(p.mul(vec2(2, 2.4))).sub(0.5).mul(vec2(ASPECT, 1));
      const d = length(max(q, 0));
      const fade = smoothstep(0.5, 0.2, max(abs(p.x), abs(p.y)));
      return vec3(u.avg).mul(LAMP).mul(exp(d.mul(-5)).mul(smoothstep(0, 0.004, d)).mul(0.04).mul(fade).mul(u.lamp).mul(u.beam));
    })());
    const flare = glow(LENS[0], LENS[1], LENS[2], 7, 7, (p) => Fn(() => {
      const d = length(p).mul(2);
      return vec3(u.avg).mul(0.8).add(0.05).mul(LAMP).mul(exp(d.mul(-7)).mul(smoothstep(1, 0.5, d)).mul(0.5).mul(u.lamp).mul(u.beam));
    })());
    const meshes = [new THREE.Mesh(geo.set.geo, mat), new THREE.Mesh(geo.cloth.geo, pictureMaterial(cloth)), floorMesh(floorMap),
      halo, flare, beamMesh(), motes(high ? 170 : 80), airDust(high ? 800 : 300)];
    meshes.slice(0, 2).forEach((m) => { m.frustumCulled = false; });
    group.add(...meshes);
    api.ready = true;
  })().catch((e) => { api.failed = true; console.warn("hero unavailable", e); });

  // ---- the projector ----
  let clock = 0, lastLook = 0, dip = 0, jump = 0, jolt = 9;
  const eye = new OffscreenCanvas(BW, BH).getContext("2d", { willReadFrequently: true });
  const lin = new Float32Array(256).map((_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
  const avg = new THREE.Color(0, 0, 0);
  const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /** the lamp striking: a couple of weak flashes, then up */
  const strike = (t) => 0.5 * ease(0.35, 0.4, t) * (1 - ease(0.42, 0.6, t)) + 0.35 * ease(0.72, 0.76, t) * (1 - ease(0.8, 0.95, t)) + ease(1.0, 2.3, t);
  const UP = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), side = new THREE.Vector3(), turn = new THREE.Quaternion(), tilt = new THREE.Quaternion(), mat4 = new THREE.Matrix4();

  return Object.assign(api, {
    setPicture(tex, aspect) {
      picture = [tex, aspect];
      for (const n of pics) if (n.value !== tex) n.value = tex;
      if (aspect > ASPECT) u.fit.value.set(ASPECT / aspect, 1); else u.fit.value.set(1, aspect / ASPECT);
    },
    /** a frame of the reel, for the colour of the beam and of the room (a dozen times a second is enough) */
    look(frame) {
      if (!group.visible) return;
      const now = performance.now();
      if (now - lastLook < (quality.look || 75)) return;
      lastLook = now;
      eye.drawImage(frame, 0, 0, BW, BH);
      const d = eye.getImageData(0, 0, BW, BH).data;
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) {
        for (let k = 0; k < 3; k++) beamData[i + k] = beamData[i + k] * 0.45 + d[i + k] * 0.55;
        beamData[i + 3] = 255;
        r += lin[d[i]]; g += lin[d[i + 1]]; b += lin[d[i + 2]];
      }
      beamTex.needsUpdate = true;
      const n = BW * BH;
      avg.setRGB(r / n, g / n, b / n);
    },
    /** a click */
    jolt() { jolt = 0; },
    /** power: the room (0..1); beam: the light in the air (0..1) */
    update(dt, power, beam, reduced) {
      group.visible = api.ready && power > 0.002;
      if (!group.visible) return;
      if (picture) clock += dt;
      const t = reduced ? 99 : clock;
      u.power.value = power * (reduced ? 1 : ease(0, 1.4, clock));
      u.beam.value = beam;
      u.avg.value.lerp(avg, 1 - Math.exp(-dt * 12));
      // the lamp breathes, and now and then dips
      const now = performance.now() / 1000;
      if (!reduced && Math.random() < dt * 0.35) dip = 0.1 + Math.random() * 0.16;
      dip = Math.max(0, dip - dt * 1.6);
      const flicker = reduced ? 1 : 1 + 0.02 * Math.sin(now * 23.1) + 0.016 * Math.sin(now * 61.7 + 1) + 0.012 * Math.sin(now * 3.1) - dip;
      u.lamp.value = strike(t) * flicker * Math.min(1, power * 1.5);
      // racking focus as it warms up, then holding it, nearly
      u.focus.value = (1 - ease(1.5, 2.9, t)) + 0.35 * ease(2.9, 3.3, t) * (1 - ease(3.3, 4, t)) + 0.018 + 0.012 * Math.sin(now * 0.7);
      if (!reduced && Math.random() < dt * 0.5) jump = 1;
      jump *= Math.exp(-dt * 14);
      const w = reduced ? 0 : 0.00035;
      // a click: the film jumps out of the gate, two pictures go by, the lamp flares, and it is all a little soft for a moment
      jolt += dt;
      const j = reduced ? 1 : Math.min(1, jolt / 0.75), far = 2 * (1 - (1 - j) ** 3);
      u.slip.value = j < 1 ? Math.max(1e-4, far % 1) : 0;
      if (j < 1) { u.lamp.value *= 1 + 0.9 * (1 - j) * (Math.random() < 0.4 ? -0.8 : 1); u.focus.value += 0.5 * (1 - j) ** 2; jump = Math.max(jump, 2 * (1 - j)); }
      u.weave.value.set(Math.sin(now * 5.3) * w, Math.sin(now * 7.9 + 2) * w + jump * 0.0022);
    },
    /** the camera: the mockup's framing turned by yaw/pitch (rad) around the picture. Fills pos and quat (world);
     *  returns the vertical field of view in degrees. */
    pose(aspect, yaw, pitch, pos, quat) {
      let tan;
      if (aspect < 1) {
        pos.copy(TALL.pos);
        // the shorter the phone, the higher it looks: the screen stays clear of the title
        const up = THREE.MathUtils.clamp((aspect - 0.5) / 0.1, 0, 1) * 2.6;
        quat.setFromRotationMatrix(mat4.lookAt(TALL.pos, at.copy(TALL.look).setY(TALL.look.y + up), UP));
        tan = Math.max(TALL.tanV, TALL.tanH / aspect);
      } else {
        pos.copy(CAM.pos);
        quat.copy(CAM.quat);
        tan = Math.max(CAM.tanV, CAM.tanH / aspect);
      }
      side.set(1, 0, 0).applyQuaternion(quat);
      turn.setFromAxisAngle(UP, yaw).multiply(tilt.setFromAxisAngle(side, pitch));
      pos.sub(PIVOT).applyQuaternion(turn).add(PIVOT).multiplyScalar(SCALE).add(shift);
      quat.premultiply(turn);
      return THREE.MathUtils.radToDeg(Math.atan(tan)) * 2;
    },
  });
}
