// FineTune V5 lab — the kinetic LED wall: 14 × 6 LED cabinets, each on its own actuator.
//
// Measured from the Blender mockup (lab/v5/source/led-wall/led-wall-mockup.blend): a concave wall of 2 m
// modules on a 37.85 m arc, the camera low and to the right of its middle with a 30 mm lens, and a diagonal
// wave of light that pushes the cabinets out 0.44 / 0.79 / 1.43 m. Local units are Blender metres with Y up:
// (x, y, z) here = (x, z, −y) there.
//
// The motion is simulated here, one spring per actuator with a top speed, so cabinets have weight. The show
// loops: the wave alone, then a wave that leaves the reel playing behind it (bright areas come forward), then
// a wave that clears it. Over it, words that ask for a click (posters.js). A click sets off one thing or another (BLASTS) and
// turns the page: the skills (posters.js, each with a film beside it) and then the card (card.js). A ring in the page's colour
// goes out from where the click was, and leaves the page behind it; with the scroll, the brain thinks and the wave comes from
// there. The cabinets keep still behind the words. The pointer pushes the cabinets under it.
//
// Two small textures (one texel per cabinet) carry the result to the shaders:
//   A = the light a cabinet gives off (rgb) and how far out it is, in metres (a)
//   B = wave light (r), picture (g), pointer light (b), page (a; below 0: the second of the two it can show at once)

import * as THREE from "three/webgpu";
import {
  Fn, uniform, attribute, instanceIndex, texture, textureLoad, ivec2, int, vec2, vec3, vec4, float, varying,
  positionGeometry, normalGeometry, uv, screenUV, fwidth, floor, fract, length, dot, max, min, mix, smoothstep, step, exp,
  sin, cos, clamp, color, hash, reflector, select, time,
} from "three/tsl";
import { PAL, ofFilm } from "./screen.js";
import { CARD_PAGE, DARK_PAGE, START_PAGE, damp, smooth } from "./timeline.js";
import { sparing } from "./quality.js";

/** the colour of its light when nothing has changed it (linear). A lit LED is a purer green: driven past white it would wash out */
export const CALM = new THREE.Color(PAL.green).multiply(new THREE.Color(0.5, 1, 0.6)).toArray();
const COLS = 14, ROWS = 6, N = COLS * ROWS;
const RADIUS = 37.85, STEP = 0.051434;      // the arc the fronts stand on, and the angle between two columns
const CENTRE_Z = 38.886;                    // the arc's centre (its x is 0)
const PITCH = 2;                            // between two rows
const FLOOR = -1.11;
const LEDS = 16;                            // per cabinet side
const PUSH = 1.8;                           // the furthest the wave pushes (1.43 in the mockup)
const HW = 0.93, HH = 0.965, BEVEL = 0.035, DEEP = 0.34; // a cabinet: half size, chamfer, thickness

// the mockup's camera
const CAM = {
  pos: new THREE.Vector3(23.2696, 0.5976, 41.2473),
  quat: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0.9163, 0.0428, -0.3982), new THREE.Vector3(0.0006, 0.9941, 0.1082), new THREE.Vector3(0.4005, -0.0994, 0.9109))),
  tanV: 0.3375, tanH: 0.6, // half the view, at 16:9
};
// and where a tall view stands to look at the brain (the computer is at PLACE, in core.js)
const HEAD = { yaw: 0.5, pitch: 0.05, pos: new THREE.Vector3(-14.4 + 24 * Math.sin(0.5), 3.2, 2.4 + 24 * Math.cos(0.5)) };
const SCALE = 0.1;          // Blender metres → scene units
const YAW = -0.4142;        // turns the set so that the camera ends up looking straight ahead
// where the orbits turn: the middle of the wall
const PIVOT = new THREE.Vector3(RADIUS * Math.sin(6.5 * STEP), 5, CENTRE_Z - RADIUS * Math.cos(6.5 * STEP));

// the wave, by distance from its crest in columns: how far out (of PUSH) and how bright
const ramp = (keys) => (x) => {
  const i = Math.min(keys.length - 2, Math.floor(x));
  return x >= keys.length - 1 ? 0 : keys[i] + (keys[i + 1] - keys[i]) * (x - i);
};
const waveOut = ramp([1, 0.553, 0.31, 0]);
const waveLit = ramp([1, 0.39, 0.22, 0]);
const PASS = 6;            // seconds for a wave to cross
const CARD_PASS = 2.6;     // and for the one that brings the card
const PAGE_PASS = 1.5;     // and for the one that brings a skill
const LEAD = 0.5;          // the brain thinks this long before that wave is there
const RING_PASS = 1.15;    // and for the ring a click sends out
// its crest, in columns (measured along the diagonal: column − row, −5..13): a wave enters as the last one leaves
const FROM = -6, TO = 14, SPAN = TO - FROM;

