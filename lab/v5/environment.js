// FineTune V5 lab — the project room (phase 3). The case media sit on curved monitors in a ring around the
// camera (a carousel). Around them:
//  - a case with a baked room (ROOMS below) gets its own environment from Blender: one module of the
//    scene, lit in Cycles and baked to a texture, repeated down a corridor (source/room-*/notas.txt);
//  - any other case keeps the provisional studio built in code: a reflective floor with a faint grid and
//    the case's own colour (content.json `tint`) as a pool of light.
// The room is revealed through a frame that grows around the thumbnail (portal.js), while its lights come
// on module by module into the distance.
import * as THREE from "three/webgpu";
import { Fn, uniform, attribute, vec2, vec3, float, smoothstep, mix, select, length, normalize, max, abs, fract, exp, sin, cos, time, color, cameraPosition, positionLocal, positionWorld, texture, uv } from "three/tsl";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { ASPECT, PAL, SHAPE, Screen } from "./screen.js";
import { smooth } from "./timeline.js";
import { FLOOR_Y, insidePortal } from "./portal.js";
import { bytes, picture } from "./load.js";

export const RING_R = 3.4;     // monitors stand on a circle around the camera…
export const RING_STEP = 0.52; // …this many radians apart

// Baked rooms, by case id. glb: meshes "room" (baked), "floor" (baked, drawn a little see-through so the
// monitors' reflections show), plus flat-coloured light meshes listed in `lamps` (mesh name → colour).
// length: one module along −z. mirror: the lamps also reflect in the floor. hero: a baked mesh named "hero"
// shown once, in that module (fractions slide it along); side: where it hangs instead on landscape views,
// beside the picture (module, x, y, size). floor: how solid the floor is (lower = glossier: more of the reflections show).
// sky: no walls, a night sky with a sun in it; the corridor melts into that instead of into black, between `fog` distances,
// and the floor shows all of it upside down. A mesh named "fly" (and the lamps that have one) floats about its `_pivot`.
const ROOMS = {
  bravecto: {
    glb: new URL("./media/room-bravecto.glb", import.meta.url).href,
    tex: "room-bravecto.webp",
    length: 6.4309, z0: -1.2, from: -1, to: 8, lamps: { luz: "#eafbe8" },
  },
  // an original music studio at night (the show's own files only hold its logo): source/room-hbo/notas.txt
  "hbo-bff": {
    glb: new URL("./media/room-hbo.glb", import.meta.url).href,
    tex: "room-hbo.webp",
    length: 7, z0: -1.2, from: -1, to: 7, mirror: true, hero: 1, side: [0.457, -2.1, -0.9, 1], floor: 0.62,
    lamps: { cyan: "#35d3ff", pink: "#ff3fa4", violet: "#8f5bff", warm: "#ffc48a" },
  },
  // an original industrial hangar (there is no 3D scene from the game): source/room-crane/notas.txt
  craneleap: {
    glb: new URL("./media/room-crane.glb", import.meta.url).href,
    tex: "room-crane.webp",
    length: 7, z0: -1.2, from: -1, to: 7, lamps: { luz: "#fff0d2", glow: "#ffc93a" }, mirror: true, hero: 1,
  },
  // an original skate park in an abandoned metro station (no 3D source either): source/room-yes/notas.txt
  yes: {
    glb: new URL("./media/room-yes.glb", import.meta.url).href,
    tex: "room-yes.webp",
    length: 7, z0: -1.2, from: -1, to: 7, mirror: true, hero: 0.29, side: [0, -4.05, 0.28, 0.75], floor: 0.74,
    lamps: { tube: "#dff4ff", win: "#d99a4e", sig: "#ff3326", work: "#ffd9a0" },
  },
  // the GGBOX deck boxes as buildings, from the store's own 3D scenes: source/room-ggcrafts/notas.txt
  "ggcrafts-ecomerce": {
    glb: new URL("./media/room-ggcrafts.glb", import.meta.url).href,
    tex: "room-ggcrafts.webp",
    length: 7, z0: -1.2, from: -1, to: 6, mirror: true, floor: 0.58, sky: true, fog: [9, 46],
    lamps: { pink: "#ff3d9e", coral: "#ff8548", violet: "#8f5bff", cyan: "#3fe0ff" },
  },
};
const CAM_Z = 3.4;     // about where the room camera stands: distances into the corridor count from here
const LIT0 = 0.4;      // how far the lights are when a room starts to show (0..1)
const SWEEP = 64;      // how deep the lights have reached when the reveal is complete
const FOG = [18, 50];  // the corridor melts into black between these distances

