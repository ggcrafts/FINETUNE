// FineTune V5 lab — the computer that feeds the LED wall: a brain floating in a jar, wired to everything above it.
//
// It stands behind the LED wall, to its left, and belongs to the wall's set (led-wall.js): same units, Blender metres
// with Y up. The cables of the screens behind the list (tower.js) come down to it in one trunk, and others run along
// the floor to the wall: each time a wave is about to cross the wall, the brain flashes and a pulse runs down them.
// During the skills the jar takes their colour and boils more and more; with the card it lets its steam off and cools down.
// Near the pointer the brain sends sparks to the glass.
//
// The machine and the brain come from Blender (lab/v5/source/core: build.py models and bakes them):
//   core.pak          the meshes, the quads that glow (screens, lamps), where the brain's wires start
//   core-set.webp     the machine in a dark room
//   core-light.webp   left: lit only by the jar; right: lit only by the LED wall

import * as THREE from "three/webgpu";
import {
  Fn, If, uniform, attribute, texture, uv, vec2, vec3, float, varying, varyingProperty, positionLocal, positionGeometry, normalGeometry, normalLocal,
  normalView, normalWorld, positionWorld, cameraPosition, floor, fract, length, normalize, dot, max, min, abs, mix, pow, exp, smoothstep, step, sin, cos, hash, time,
  mx_noise_float, instanceIndex, cross,
} from "three/tsl";
import { PAL, ofFilm } from "./screen.js";
import { damp, smooth } from "./timeline.js";
import { weaver } from "./tower-cables.js";
import { model, picture as loadPicture } from "./load.js";
import { thin } from "./thin.js";

/** where it stands in the wall's set, and which way it faces */
export const PLACE = { x: -14.4, y: -1.11, z: 2.4, yaw: 0.56 };
const JAR = { r: 1.92, low: 3.36, high: 8.74, full: 8.28 }; // the glass, and how high the liquid is
const BRAIN_Y = 6.45;
/** the colour of the liquid when nothing has changed it (linear) */
export const STILL = [0.1, 1, 0.5];
const VIEW = vec3(0.21, 0.03, 0.98); // roughly where the camera is, from here
// old screens that came all the way down: [kind (tower.js), x, y, z, size, yaw, roll]
const HUNG = [[1, -5.6, 16.4, 1.5, 2.5, 0.3, 0.07], [3, 4.6, 15.6, 2, 2.1, -0.2, -0.1], [6, -3.8, 20.6, 2, 2.3, 0.5, 0.15], [4, 6.2, 19.8, -1, 2.7, -0.4, -0.05],
  [5, -6.4, 24.5, 2, 2.6, 0.2, 0.1], [2, 5, 24.4, 2, 2.6, -0.3, 0.2], [3, -4.2, 28.2, 0, 2.9, 0.2, -0.16], [1, 7, 29, 0, 3.2, -0.3, 0.1], [0, -7.4, 33.4, 1, 3.4, 0.2, -0.1], [6, 4.4, 33.2, 1, 3, -0.3, 0.1], [4, 10, 36, -1, 3.4, -0.4, 0.06],
  [5, 14.5, 27, 0, 3.4, -0.2, -0.08], [3, 19.5, 32, 2, 3, -0.1, 0.12], [2, 25, 28.5, 0, 2.6, -0.3, -0.1], [4, 31, 34.5, 1, 3.6, -0.4, 0.05], [1, -12.5, 30, 0, 3, 0.4, 0.08], [5, 40, 31, 0, 3.2, -0.5, 0.1]];