/** One module: the cabinet (moves), its piston and guide rods (stretch), the chassis behind (fixed). */
function moduleGeometry() {
  const pos = [], nor = [], part = [], idx = []; // part: how much of the push a point takes (0..1), kind
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const quad = (pts, w, kind) => { // counter-clockwise from the outside
    const base = pos.length / 3;
    a.fromArray(pts[1]).sub(b.fromArray(pts[0]));
    n.fromArray(pts[2]).sub(b);
    n.crossVectors(a, n).normalize();
    pts.forEach((p, i) => { pos.push(...p); nor.push(n.x, n.y, n.z); part.push(w[i], kind); });
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  // a ring of side faces between two rectangles (or polygons): `back` and `front` are lists of points
  const loft = (back, front, wBack, wFront, kind) => back.forEach((p, i) => {
    const j = (i + 1) % back.length;
    quad([p, back[j], front[j], front[i]], [wBack, wBack, wFront, wFront], kind);
  });
  const rect = (hw, hh, z) => [[-hw, -hh, z], [hw, -hh, z], [hw, hh, z], [-hw, hh, z]];
  const ring = (r, z, sides, x = 0, y = 0) => Array.from({ length: sides }, (_, i) => {
    const t = (i / sides) * Math.PI * 2;
    return [x + r * Math.cos(t), y + r * Math.sin(t), z];
  });
  const one = [1, 1, 1, 1], none = [0, 0, 0, 0];
  quad(rect(HW - BEVEL, HH - BEVEL, 0), one, 0);                                              // the LED face
  loft(rect(HW, HH, -BEVEL), rect(HW - BEVEL, HH - BEVEL, 0), 1, 1, 1);                       // chamfer
  loft(rect(HW, HH, -DEEP), rect(HW, HH, -BEVEL), 1, 1, 2);                                   // sides
  quad(rect(HW, HH, -DEEP).reverse(), one, 2);                                                // back
  loft(ring(0.21, -1.4, 12), ring(0.21, -DEEP, 12), 0, 1, 3);                                 // piston
  for (const x of [-0.66, 0.66]) for (const y of [-0.7, 0.7]) loft(ring(0.045, -1.4, 6, x, y), ring(0.045, -DEEP, 6, x, y), 0, 1, 3);
  loft(rect(0.36, 0.36, -1.5), rect(0.36, 0.36, -0.85), 0, 0, 2); quad(rect(0.36, 0.36, -0.85), none, 2); // sleeve
  loft(rect(0.9, 0.94, -2.4), rect(0.9, 0.94, -1.4), 0, 0, 2); quad(rect(0.9, 0.94, -1.4), none, 2);      // chassis
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("part", new THREE.Float32BufferAttribute(part, 2));
  g.setIndex(idx);
  g.instanceCount = N;
  return g;
}

function stateTexture() {
  const t = new THREE.DataTexture(new Uint16Array(N * 4), COLS, ROWS, THREE.RGBAFormat, THREE.HalfFloatType);
  t.needsUpdate = true;
  return t;
}

export function createLedWall(quality) {
  const group = new THREE.Group();
  group.visible = false;
  group.scale.setScalar(SCALE);
  group.rotation.y = YAW;

  const texA = stateTexture(), texB = stateTexture();
  const nothing = () => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; };
  const blank = nothing(); // (a texture each, for the three nodes: three merges the ones that start on the same)

  const u = {
    power: uniform(0),    // 0 = the whole set in the dark
    fit: uniform(new THREE.Vector2(1, 1)), // how much of the picture the wall shows: of its width, of its height
    win: uniform(new THREE.Vector4(0, 0, COLS, ROWS)),   // the cabinets it covers: left, bottom, right, top
    noise: uniform(0),    // static
    boxes: [0, 1].map(() => uniform(new THREE.Vector4(0, 0, COLS, ROWS))), // what the pages cover
    hue: uniform(new THREE.Color(...CALM)), // the colour of its light
    duo: uniform(0),      // how much of the picture is in that colour
    rings: [0, 1].map(() => uniform(new THREE.Vector4(0, 0, 0, 0))), // waves on the floor: x, z, radius, light
  };
  const HUE = vec3(u.hue), PEARL = color(PAL.pearl);

  // ---- where a module stands ----
  const col = int(instanceIndex).mod(COLS), row = int(instanceIndex).div(COLS);
  const at = ivec2(col, row);
  const stA = textureLoad(texA, at), stB = textureLoad(texB, at);
  const th = float(col).mul(STEP);
  const right = vec3(cos(th), 0, sin(th)), out = vec3(sin(th).negate(), 0, cos(th));
  const centre = vec3(sin(th).mul(RADIUS), float(row).mul(PITCH), float(CENTRE_Z).sub(cos(th).mul(RADIUS)));
  const place = (x, y, z) => centre.add(right.mul(x)).add(vec3(0, y, 0)).add(out.mul(z));

  // ---- the modules ----
  const part = attribute("part", "vec2");
  const mat = new THREE.MeshBasicNodeMaterial();
  const depth = positionGeometry.z.add(part.x.mul(stA.a));
  // (with the card on, the cabinets close up: no gaps through its words)
  const shut = stB.a.abs().mul(part.x);
  mat.positionNode = place(positionGeometry.x.mul(shut.mul(STEP * RADIUS * 0.5 / HW - 1).add(1)), positionGeometry.y.mul(shut.mul(PITCH * 0.5 / HH - 1).add(1)), depth);

  const vCell = varying(vec2(float(col), float(row)));
  const vXY = varying(positionGeometry.xy), vZ = varying(depth), vN = varying(normalGeometry), vKind = varying(part.y);
  const vA = varying(stA), vB = varying(stB);
  const vHeight = varying(float(row).mul(PITCH).add(positionGeometry.y));
  // the module next door on this face's side: its front lights that face, where the face stands out past it
  const side = ivec2(int(normalGeometry.x.mul(1.4).round()), int(normalGeometry.y.mul(1.4).round()));
  const nb = at.add(side);
  const inside = nb.x.greaterThanEqual(0).and(nb.x.lessThan(COLS)).and(nb.y.greaterThanEqual(0)).and(nb.y.lessThan(ROWS))
    .and(side.x.abs().add(side.y.abs()).greaterThan(0));
  const nbAt = ivec2(clamp(nb.x, 0, COLS - 1), clamp(nb.y, 0, ROWS - 1));
  const vNb = varying(select(inside, textureLoad(texA, nbAt), vec4(0, 0, 0, 9)));

  const ledCell = vXY.div(vec2(HW - BEVEL, HH - BEVEL)).mul(0.5).add(0.5).mul(LEDS);
  const ledId = clamp(floor(ledCell), 0, LEDS - 1);
  const wallUv = vCell.add(ledId.add(0.5).div(LEDS)).div(vec2(COLS, ROWS));
  // the picture covers the wall, or its first few columns: the middle of it (its rows come top first). Static tears it sideways
  const band = floor(wallUv.y.mul(ROWS * LEDS / 3));
  const tear = hash(band.add(floor(time.mul(16)).mul(37))).sub(0.5).mul(u.noise).mul(0.3);
  const inWin = wallUv.mul(vec2(COLS, ROWS)).sub(u.win.xy).div(u.win.zw.sub(u.win.xy)).sub(0.5);
  const picture = texture(blank, vec2(inWin.x.mul(u.fit.x).add(0.5).add(tear), float(0.5).sub(inWin.y.mul(u.fit.y)))).level(0);

  // the pages: finer LEDs than the picture's, so that they can be read
  const onWall = vCell.add(vXY.div(vec2(HW, HH)).mul(0.5).add(0.5));
  const pageTex = u.boxes.map((b) => { const p = onWall.sub(b.xy).div(b.zw.sub(b.xy)); return texture(nothing(), vec2(p.x, p.y.oneMinus())); });

  mat.colorNode = Fn(() => {
    // the LED matrix: round emitters, evened out where they get too small to draw
    const px = max(fwidth(ledCell.x), fwidth(ledCell.y)).toVar();
    const r = length(fract(ledCell).sub(0.5));
    const dots = mix(smoothstep(px.mul(0.6).add(0.37), float(0.37).sub(px.mul(0.6)), r), float(0.43), smoothstep(0.32, 0.75, px)).toVar();
    const spark = hash(ledId.x.add(ledId.y.mul(LEDS)).add(vCell.x.mul(271)).add(vCell.y.mul(3571))).mul(0.3).add(0.85);

    const snow = hash(ledId.x.add(ledId.y.mul(LEDS)).add(vCell.x.mul(271)).add(vCell.y.mul(3571)).add(floor(time.mul(20)).mul(1733)));
    const pic = mix(ofFilm(picture.rgb), mix(PEARL, HUE, 0.45).mul(snow.mul(snow)), u.noise).toVar();
    const luma = dot(pic, vec3(0.2126, 0.7152, 0.0722)).toVar();
    const rich = max(mix(vec3(luma), pic, 1.25), 0).mul(1.28).toVar();
    rich.assign(mix(rich, mix(HUE.mul(mix(luma, luma.sqrt(), max(u.duo.sub(0.5), 0))).mul(1.7), vec3(luma), smoothstep(0.3, 0.9, luma).mul(0.75)), u.duo));
    const lit = vB.r, paged = vB.a.abs();
    const wave = HUE.mul(lit).mul(1.9);
    const touch = mix(HUE, PEARL, 0.3).mul(vB.b).mul(1.3).mul(vB.g.mul(0.5).oneMinus()).mul(paged.mul(0.82).oneMinus());
    const light = wave.mul(spark).add(rich.mul(vB.g).mul(paged.mul(0.78).oneMinus())).add(touch).toVar();
    const fine = px.mul(2), r2 = length(fract(ledCell.mul(2)).sub(0.5));
    const dots2 = mix(smoothstep(fine.mul(0.6).add(0.4), float(0.4).sub(fine.mul(0.6)), r2), float(0.5), smoothstep(0.3, 0.7, fine));
    const card = max(select(vB.a.lessThan(0), pageTex[1].rgb, pageTex[0].rgb), 0).mul(paged).mul(dots2.mul(0.7).add(0.65)).mul(lit.mul(0.5).add(1));

    // a lamp high up in front of the wall: just enough to see the dark cabinets by
    const lamp = exp(float(11).sub(vHeight).mul(-0.16)).mul(u.power);
    const epoxy = mix(vec3(0.0016, 0.0024, 0.0022), vec3(0.007, 0.0105, 0.0088), dots).mul(lamp.mul(1.6).add(0.25));
    const idle = HUE.mul(0.016).mul(dots).mul(spark).mul(u.power); // LEDs on standby
    const face = epoxy.add(idle.mul(paged.oneMinus())).add(light.mul(dots.mul(1.12).add(0.05))).add(card);

    // the bodywork: black metal, lit by the module next door and, from above, by the lamp
    const over = vZ.sub(vNb.a).toVar();
    const spill = vNb.rgb.mul(exp(max(over, 0).mul(-0.95))).mul(smoothstep(0, 0.05, over));
    const metal = select(vKind.greaterThan(2.5), float(1), float(0.62));
    const body = vec3(0.0022, 0.0027, 0.003).add(spill.mul(metal)).add(PEARL.mul(max(vN.y, 0)).mul(lamp).mul(0.035))
      .add(PEARL.mul(lamp).mul(max(vN.x, 0)).mul(0.006)) // the end of the wall, seen from the side
      .add(PEARL.mul(lamp).mul(select(vKind.greaterThan(2.5), float(0.012), float(0))));
    const chamfer = vec3(0.004, 0.005, 0.0055).add(vA.rgb.mul(0.32)).add(spill.mul(0.5)).add(PEARL.mul(max(vN.y, 0)).mul(lamp).mul(0.06)).add(card.mul(0.55));
    return select(vKind.lessThan(0.5), face, select(vKind.lessThan(1.5), chamfer, body));
  })();

  const modules = new THREE.Mesh(moduleGeometry(), mat);
  modules.frustumCulled = false;
  group.add(modules);

  // ---- the glow around a lit face (instead of a bloom pass) ----
  const haloGeo = new THREE.InstancedBufferGeometry();
  const flat = new THREE.PlaneGeometry(1, 1);
  haloGeo.setAttribute("position", flat.attributes.position);
  haloGeo.setAttribute("uv", flat.attributes.uv);
  haloGeo.setIndex(flat.index);
  haloGeo.instanceCount = N;
  const haloMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const spread = quality.lean ? 3.4 : 4.4;
  haloMat.positionNode = place(positionGeometry.x.mul(spread), positionGeometry.y.mul(spread), stA.a.add(0.06));
  const vGlow = varying(stA.rgb);
  haloMat.colorNode = Fn(() => {
    const d = length(uv().sub(0.5)).mul(2);
    const f = smoothstep(1, 0.1, d);
    return vGlow.mul(f.mul(f)).mul(0.16);
  })();
  const halos = new THREE.Mesh(haloGeo, haloMat);
  halos.frustumCulled = false;
  halos.renderOrder = 2;
  group.add(halos);

  // ---- the floor: a dark mirror, blurrier the further a reflection reaches from the wall's foot ----
  const refl = sparing(reflector({ resolutionScale: quality.tier === "high" ? 0.5 : 0.35, generateMipmaps: true, bounces: false }), quality.mirror, () => api.aside?.() || []);
  const floorMat = new THREE.MeshBasicNodeMaterial({ transparent: true });
  const vFloor = varying(positionGeometry.xy);
  const FX = 12, FZ = 24; // the middle of the floor
  floorMat.colorNode = Fn(() => {
    const p = vec2(vFloor.x.add(FX), float(FZ).sub(vFloor.y));
    const away = float(RADIUS).sub(length(p.sub(vec2(0, CENTRE_Z)))).toVar(); // metres in front of the wall
    const blur = smoothstep(-1, 22, away).toVar();
    const lod = blur.mul(3.2).add(0.6);
    const rings = u.rings.map((r) => { const q = length(p.sub(r.xy)).sub(r.z); return exp(q.mul(q).mul(-0.35)).add(exp(min(q, 0).mul(0.5)).mul(step(q, 0)).mul(0.25)).mul(r.w).mul(smoothstep(-3, 0.5, away)); });
    const over = rings[0].add(rings[1]).toVar();
    const base = screenUV.flipX().add(vec2(0.004, 0.02).mul(over));
    // seen this low, roughness smears a reflection up and down more than sideways
    const taps = quality.lean ? [[0, 0, 1], [0.3, -1.4, 1], [-0.3, 1.4, 1]] : [[0, 0, 2], [0.2, -1, 1.2], [-0.2, 1, 1.2], [0.5, 2.1, 0.7], [-0.5, -2.1, 0.7]];
    const sum = vec3(0).toVar();
    let total = 0;
    for (const [x, y, w] of taps) {
      const off = vec2(x, y).mul(blur.mul(0.016).add(0.0012));
      sum.addAssign(refl.sample(base.add(off)).level(lod).rgb.mul(w));
      total += w;
    }
    // and the light the whole wall throws, hardly a reflection any more
    const wide = vec3(0).toVar();
    const round = quality.lean ? [[-0.04, -0.05], [0.04, 0.05]] : [[-0.05, 0.02], [0.05, -0.02], [-0.02, -0.1], [0.02, 0.1], [0, 0]];
    for (const [x, y] of round) wide.addAssign(refl.sample(base.add(vec2(x, y))).level(4.6).rgb.div(round.length));
    const strength = mix(float(0.5), float(0.3), blur);
    return vec3(0.0012, 0.002, 0.0022).mul(u.power).add(sum.div(total).mul(strength)).add(wide.mul(0.12)).add(HUE.mul(over).mul(0.16));
  })();
  floorMat.opacityNode = smoothstep(72, 38, length(vFloor));
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(FX, FLOOR, FZ);
  floorMesh.add(refl.target);
  floorMesh.renderOrder = -2;
  group.add(floorMesh);

  // ---- the show ----
  const cab = Array.from({ length: N }, (_, i) => ({
    c: i % COLS, r: Math.floor(i / COLS),
    x: 0, vel: 0, lit: 0, pic: 0, touch: 0, page: 0, slot: 0, to: -1, // (to: the slot its page is in; −1: none)
    k: 70 * (0.85 + 0.3 * ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1), // no two springs alike
  }));
  const seen = new Float32Array(N * 3);          // the picture, averaged per cabinet (linear)
  const bright = new Float32Array(N);            // its brightness, 0..1 over the picture's own range
  const eye = new OffscreenCanvas(COLS, ROWS).getContext("2d", { willReadFrequently: true });
  const lin = new Float32Array(256).map((_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
  const half = THREE.DataUtils.toHalfFloat;
  let clock = 0, on = false, lastLook = 0, hasPicture = false;
  let reel = null, clip = null, locked = false, lockT = 99, jitT = 0; // what there is to play: the reel and, beside a skill, its film
  const jit = new Float32Array(N);
  // the pages: { tex, box, win (the cabinets that play the film), face (its colour, per cabinet; a: 1 where it covers it) }.
  // Two can be on at once, the one that leaves and the one that comes
  const pages = [], slots = [-1, -1], EMPTY = new Float32Array(N * 4);
  let page = -1, slot = 0, pageT = 99, pass = PAGE_PASS, lead = LEAD, ring = null, beatT = 0; // (ring: where the click was, { c, r })
  const blankPage = nothing();
  const showing = () => page < 0 || page === START_PAGE; // (the reel and the waves)
  const floorRings = [{ t: 99, x: 0, z: 0, k: 1 }, { t: 99, x: 0, z: 0, k: 1 }];
  const faceOf = (k) => (k < 0 ? EMPTY : pages[slots[k]]?.face || EMPTY);
  const ALL = [0, 0, COLS, ROWS];
  const play = (p) => {
    const w = u.win.value, a = (w.z - w.x) / (w.w - w.y);
    picture.value = p.tex;
    u.fit.value.set(Math.min(1, a / p.aspect), Math.min(1, p.aspect / a));
  };
  const sum = [0, 0, 0, 0];

  /** what the actuators see of the picture: its brightness, cabinet by cabinet */
  function look(frame, aspect) {
    if (!on || !frame) return;
    const now = performance.now();
    if (now - lastLook < (quality.look || 110)) return;
    lastLook = now;
    const w = frame.displayWidth || frame.width, h = frame.displayHeight || frame.height, p = u.win.value, across = p.z - p.x, up = p.w - p.y;
    const sw = w * Math.min(1, across / up / aspect), sh = h * Math.min(1, aspect / (across / up));
    eye.drawImage(frame, (w - sw) / 2, (h - sh) / 2, sw, sh, p.x, ROWS - p.w, across, up);
    const d = eye.getImageData(0, 0, COLS, ROWS).data;
    let lo = 1, hi = 0;
    for (let i = 0; i < N; i++) {
      const c = i % COLS, r = Math.floor(i / COLS), j = ((ROWS - 1 - r) * COLS + c) * 4;
      if (c < p.x || c >= p.z || r < p.y || r >= p.w) { bright[i] = 0; seen.fill(0, i * 3, i * 3 + 3); continue; }
      for (let k = 0; k < 3; k++) seen[i * 3 + k] = lin[d[j + k]];
      const l = (0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2]) / 255;
      bright[i] = l;
      if (l < lo) lo = l;
      if (l > hi) hi = l;
    }
    const span = Math.max(0.25, hi - lo);
    for (let i = 0; i < N; i++) bright[i] = Math.max(0, Math.min(1, (bright[i] - lo) / span));
    hasPicture = true;
  }

  // ---- what a click sets off, one after another: how far it pushes the cabinet that is dc, dr from it, t seconds later (0..1,
  // below 0: pulls it in); len: how long it lasts; noise: how much static there is ----
  const bell = (q, w) => Math.exp(-(q * q) / w);
  const BLASTS = [
    { len: 1.9, at: (dc, dr, t) => { const d = Math.hypot(dc, dr), k = Math.max(0, 1 - t / 1.9); return (1.15 * bell(d - t * 9, 1.1) - 0.5 * bell(d - t * 9 + 2.2, 1.2) + 0.8 * bell(d - t * 9 + 4.6, 1.1)) * k; } }, // rings
    { len: 1.5, at: (dc, dr, t) => { const k = Math.max(0, 1 - t / 1.5); return Math.max(Math.abs(dr) < 0.5 ? bell(Math.abs(dc) - t * 15, 2.6) : 0, Math.abs(dc) < 0.5 ? bell(Math.abs(dr) - t * 8, 1.6) : 0, 0.8 * k * k * (Math.abs(dr) < 0.5 || Math.abs(dc) < 0.5 ? 1 : 0)) * Math.sqrt(k); } }, // a cross
    { len: 2.4, at: (dc, dr, t) => { const d = Math.hypot(dc, dr), k = Math.max(0, 1 - t / 2.4); return d > t * 12 ? 0 : Math.max(0, Math.cos(Math.atan2(dr, dc) * 2 - d * 0.85 + t * 8.5)) ** 2 * 1.15 * Math.sin(Math.PI * Math.min(1, k * 1.15)); } }, // a spiral
    { len: 1.1, noise: 0.95, at: (dc, dr, t, i) => (Math.hypot(dc, dr) < t * 26 ? (jit[i] * 1.6 - 0.15) * Math.max(0, 1 - t / 1.1) : 0) }, // a signal lost
    { len: 2.3, at: (dc, dr, t, i, c, r) => { const k = Math.max(0, 1 - t / 2.3), late = Math.max(0, t - Math.abs(dc) * 0.05), h = ROWS * (0.5 + 0.5 * Math.sin(late * 12 + c * 2.1) * Math.sin(late * 5 + c)) * Math.min(1, late * 6); return r < h * k + 0.2 * k ? 0.95 * Math.min(1, k * 2) : 0; } }, // an equalizer
  ];
  const HINT = { len: 1.7, lit: 0.9, at: (dc, dr, t) => { const d = Math.hypot(dc, dr), k = Math.max(0, 1 - t / 1.7); return t < 0.28 ? -1.1 * bell(d, 0.9) * Math.sin((Math.PI * t) / 0.28) : Math.min(1, 1.5 * k) * k * bell(d - (t - 0.28) * 4.4, 0.8); } };
  let blasts = [], turn0 = 0; // those going on: { ...one of them, c, r, t }

  const within = (w, c, r) => !!w && c >= w[0] && c < w[2] && r >= w[1] && r < w[3];
  let thumpT = 9, surgeT = 9;
  const api = {
    group, u,
    beat: 0, kick: 1,               // how near the next wave is (0..1; 0 = none is coming), and how big a thought that is
    still: -1,                      // the page that is all there, at rest (−1: none is)
    light: new THREE.Color(0, 0, 0), // what the wall throws to its left, where the computer stands
    /** what is drawn: the cabinets, the floor */
    show(cabinets, floor) { modules.visible = halos.visible = cabinets; floorMesh.visible = floor; },
    /** page `k`: its picture (an ImageBitmap), the cabinets it covers, those that play a film, the one its hint is at, and how much of the film is in its colour */
    setPage(k, bitmap, box, win, spot, duo = 0.5) {
      const t = new THREE.Texture(bitmap), face = new Float32Array(N * 4), was = pages[k]?.tex;
      t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;
      t.needsUpdate = true;
      eye.clearRect(0, 0, COLS, ROWS);
      eye.drawImage(bitmap, box[0], ROWS - box[3], box[2] - box[0], box[3] - box[1]);
      const d = eye.getImageData(0, 0, COLS, ROWS).data;
      for (let n = 0; n < N; n++) {
        const c = n % COLS, r = Math.floor(n / COLS), q = ((ROWS - 1 - r) * COLS + c) * 4;
        for (let h = 0; h < 3; h++) face[n * 4 + h] = lin[d[q + h]];
        face[n * 4 + 3] = within(box, c, r) ? 1 : 0;
      }
      pages[k] = { tex: t, box, win, face, spot, duo };
      slots.forEach((on, n) => { if (on === k) { pageTex[n].value = t; u.boxes[n].value.set(...box); } });
      if (k === page && win) u.win.value.set(...win);
      was?.dispose();
    },
    /** the reel, for the LEDs (a texture) and for the actuators (a frame, looked at a few times a second) */
    setPicture(tex, aspect, frame) {
      reel = { tex, aspect };
      if (!showing()) return;
      play(reel);
      look(frame, aspect);
    },
    /** the same for the film beside a skill */
    setClip(tex, aspect, frame) {
      clip = { tex, aspect };
      if (page < 0 || page >= CARD_PAGE) return;
      if (!locked) { locked = true; lockT = 0; lastLook = 0; }
      play(clip);
      look(frame, aspect);
    },
    /** turns to page `k` (−1: none, the reel). from: the click it comes from, { c, r }. The film comes with setClip */
    turnTo(k, from = null) {
      if (k === DARK_PAGE) pages[k] ||= { tex: blankPage, box: ALL, win: null, face: EMPTY };
      if (k >= 0 && !pages[k]) k = -1;
      if (k === page) return;
      const was = page;
      ring = from && { c: from.c, r: from.r };
      pass = ring ? RING_PASS : k === CARD_PAGE || was === CARD_PAGE ? CARD_PASS : PAGE_PASS;
      lead = ring ? 0.16 : LEAD;
      page = k; pageT = -lead; beatT = 0;
      if (k >= 0) { slot = 1 - slot; slots[slot] = k; pageTex[slot].value = pages[k].tex; u.boxes[slot].value.set(...pages[k].box); }
      if (showing()) { u.win.value.set(...ALL); if (was >= 0 && was !== START_PAGE) clock = k < 0 ? PASS * 2 : PASS; if (reel) play(reel); } // (to the card, the film stays until the wave has passed)
      else if (pages[k].win) { u.win.value.set(...pages[k].win); locked = false; }
    },
    /** a click on it, there (in cabinets) */
    tap(c, r, kind = turn0++) { blasts.push({ ...BLASTS[kind % BLASTS.length], c, r, t: 0 }); if (blasts.length > 4) blasts.shift(); },
    /** it shows where to click: a ring, like the one a click sends out */
    hint() {
      const p = pages[page], spot = p?.spot || (p?.win && [(p.win[0] + p.win[2] - 1) / 2, (p.win[1] + p.win[3] - 1) / 2]);
      if (spot && pageT > pass) blasts.push({ ...HINT, c: spot[0], r: spot[1], t: 0 });
    },
    /** the brain has been given a shock: a wave crosses the wall */
    surge() { surgeT = -0.3; },
    /** a wave over the floor, from there: which of the two, where, how bright */
    splash(n, x, z, k = 1) { Object.assign(floorRings[n], { t: 0, x, z, k }); },

    /** power 0..1; hand: { c, r, on } where the pointer is on the wall, in cabinets, and how present it is; off: how far from
     *  the middle of a page the scroll is (0..1); heat: how excited the brain is */
    update(dt, power, hand, reduced, { off = 0, heat = 0 } = {}) {
      if (power > 0 && !on) clock = 0.8; // every visit opens with the wave
      on = power > 0;
      u.power.value = power;
      if (!on) { clock += Math.min(dt, 0.04); api.beat = clock / PASS > 5 ? (clock = 0) : (clock / PASS) % 1; api.light.setRGB(0, 0, 0); return; }
      dt = Math.min(dt, 0.04);
      clock += dt; pageT += dt; lockT += dt; thumpT += dt; surgeT += dt;
      if (reduced && pageT < pass * 2) pageT = pass * 2;
      const skill = page >= 0 && page < CARD_PAGE, start = page === START_PAGE, surgeCrest = FROM + (surgeT / 1.2) * SPAN;

      // four passes: wave | wave, the picture comes on behind it | picture | wave, the picture goes off behind it
      const pageCrest = ring ? (pageT / pass) * (Math.hypot(Math.max(ring.c, COLS - ring.c), Math.max(ring.r, ROWS - ring.r)) + 1) : FROM + (pageT / pass) * SPAN;
      // (on a touch screen the view only goes by: the picture stays, once it is on)
      const at = reduced ? 0 : quality.touch ? Math.min(2, 1 + Math.floor(clock / PASS)) : Math.floor(clock / PASS) % 4;
      const crest = reduced ? 8 : FROM + ((clock / PASS) % 1) * SPAN;
      // this pass's wave, the next one's and the last one's (the picture has none)
      const waves = reduced ? (showing() ? [8] : []) : [at !== 2 && crest, at !== 1 && crest - SPAN, at !== 3 && crest + SPAN].filter((x) => x !== false);
      // the brain thinks, then the wave comes; on a skill it goes on thinking, faster and faster
      api.kick = 1;
      if (pageT < 0 && page >= 0) api.beat = 1 + 0.3 * (pageT / lead);
      else if (showing()) api.beat = reduced || at === 1 ? 0 : (clock / PASS) % 1;
      else if (skill && !reduced) {
        const was = Math.floor(beatT);
        beatT += dt * (0.16 + 0.95 * heat * heat);
        if (Math.floor(beatT) > was) thumpT = 0;
        api.beat = beatT % 1; api.kick = 0.25 + 0.45 * heat;
      } else api.beat = 0;

      let torn = 0;
      blasts = blasts.filter((b) => (b.t += dt) < b.len);
      for (const b of blasts) if (b.noise) torn = Math.max(torn, b.noise * (1 - b.t / b.len));
      const snowy = !skill || reduced ? 0 : locked ? Math.max(1 - smooth(0.05, 0.5, lockT), off * 0.3) : 1;
      const nz = u.noise.value = damp(u.noise.value, Math.max(snowy, torn), 14, dt);
      u.duo.value = damp(u.duo.value, skill ? pages[page].duo : 0, 6, dt);
      jitT += dt;
      if ((nz > 0.02 || blasts.length) && jitT > 0.09) { jitT = 0; for (let n = 0; n < N; n++) jit[n] = Math.random() ** 2; }
      floorRings.forEach((f, n) => { f.t += dt; u.rings[n].value.set(f.x, f.z, f.t * 26, f.t < 4 && !reduced ? f.k * Math.exp(-f.t * 1.5) : 0); });

      const A = texA.image.data, B = texB.image.data, hue = u.hue.value;
      let calm = page >= 0 && pageT > pass && surgeT > 2; // (is its page all there?)
      for (let n = 0; n < N; n++) {
        const s = cab[n], d = s.c - s.r;
        let far = 99;
        for (const w of waves) far = Math.min(far, Math.abs(d - w));
        // a page comes in, and goes, with a wave of its own; behind it the others are just a ripple
        const along = ring ? Math.hypot(s.c - ring.c, s.r - ring.r) : d;
        const front = Math.min(pageT > 0 && pageT < pass * 1.4 && !reduced ? Math.abs(along - pageCrest) : 99, surgeT < 1.7 ? Math.abs(d - surgeCrest) : 99);
        if (along < pageCrest) s.to = page < 0 ? -1 : slot;
        const own = faceOf(s.to), cover = own[n * 4 + 3], here = s.to < 0 ? null : pages[slots[s.to]], film = within(here?.win, s.c, s.r);
        if (s.to >= 0 && s.slot !== s.to && s.page < 0.06) s.slot = s.to;
        const still = s.to < 0 ? 0 : start ? 0.72 : cover ? 1 : film ? 0.75 : 0.9;
        const thump = thumpT < 1.2 ? bell(s.c + 1.5 - thumpT * 24, 2.4) * api.kick : 0;
        const wave = Math.max(waveOut(far) * (1 - still * 0.93), waveOut(front) * 0.85, thump * 0.3);
        const show = s.to >= 0 && !start ? +(film && skill && (locked || !reduced)) : !showing() ? 0 : !hasPicture || at === 0 ? 0 : at === 1 ? +(d < crest) : at === 2 ? 1 : +(d > crest);
        // the hand pushes a dip into it; what is round that swells back
        const far2 = Math.hypot(s.c - hand.c, s.r - hand.r);
        let touch = hand.on * (bell(far2, 2.4) - 0.4 * bell(far2 - 2.9, 1.2));
        let flash = 0;
        for (const b of blasts) {
          const k = b.at(s.c - b.c, s.r - b.r, b.t, n, s.c, s.r);
          if (b.lit) flash = Math.max(flash, k * b.lit);
          if (Math.abs(k) > Math.abs(touch)) touch = k;
        }
        const goal = (Math.max(wave * PUSH, show * (bright[n] * (1 - nz) + jit[n] * nz * 0.8) * (start ? 0.95 - 0.7 * s.page : 0.95), Math.max(0, touch) * (2.1 - 0.75 * still)) + Math.min(0, touch)) * power;
        // the actuator: a spring with a top speed
        s.vel += ((goal - s.x) * s.k - s.vel * 13.5) * dt;
        s.vel = Math.max(-5.5, Math.min(5.5, s.vel));
        s.x += s.vel * dt;
        s.lit = damp(s.lit, Math.max(waveLit(far) * (1 - still * 0.96), waveLit(front), thump * 0.35, flash) * power, 14, dt);
        s.page = damp(s.page, s.to >= 0 && s.slot === s.to ? cover * power : 0, s.to >= 0 && s.slot === s.to ? 6 : 18, dt);
        s.pic = damp(s.pic, show * power, 7, dt);
        if (cover && (s.page < 0.9 || Math.abs(s.x) > 0.35)) calm = false; // (the wave that comes round now and then hardly moves them)
        const pressed = Math.max(0, touch - flash) * power;
        s.touch = damp(s.touch, pressed, pressed > s.touch ? 16 : 3.6, dt); // (the light lingers where it has been)

        const q = n * 4, face = faceOf(s.slot), l = s.lit * 0.85 + s.touch * 0.4 * (1 - 0.6 * s.pic) * (1 - 0.8 * s.page), p = s.pic * 0.55 * (1 - 0.75 * s.page), f = s.page * 0.3;
        const seeing = p * (1 - nz), snow = p * nz * jit[n] * 0.5;
        const red = hue.r * l + seen[n * 3] * seeing + snow * 0.7 + face[q] * f, grn = hue.g * l + seen[n * 3 + 1] * seeing + snow + face[q + 1] * f, blu = hue.b * l + seen[n * 3 + 2] * seeing + snow * 0.8 + face[q + 2] * f;
        const w = Math.exp(-s.c * 0.22); // (the near end lights the computer most)
        sum[0] += red * w; sum[1] += grn * w; sum[2] += blu * w; sum[3] += w;
        A[q] = half(red);
        A[q + 1] = half(grn);
        A[q + 2] = half(blu);
        A[q + 3] = half(Math.max(-0.45, s.x));
        B[q] = half(s.lit);
        B[q + 1] = half(s.pic);
        B[q + 2] = half(s.touch * (start ? 2 : 1)); // (there is little on that page for the light to spoil)
        B[q + 3] = half(s.slot ? -s.page : s.page);
      }
      api.still = calm ? page : -1;
      api.light.setRGB(sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]);
      sum.fill(0);
      texA.needsUpdate = texB.needsUpdate = true;
    },

    /** the corners of page `k` in the window (x, y of each, pixels: top left, top right, bottom right, bottom left) */
    corners(k, camera, w, h) {
      const [left, low, right, top] = pages[k].box;
      group.updateMatrixWorld();
      return [[left, top], [right, top], [right, low], [left, low]].flatMap(([c, r]) => {
        const th = (c - 0.5) * STEP;
        o.set(Math.sin(th) * RADIUS, (r - 0.5) * PITCH, CENTRE_Z - Math.cos(th) * RADIUS).applyMatrix4(group.matrixWorld).project(camera);
        return [(o.x + 1) * 0.5 * w, (1 - o.y) * 0.5 * h];
      });
    },
    /** where on the floor a world ray lands: { x, z }, or null */
    floorAt(ray) {
      o.copy(ray.origin); dir.copy(ray.direction).add(ray.origin);
      group.worldToLocal(o); group.worldToLocal(dir).sub(o).normalize();
      const t = (FLOOR - o.y) / dir.y;
      return t > 0 && t < 90 ? { x: o.x + dir.x * t, z: o.z + dir.z * t } : null;
    },
    /** where on the wall a world ray lands, in cabinets: sets hand.c, hand.r; false if it misses */
    hit(ray, hand) {
      o.copy(ray.origin); dir.copy(ray.direction).add(ray.origin);
      group.worldToLocal(o); group.worldToLocal(dir).sub(o).normalize();
      const ox = o.x, oz = o.z - CENTRE_Z;
      const a = dir.x * dir.x + dir.z * dir.z, b = ox * dir.x + oz * dir.z, c = ox * ox + oz * oz - RADIUS * RADIUS;
      const disc = b * b - a * c;
      if (disc < 0) return false;
      const t = (-b + Math.sqrt(disc)) / a;
      const x = ox + dir.x * t, z = oz + dir.z * t, y = o.y + dir.y * t;
      hand.c = Math.atan2(x, -z) / STEP;
      hand.r = y / PITCH;
      return hand.c > -1.5 && hand.c < COLS + 0.5 && hand.r > -1.5 && hand.r < ROWS + 0.5;
    },

    /** the camera: the mockup's framing turned by yaw/pitch (rad) around the middle of the wall, and closer by
     *  `near` (0..1). end (only portrait cares): 0 = at the brain, 1 = in front of the wall's first columns. Fills pos and quat (world); returns
     *  the vertical field of view in degrees. */
    pose(aspect, yaw, pitch, near, end, pos, quat) {
      let tan;
      pos.copy(CAM.pos);
      if (aspect < 1) {
        // portrait: in front of the computer, with the brain in the middle; then in front of the first columns
        quat.setFromEuler(eul.set(HEAD.pitch, HEAD.yaw, 0, "YXZ")).slerp(turn.setFromEuler(eul.set(-0.065, -2.5 * STEP, 0, "YXZ")), end);
        tan = Math.max(0.43, 0.2 / aspect);
        pos.copy(HEAD.pos).lerp(front, end).addScaledVector(side3.set(0, 0, 1).applyQuaternion(quat).setY(0), 14 * Math.sin(Math.PI * end)); // (and further back on the way, with both in the view)
      } else {
        quat.copy(CAM.quat);
        tan = Math.max(CAM.tanV, CAM.tanH / aspect);
      }
      side3.set(1, 0, 0).applyQuaternion(quat);
      turn.setFromAxisAngle(UP, yaw).multiply(tilt.setFromAxisAngle(side3, pitch));
      pos.sub(PIVOT).multiplyScalar(1 - near).applyQuaternion(turn).add(PIVOT);
      quat.premultiply(turn);
      group.updateMatrixWorld();
      group.localToWorld(pos);
      quat.premultiply(group.quaternion);
      return THREE.MathUtils.radToDeg(Math.atan(tan)) * 2;
    },

    /** stand the set so that the mockup's camera lands on this point of the scene */
    standFor(x, y, z) {
      group.position.copy(CAM.pos).multiplyScalar(-SCALE).applyQuaternion(group.quaternion);
      group.position.x += x; group.position.y += y; group.position.z += z;
      group.updateMatrixWorld();
    },
  };
  const o = new THREE.Vector3(), dir = new THREE.Vector3(), side3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const front = new THREE.Vector3(Math.sin(2.5 * STEP) * (RADIUS - 33), 3, CENTRE_Z - Math.cos(2.5 * STEP) * (RADIUS - 33));
  const turn = new THREE.Quaternion(), tilt = new THREE.Quaternion(), eul = new THREE.Euler();
  return api;
}