// the sky of the GGCRAFTS reels, and a sun as wide as the picture in front of it. In linear colour, by direction.
const night = Fn(([dir, sun]) => {
  const up = abs(dir.y);
  const at = (a, b) => smoothstep(a, b, up);
  const air = mix(mix(mix(vec3(0.36, 0.02, 0.42), vec3(0.4, 0.025, 0.44), at(0, 0.04)), vec3(0.06, 0.012, 0.19), at(0.04, 0.24)), vec3(0.012, 0.005, 0.045), at(0.2, 0.62));
  const p = vec2(dir.x, up).div(max(dir.z.negate(), 0.05)); // (as seen from straight ahead)
  const d = length(p.sub(vec2(0, 0.12)));
  const disc = smoothstep(0.604, 0.6, d).mul(dir.z.lessThan(-0.05)).mul(sun);
  const face = mix(vec3(0.13, 0.006, 0.52), vec3(0.82, 0.022, 0.24), smoothstep(-0.02, 0.5, p.y));
  const halo = exp(max(d.sub(0.6), 0).mul(-7)).mul(0.22).mul(sun);
  return mix(air.add(vec3(0.75, 0.03, 0.5).mul(halo)), face, disc).mul(select(dir.y.lessThan(0), 0.62, 1));
});

/** a baked room: modules repeated down the corridor, lights sweeping on with `lit` (0..1) */
function bakedRoom(def, widest, lean) {
  const group = new THREE.Group();
  const lit = uniform(0);
  const eye = uniform(CAM_Z);
  const room = { group, lit, ready: false };
  /** the camera has gone this far down it: there is no end to it */
  room.travel = (d) => { eye.value = CAM_Z - d; group.position.z = -Math.floor(d / def.length) * def.length; };
  const dist = eye.sub(positionWorld.z);                               // how far into the corridor
  const reach = lit.pow(1.6).mul(SWEEP);                               // slow near the camera, faster far
  const on = (lag) => smoothstep(dist.sub(lag), dist, reach);          // 0 until the sweep passes, then 1
  const [near, far] = def.fog || FOG;
  const fog = smoothstep(far, near, dist);
  const still = (room.still = uniform(0));                             // 1: nothing floats
  const sky = def.sky ? night(normalize(positionWorld.sub(cameraPosition)), smoothstep(LIT0, 1, lit)).mul(smoothstep(0, 0.75, lit)) : null;
  const melt = (c, some = 1) => (sky ? mix(sky, c, fog.mul(some)) : c.mul(fog).mul(some)); // what is far off
  room.loaded = (async () => {
    const [gltf, map] = await Promise.all([bytes(def.glb).then((b) => new GLTFLoader().parseAsync(b, def.glb.replace(/[^/]*$/, ""))), picture(def.tex, { widest, anisotropy: 8 })]);
    const baked = texture(map, uv()).rgb;
    const mRoom = new THREE.MeshBasicNodeMaterial();
    mRoom.colorNode = melt(baked.mul(on(10)));          // surfaces brighten a little behind the panels
    const mFloor = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    mFloor.colorNode = baked.mul(on(10)).mul(fog);
    mFloor.opacityNode = float(def.floor ?? 0.86).mul(smoothstep(0, 0.15, lit)).mul(sky ? fog : 1);
    // what hangs in the air: it sways about its own middle
    const mFly = new THREE.MeshBasicNodeMaterial();
    mFly.colorNode = mRoom.colorNode;
    const sway = Fn(() => {
      const c = attribute("_pivot", "vec3"), ph = c.x.mul(2.3).add(c.y.mul(1.7)).add(c.z.mul(3.1)), k = still.oneMinus();
      const t = time.mul(0.55).add(ph), a = sin(t).mul(0.13).mul(k), b = sin(t.mul(0.73).add(1.3)).mul(0.09).mul(k);
      const p = positionLocal.sub(c).toVar();
      p.assign(vec3(p.x.mul(cos(a)).add(p.z.mul(sin(a))), p.y, p.z.mul(cos(a)).sub(p.x.mul(sin(a)))));
      p.assign(vec3(p.x, p.y.mul(cos(b)).sub(p.z.mul(sin(b))), p.y.mul(sin(b)).add(p.z.mul(cos(b)))));
      return p.add(c).add(vec3(0, sin(t.mul(1.31)).mul(0.09).mul(k), 0));
    })();
    mFly.positionNode = sway;
    // all of it again, in the floor
    const deep = exp(positionWorld.y.sub(FLOOR_Y).mul(0.55)).mul(0.85);
    const below = (m) => Object.assign(new THREE.MeshBasicNodeMaterial(), { colorNode: melt(baked.mul(on(10)), deep), positionNode: m.positionNode });
    const mRoom2 = def.sky && !lean ? below(mRoom) : null, mFly2 = mRoom2 && below(mFly);
    const lamps = Object.entries(def.lamps).map(([name, c]) => {
      const mat = new THREE.MeshBasicNodeMaterial();
      const light = color(c).mul(on(1.5));
      mat.colorNode = melt(light);
      if (def.sky) mat.positionNode = sway;
      // the reflection fades with how deep it sits under the floor, as in a dull sheen
      const refl = new THREE.MeshBasicNodeMaterial();
      refl.colorNode = melt(light, exp(positionWorld.y.sub(FLOOR_Y).mul(0.75)));
      refl.positionNode = mat.positionNode;
      return { name, mat, refl };
    });
    const inside = insidePortal();
    for (const m of [mRoom, mFloor, mFly, mRoom2, mFly2, ...lamps.flatMap((l) => [l.mat, l.refl])]) if (m) m.maskNode = inside;
    if (sky) {
      const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false });
      mat.colorNode = sky; mat.maskNode = inside;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), mat);
      dome.renderOrder = -1; dome.frustumCulled = false;
      group.add(dome);
    }
    const parts = {};
    gltf.scene.traverse((o) => { if (o.isMesh) parts[o.name] = o.geometry; });
    const place = (k) => {
      const z = def.z0 - k * def.length;
      return (name, mat, order, mirrored) => {
        if (!parts[name]) return;
        const m = new THREE.Mesh(parts[name], mat);
        m.position.z = z;
        if (mirrored) { m.scale.y = -1; m.position.y = 2 * FLOOR_Y; } // seen through the floor
        m.renderOrder = order; // the floor goes over the reflections, under the monitors
        m.matrixAutoUpdate = false; m.updateMatrix();
        group.add(m);
        return m;
      };
    };
    for (let k = def.from; k <= def.to; k++) {
      const add = place(k);
      add("room", mRoom, 0);
      add("fly", mFly, 0);
      if (mRoom2) { add("room", mRoom2, 0, true); add("fly", mFly2, 0, true); }
      add("floor", mFloor, 1);
      for (const l of lamps) { add(l.name, l.mat, 0); if (def.mirror) add(l.name, l.refl, 0, true); }
    }
    if (def.hero !== undefined) {
      const m = place(def.hero)("hero", mRoom, 0);
      room.fit = (portrait) => {
        const [k, x, y, s] = portrait || !def.side ? [def.hero, 0, 0, 1] : def.side;
        m.position.set(x, y, def.z0 - k * def.length);
        m.scale.setScalar(s);
        m.updateMatrix();
      };
    }
    room.ready = true;
  })().catch((e) => console.warn("room unavailable", def.glb, e));
  return room;
}

