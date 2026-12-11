// FineTune V5 lab — the screens behind the list: the story between the hero's projector and the LED wall.
//
// A dark shaft where old screens hang from slings, tangled in cables, in a fog that some far light colours. The
// scroll goes slowly down it: tube sets, then computer monitors, flat tubes, flat panels and loose LED modules, closer
// and closer together, until all the cables run into one trunk. They flicker on as they get near and die behind.
// Now and then the power fails for a moment, and when it comes back one of them is looking at the visitor.
//
// Seven kinds of set come from Blender (lab/v5/source/tower: build.py models and bakes them):
//   tower.pak          the meshes; the glass of each is marked
//   tower-set.webp     the sets under a soft lamp, baked in Cycles
//   tower-light.webp   the sets lit only by their own white screens: times the colour of what is on
//   tower-stills.webp  4 × 4 pictures to play
// The cables are made in tower-cables.js. It is all drawn on its own, through its own camera, into a texture that the
// list's background shows out of focus. The camera stands at (0, −row, 0) looking along −z.

import * as THREE from "three/webgpu";
import {
  Fn, If, Loop, uniform, uniformArray, attribute, texture, uv, vec2, vec3, vec4, float, varying, varyingProperty, positionLocal, positionGeometry,
  normalLocal, normalGeometry, cameraPosition, screenUV, screenSize, floor, fract, length, normalize, dot, max, abs, mix, pow, exp,
  smoothstep, step, sin, cos, atan, mod, hash, time, select, color, mx_fractal_noise_float,
} from "three/tsl";
import { PAL, ofFilm } from "./screen.js";
import { smooth, damp } from "./timeline.js";
import { SPRITES, SPRITE_N } from "./sprites.js";
import { LONGER, TRUNK, layCables } from "./tower-cables.js";
import { towerFov as fovFor } from "./framing.js";
import { inRows } from "./rows.js";
import { thin } from "./thin.js";
import { model, picture as loadMap } from "./load.js";

const STILLS = 16, DEEP = 15; // (how far the cables are, the farthest)
const LED = 0.56; // the side of an LED module

/** The heights below are those of a shaft that had no brands in it (tvs.js): what is past the list spreads out over the way
 *  down along them, and the foot of it goes as it was, lower. */
const down = (y) => (y > -2 ? y : y > -5 ? -2 + ((y + 2) * (3 + LONGER)) / 3 : y - LONGER);
// the kinds of set: 0 console, 1 plastic, 2 portable, 3 monitor, 4 flat tube, 5 panel, 6 bare tube; each is on while
// the list is between these two projects
// (7 to 11 are the things from games and films: PROPS)
const ON = [[-9, 1.3], [-9, 1.6], [-9, 2.0], [0.6, 3.1], [1.6, 3.8], [2.4, 9], [0.2, 2.9]];
const SHELLS = [[1, 0.42, 0.14], [0.95, 0.9, 0.82], [0.2, 0.5, 0.48], [0.85, 0.2, 0.13], [0.95, 0.72, 0.22]]; // the portables' colours
// rows of sets, from the top: [height, kinds...]
const MID = [[2.45, 0, 2, 1], [0.95, 1, 0, 2], [-0.6, 6, 1, 2], [-2.05, 3, 6, 3], [-3.5, 4, 3, 5], [-4.9, 5, 4, 5], [-6.4, 5, 5, 5]];
const MID_X = [[-3.35, 0.6, 3.75], [-1.95, 3.15, 5.75]];
const MID_S = [1.25, 0.66, 0.92, 0.6, 1.42, 0.78, 1.05, 0.7, 1.32, 0.62, 0.95, 1.5, 0.72];
// from here down they crowd in, and draw towards the trunk: how many, the first and the last height, how far to the sides
const HIVE = { n: 34, top: -1.1, low: -8.6, wide: 5.2, tight: 1.5 };
const HIVE_S = [0.85, 0.5, 0.66, 0.42, 0.95, 0.55, 0.74];
// hidden among them, things from games and films (source/props): 7 a potato on blue and red wires, 8 a question block,
// 9 a VR headset, 10 Commander Keen's helmet (seen from behind, far off), 11 a lightsaber. [kind, x, y, z, size, yaw, roll]
const PROPS = [[8, 2.75, -0.05, -6.3, 0.4, -0.4, 0.08], [9, 2.75, -2.6, -7.6, 0.62, -0.62, -0.1],
  [10, 1.6, -4.2, -10.8, 0.75, 0.3, 0.08], [7, -1.75, -3.6, -7.4, 0.6, 0.25, -0.05], [11, 0.55, -6.2, -6.8, 0.9, 0, 0.2],
  [8, 1.75, -7.2, -7.2, 0.42, 0.45, -0.1]];
const GLOWS = { 7: [0.1, 0.045, 0.004], 8: [0.05, 0.034, 0.012], 11: [0.42, 0.012, 0.006] }; // the light they throw
const FAR = [[4.2, 0], [2.6, 1], [0.8, 0], [-0.9, 6], [-2.4, 3], [-4.1, 4], [-5.8, 5], [-7.2, 5]];
const NEAR = [[2.55, 0.55, 1, 0.5], [-2.7, -1.15, 6, 0.46], [2.75, -2.6, 3, 0.48], [-2.6, -3.9, 5, 0.42]];
// LED modules hanging loose: [x, y, z, size]
const LOOSE = [[-2.3, -4.15, -7.4, 1.25], [3.5, -3.75, -7, 1], [-3.9, -5.1, -8.6, 1.7], [3.0, -5.4, -7.8, 1.6], [4.7, -4.6, -9, 1.1], [-1.3, -5.75, -8.2, 0.9],
  [0.9, -5.6, -9.2, 1.3], [-4.9, -3.6, -9.5, 1.2], [5.6, -6.0, -8.8, 1.5], [1.9, -6.5, -7.4, 1], [-2.9, -6.7, -7.6, 1.5], [-5.6, -6.3, -9.6, 1.3],
  [-6.2, -4.4, -13, 1.7], [6.6, -3.4, -13, 1.9], [0.4, -3.2, -14, 1.8], [-3.4, -2.6, -14, 1.5]];