async function load(lean) {
  const head = await model("core.pak");
  const brain = head.brain.geo;
  brain.computeVertexNormals();
  // the quads that glow
  const { n: m, quads: at, kinds: kind } = head.glow;
  const glow = new THREE.BufferGeometry(), st = new Float32Array(m * 8), kinds = new Float32Array(m * 4), idx = [];
  for (let i = 0; i < m; i++) {
    st.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
    kinds.fill(kind[i], i * 4, i * 4 + 4);
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  glow.setAttribute("position", new THREE.BufferAttribute(at, 3));
  glow.setAttribute("uv", new THREE.BufferAttribute(st, 2));
  glow.setAttribute("kind", new THREE.BufferAttribute(kinds, 1));
  glow.setIndex(idx);
  if (lean) thin(head.set.geo, 0.05);
  return { set: head.set.geo, brain, glow, head };
}
const loadMap = (name, more) => loadPicture(name, { anisotropy: 4, ...more });

export function createCore(quality) {
  const high = quality.tier === "high";
  const group = new THREE.Group(), body = new THREE.Group(), mind = new THREE.Group();
  body.position.set(PLACE.x, PLACE.y, PLACE.z);
  body.rotation.y = PLACE.yaw;
  group.add(body);
  body.add(mind);

  const u = {
    power: uniform(0),                      // how awake it is
    rise: uniform(-20), soft: uniform(7),   // how high up it can be seen (above that the tower's picture goes on), give or take
    jar: uniform(1),                        // the light in the jar (flickers)
    flash: uniform(0),                      // a thought
    pulse: uniform(-1),                     // where it has got to on its way to the wall (0..1)
    wall: uniform(new THREE.Color(0, 0, 0)), // the light the LED wall throws
    hue: uniform(new THREE.Color(...STILL)), tint: uniform(0), // the colour of the liquid; how far everything else goes along with it
    heat: uniform(0), fizz: uniform(0),     // how much it boils, and how far the bubbles have risen
    steam: uniform(0), steamAt: uniform(0), vent: uniform(0), ventAt: uniform(0), // the steam over it, and the jets that let it off
    zap: uniform(0), zapAt: uniform(new THREE.Vector3(0, BRAIN_Y, 1.85)),         // sparks from the brain to there on the glass
    shell: uniform(0),                      // the wave the brain gives off
    move: uniform(1), reel: uniform(0), fit: uniform(new THREE.Vector2(1, 1)), gaze: uniform(new THREE.Vector2()),
  };
  const clock = time.mul(u.move);
  const LIQUID = vec3(u.hue);
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const pics = [];
  let picture = null;
  const reelAt = (st) => {
    const n = texture(picture || blank, vec2(st.x, st.y.oneMinus()).sub(0.5).mul(u.fit).add(0.5)).level(0);
    pics.push(n);
    return ofFilm(n.rgb);
  };
  // (heights are above the floor, in the machine's own space)
  const vAt = varyingProperty("vec3", "vCoreAt");
  const upTo = () => smoothstep(u.rise.add(u.soft), u.rise.sub(u.soft), vAt.y);
  const seen = () => upTo().mul(u.power);
  // what hangs in front of the tower's picture fades in over it, it does not go through black
  const fading = () => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true }); m.opacityNode = Fn(() => upTo())(); return m; };
  const additive = (o = {}) => new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o });
  const here = () => Fn(() => { vAt.assign(positionLocal); return positionLocal; })();
  const add = (geo, mat, to = body) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; to.add(m); return m; };
  const L = vec3(0.2126, 0.7152, 0.0722);

  const soft = (c) => c.div(c.mul(1.5).add(1)); // (so that nothing burns out)

  // ---- the machine ----
  function machine(geo, map, light) {
    const m = new THREE.MeshBasicNodeMaterial();
    m.positionNode = here();
    m.colorNode = Fn(() => {
      const st = uv(), a = texture(map, st).rgb.toVar();
      const jar = texture(light, vec2(st.x.mul(0.5), st.y)).r, wall = texture(light, vec2(st.x.mul(0.5).add(0.5), st.y)).r;
      const hue = mix(vec3(1), a.div(max(dot(a, L), 0.004)).clamp(0, 2.2), 0.6);
      const rgb = a.mul(vec3(0.07, 0.11, 0.11)).add(soft(LIQUID.mul(0.75).add(0.06).mul(jar.pow(1.35)).mul(hue).mul(u.jar.add(u.flash.mul(0.6))).mul(0.62))).add(vec3(u.wall).mul(wall).mul(hue).mul(0.8));
      return rgb.mul(seen());
    })();
    add(geo, m);
  }

  // ---- its screens and lamps: 1 a trace, 2 a lamp, 3 a strip, 4 a field of lamps, 5 the reel, 6 an eye, 7 the potato's eye, 8 a question mark; the fraction is a random number ----
  function lights(geo) {
    const m = new THREE.MeshBasicNodeMaterial();
    m.positionNode = here();
    const kind = varying(attribute("kind", "float"));
    m.colorNode = Fn(() => {
      const st = uv(), type = floor(kind.add(0.0005)), own = fract(kind.add(0.0005)), c = vec3(0).toVar();
      const of = (k) => type.lessThan(k + 0.5);
      If(of(1), () => {
        // three traces, drawn by a beam that sweeps across; or lines of code
        const row = floor(st.y.mul(3)), y = fract(st.y.mul(3)).sub(0.5), x = st.x.mul(7).add(row.mul(11)).add(own.mul(50)), t = clock.mul(0.9);
        const beam = fract(clock.mul(0.19).add(own).add(row.mul(0.21))), age = fract(beam.sub(st.x));
        const spike = exp(pow(fract(x.mul(0.55).add(t.mul(0.1))).sub(0.5).mul(15), vec2(2).x).negate()).mul(0.34);
        const wave = sin(x.mul(2.3).add(t)).mul(0.1).add(sin(x.mul(6.1).sub(t)).mul(0.05)).add(sin(x.mul(17)).mul(0.03)).add(spike);
        const trace = smoothstep(0.07, 0.0, abs(y.sub(wave.mul(u.flash.mul(0.8).add(1))))).mul(exp(age.mul(-2.4)));
        const line = floor(st.y.mul(15).sub(floor(clock.mul(3.1)))), glyph = step(0.42, hash(floor(st.x.mul(34)).add(line.mul(83)).add(own.mul(977)).abs())).mul(step(st.x, hash(line.abs().mul(7).add(own.mul(61))).mul(0.85).add(0.08))).mul(step(0.35, fract(st.y.mul(15)))).mul(step(0.06, st.x));
        const pic = mix(trace.mul(1.5), glyph.mul(0.5), step(0.55, own));
        const c0 = st.sub(0.5);
        c.assign(LIQUID.mul(pic.mul(1.1).add(0.035)).mul(sin(st.y.mul(300)).mul(0.15).add(0.9)).mul(float(1).sub(dot(c0, c0).mul(1.6))));
      }).ElseIf(of(2), () => {
        const rate = hash(own.mul(311)).mul(6).add(0.7), on = step(hash(floor(clock.mul(rate)).add(own.mul(913))), u.flash.mul(0.5).add(0.45)), pick = hash(own.mul(7919));
        const calm = mix(mix(mix(vec3(0.1, 1, 0.3), vec3(1, 0.42, 0.04), step(0.6, pick)), vec3(1, 0.05, 0.03), step(0.8, pick)), vec3(0.75, 0.95, 1), step(0.92, pick));
        const hue = mix(calm, vec3(1.3, 0.05, 0.02), step(fract(pick.mul(7.3)), u.heat.mul(0.85))); // (alarm)
        c.assign(hue.mul(on.mul(1.5).add(0.07)).mul(smoothstep(0.5, 0.28, length(st.sub(0.5)))));
      }).ElseIf(of(3), () => {
        c.assign(LIQUID.mul(0.6).mul(exp(fract(st.x.mul(0.5).sub(clock.mul(0.4)).add(own)).mul(-5)).mul(0.5).add(u.flash.mul(0.5)).add(0.1)));
      }).ElseIf(of(4), () => {
        const grid = st.mul(vec2(26, 10)), cell = floor(grid), one = hash(cell.x.add(cell.y.mul(41)).add(own.mul(661)));
        const band = smoothstep(0.35, 0.65, sin(cell.x.mul(0.5).add(cell.y.mul(0.35)).sub(clock.mul(1.6)).add(own.mul(30))).mul(0.5).add(0.5));
        const on = step(hash(floor(clock.mul(one.mul(5).add(1.5))).add(one.mul(509))), band.mul(0.5).add(0.12).add(u.flash.mul(0.6)));
        const hue = mix(mix(LIQUID, vec3(1, 0.06, 0.03), step(0.6, own)), vec3(1, 0.5, 0.06), step(0.82, own));
        c.assign(hue.mul(on.mul(0.95).add(0.02)).mul(smoothstep(0.42, 0.24, length(fract(grid).sub(0.5)))));
      }).ElseIf(of(5), () => {
        c.assign(reelAt(st).mul(sin(st.y.mul(420)).mul(0.1).add(0.95)).mul(u.reel).mul(1.1));
      }).ElseIf(of(6), () => {
        const p = st.sub(0.5).mul(vec2(1.5, 1)), arch = max(float(1).sub(p.x.div(0.62).pow(2)), 0), q = p.sub(u.gaze), r = length(q);
        const inside = smoothstep(0, 0.02, arch.mul(0.34).sub(p.y)).mul(smoothstep(0, 0.02, p.y.add(arch.mul(0.22))));
        const iris = smoothstep(0.21, 0.19, r).mul(smoothstep(0.08, 0.1, r)).mul(0.6).add(smoothstep(0.2, 0.24, r).mul(0.5));
        c.assign(vec3(1, 0.07, 0.04).mul(iris.mul(inside).add(0.03)).mul(sin(st.y.mul(160)).mul(0.2).add(0.8)));
      }).ElseIf(of(7), () => {
        c.assign(vec3(1, 0.46, 0.03).mul(sin(clock.mul(0.9)).mul(0.25).add(1)).mul(1.1));
      }).Else(() => { c.assign(vec3(1, 0.8, 0.45).mul(0.4)); });
      return c.mul(seen());
    })();
    add(geo, m);
  }

  // ---- the brain, and its wires ----
  function brain(geo, pins) {
    const m = new THREE.MeshBasicNodeMaterial();
    const tint = varying(attribute("col", "vec4")), p = varying(positionGeometry);
    const lit = u.power.mul(smoothstep(0, 9, u.rise));
    m.colorNode = Fn(() => {
      const c = pow(tint.rgb, vec3(2.2)).toVar();
      const n = normalize(normalWorld), v = normalize(cameraPosition.sub(positionWorld));
      const rim = pow(abs(dot(n, v)).oneMinus(), 2.4);
      const furrow = smoothstep(0.3, 0.02, dot(c, L));
      // sparks that wander through the furrows; a thought lights all of them
      const a = mx_noise_float(p.mul(2.1).add(vec3(0, clock.mul(0.5), clock.mul(0.3)))), b = mx_noise_float(p.mul(5.3).sub(vec3(clock.mul(0.8), 0, 0)));
      const spark = smoothstep(0.18, 0.55, a.add(b.mul(0.5)).add(u.flash.mul(0.5)));
      c.assign(max(mix(vec3(dot(c, L)), c, 1.3), 0).mul(c.mul(0.6).add(0.75)));
      c.mulAssign(vec3(1, 0.93, 0.9).mul(u.jar.mul(0.8).add(u.flash.mul(0.5))));
      c.addAssign(LIQUID.mul(rim).mul(0.26).mul(u.jar));
      c.addAssign(LIQUID.mul(1.1).mul(spark).mul(furrow.mul(0.9).add(0.05)).mul(u.flash.mul(1.5).add(0.5).add(u.heat.mul(1.1))));
      c.addAssign(mix(vec3(1), LIQUID, 0.6).mul(rim).mul(u.zap.mul(0.8)));
      return c.mul(lit);
    })();
    const mesh = add(geo, m, mind);
    mesh.rotation.set(0.1, 1.08, 0);
    const w = weaver(5), up = new THREE.Vector3(0, 2.3, 0);
    for (const [x, y, z] of pins) {
      const a = new THREE.Vector3(x, y, z).applyEuler(mesh.rotation), out = a.clone().normalize();
      const curve = new THREE.CubicBezierCurve3(a, a.clone().addScaledVector(out, 0.5), new THREE.Vector3(a.x * 0.35, 1.7, a.z * 0.35), up.clone().add(new THREE.Vector3(a.x * 0.12, 0, a.z * 0.12)));
      w.cable(curve.getPoints(18), (s) => (s < 0.06 ? 0.045 : 0.013), null, [0.5, 0.5, 0.5], 1, Math.abs(Math.sin(x * 91 + z * 37)));
    }
    const wires = new THREE.MeshBasicNodeMaterial(), flow = varying(attribute("flow", "vec3"));
    wires.colorNode = Fn(() => {
      const run = fract(flow.x.mul(0.3).add(clock.mul(0.5)).add(flow.z.mul(9)));
      return vec3(0.05, 0.09, 0.07).add(LIQUID.mul(0.9).add(0.1).mul(exp(run.mul(-9)).mul(0.9).add(u.flash.mul(0.5)).add(u.heat.mul(0.2)))).mul(lit);
    })();
    add(w.geometry(), wires, mind);
  }

  // ---- the jar ----
  function jar() {
    const h = JAR.high - JAR.low, mid = (JAR.high + JAR.low) / 2;
    const glass = new THREE.CylinderGeometry(JAR.r, JAR.r, h, 72, 1, true).translate(0, mid, 0);
    const ends = smoothstep(JAR.low + 2.2, JAR.low, vAt.y).add(smoothstep(JAR.full - 2.6, JAR.full, vAt.y));
    const back = additive({ side: THREE.BackSide });
    back.positionNode = here();
    back.colorNode = Fn(() => {
      const n = mx_noise_float(vec3(vAt.x.mul(0.8), vAt.y.mul(0.5).sub(clock.mul(0.16)), vAt.z.mul(0.8).add(clock.mul(0.1)))).mul(0.5).add(0.75);
      const boil = mx_noise_float(vec3(vAt.x.mul(1.9), vAt.y.mul(1.2).sub(u.fizz.mul(0.5)), vAt.z.mul(1.9).add(u.fizz.mul(0.13)))).mul(0.9).add(0.6).max(0).mul(u.heat); // (it churns)
      const edge = abs(normalView.z).oneMinus();
      return LIQUID.mul(edge.mul(0.05).add(0.009).add(ends.mul(0.05))).mul(n.add(boil.mul(2.2))).mul(u.jar.add(u.flash.mul(0.9))).add(LIQUID.mul(boil).mul(0.035)).mul(seen());
    })();
    const b = add(glass, back);
    b.renderOrder = 3;
    const front = additive();
    front.positionNode = here();
    front.colorNode = Fn(() => {
      const edge = abs(normalView.z).oneMinus(), x = normalView.x;
      const gloss = smoothstep(0.07, 0, abs(x.add(0.66))).mul(0.1).add(smoothstep(0.02, 0, abs(x.add(0.47))).mul(0.05)).add(smoothstep(0.035, 0, abs(x.sub(0.82))).mul(0.12)).mul(smoothstep(JAR.low, JAR.low + 1, vAt.y).mul(smoothstep(JAR.high, JAR.high - 0.8, vAt.y)));
      const swell = sin(vAt.x.mul(3).add(clock.mul(1.3))).mul(0.02).add(mx_noise_float(vec3(vAt.x.mul(2.2), vAt.z.mul(2.2), u.fizz.mul(0.45))).mul(u.heat).mul(0.24)); // (its surface)
      const line = smoothstep(u.heat.mul(0.1).add(0.05), 0, abs(vAt.y.sub(JAR.full).sub(swell))).mul(u.heat.mul(0.5).add(0.16));
      return LIQUID.mul(edge.pow(3).mul(0.3).add(0.012).add(line)).mul(u.jar.add(u.flash.mul(0.6))).add(vec3(0.75, 1, 0.9).mul(gloss)).mul(seen());
    })();
    const f = add(glass, front);
    f.renderOrder = 6;
    // the lamps at its two ends, and the light that comes down from the top one
    const lampGeo = new THREE.CircleGeometry(0.72, 32).rotateX(Math.PI / 2).translate(0, 8.43, 0), foot = new THREE.RingGeometry(0.42, 0.86, 40).rotateX(-Math.PI / 2).translate(0, 3.44, 0);
    const bulb = new THREE.MeshBasicNodeMaterial();
    bulb.positionNode = here();
    bulb.colorNode = Fn(() => mix(vec3(1), LIQUID, 0.45).mul(1.5).mul(u.jar.add(u.flash)).mul(seen()))();
    add(lampGeo, bulb); add(foot, bulb);
    const shaft = additive({ side: THREE.DoubleSide });
    shaft.positionNode = here();
    shaft.colorNode = Fn(() => LIQUID.mul(0.6).add(0.4).mul(pow(abs(normalView.z), 2).mul(smoothstep(JAR.low, JAR.full, vAt.y).pow(1.6)).mul(0.05)).mul(u.jar.add(u.flash)).mul(seen()))();
    add(new THREE.CylinderGeometry(0.5, 1.7, 4.9, 40, 1, true).translate(0, 5.95, 0), shaft).renderOrder = 4;
    // bubbles: a few, and many more as it boils
    const n = high ? 200 : 80, quad = new THREE.PlaneGeometry(1, 1);
    const swarm = (count, dat) => {
      const g = new THREE.InstancedBufferGeometry(), all = new Float32Array(count * 4);
      for (const k of ["position", "uv"]) g.setAttribute(k, quad.attributes[k]);
      g.index = quad.index; g.instanceCount = count;
      for (let i = 0; i < count; i++) all.set(dat(i), i * 4);
      g.setAttribute("dat", new THREE.InstancedBufferAttribute(all, 4));
      return g;
    };
    const air = additive(), d = attribute("dat", "vec4");
    air.positionNode = Fn(() => {
      const rank = float(instanceIndex).div(n), on = smoothstep(rank, rank.add(0.05), u.heat.mul(0.75).add(0.22));
      const y = fract(d.z.add(u.fizz.mul(d.w.mul(0.07).add(0.05)))), wild = u.heat.mul(0.12).add(0.05), turn = y.mul(30).add(d.w.mul(20));
      const q = vec3(d.x.add(sin(turn).mul(wild)), y.mul(JAR.full - JAR.low - 0.1).add(JAR.low + 0.1), d.y.add(cos(turn.mul(0.8)).mul(wild))).toVar();
      vAt.assign(q);
      return q.add(positionGeometry.mul(d.w.mul(d.w).mul(u.heat.mul(0.14).add(0.1)).add(u.heat.mul(0.03).add(0.035))).mul(on));
    })();
    air.colorNode = Fn(() => {
      const r = length(uv().sub(0.5)).mul(2);
      return mix(vec3(1), LIQUID, 0.62).mul(smoothstep(0.55, 0.85, r).mul(smoothstep(1, 0.88, r)).mul(0.4).add(smoothstep(0.25, 0, length(uv().sub(vec2(0.36, 0.64)))).mul(0.4))).mul(u.heat.mul(0.6).add(1)).mul(seen());
    })();
    add(swarm(n, () => { const a = Math.random() * 6.28, r = 0.3 + Math.random() * 1.3; return [Math.cos(a) * r, Math.sin(a) * r, Math.random(), Math.random()]; }), air).renderOrder = 5;
    // steam, from round its lid
    const steam = additive(), age = varyingProperty("float", "vSteamAge");
    steam.positionNode = Fn(() => {
      const a = fract(d.z.add(u.steamAt.mul(d.w.mul(0.06).add(0.09)))), way = vec3(sin(d.x), 0, cos(d.x));
      const q = way.mul(a.mul(d.w.mul(2).add(1)).add(1.5)).add(vec3(0, a.mul(d.y.mul(3.4).add(3)).add(8.9), 0)).toVar();
      age.assign(a); vAt.assign(q);
      return q.add(positionGeometry.mul(a.mul(3.4).add(0.9)));
    })();
    steam.colorNode = Fn(() => {
      const q = uv().sub(0.5).mul(2), puff = mx_noise_float(vec3(q.mul(1.5), d.w.mul(30).add(age.mul(2.5)))).mul(0.7).add(0.5);
      return mix(vec3(1), LIQUID, 0.5).mul(smoothstep(1, 0.1, length(q)).mul(puff.max(0))).mul(sin(age.mul(3.1416))).mul(u.steam).mul(0.11).mul(seen());
    })();
    add(swarm(high ? 30 : 14, (i) => [i * 2.4, Math.random(), Math.random(), Math.random()]), steam).renderOrder = 8;
    // and the jets that let it off, from the lid and from its foot
    const jets = additive({ side: THREE.DoubleSide }), along = uv().x, across = uv().y.sub(0.5);
    jets.positionNode = Fn(() => {
      const way = normalize(vec3(sin(d.x).mul(d.y), d.w, cos(d.x).mul(d.y))), side = normalize(cross(way, VIEW));
      const q = vec3(sin(d.x).mul(2), d.z, cos(d.x).mul(2)).add(way.mul(along.mul(9))).add(side.mul(across.mul(along.mul(4.4).add(0.5))));
      vAt.assign(q);
      return q;
    })();
    jets.colorNode = Fn(() => {
      const puff = mx_noise_float(vec3(along.mul(5).sub(u.ventAt.mul(9)), across.mul(along.mul(5).add(1)), d.x.mul(9))).mul(0.8).add(0.55).max(0);
      return mix(vec3(1), LIQUID, 0.35).mul(smoothstep(0.5, 0.05, abs(across))).mul(along.oneMinus().pow(1.6)).mul(smoothstep(0, 0.06, along)).mul(puff).mul(u.vent).mul(0.85).mul(seen());
    })();
    add(swarm(12, (i) => { const up = i % 2; return [i * 0.5236 + 0.2, up ? 0.75 : 1, up ? 8.95 : 3.1, up ? 0.8 : 0.3]; }), jets).renderOrder = 9;
    // sparks from the brain to the glass: a strip each, thrown about by the noise
    const m = high ? 8 : 5, steps = 26, at = [], idx = [];
    for (let i = 0; i < m; i++) for (let k = 0; k <= steps; k++) { at.push(k / steps, -1, i, k / steps, 1, i); if (k < steps) { const b = (i * (steps + 1) + k) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
    const bolts = new THREE.BufferGeometry(), bolt = additive({ side: THREE.DoubleSide });
    bolts.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); bolts.setIndex(idx);
    bolt.positionNode = Fn(() => {
      const s = positionGeometry.x, one = positionGeometry.z, tick = floor(time.mul(17).add(one.mul(0.37))), rnd = (k) => hash(one.mul(17).add(tick.mul(31)).add(k)).sub(0.5);
      const to = u.zapAt.add(vec3(rnd(1), rnd(2).mul(1.5), rnd(3)).mul(one.mul(0.28).add(0.25)));
      const from = vec3(0, BRAIN_Y, 0).add(u.zapAt.sub(vec3(0, BRAIN_Y, 0)).mul(0.45)).add(vec3(rnd(4), rnd(5), rnd(6)).mul(0.9));
      const shake = (f, k) => mx_noise_float(vec3(s.mul(f), one.mul(9.7).add(k), tick.mul(3.1)));
      const loose = sin(s.mul(3.1416)), q = mix(from, to, s).add(vec3(shake(4, 0), shake(4, 40), shake(4, 80)).mul(loose).mul(0.75)).add(vec3(shake(13, 10), shake(13, 50), 0).mul(loose).mul(0.22));
      const side = normalize(cross(to.sub(from), VIEW));
      vAt.assign(q);
      return q.add(side.mul(positionGeometry.y).mul(s.mul(-0.022).add(0.044)));
    })();
    const which = varying(positionGeometry.z), edge = varying(positionGeometry.y);
    bolt.colorNode = Fn(() => mix(LIQUID, vec3(1), smoothstep(0.9, 0.1, abs(edge)).mul(0.75)).mul(2.6).mul(step(hash(which.add(0.2).add(floor(time.mul(13)).mul(7))), u.zap.mul(0.7).add(0.15))).mul(min(u.zap, 1.4)).mul(seen()))();
    add(bolts, bolt).renderOrder = 4;
    // the wave it gives off when it has thought of something
    const wave = additive();
    wave.colorNode = Fn(() => LIQUID.mul(pow(abs(normalView.z).oneMinus(), 9)).mul(u.shell))();
    shell = add(new THREE.SphereGeometry(1, 64, 40), wave);
    shell.position.y = BRAIN_Y;
    shell.renderOrder = 10;
    // the light it spreads in the air
    const halo = additive();
    halo.positionNode = here();
    halo.colorNode = Fn(() => { const r = length(uv().sub(0.5)).mul(2); return LIQUID.mul(0.8).add(0.1).mul(exp(r.mul(r).mul(-5)).sub(0.0068).max(0)).mul(u.jar.mul(0.014).add(u.flash.mul(0.05)).add(u.heat.mul(u.heat).mul(0.022))).mul(seen()); })();
    add(new THREE.PlaneGeometry(22, 22).rotateY(0.25).translate(1, 6.2, 4), halo).renderOrder = 7;
    const haze = additive();
    haze.positionNode = here();
    haze.colorNode = Fn(() => {
      const q = uv().sub(0.5).mul(2), r = length(q), n2 = mx_noise_float(vec3(q.mul(vec2(2.4, 1.6)), clock.mul(0.06))).mul(0.4).add(0.8);
      return mix(vec3(0.02, 0.5, 0.42), LIQUID, u.tint.mul(0.6).add(0.4)).mul(u.heat.mul(1.2).add(1)).mul(smoothstep(1, 0.1, r).pow(1.5)).mul(n2).mul(u.flash.mul(0.012).add(0.006)).mul(seen());
    })();
    add(new THREE.PlaneGeometry(52, 44).rotateY(0.25).translate(-2, 10, -9), haze).renderOrder = -1;
  }

  // ---- the cables: the trunk from above, and those to the wall ----
  const cableMaterial = () => {
    const m = fading();
    const tint = varying(attribute("tint", "vec3")), flow = varying(attribute("flow", "vec3")), is = varying(attribute("sway", "vec4")); // is: how far along (0..1), 1 = to the wall
    const vN = varying(normalLocal);
    m.positionNode = here();
    m.colorNode = Fn(() => {
      const n = normalize(normalWorld), v = normalize(cameraPosition.sub(positionWorld)), face = abs(dot(n, v));
      const to = vec3(0, 6, 0).sub(vAt), d2 = dot(to, to).add(4);
      const jar = LIQUID.mul(max(dot(normalize(vN), normalize(to)), 0).mul(0.8).add(0.2)).mul(14).div(d2).mul(u.jar.add(u.flash.mul(1.5)));
      const own = flow.z, run = fract(flow.x.mul(0.045).sub(clock.mul(own.mul(0.16).add(0.2))).add(own.mul(9)));
      const hue = mix(LIQUID.add(0.06), mix(vec3(0.1, 0.75, 1), LIQUID, u.tint.mul(0.8)), step(0.66, own));
      const beat = exp(abs(is.x.sub(u.pulse)).mul(-16)).mul(is.y).mul(step(0, u.pulse)).mul(2.6);
      const light = exp(run.oneMinus().mul(-12)).mul(0.9).add(step(fract(flow.x.mul(0.3).add(own.mul(5))), 0.04).mul(0.2)).add(0.03).mul(flow.y).add(beat);
      return tint.mul(vec3(0.004, 0.006, 0.006).mul(max(n.y, 0).mul(1.6).add(0.4)).add(jar.mul(0.16)).add(vec3(u.wall).mul(0.05)))
        .add(vec3(0.02, 0.5, 0.4).mul(pow(face.oneMinus(), 2.6)).mul(0.04)).add(hue.mul(light).mul(face.mul(0.6).add(0.4)).mul(u.flash.mul(0.8).add(0.8))).mul(u.power);
    })();
    return m;
  };
  function cables() {
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), rr = (a, b) => a + (b - a) * rnd();
    const V = (x, y, z) => new THREE.Vector3(x, y, z), soft = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const tone = () => { const k = rnd(); return k < 0.7 ? [0.5, 0.5, 0.52] : k < 0.82 ? [1, 0.13, 0.1] : k < 0.92 ? [1, 0.66, 0.12] : [0.12, 0.7, 0.75]; };
    const w = weaver(high ? 6 : 4), m = cableMaterial();
    // down through the ring: some to the lid, the rest clamped to it
    for (let j = 0; j < (high ? 54 : 24); j++) {
      const g = rnd() * Math.PI * 2, wide = rr(0.15, 1.2), end = j % 3 ? rr(13.2, 13.9) : 12, r1 = j % 3 ? rr(2.6, 4.0) : rr(0.15, 0.75), ph = rr(0, 50), r = j % 7 === 0 ? rr(0.16, 0.24) : rr(0.04, 0.11), n = high ? 64 : 40;
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const s = i / n, y = 70 + (end - 70) * s, k = soft(21, end, y), turn = g + (y - end) * 0.1;
        const rad = wide * (1 + 1.1 * soft(17, 36, y)) + (r1 - wide) * k * k;
        pts.push(V(Math.cos(turn) * rad + Math.sin(y * 0.5 + ph) * 0.15, y, Math.sin(turn) * rad + Math.cos(y * 0.45 + ph) * 0.15));
      }
      w.cable(pts, (s, p) => r * (1 + 1.5 * soft(16, 34, p.y)), () => [0, 0, 0, 0], tone(), j % 4 ? 1 : 0, rnd()); // (thicker higher up, where the tower's go on)
    }
    // and more of them, from all round: the ones that hang beside the trunk higher up (in the tower's picture) swing over to it
    for (let j = 0; j < (high ? 26 : 12); j++) {
      const side = j % 3 ? 1 : -1, y0 = rr(27, 46), y1 = Math.max(16, y0 - rr(7, 14)), g = rnd() * Math.PI * 2, wide = rr(0.5, 1.3), low = rr(13.2, 13.9);
      const far = V(side > 0 ? rr(13, 52) : -rr(7, 22), y0, rr(-9, 2)), sway = rr(-2, 2), on = V(Math.cos(g) * wide, y1, Math.sin(g) * wide);
      const pts = [44, 36, 28, 20, 13, 7, 3].map((up) => V(far.x + sway * Math.pow(up / 44, 2), far.y + up, far.z));
      pts.push(...new THREE.CubicBezierCurve3(far, V(far.x, y0 - rr(6, 11), far.z), V(on.x + side * rr(1.5, 5), y1 + rr(1, 5), on.z), on).getPoints(high ? 36 : 22));
      for (let y = y1 - 1; y > low; y -= 1) { const k = soft(21, low, y), q = g + (y1 - y) * 0.1, r = wide + (2.8 - wide) * k * k; pts.push(V(Math.cos(q) * r, y, Math.sin(q) * r)); }
      const r = j % 5 ? rr(0.06, 0.13) : 0.2;
      w.cable(pts, (s, p) => r * (1 + 1.2 * soft(y0 - 6, y0 + 12, p.y)), null, tone(), j % 3 ? 1 : 0, rnd());
    }
    // what the old screens hang from
    for (const [, x, y, z, s] of HUNG) {
      const top = V(x * 0.8, y + 18, z * 0.5);
      w.cable([0, 0.2, 0.45, 0.7, 1].map((t) => V(x, y + s * 0.95, z - 0.2 * s).lerp(top, t)), 0.05, null, [0.4, 0.4, 0.42], 0, rnd());
      w.cable(new THREE.CubicBezierCurve3(V(x, y, z - 0.6 * s), V(x * 0.8, y - 3.5, z), V(x * 0.3, y - 1, z * 0.4), V(x * 0.15, y - 4.5, 0)).getPoints(24), 0.045, null, tone(), 1, rnd());
    }
    add(w.geometry(), m);
    // to the wall: over the edge of the deck, along the floor, and up behind its first column
    const f = weaver(high ? 6 : 4), into = new THREE.Matrix4().makeRotationY(-PLACE.yaw).multiply(new THREE.Matrix4().makeTranslation(-PLACE.x, -PLACE.y, -PLACE.z));
    const count = high ? 14 : 8;
    for (let j = 0; j < count; j++) {
      const t = j / (count - 1), g = 0.1 + t * 1.25, r = j % 4 === 0 ? 0.16 : rr(0.06, 0.11), floorY = r + 0.02;
      const wall = (x, y, z) => V(x, y, z).applyMatrix4(into), a = (q, y) => V(Math.sin(g + 0.5) * q, y, Math.cos(g + 0.5) * q);
      const b = a(6.8, floorY), e = wall(rr(-2.6, -1.5), PLACE.y + floorY, rr(-0.6, 1.2)), c1 = b.clone().lerp(e, 0.35), c2 = b.clone().lerp(e, 0.7);
      c1.z += rr(-1.3, 1.6); c2.z += rr(-1.1, 1.3); c1.x += rr(-0.6, 0.6);
      const pts = [a(4.2, 0.85 + r), a(4.9, 0.72 + r), a(5.8, 0.42 + r), b, c1, c2, e, wall(-0.6, PLACE.y + floorY + 0.05, -0.9 - rr(0, 0.6)), wall(0.3, PLACE.y + 0.35, -1.6)];
      f.cable(new THREE.CatmullRomCurve3(pts, false, "centripetal").getPoints(high ? 90 : 54), r, (s) => [s, 1, 0, 0], tone(), 1, rnd());
    }
    add(f.geometry(), m);
  }

  // ---- the old screens that came down with them ----
  function screens(kit) {
    const own = fading();
    const glass = varying(attribute("glass", "float")), inst = varying(attribute("inst", "vec3")); // tile, random, what it plays
    const vN = varying(normalGeometry);
    own.positionNode = here();
    own.colorNode = Fn(() => {
      const st = uv().toVar(), tick = floor(clock.mul(24));
      const t = floor(inst.x.add(0.5).add(floor(clock.mul(0.2).add(inst.y.mul(9))).mul(5))), tile = t.mod(16), cell = vec2(tile.mod(4), floor(tile.div(4)));
      const bad = step(0.96, hash(floor(clock.mul(9)).add(inst.y.mul(331)))), on = mix(float(1), float(0.15), bad);
      const snow = hash(floor(st.x.mul(120)).add(floor(st.y.mul(90)).mul(151)).add(tick.mod(256).mul(131)).add(floor(inst.y.mul(7919)))).pow(2).mul(0.3);
      const still = texture(kit.stills, cell.add(vec2(st.x, st.y.oneMinus()).clamp(0.02, 0.98)).div(4)).level(0).rgb;
      const pic = mix(mix(still, vec3(snow), step(1.5, inst.z)), reelAt(st), step(0.5, inst.z).mul(step(inst.z, 1.5)).mul(u.reel));
      const tube = sin(st.y.mul(270)).mul(0.12).add(0.9);
      const bodyCol = texture(kit.set, st).rgb.mul(vec3(0.03, 0.05, 0.045).add(LIQUID.mul(max(vN.y.negate(), 0)).mul(0.05))).add(texture(kit.light, st).rgb.mul(0.1).mul(on));
      return mix(bodyCol, pic.mul(tube).mul(on).mul(0.9), step(0.5, glass)).mul(u.power);
    })();
    kit.types.forEach((ty, kind) => {
      const list = HUNG.filter((o) => o[0] === kind);
      if (!list.length) return;
      const geo = new THREE.BufferGeometry();
      for (const k of ["position", "uv", "normal", "glass"]) geo.setAttribute(k, ty.geo.attributes[k]);
      geo.setIndex(ty.geo.index);
      const mesh = new THREE.InstancedMesh(geo, own, list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      const data = new Float32Array(list.length * 3);
      list.forEach(([, x, y, z, s, yaw, roll], i) => {
        mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0.1, yaw, roll, "YXZ")), new THREE.Vector3(s, s, s)));
        data.set([Math.abs(x * 7 + y * 3) % 16, Math.abs(Math.sin(x * 51 + y)), [0, 1, 2, 0][Math.round(Math.abs(x + y)) % 4]], i * 3);
      });
      geo.setAttribute("inst", new THREE.InstancedBufferAttribute(data, 3));
      mesh.frustumCulled = false;
      body.add(mesh);
    });
  }

  let t = 0, flash = 0, fired = false, hung = false, flick = 0, shell = null, shellAge = 9, shellOf = 1, shock = 0, hover = 0;
  const from = new THREE.Vector3(), to = new THREE.Vector3(), back = new THREE.Matrix4();
  const api = {
    group, u, ready: false,
    /** its largest meshes */
    get heavy() { return body.children.filter((m) => m.geometry && (m.geometry.index?.count || 0) * (m.count || 1) > 4000); },
    setPicture(tex, aspect) {
      picture = tex;
      for (const n of pics) if (n.value !== tex) n.value = tex;
      u.reel.value = 1;
      const A = 16 / 9;
      if (aspect > A) u.fit.value.set(A / aspect, 1); else u.fit.value.set(1, aspect / A);
    },
    /** fetches and builds it (once) */
    load() { return (loading ||= start().catch((e) => console.warn("core unavailable", e))); },
    /** the old screens' meshes and pictures, once the tower has loaded them */
    hang(kit) { if (hung || !api.ready || !kit) return; hung = true; screens(kit); },
    /** power 0..1; rise, soft: how high up it can be seen, give or take (m); beat: how near the wall's next wave is (0..1, 0 = none coming);
     *  kick: how big that one is (0..1); light: the wall's; px, py: the pointer; hue: the colour of the liquid, tint: how far the rest goes
     *  along with it; heat: how much it boils (0..1); cool: seconds since it let its steam off (−1: it has not) */
    update(dt, { power, rise, soft, beat, kick = 1, light, px, py, reduced, hue, tint = 0, heat = 0, cool = -1 }) {
      u.power.value = power;
      group.visible = power > 0.001;
      if (!group.visible) return;
      dt = Math.min(dt, 0.05);
      t += reduced ? 0 : dt;
      u.move.value = reduced ? 0 : 1;
      u.rise.value = rise; u.soft.value = soft;
      if (hue) u.hue.value.copy(hue);
      u.tint.value = tint;
      u.heat.value = reduced ? Math.min(heat, 0.35) : heat;
      if (!reduced) {
        u.fizz.value += dt * (1 + 9 * heat ** 1.4 + 14 * shock);
        u.vent.value = cool < 0 ? 0 : smooth(0, 0.08, cool) * (1 - smooth(0.7, 2.8, cool));
        u.steamAt.value += dt * (1 + 2 * heat + 5 * u.vent.value); u.ventAt.value += dt;
        u.steam.value = damp(u.steam.value, heat * heat + 2.2 * u.vent.value, 4, dt);
      } else u.steam.value = u.vent.value = 0;
      if (beat > 0.68 && !fired) { fired = true; api.think(reduced ? 0 : kick); }
      if (beat < 0.5) fired = false;
      flash *= Math.exp(-dt * 1.9);
      shock *= Math.exp(-dt * 1.6);
      u.flash.value = flash + shock * 0.5;
      u.pulse.value = beat > 0.7 && !reduced ? ((beat - 0.7) / 0.3) * 1.1 : -1;
      u.zap.value = reduced ? 0 : damp(u.zap.value, hover * 0.95 + shock * 1.4 + Math.max(0, heat - 0.7), 10, dt);
      if (!reduced && Math.random() < dt * (0.12 + 1.8 * heat * heat)) flick = 0.25;
      flick = Math.max(0, flick - dt);
      const dim = cool < 0 ? 1 : 1 - 0.8 * smooth(0.1, 0.45, cool) * (1 - smooth(0.8, 1.5, cool)); // (it breathes out)
      u.jar.value = damp(u.jar.value, ((flick > 0 && Math.random() < 0.5 ? 0.55 : 1) + Math.sin(t * 1.7) * 0.05) * dim * (1 + 0.3 * heat), 18, dt);
      u.wall.value.lerp(light, 1 - Math.exp(-dt * 6));
      u.gaze.value.set(damp(u.gaze.value.x, px * 0.14, 6, dt), damp(u.gaze.value.y, py * 0.07, 6, dt));
      shellAge += dt;
      if (shell) {
        // (a thin rim, gone before it reaches the wall)
        shell.visible = !reduced && shellAge < 0.6;
        shell.scale.setScalar(1.9 + 26 * shellAge ** 1.15);
        u.shell.value = shellOf * 0.32 * (1 - shellAge / 0.6) ** 3;
      }
      // it turns to the pointer, and shakes as it boils
      const h = reduced ? 0 : heat * heat + shock * 0.5, beatIs = 1 + 0.06 * u.flash.value * (0.3 + heat);
      mind.position.set(Math.sin(t * 47) * 0.035 * h, BRAIN_Y + Math.sin(t * 0.8) * 0.07 + Math.sin(t * 61) * 0.03 * h, Math.sin(t * 39) * 0.025 * h);
      mind.rotation.set(Math.sin(t * 0.43) * 0.04 - py * 0.14, Math.sin(t * 0.21) * 0.22 + px * 0.6, Math.sin(t * 0.57) * 0.03 + Math.sin(t * 53) * 0.012 * h);
      mind.scale.setScalar(beatIs);
    },
    /** it thinks of something: a flash, and a wave all round */
    think(k = 1) { flash = Math.max(flash, k); if (k > 0.5) { shellAge = 0; shellOf = k; } },
    /** it gets a shock, at the spot that `aim` found */
    zap() { shock = 1; api.think(1); },
    /** the pointer, as a ray of the world: how much it is on the jar (0..1) */
    aim(ray) {
      body.updateWorldMatrix(true, false);
      back.copy(body.matrixWorld).invert();
      from.copy(ray.origin).applyMatrix4(back);
      to.copy(ray.direction).transformDirection(back);
      const flat = Math.hypot(to.x, to.z), s = -(from.x * to.x + from.z * to.z) / (flat * flat), x = from.x + to.x * s, y = from.y + to.y * s, z = from.z + to.z * s, d = Math.hypot(x, z);
      const on = s > 0 && y > 2.8 && y < 9.4 ? 1 - smooth(2, 3.2, d) : 0;
      if (on > 0) { // (the near side of the glass)
        const r = JAR.r - 0.06, k = d > r ? r / d : 1, out = Math.sqrt(Math.max(0, r * r - Math.min(d, r) ** 2));
        u.zapAt.value.set(x * k - (to.x / flat) * out, Math.min(8, Math.max(3.9, y)), z * k - (to.z / flat) * out);
      }
      return on;
    },
    /** how much the pointer is on it */
    hover(k) { hover = k; },
    /** a point of the machine (metres over its foot) in the world */
    at(x, y, z, into) { body.updateWorldMatrix(true, false); return into.set(x, y, z).applyMatrix4(body.matrixWorld); },
  };
  let loading = null;
  async function start() {
    const [{ set, brain: grey, glow, head }, map, light] = await Promise.all([load(quality.lean), loadMap("core-set.webp", { widest: quality.map }), loadMap("core-light.webp", { widest: quality.map })]);
    machine(set, map, light);
    lights(glow);
    brain(grey, head.pins);
    jar();
    cables();
    api.ready = true;
  }
  return api;
}
