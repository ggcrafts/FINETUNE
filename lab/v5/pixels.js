// FineTune V5 lab — the edge of the screen in focus, coming apart in pixels. The picture's border wears away on a
// grid of cells (wornEdge, inside the screen's own shader), and the pixels it loses drift off in turbulent air
// (createPixels: one cloud, which follows whichever screen is in focus). They change with the project, as the
// pixel did: film dust, a tube's phosphor stripes, square LCD cells, round LEDs.

import * as THREE from "three/webgpu";
import {
  Fn, uniform, attribute, texture, uv, vec2, vec3, vec4, float, varying, positionGeometry, positionWorld, time, hash, floor, fract, dot, min, max,
  mix, pow, exp, sin, cos, length, normalize, smoothstep, step, abs, select, mx_noise_float, mx_noise_vec3,
} from "three/tsl";
import { FLOOR_Y, portalDistance } from "./portal.js";

export const CELL = 1 / 72; // a cell of the grid, in screen heights
/** what moves the pixels: `move` 0 stills them (reduced motion), `wind` is how far the scroll drags them, `burst` a click that blows
 *  them off (it dies down), `stir` how fast the pointer moves, `travel` 1 while the list moves (the colours split only then) */
export const air = { move: uniform(1), wind: uniform(0), burst: uniform(0), stir: uniform(0), travel: uniform(0) };
const clock = time.mul(air.move);

/** how worn the border is at a point of it, 0..1: in patches that wander along, and under the pointer */
const wornAt = (p, hand) => {
  const to = p.sub(hand).toVar();
  return smoothstep(-0.18, 0.42, mx_noise_float(vec3(p.mul(2.3), clock.mul(0.16)))).mul(0.9).add(0.1)
    .add(exp(dot(to, to).mul(-8)).mul(air.stir.mul(0.5).add(0.8))).add(air.burst.mul(0.8)).min(1.25);
};

/** inside the portal, outside it, or either, by a screen's `clip` (see Screen) */
export const clipped = (clip) => {
  const inFrame = smoothstep(0.001, -0.001, portalDistance());
  return select(clip.lessThan(-0.5), inFrame.oneMinus(),
    select(clip.lessThan(0.5).or(clip.greaterThan(1.5).and(positionWorld.y.greaterThan(FLOOR_Y))), float(1), inFrame));
};

/**
 * In a screen's shader: what is left of its edge at p. sdf: the distance to the edge. Returns { at: the middle of
 * the cell, here: whether the cell is lit (0 or 1), blocky: how much it shows as a single pixel, spark: how much it
 * glows by itself }.
 */
export function wornEdge(p, sdf, wear, hand) {
  const id = floor(p.div(CELL)).toVar(), at = id.add(0.5).mul(CELL).toVar();
  const d = sdf(at).toVar();
  const n = id.x.add(400).add(id.y.add(400).mul(811)).toVar();
  // each cell makes up its mind again every so often, at its own time
  const beat = floor(clock.mul(0.7).add(hash(n).mul(19)));
  const luck = hash(n.add(beat.mul(977))).toVar();
  const worn = wornAt(at, hand).mul(wear).toVar();
  const lost = step(luck, worn.mul(smoothstep(air.burst.mul(-0.036).sub(0.062), 0.004, d)).mul(0.92)); // from inside
  const spread = step(luck, worn.mul(smoothstep(0.052, -0.008, d)).mul(0.5)); // beyond it
  return { at, here: select(d.lessThan(0), lost.oneMinus(), spread), blocky: smoothstep(-0.085, -0.03, d).mul(worn), spark: step(0.8, hash(n.add(beat.mul(311)).add(5))).mul(smoothstep(-0.024, 0.004, d)).mul(worn) };
}