const ART = { 2: 1, 3: 0, 6: 2, 9: 3 }; // which of those show a drawing (sprites.js), and which one
// the light, by project: the glow in the fog, a second one, and what falls on things
const HAZE = [[1, 0.27, 0.05], [0.9, 0.05, 0.16], [0.2, 0.2, 1], [0.03, 0.58, 0.66], [0.07, 0.8, 0.32], [0.04, 0.7, 0.36]];
const HAZE2 = [[0.5, 0.02, 0.02], [0.04, 0.26, 0.75], [0.75, 0.04, 0.3], [0.2, 0.12, 0.8], [0.02, 0.4, 0.42], [0.02, 0.4, 0.3]];
const KEY = [[1, 0.6, 0.3], [1, 0.5, 0.46], [0.62, 0.72, 1], [0.5, 0.9, 1], [0.45, 1, 0.64], [0.4, 1, 0.66]];

async function load(lean) {
  const head = await model("tower.pak");
  return head.types.map(({ geo, w, apex }) => {
    // the middle of what is lit on it
    const p = geo.getAttribute("position"), glass = geo.getAttribute("glass"), face = new THREE.Vector3();
    let k = 0;
    for (let i = 0; i < p.count; i++) if (glass.getX(i)) { face.x += p.getX(i); face.y += p.getY(i); face.z += p.getZ(i); k++; }
    geo.computeVertexNormals();
    if (lean) thin(geo, 0.035);
    return { geo, w, apex: new THREE.Vector3(...apex), face: face.divideScalar(Math.max(1, k)) };
  });
}
const linear = new Float32Array(256).map((_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));