export function createEnvironment(quality) {
  const group = new THREE.Group();
  group.visible = false;

  // ---- floor: the reflections below show through it (alpha < 1) ----
  const uFloor = uniform(0);
  const uTint = uniform(new THREE.Color(PAL.green));
  const floorMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const p = positionWorld.xz;
  const r = length(p.sub(vec2(0, 0.4)));
  // fine grid in the v4 line colour, fading out with distance
  const g = abs(fract(p.mul(1.25)).sub(0.5));
  const line = smoothstep(0.49, 0.5, max(g.x, g.y)).mul(smoothstep(6.0, 1.0, r)).mul(0.028);
  const pool = exp(r.mul(r).mul(-0.55)).mul(0.07); // a hint of the case colour under the monitors
  floorMat.colorNode = color(PAL.midnight).mul(0.55).add(color(PAL.pearl).mul(line)).add(vec3(uTint).mul(pool));
  // a little transparent near the monitors (so their reflections show), melting into the background far away
  floorMat.opacityNode = mix(float(0.8), float(0.0), smoothstep(5.5, 10.0, r)).mul(uFloor);
  floorMat.maskNode = insidePortal();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.renderOrder = 1; // after the reflections, before the monitors
  group.add(floor);

  // ---- monitors (+ their reflections) ----
  const mons = [];
  function monitor(k) {
    while (mons.length <= k) {
      const s = new Screen(quality);
      const mirror = new THREE.Mesh(s.mesh.geometry, s.mesh.material);
      mirror.scale.y = -1;
      mirror.frustumCulled = false;
      mirror.renderOrder = 0;
      s.mesh.renderOrder = 2;
      group.add(mirror, s.mesh);
      mons.push({ s, mirror, on: false });
    }
    return mons[k];
  }

  let count = 0;
  const rooms = {};
  const room = (id) => (rooms[id] ||= bakedRoom(ROOMS[id], quality.tier === "high" ? Infinity : quality.map || 2048, quality.tier === "phone"));
  let current = null;

  return {
    group,
    /** fetches a case's room (a few hundred KB) ahead of the first visit, if it has one */
    load: (id) => (ROOMS[id] ? room(id).loaded : null),
    get count() { return count; },
    monitor: (k) => monitor(k).s,

    /** set up for a case: n monitors, in the case's colour, in its baked room if it has one */
    open(n, tint, id) {
      count = n;
      if (current) current.group.visible = false;
      current = null;
      for (const id in rooms) rooms[id].lit.value = LIT0;
      if (ROOMS[id]) {
        current = room(id);
        if (!current.group.parent) group.add(current.group);
        current.group.visible = true;
      }
      for (let k = 0; k < mons.length; k++) mons[k].on = k < n;
      for (let k = 0; k < n; k++) { monitor(k).on = true; mons[k].s.film = false; }
      uTint.value.set(tint || PAL.green);
    },

    /**
     * cx: carousel position (fractional monitor index).
     * opening: while the frame is growing or closing, { k, pos, rx, ry }: monitor k is the list's thumbnail,
     * displaced by what is left of its place in the list. null once the room fills the view.
     * lead: how far the first picture has got out of the way, travel: how far down the room the camera is (stage.js)
     */
    layout(dt, cx, opening, portrait, calm, lead = null, travel = 0) {
      current?.travel(travel);
      if (current) current.still.value = calm ? 1 : 0;
      current?.fit?.(portrait);
      // a baked room replaces the provisional floor (until it has loaded, the floor stands in)
      const baked = current?.ready;
      uFloor.value = baked ? 0 : 1;
      floor.visible = !baked;
      // the near part of the room is lit from the start; the rest lights up on its own clock
      if (current) current.lit.value = Math.min(1, current.lit.value + dt / 3);
      for (let k = 0; k < mons.length; k++) {
        const { s, mirror, on } = mons[k];
        s.update(dt);
        const rel = k - cx;
        const near = Math.abs(rel);
        const vis = on ? 1 - smooth(2.6, 3.6, near) : 0;
        s.mesh.visible = mirror.visible = vis > 0.002;
        if (!s.mesh.visible) continue;
        const phi = rel * RING_STEP;
        s.mesh.position.set(RING_R * Math.sin(phi), 0, RING_R * (1 - Math.cos(phi)));
        s.mesh.rotation.set(0, -phi, 0);
        if (opening?.k === k) {
          s.mesh.position.add(opening.pos);
          s.mesh.rotation.set(opening.rx, opening.ry - phi, 0);
        }
        if (lead && k === 0) { s.mesh.position.x += lead.x; s.mesh.position.y += lead.y; s.mesh.position.z += lead.z; s.mesh.rotation.y += lead.ry; }
        s.u.pure.value = opening ? opening.t : 1;
        s.u.clip.value = !opening ? 0 : opening.k === k ? 2 : 1;
        mirror.position.set(s.mesh.position.x, 2 * FLOOR_Y - s.mesh.position.y, s.mesh.position.z);
        mirror.rotation.set(-s.mesh.rotation.x, s.mesh.rotation.y, 0);
        s.u.opacity.value = vis;
        s.u.active.value = 1 - smooth(0.25, 0.9, near);
        s.u.bend.value = SHAPE.bend;
        s.u.bulge.value = SHAPE.bulge;
        s.u.radius.value = SHAPE.radius;
        s.focus(1 - smooth(0.0, 0.6, near));
        if (lead && k === 0) { s.u.opacity.value *= lead.op; s.focus(Math.max(0, 1 - 3 * lead.ry)); s.mesh.visible = mirror.visible = lead.op > 0.004; }
      }
    },

    /** the monitor a ray points at, or -1 */
    pick(ray) {
      let best = -1, near = Infinity;
      for (let k = 0; k < mons.length; k++) {
        const m = mons[k].s.mesh;
        if (!mons[k].on || !m.visible) continue;
        const hit = ray.intersectObject(m, false)[0];
        if (hit && hit.distance < near) { near = hit.distance; best = k; }
      }
      return best;
    },
  };
}