/** where a pixel comes off: points along the border, { x, y, the way out } */
function borderPoint(k, aspect, r) {
  const W = aspect, H = 1;
  let s = k * 2 * (W + H), x, y, nx = 0, ny = 0;
  if (s < W) { x = s - W / 2; y = H / 2; ny = 1; } else if ((s -= W) < H) { x = W / 2; y = H / 2 - s; nx = 1; } else if ((s -= H) < W) { x = W / 2 - s; y = -H / 2; ny = -1; } else { s -= W; x = -W / 2; y = s - H / 2; nx = -1; }
  const qx = Math.abs(x) - W / 2 + r, qy = Math.abs(y) - H / 2 + r;
  if (qx > 0 && qy > 0) { // round the corner
    const l = Math.hypot(qx, qy);
    nx = (qx / l) * Math.sign(x); ny = (qy / l) * Math.sign(y);
    x = Math.sign(x) * (W / 2 - r) + nx * r; y = Math.sign(y) * (H / 2 - r) + ny * r;
  }
  return [x, y, nx, ny];
}

export function createPixels(quality, aspect) {
  const n = quality.tier === "high" ? 2400 : quality.lean ? 320 : 850;
  const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute("position", quad.attributes.position);
  geo.setAttribute("uv", quad.attributes.uv);
  const from = new Float32Array(n * 4), rnd = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const [x, y, nx, ny] = borderPoint((i + Math.random()) / n, aspect, 0.045), into = Math.random() * 0.035;
    from.set([x - nx * into, y - ny * into, nx, ny], i * 4);
    rnd.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  }
  geo.setAttribute("source", new THREE.InstancedBufferAttribute(from, 4));
  geo.setAttribute("rnd", new THREE.InstancedBufferAttribute(rnd, 4));
  geo.instanceCount = n;

  const u = {
    wear: uniform(0), opacity: uniform(0), active: uniform(1), bend: uniform(0), clip: uniform(0), blend: uniform(0), age: uniform(0),
    hand: uniform(new THREE.Vector2(9, 9)), rimColor: uniform(new THREE.Color()), fitA: uniform(new THREE.Vector2(1, 1)), fitB: uniform(new THREE.Vector2(1, 1)),
  };
  const blank = () => { const t = new THREE.DataTexture(new Uint8Array([10, 19, 32, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; }; // (linear: or the shader reads single pixels, and none from a video)
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const at = attribute("source", "vec4"), r = attribute("rnd", "vec4");
  const t = fract(clock.mul(r.y.mul(0.1).add(0.06)).add(r.x)); // its life, 0..1
  const c = varying(at.xy.div(vec2(aspect, 1))), life = varying(t), dice = varying(r);

  m.positionNode = Fn(() => {
    const k = t.toVar(), worn = wornAt(at.xy, u.hand).toVar();
    const e = k.mul(k.mul(0.6).add(0.4)).toVar(); // (it lingers on the edge)
    const reach = pow(r.z, 3).mul(0.6).add(r.z.mul(0.12)).add(0.04).mul(worn.mul(0.75).add(0.35)).mul(air.burst.mul(2.4).add(1)).toVar(); // few go far
    const p = vec3(at.xy.add(at.zw.mul(e.mul(reach))), e.mul(reach).mul(r.w)).toVar();
    // the air: slow rolls, and a finer shiver on top
    const q = vec3(at.xy.mul(1.9), r.w.mul(1.2)).add(vec3(0, clock.mul(-0.1), clock.mul(0.15))).toVar();
    p.addAssign(mx_noise_vec3(q).mul(e).mul(reach.mul(1.5).add(0.05)));
    p.addAssign(mx_noise_vec3(q.mul(3.7).add(9)).mul(e).mul(0.05));
    p.y.addAssign(e.mul(e).mul(0.05).add(air.wind.mul(e).mul(r.w.mul(0.8).add(0.5))));
    // it leaves the picture's grid little by little
    p.xy.assign(mix(floor(p.xy.div(CELL)).add(0.5).mul(CELL), p.xy, smoothstep(0.12, 0.42, k)));
    // the pointer blows it away
    const to = p.xy.sub(u.hand).toVar();
    p.xy.addAssign(to.div(length(to).add(0.01)).mul(exp(dot(to, to).mul(-11))).mul(air.stir.mul(0.16).add(0.1)).mul(smoothstep(0, 0.3, k)));
    const b = at.xy.div(vec2(aspect / 2, 0.5));
    p.z.subAssign(u.bend.mul(dot(b, b)));
    const lot = fract(r.x.mul(91.7)), big = step(0.82, lot).mul(0.6).add(step(0.955, lot).mul(1.1)).add(1); // some are chunks
    const grain = smoothstep(0.5, 0, u.age).mul(0.35).oneMinus(); // (film dust is finer)
    const size = big.mul(mix(float(0.65), float(1.1), r.w)).mul(grain).mul(air.burst.mul(0.8).add(1)).mul(CELL).mul(smoothstep(0, 0.05, k)).mul(pow(k.oneMinus(), 0.6)).mul(smoothstep(0.02, 0.45, worn));
    const g = r.w.sub(0.5).mul(7).mul(smoothstep(0.25, 1, k)).toVar(), cs = cos(g), sn = sin(g), l = positionGeometry.xy.mul(size).toVar();
    return p.add(vec3(l.x.mul(cs).sub(l.y.mul(sn)), l.x.mul(sn).add(l.y.mul(cs)), 0));
  })();

  // the picture it comes off: the screen's two slots (see Screen)
  const slots = [u.fitA, u.fitB].map((fit) => {
    const node = texture(blank());
    node.mergeable = false;
    const g = c.mul(fit).add(0.5);
    return { node, rgb: () => node.sample(vec2(g.x, g.y.oneMinus())).level(2).rgb };
  });
  const out = Fn(() => {
    const st = uv();
    const of = mix(slots[0].rgb(), slots[1].rgb(), u.blend).toVar();
    // its colour is the picture's where it came off; some glow in the light of their time
    const spark = smoothstep(0.6, 0.95, fract(dice.x.mul(57.3)));
    const rgb = of.mul(1.4).add(vec3(u.rimColor).mul(spark.mul(1.1).add(0.1))).toVar();
    // the shape of a pixel, through the ages
    const q = st.sub(0.5), d = length(q), edge = max(abs(q.x), abs(q.y));
    const soft = smoothstep(0.5, 0.12, d);
    const square = smoothstep(0.48, 0.42, edge);
    const third = floor(st.x.mul(3));
    const stripes = vec3(step(third, 0.5), step(0.5, third).mul(step(third, 1.5)), step(1.5, third)).mul(2.1);
    const led = smoothstep(0.48, 0.34, d);
    const tube = smoothstep(0.15, 0.5, u.age).mul(smoothstep(1.35, 0.95, u.age));
    const diode = smoothstep(1.3, 1.8, u.age);
    const shape = mix(mix(soft, square, smoothstep(0.1, 0.5, u.age)), led, diode);
    rgb.mulAssign(mix(vec3(1), stripes.mul(step(abs(fract(st.x.mul(3)).sub(0.5)), 0.4)), tube.mul(0.85)));
    rgb.mulAssign(u.active.mul(0.7).add(0.3));
    const a = shape.mul(smoothstep(0, 0.03, life)).mul(smoothstep(1, 0.6, life)).mul(u.opacity).mul(u.wear).mul(clipped(u.clip));
    return vec4(rgb, a);
  })();
  m.colorNode = out.rgb;
  m.opacityNode = out.a;

  const mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 3; // in front of the screens
  mesh.visible = false;
  let warm = 0;
  return {
    mesh,
    /** be the dust of this screen (null: none) */
    follow(s) {
      const on = s && s.mesh.visible && s.u.wear.value > 0.01 && s.u.opacity.value > 0.01;
      mesh.visible = !!on || (warm < 2 && ++warm > 0); // (drawn once, unseen, so that its shader is ready)
      u.opacity.value = on ? s.u.opacity.value : 0;
      if (!on) return;
      s.mesh.updateWorldMatrix(true, false);
      mesh.matrix.copy(s.mesh.matrixWorld);
      for (const k of ["wear", "active", "bend", "clip", "blend", "age"]) u[k].value = s.u[k].value;
      u.hand.value.copy(s.u.hand.value);
      u.rimColor.value.copy(s.u.rimColor.value);
      u.fitA.value.copy(s.A.fit.value); u.fitB.value.copy(s.B.fit.value);
      [s.A, s.B].forEach((sl, i) => { if (sl.tex && slots[i].node.value !== sl.tex) slots[i].node.value = sl.tex; });
    },
  };
}