export function createTower(quality) {
  const high = quality.tier === "high", small = { widest: quality.map };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camera.rotation.order = "YXZ";
  const target = new THREE.RenderTarget(16, 16, { type: THREE.HalfFloatType, samples: high ? 4 : 0, depthBuffer: true });
  target.texture.generateMipmaps = false;

  const u = {
    veil: uniform(0), boot: uniform(0), eye: uniform(0), move: uniform(1), gust: uniform(0), sway: uniform(new THREE.Vector4()), reel: uniform(0),
    fit: uniform(new THREE.Vector2(1, 1)), gaze: uniform(new THREE.Vector2()), lid: uniform(0),
    haze: uniform(new THREE.Color()), haze2: uniform(new THREE.Color()), key: uniform(new THREE.Color()), power: uniform(1),
    spark: uniform(new THREE.Vector3(0, 99, 0)), sparkAge: uniform(9),
  };
  const LIGHTS = quality.lean ? 5 : 8, GUESTS = quality.lean ? 3 : 5; // (how many of the screens light what is round them, and how many of those are the brands')
  const lampAt = Array.from({ length: LIGHTS }, () => new THREE.Vector4()), lampIs = Array.from({ length: LIGHTS }, () => new THREE.Vector4());
  const uLampAt = uniformArray(lampAt), uLampIs = uniformArray(lampIs);
  const clock = time.mul(u.move); // stands still for those who prefer less motion
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const pics = []; // every place the reel is sampled
  let picture = null;
  const reelAt = (st) => {
    const n = texture(picture || blank, vec2(st.x, st.y.oneMinus()).sub(0.5).mul(u.fit).add(0.5)).level(0);
    pics.push(n);
    return ofFilm(n.rgb);
  };

  // ---- the fog ----
  const glowAt = () => {
    const p = screenUV.sub(0.5).mul(vec2(screenSize.x.div(screenSize.y), 1)).toVar();
    const a = p.sub(vec2(0.34, -0.12)), b = p.sub(vec2(-0.72, 0.3));
    return [exp(dot(a, a).mul(-2.6)), exp(dot(b, b).mul(-4.2)), p];
  };
  const air = Fn(() => {
    const [a, b, p] = glowAt();
    const n = mx_fractal_noise_float(vec3(p.mul(vec2(1.5, 2.1)).add(vec2(0, u.eye.mul(0.05))), clock.mul(0.045)), high ? 3 : 2).mul(0.6).add(0.55).max(0.05);
    return vec3(u.haze).mul(a).mul(n).add(vec3(u.haze2).mul(b).mul(n).mul(0.8)).mul(0.085).mul(u.power.mul(0.5).add(0.5));
  });
  scene.backgroundNode = air();
  // on a phone the fog closes in behind the brands, until there is nothing else (api.veil)
  function buildVeil() {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false });
    m.vertexNode = vec4(positionGeometry.xy.mul(2), 0, 1);
    m.colorNode = air();
    m.opacityNode = u.veil;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 99;
    return mesh;
  }
  const fogged = (rgb, depth) => {
    const [a, b] = glowAt();
    const far = vec3(u.haze).mul(a).add(vec3(u.haze2).mul(b).mul(0.8)).mul(0.05);
    return mix(rgb, far, exp(max(depth.sub(5.5), 0).mul(-0.1)).oneMinus());
  };

  // ---- swinging, and the light of the screens, worked out at the vertices ----
  const vAt = varyingProperty("vec3", "vTowerAt"), vNor = varyingProperty("vec3", "vTowerNor"), vSpill = varyingProperty("vec3", "vTowerSpill");
  const swing = (ph) => vec3(sin(clock.mul(fract(ph.mul(7.3)).mul(0.35).add(0.5)).add(ph)), 0, cos(clock.mul(fract(ph.mul(3.1)).mul(0.3).add(0.36)).add(ph.mul(2))).mul(0.6)).mul(0.016).mul(u.gust.mul(2.6).add(1))
    .add(vec3(mix(u.sway.x, u.sway.z, fract(ph.mul(1.7))), 0, mix(u.sway.y, u.sway.w, fract(ph.mul(1.7))))); // (the mouse)
  const shade = (p, n) => {
    vAt.assign(p);
    vNor.assign(n);
    const sum = vec3(0).toVar();
    Loop(LIGHTS, ({ i }) => {
      const to = uLampAt.element(i).xyz.sub(p).toVar();
      const d2 = dot(to, to).add(0.02).toVar();
      const facing = dot(n, to).div(d2.sqrt()).mul(0.65).add(0.35).max(0);
      sum.addAssign(uLampIs.element(i).xyz.mul(facing).div(d2.mul(2.4).add(0.7)));
    });
    vSpill.assign(sum);
  };
  const rimLight = () => {
    const n = normalize(vNor), v = normalize(cameraPosition.sub(vAt));
    return pow(abs(dot(n, v)).oneMinus(), 2.6);
  };

  // ---- the sets ----
  function setMaterial(set, light, stills) {
    const m = new THREE.MeshBasicNodeMaterial();
    const hang = attribute("hang", "vec4"); // where it hangs: x, y, z, and its phase
    const tint = varying(attribute("tint", "vec3")), glass = varying(attribute("glass", "float"));
    const inst = varying(attribute("inst", "vec4")), seed = inst.x, crop = inst.y;
    const state = varying(attribute("state", "vec4")), power = state.x, glitch = state.y, tile = state.z, mode = state.w;
    m.positionNode = Fn(() => {
      const p = positionLocal.toVar(), n = normalLocal.normalize().toVar();
      const ph = hang.w, a = sin(clock.mul(0.27).add(ph.mul(5))).mul(0.07);
      const q = p.xz.sub(hang.xz).toVar(), c = cos(a), s = sin(a);
      p.assign(vec3(q.x.mul(c).add(q.y.mul(s)).add(hang.x), p.y, q.y.mul(c).sub(q.x.mul(s)).add(hang.z)));
      p.addAssign(swing(ph).mul(hang.y.sub(p.y).add(3)));
      shade(p, n);
      return p;
    })();
    const still = (st, lod) => {
      const t = floor(tile.add(0.5)), cell = vec2(mod(t, 4), floor(t.div(4)));
      return texture(stills, cell.add(vec2(st.x, st.y.oneMinus()).clamp(0.02, 0.98)).div(4)).level(lod).rgb;
    };
    /** it opens, and looks at the pointer */
    const eyeAt = (st) => {
      const p = st.sub(0.5).mul(vec2(1.33, 1)).toVar();
      const arch = max(float(1).sub(p.x.div(0.56).pow(2)), 0);
      const up = arch.mul(0.3).mul(u.lid), low = arch.mul(-0.19).mul(u.lid);
      const inside = smoothstep(0, 0.012, up.sub(p.y)).mul(smoothstep(0, 0.012, p.y.sub(low)));
      const q = p.sub(u.gaze).toVar(), r = length(q).toVar(), ang = atan(q.y, q.x).toVar();
      const streak = sin(ang.mul(37)).mul(0.5).add(sin(ang.mul(23).add(1.7)).mul(0.5)).mul(0.5).add(0.5);
      const ball = float(0.42).sub(dot(p, p).mul(0.7)).max(0.02).toVar();
      ball.assign(mix(ball, streak.mul(0.16).add(0.05).mul(smoothstep(0.06, 0.19, r).mul(1.3).add(0.3)), smoothstep(0.205, 0.185, r)));
      ball.mulAssign(smoothstep(0.075, 0.09, r).mul(smoothstep(0, 0.13, up.sub(p.y)).mul(0.75).add(0.25)));
      ball.addAssign(smoothstep(0.034, 0.02, length(q.sub(vec2(0.055, 0.06)))).mul(0.6));
      const skin = exp(abs(p.y.sub(arch.mul(0.36)).sub(0.03)).mul(-22)).mul(-0.02).add(0.034);
      return vec3(mix(skin, ball, inside)).mul(mix(vec3(u.key), vec3(1), 0.35));
    };
    m.colorNode = Fn(() => {
      const st = uv().toVar();
      const tick = floor(clock.mul(24)).toVar();
      // a bad signal: lines slide sideways
      const torn = hash(floor(st.y.mul(26)).add(mod(tick, 97).mul(31)).add(floor(seed.mul(997)))).sub(0.5).mul(0.22).mul(glitch);
      const s43 = vec2(st.x.sub(0.5).mul(crop).add(0.5).add(torn), st.y).toVar();
      const grain = hash(floor(st.x.mul(120)).add(floor(st.y.mul(90)).mul(151)).add(mod(tick, 256).mul(131)).add(floor(seed.mul(7919)))).toVar();
      const snow = vec3(grain.mul(grain).mul(0.3)).toVar();
      const isReel = step(0.5, mode).mul(step(mode, 1.5)).mul(u.reel);
      const pic = mix(still(s43, 0.5), reelAt(s43), isReel).toVar();
      pic.assign(mix(pic, snow, max(step(1.5, mode).mul(step(mode, 2.5)), step(0.75, glitch).mul(0.75))));
      If(mode.greaterThan(4.5), () => { pic.assign(eyeAt(s43).add(snow.mul(0.12))); });
      const c = st.sub(0.5);
      const tube = float(1).sub(dot(c, c).mul(1.5)).mul(sin(st.y.mul(270)).mul(0.12).add(0.9)).mul(fract(st.y.mul(0.6).add(clock.mul(0.13)).add(seed)).mul(0.16).add(0.88));
      const sheen = smoothstep(0.62, 0.2, length(st.sub(vec2(0.2, 0.85)))).mul(0.02).mul(vec3(u.key)).add(vSpill.mul(0.02));
      const screen = pic.mul(tube).mul(power).add(sheen);
      const lit = texture(set, st).rgb;
      const body = lit.mul(vec3(u.key)).mul(0.1).mul(u.power)
        .add(lit.mul(vSpill).mul(1.5))
        .add(texture(light, st).rgb.mul(power).mul(0.12))
        .mul(tint)
        .add(mix(vec3(u.haze), vec3(u.haze2), smoothstep(-0.4, 0.4, vNor.x)).mul(rimLight()).mul(0.1));
      // (2 to 4: what glows on the things from games and films)
      const round = pow(abs(dot(normalize(vNor), normalize(cameraPosition.sub(vAt)))), 3);
      const own = select(glass.greaterThan(3.5), vec3(1, 0.8, 0.45).mul(0.3), select(glass.greaterThan(2.5), vec3(1, 0.03, 0.02).mul(1.5).add(vec3(0.2, 0.5, 0.4).mul(round)), vec3(1, 0.48, 0.03).mul(sin(clock.mul(0.9)).mul(0.25).add(1))));
      return fogged(mix(mix(body, screen, step(0.5, glass)), own.mul(power), step(1.5, glass)), vAt.z.negate());
    })();
    return m;
  }

  const sets = []; // all of them: { x, y, z, s: size, kind, ph: phase, apex: where it hangs from, face: the middle of its glass, ... }
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), rr = (a, b) => a + (b - a) * rnd();
  function placeSets(types) {
    const q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3();
    const add = (layer, kind, x, y, z, scale, yaw, pitch, roll) => {
      const t = types[kind], m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(pitch, yaw, roll, "YXZ")), one.setScalar(scale));
      sets.push({
        layer, kind, x, y, z, s: scale, ph: rr(0, 60), m, seed: rnd(),
        apex: t.apex.clone().applyMatrix4(m), face: t.face.clone().applyMatrix4(m), out: new THREE.Vector3(0, 0, 1).applyQuaternion(q),
        back: new THREE.Vector3(rr(-0.3, 0.3), -0.25, -0.35).applyMatrix4(m),
        tint: kind > 6 ? [1.9, 1.9, 1.9] : kind === 2 ? SHELLS[Math.floor(rnd() * SHELLS.length)] : Array(3).fill(rr(0.75, 1.1)),
        // what it plays: 0 a still, 1 the reel, 2 snow (5: the eye)
        mode: kind === 5 ? (rnd() < 0.4 ? 1 : 0) : rnd() < 0.2 ? 2 : rnd() < 0.3 ? 1 : 0,
        dead: layer === "mid" ? rnd() < 0.08 : rnd() < 0.3,
        tile: Math.floor(rnd() * STILLS), jit: rr(-0.35, 0.35),
        lit: false, power: 0, flick: 0, glitch: 0, next: rr(1, 8), rgb: new THREE.Color(),
      });
    };
    let k = 0;
    MID.forEach(([y, ...kinds], i) => MID_X[i % 2].forEach((x, j) => {
      const px = x + rr(-0.3, 0.3);
      add("mid", kinds[j], px, down(y) + rr(-0.28, 0.28), -rr(7.7, 9.6), MID_S[k++ % MID_S.length], -px * 0.06 + rr(-0.3, 0.3), rr(0, 0.12), rr(-0.09, 0.09));
    }));
    FAR.forEach(([y, kind], i) => [-1, 1].forEach((d) => {
      if (!high && d * (i % 2 ? 1 : -1) < 0) return;
      add("far", kind, d * rr(2.2, 6.6) + (i % 2 ? 0.8 : -0.4), down(y) + rr(-0.8, 0.8), -rr(13, 18), rr(0.7, 1.35), rr(-0.5, 0.5), rr(0, 0.15), rr(-0.12, 0.12));
    }));
    for (const [kind, x, y, z, scale, yaw, roll] of PROPS) add("prop", kind, x, down(y), z, scale, yaw, 0.06, roll);
    // the hive: as many as find room, each kind at its own depth
    for (let i = 0; i < HIVE.n; i++) {
      if (!high && i % 2) continue;
      const t = i / (HIVE.n - 1), y = down(HIVE.top + (HIVE.low - HIVE.top) * t ** 0.85), wide = HIVE.wide + (HIVE.tight - HIVE.wide) * t ** 1.3;
      const scale = HIVE_S[i % HIVE_S.length] * (1 - 0.25 * t), list = t < 0.25 ? [6, 3, 1, 2] : t < 0.6 ? [3, 4, 5, 3] : [5, 4, 5, 5];
      for (let k = 0; k < 14; k++) {
        const x = TRUNK.x * t + rr(-wide, wide), z = -rr(7, 11), py = y + rr(-0.4, 0.4);
        const clash = sets.some((o) => o.layer !== "far" && Math.hypot((o.x / o.z - x / z) * 8.5, (o.y / o.z - py / z) * 8.5) < (o.s * 8.5 / -o.z + scale * 8.5 / -z) * (0.62 - 0.16 * t));
        if (clash) continue;
        add("hive", list[i % 4], x, py, z, scale, -x * 0.06 + rr(-0.5, 0.5), rr(0, 0.16), rr(-0.22, 0.22));
        const o = sets[sets.length - 1];
        o.on = [1.1 + 2.3 * t, 9]; o.dead = rnd() < 0.08;
        break;
      }
    }
    for (const [x, y, kind, scale] of NEAR) add("near", kind, x, down(y), -rr(4.7, 5.3), scale, -Math.sign(x) * rr(0.25, 0.45), 0.1, rr(-0.1, 0.1));
  }
  function buildSets(types, set, light, stills) {
    const mat = setMaterial(set, light, stills);
    const bunch = (ty, kind, list) => {
      const geo = new THREE.BufferGeometry(), n = list.length;
      for (const k of ["position", "normal", "uv", "glass"]) geo.setAttribute(k, ty.geo.attributes[k]);
      geo.setIndex(ty.geo.index);
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      const hang = new Float32Array(n * 4), inst = new Float32Array(n * 4), tint = new Float32Array(n * 3);
      const state = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
      list.forEach((o, i) => {
        mesh.setMatrixAt(i, o.m);
        hang.set([o.apex.x, o.apex.y, o.apex.z, o.ph], i * 4);
        inst.set([o.seed, kind === 5 ? 1 : 0.75, 0, 0], i * 4);
        tint.set(o.tint, i * 3);
        o.put = (a, b, c, d) => { state.array.set([a, b, c, d], i * 4); };
      });
      geo.setAttribute("hang", new THREE.InstancedBufferAttribute(hang, 4));
      geo.setAttribute("inst", new THREE.InstancedBufferAttribute(inst, 4));
      geo.setAttribute("tint", new THREE.InstancedBufferAttribute(tint, 3));
      geo.setAttribute("state", state);
      mesh.frustumCulled = false;
      mesh.userData.state = state;
      mesh.userData.list = list;
      return mesh;
    };
    // (a few at a time, from the top down: those out of view are not drawn)
    return types.flatMap((ty, kind) => {
      const list = sets.filter((o) => o.kind === kind).sort((p, q) => q.y - p.y), ball = (ty.geo.computeBoundingSphere(), ty.geo.boundingSphere), reach = ball.center.length() + ball.radius;
      for (const o of list) o.reach = reach * o.s;
      return Array.from({ length: Math.ceil(list.length / 3) }, (_, i) => bunch(ty, kind, list.slice(i * 3, i * 3 + 3)));
    });
  }

  // ---- the cables ----
  let strands = null, ends = []; // where a cut one hangs: it may spark
  function buildCables(loose) {
    const laid = layCables(sets, loose, rnd, high, quality.lean);
    ends = laid.ends;
    const m = new THREE.MeshBasicNodeMaterial();
    const sway = attribute("sway", "vec4"), tint = varying(attribute("tint", "vec3")), flow = varying(attribute("flow", "vec3"));
    m.positionNode = Fn(() => {
      const p = positionLocal.add(swing(sway.x).mul(sway.y)).add(swing(sway.z).mul(sway.w)).toVar();
      shade(p, normalLocal);
      return p;
    })();
    m.colorNode = Fn(() => {
      const n = normalize(vNor), v = normalize(cameraPosition.sub(vAt));
      const l = normalize(vec3(-0.5, 0.7, 0.5));
      const wet = pow(max(dot(n, normalize(l.add(v))), 0), 34);
      const rgb = tint.mul(vec3(u.key).mul(max(dot(n, l), 0).mul(0.016).add(0.0025)).mul(u.power).add(vSpill.mul(0.16)))
        .add(vec3(u.key).mul(wet).mul(0.03).mul(u.power))
        .add(vSpill.mul(wet.mul(0.4)))
        .add(mix(vec3(u.haze), vec3(u.haze2), smoothstep(-0.4, 0.4, vNor.x)).mul(rimLight()).mul(0.085)).toVar();
      // light running down the newer ones, and the collars on them
      const own = flow.z, run = fract(flow.x.mul(0.16).sub(clock.mul(own.mul(0.25).add(0.32))).add(own.mul(9)));
      const pulse = exp(run.oneMinus().mul(-11)).add(step(fract(flow.x.mul(1.1).add(own.mul(5))), 0.05).mul(0.16)).add(0.035);
      const hue = mix(vec3(0.16, 1, 0.42), vec3(0.1, 0.72, 1), step(0.62, own));
      rgb.addAssign(hue.mul(pulse).mul(flow.y).mul(abs(dot(n, v)).mul(0.6).add(0.4)).mul(0.85).mul(u.power));
      // (the near ones are shapes against the light)
      return fogged(rgb.mul(smoothstep(3.2, 6.2, vAt.z.negate()).mul(0.85).add(0.15)), vAt.z.negate());
    })();
    strands = inRows(laid.geometry);
    const mesh = new THREE.Mesh(laid.geometry, m);
    mesh.frustumCulled = false;
    return mesh;
  }

  // ---- the light of a screen in the fog ----
  let halos = [], halo = null;
  function buildHalos() {
    halos = sets.filter((o) => o.layer !== "near");
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, halos.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    halo = new THREE.InstancedBufferAttribute(new Float32Array(halos.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
    halos.forEach((o, i) => mesh.setMatrixAt(i, m4.compose(p.copy(o.face).addScaledVector(o.out, 0.35), q.identity(), s.setScalar(3.6 * o.s))));
    mesh.geometry.setAttribute("glow", halo);
    const glow = varying(attribute("glow", "vec3"));
    m.colorNode = Fn(() => {
      const d = length(uv().sub(0.5)).mul(2);
      return glow.mul(exp(d.mul(d).mul(-4.5)).sub(0.011).max(0));
    })();
    mesh.frustumCulled = false;
    return mesh;
  }

  // ---- sparks, from the end of a cut cable ----
  function buildSparks() {
    const n = 60, geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
    geo.index = quad.index;
    geo.setAttribute("position", quad.attributes.position);
    geo.setAttribute("uv", quad.attributes.uv);
    const dir = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) dir.set([(Math.random() - 0.5) * 1.3, Math.random() * 0.8 - 0.25, (Math.random() - 0.5) * 0.8, Math.random()], i * 4);
    geo.setAttribute("dir", new THREE.InstancedBufferAttribute(dir, 4));
    geo.instanceCount = n;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const d = attribute("dir", "vec4"), life = d.w.mul(0.6).add(0.25), k = u.sparkAge.div(life);
    m.positionNode = u.spark.add(d.xyz.mul(u.sparkAge)).sub(vec3(0, u.sparkAge.mul(u.sparkAge).mul(1.5), 0)).add(positionGeometry.mul(max(float(1).sub(k), 0)).mul(0.034));
    m.colorNode = mix(vec3(1, 0.9, 0.7), vec3(1, 0.3, 0.05), varying(k).clamp(0, 1)).mul(2.2);
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    return mesh;
  }

  // ---- the LED modules, hanging loose, each with its own bit of the picture ----
  function buildLeds() {
    const n = LOOSE.length, box = new THREE.BoxGeometry(LED * 0.955, LED * 0.965, 0.22).translate(0, 0, -0.11);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = box.index;
    for (const k of ["position", "normal", "uv"]) geo.setAttribute(k, box.attributes[k]);
    geo.instanceCount = n;
    const place = new Float32Array(n * 4), way = new Float32Array(n * 4), loose = [];
    LOOSE.forEach(([x, y, z, size], i) => {
      const p = [x, down(y), z, size];
      place.set(p, i * 4);
      way.set([rr(-0.45, 0.45), rnd(), rr(0, 60), i in ART ? ART[i] + 1 : 0], i * 4);
      const hook = new THREE.Vector3(p[0], p[1] + LED * 0.5 * p[3], p[2] - 0.1);
      loose.push({ layer: "led", apex: hook, back: hook, x: p[0], y: p[1], s: p[3] * 0.7, ph: way[i * 4 + 2] });
    });
    geo.setAttribute("place", new THREE.InstancedBufferAttribute(place, 4));
    geo.setAttribute("way", new THREE.InstancedBufferAttribute(way, 4));
    const mat = new THREE.MeshBasicNodeMaterial();
    const at = attribute("place", "vec4"), path = attribute("way", "vec4");
    const drawings = new THREE.DataTexture(SPRITES, SPRITE_N * 16, 16);
    drawings.colorSpace = THREE.SRGBColorSpace; drawings.needsUpdate = true;
    const own = varying(path.y), art = varying(path.w), xy = varying(positionGeometry.xy), nor = varying(normalGeometry);
    mat.positionNode = Fn(() => {
      const c = cos(path.x), s = sin(path.x), l = positionGeometry.mul(at.w).toVar();
      const p = at.xyz.add(vec3(l.x.mul(c).add(l.z.mul(s)), l.y, l.z.mul(c).sub(l.x.mul(s)))).add(swing(path.z).mul(3)).toVar();
      vAt.assign(p);
      return p;
    })();
    mat.colorNode = Fn(() => {
      const led = xy.div(LED * 0.96).add(0.5).mul(16), id = floor(led);
      const dots = smoothstep(0.5, 0.3, length(fract(led).sub(0.5)));
      const on = smoothstep(0, 0.12, u.boot.mul(1.25).sub(own.mul(0.55))).mul(u.power);
      const pic = reelAt(id.add(0.5).div(16).mul(0.22).add(vec2(fract(own.mul(7.7)).mul(0.78), fract(own.mul(3.3)).mul(0.78)))).toVar();
      const l = dot(pic, vec3(0.2126, 0.7152, 0.0722));
      const drawn = texture(drawings, vec2(art.sub(1).mul(16).add(id.x).add(0.5).div(SPRITE_N * 16), float(15.5).sub(id.y).div(16))).level(0).rgb;
      const light = mix(max(mix(vec3(l), pic, 1.35), 0).pow(1.35).mul(l.mul(-0.62).add(0.82)).add(color(PAL.green).mul(vec3(0.5, 1, 0.6)).mul(0.05)), drawn.mul(0.55), step(0.5, art));
      const face = vec3(0.0025, 0.0035, 0.003).add(color(PAL.green).mul(0.012).mul(dots)).add(light.mul(dots.mul(1.1).add(0.06)).mul(on));
      const side = vec3(0.002, 0.0026, 0.0024).add(vec3(u.haze).mul(0.02).mul(max(nor.y, 0).add(0.15)));
      const rgb = select(nor.z.greaterThan(0.5), face, side).toVar();
      return mix(rgb, fogged(rgb, vAt.z.negate()), 0.6);
    })();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return { mesh, loose };
  }

  // ---- what each of them is doing ----
  const averages = Array.from({ length: STILLS }, () => new THREE.Color(0.1, 0.1, 0.1)), reelIs = new THREE.Color(0.1, 0.1, 0.1);
  const eyeCtx = new OffscreenCanvas(4, 3).getContext("2d", { willReadFrequently: true });
  let lastLook = 0;
  function average(src, into, ...crop) {
    eyeCtx.drawImage(src, ...crop, 0, 0, 4, 3);
    const d = eyeCtx.getImageData(0, 0, 4, 3).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += linear[d[i]]; g += linear[d[i + 1]]; b += linear[d[i + 2]]; }
    into.setRGB(r / 12, g / 12, b / 12);
  }
  const GREY = new THREE.Color(0.09, 0.09, 0.1);
  const F = { fail: 8, failing: 0, eye: null, eyeT: 0, spark: 3, flash: 0, from: new THREE.Vector3() };
  const tmp = new THREE.Vector3();

  function live(dt, at, sx, sy) {
    const calm = api.reduced;
    // the power fails now and then
    F.fail -= dt;
    if (F.fail < 0 && !calm) { F.fail = 11 + Math.random() * 9; F.failing = 0.75; }
    let power = 1;
    if (F.failing > 0) {
      F.failing -= dt;
      const t = 0.75 - F.failing;
      power = t < 0.06 ? 0.35 : t < 0.14 ? 0.9 : t < 0.5 ? 0.02 : t < 0.56 ? 0.8 : t < 0.62 ? 0.15 : 1;
      if (F.failing <= 0) { // and one of them opens an eye: a set that is on, in view and clear of the project
        const seen = sets.filter((o) => {
          if (o.layer !== "mid" || o.kind === 5 || o.power < 0.3) return false;
          tmp.copy(o.face).project(camera);
          return Math.abs(tmp.y) < 0.8 && Math.abs(tmp.x) < 0.9 && (tmp.x < -0.3 || tmp.x > 0.66 || Math.abs(tmp.y) > 0.5);
        }).sort((p, q) => q.s / -q.z - p.s / -p.z);
        F.eye = seen[Math.floor(Math.random() * Math.min(2, seen.length))] || null;
        F.eyeT = 0;
      }
    }
    u.power.value = power;
    if (F.eye) {
      F.eyeT += dt;
      const t = F.eyeT;
      u.lid.value = smooth(0.25, 0.6, t) * (1 - smooth(1.7, 1.78, t) + smooth(1.82, 1.95, t)) * (1 - smooth(3.1, 3.35, t));
      tmp.copy(F.eye.face).project(camera);
      u.gaze.value.set(damp(u.gaze.value.x, THREE.MathUtils.clamp((sx - tmp.x) * 0.16, -0.15, 0.15), 9, dt), damp(u.gaze.value.y, THREE.MathUtils.clamp((sy - tmp.y) * 0.1, -0.07, 0.1), 9, dt));
      if (t > 3.5) { F.eye.glitch = 0.3; F.eye = null; }
    }
    for (const o of sets) {
      if (o.kind > 6) { // (not a set)
        const glow = GLOWS[o.kind] || [0, 0, 0];
        o.power = glow[0] ? 0.3 : 0;
        o.put(power, 0, 0, 0);
        o.rgb.setRGB(...glow).multiplyScalar(power);
        continue;
      }
      const [from, to] = o.on || ON[o.kind];
      const want = !o.dead && at > from + o.jit && at < to + o.jit;
      if (want !== o.lit) { o.lit = want; o.flick = calm ? 0 : 0.35 + Math.random() * 0.6; }
      if (!calm && o.lit && Math.random() < dt * 0.05) o.flick = 0.12 + Math.random() * 0.2;
      o.flick = Math.max(0, o.flick - dt);
      const full = o.lit ? 0.62 + o.seed * 0.45 : 0;
      if (o.flick > 0) { if (Math.random() < dt * 22) o.power = Math.random() < 0.5 ? 0.06 : 0.5 + Math.random() * 0.6; } else o.power = damp(o.power, full, 9, dt);
      o.next -= dt;
      if (o.next < 0 && !calm) { o.next = 4 + Math.random() * 7; o.glitch = 0.16 + Math.random() * 0.2; if (o.mode === 0) o.tile = (o.tile + 5) % STILLS; }
      o.glitch = Math.max(0, o.glitch - dt);
      if (!calm && api.stir > 0.2 && o.power > 0.1 && o.glitch < 0.05) { // (the pointer disturbs those it goes by)
        tmp.copy(o.face).project(camera);
        if (Math.hypot((tmp.x - sx) * camera.aspect, tmp.y - sy) < 0.26) o.glitch = 0.12;
      }
      const mode = o === F.eye ? 5 : o.mode, p = o.power * power * (mode === 5 ? 1.1 : 1);
      o.put(p, o.glitch > 0 && mode !== 5 ? 1 : 0, o.tile, mode);
      o.rgb.copy(mode === 1 ? reelIs : mode === 0 ? averages[o.tile] : GREY).multiplyScalar(p);
    }
    // the brightest light what is around them
    const row = -u.eye.value;
    const best = sets.filter((o) => o.power > 0.02 && Math.abs(o.face.y + row) < 4).sort((p, q) => q.s / -q.z - p.s / -p.z);
    for (let i = 0; i < LIGHTS; i++) {
      const g = api.guests[i], o = best[i - Math.min(GUESTS, api.guests.length)];
      if (i === LIGHTS - 1 && F.flash > 0) { lampAt[i].set(F.from.x, F.from.y, F.from.z, 0); lampIs[i].set(2.2, 1.5, 0.9, 0).multiplyScalar(F.flash); continue; }
      if (g && i < GUESTS) { lampAt[i].set(g.x, g.y, g.z, 0); lampIs[i].set(g.r, g.g, g.b, 0).multiplyScalar(power); continue; }
      if (!o) { lampIs[i].set(0, 0, 0, 0); continue; }
      tmp.copy(o.face).addScaledVector(o.out, 0.4 * o.s);
      lampAt[i].set(tmp.x, tmp.y, tmp.z, 0);
      const k = 1.5 * o.s * o.s;
      lampIs[i].set(o.rgb.r * k, o.rgb.g * k, o.rgb.b * k, 0);
    }
    halos.forEach((o, i) => halo.setXYZ(i, o.rgb.r * 0.2, o.rgb.g * 0.2, o.rgb.b * 0.2));
    halo.needsUpdate = true;
    for (const m of meshes) if (m.userData.state && m.visible) m.userData.state.needsUpdate = true;
    // sparks
    F.spark -= dt;
    if (F.spark < 0 && !calm) {
      F.spark = 2.5 + Math.random() * 5;
      const seen = ends.filter((e) => Math.abs(e.y + row) < 1.9);
      if (seen.length) { F.from.copy(seen[Math.floor(Math.random() * seen.length)]); u.spark.value.copy(F.from); u.sparkAge.value = 0; F.flash = 1; }
    }
    u.sparkAge.value += dt;
    F.flash = F.flash > 0.02 ? F.flash * Math.exp(-dt * 7) * (Math.random() < 0.2 ? 0.6 : 1) : 0;
  }
  /** what is out of view is not drawn */
  function seen() {
    const y = camera.position.y, tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (Math.cos(camera.rotation.z) + Math.abs(Math.sin(camera.rotation.z)) * camera.aspect) + 0.03;
    const all = warmed < 3; // (but once, to have it ready)
    if (all) strands(); else strands(y + tan * DEEP + 0.5, y - tan * DEEP - 0.5);
    for (const m of meshes) if (m.userData.list) m.visible = all || m.userData.list.some((o) => Math.abs(o.y - y) < tan * (o.reach - o.z) + o.reach + 0.3);
  }
  /** a colour along a list of them */
  const along = (list, x, into) => {
    const k = Math.min(list.length - 2, Math.max(0, Math.floor(x))), f = Math.min(1, Math.max(0, x - k));
    into.setRGB(...list[k].map((c, i) => c + (list[k + 1][i] - c) * f));
  };

  let meshes = [], size = [0, 0], warmed = 0, last = 0, lastRow = 0, leds = null, sparks = null, veil = null, drawn = 0;
  let loading = null;
  const api = {
    /** fetches and builds it (once) */
    load() { return (loading ||= start().catch((e) => { api.failed = true; console.warn("tower unavailable", e); })); },
    target, kit: null, build: null, ready: false, failed: false, reduced: false, shown: false, veil: 0,
    /** for trying things out: the power fails now */
    fail() { F.fail = 0; },
    sway: u.sway.value, stir: 0, // how far the mouse has them swing (x, z, of one half of them and of the other), how fast it moves
    /** a click: the power fails, and the cut cable nearest to it sparks */
    shock(px, py) {
      if (!api.ready || api.reduced) return;
      F.fail = 11; F.failing = 0.75;
      let best = 9;
      for (const e of ends) {
        tmp.copy(e).project(camera);
        const d = Math.hypot((tmp.x - px) * camera.aspect, tmp.y - py);
        if (Math.abs(tmp.y) < 0.95 && Math.abs(tmp.x) < 0.98 && d < best) { best = d; F.from.copy(e); }
      }
      if (best < 9) { u.spark.value.copy(F.from); u.sparkAge.value = 0; F.flash = 1.6; F.spark = 3; }
      for (const o of sets) { o.glitch = 0.5 + Math.random() * 0.5; if (o.lit) o.flick = 0.8 + Math.random() * 0.5; }
    },
    setPicture(tex, aspect) {
      picture = tex;
      for (const n of pics) if (n.value !== tex) n.value = tex;
      u.reel.value = 1;
      const A = 16 / 9;
      if (aspect > A) u.fit.value.set(A / aspect, 1); else u.fit.value.set(1, aspect / A);
    },
    /** a frame of the reel, for the colour of the light it throws */
    look(frame) {
      const now = performance.now();
      if (!api.ready || !api.shown || now - lastLook < (quality.look || 110)) return;
      lastLook = now;
      average(frame, reelIs);
    },
    resize(w, h) {
      const k = high ? 0.8 : 0.6, W = Math.round(w * k), H = Math.round(h * k);
      if (W === size[0] && H === size[1]) return;
      size = [W, H];
      drawn = 0;
      target.setSize(W, H);
    },
    /** true once its shaders have been built (a couple of frames drawn out of sight) */
    get warm() { return warmed > 1; },
    /** how much of the trunk the view holds, from top to bottom */
    view: (aspect) => 2 * Math.tan(THREE.MathUtils.degToRad(fovFor(aspect) / 2)) * -TRUNK.z,
    /** where the trunk is in the view, when that is not turned towards it (−1..1) */
    trunkX: (aspect) => TRUNK.x / (Math.tan(THREE.MathUtils.degToRad(fovFor(aspect) / 2)) * -TRUNK.z * aspect),
    camera,
    /** the brightest of the TVs with the brands on (tvs.js), that light what is around them: [{ x, y, z, r, g, b }] */
    guests: [],
    /** where its camera is. row: how far down; sx, sy: the mouse; trunk: past the projects, where in the view the trunk has to be
     *  (x: −1..1 at the height y: −1..1), how much it leans (rad), and how much of all that already counts (by: 0..1); loose: how freely the mouse moves it (1; more: the list) */
    pose({ row, aspect, sx, sy, loose, trunk }) {
      camera.fov = fovFor(aspect);
      camera.aspect = aspect;
      const half = api.view(aspect) / 2, c = Math.cos(trunk.lean), s = Math.sin(trunk.lean), by = trunk.by;
      const pan = TRUNK.x - (trunk.x * half * aspect * c - trunk.y * half * s);
      camera.position.set(sx * 0.4 * loose * (1 - by) + pan * by, -row + sy * 0.2 * loose * (1 - by), 0);
      camera.rotation.set(sy * 0.01 * loose * (1 - by), -sx * 0.014 * loose * (1 - by), trunk.lean * by);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      return camera;
    },
    /** draw it, from there. at: the project in front (0..4; 5: past them, at the trunk) */
    render(renderer, { row, at, sx, sy }) {
      if (!api.ready) return;
      warmed++;
      const now = performance.now() / 1000, dt = Math.min(0.1, now - last);
      last = now;
      // the scroll stirs them
      const speed = Math.abs(row - lastRow) / Math.max(dt, 0.001);
      lastRow = row;
      u.gust.value = damp(u.gust.value, Math.min(1, speed * 1.1), speed > u.gust.value ? 4 : 0.9, dt);
      u.move.value = api.reduced ? 0 : 1;
      u.eye.value = -row;
      u.boot.value = smooth(2.3, 3.5, at);
      along(HAZE, at, u.haze.value); along(HAZE2, at, u.haze2.value); along(KEY, at, u.key.value);
      const gone = warmed > 2 && api.veil > 0.995;
      if (gone && now - drawn < 0.25) return; // (nothing but fog, which is slow)
      drawn = now;
      if (gone) u.power.value = 1; else { live(dt, at, sx, sy); seen(); }
      leds.visible = warmed < 3 || at > 1.6;
      sparks.visible = warmed < 3 || u.sparkAge.value < 1;
      u.veil.value = api.veil;
      for (const m of meshes) if (gone) m.visible = false; else if (!m.userData.list && m !== leds && m !== sparks) m.visible = m !== veil || api.veil > 0.005 || warmed < 3;
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(was);
    },
  };
  async function start() {
    const [types, set, light, stills] = await Promise.all([load(quality.lean), loadMap("tower-set.webp", small), loadMap("tower-light.webp", small), loadMap("tower-stills.webp", small)]);
    const w = stills.image.width / 4, h = stills.image.height / 4;
    averages.forEach((c, i) => average(stills.image, c, (i % 4) * w, Math.floor(i / 4) * h, w, h));
    placeSets(types);
    api.kit = { types, set, light, stills }; // (the computer has a few of them too: core.js)
    const led = buildLeds();
    leds = led.mesh;
    sparks = buildSparks();
    meshes = [...buildSets(types, set, light, stills), buildCables(led.loose), leds, buildHalos(), sparks];
    if (quality.lean) meshes.push(veil = buildVeil());
    scene.add(...meshes);
    if (api.build) await api.build(scene, { into: target, view: camera, world: scene });
    api.ready = true;
  }
  return api;
}
