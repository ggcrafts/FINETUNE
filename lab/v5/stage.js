// FineTune V5 lab — the renderer's side of the rooms that have a layout of their own (stages.js): the pieces hung in
// them, the camera's way from one place to the next, and what the pointer does to a piece: it comes forward, and a
// click brings it up close.
import * as THREE from "three/webgpu";
import { Fn, If, uniform, texture, uv, vec2, vec3, vec4, float, positionLocal, frontFacing, smoothstep, mix, select, length, max, min, abs, color } from "three/tsl";
import { PAL, frameTexture, frames, keepTrue, ofFilm } from "./screen.js";
import { PlayButton } from "./play-button.js";
import { FLOOR_Y, insidePortal } from "./portal.js";
import { smooth } from "./timeline.js";
import { picture } from "./load.js";

const EDGE = 0.09;      // round each piece, room for its shadow
const REST = 0.5;       // seconds a hovered piece takes, about, to come forward
const UP = new THREE.Vector3(0, 1, 0);
const out3 = (t) => 1 - Math.pow(1 - t, 3);
// a screen held upright (narrower than TALL): each stop lays its pieces out again, in rows down the view, as large as
// the part of it between the buttons and the words allows (BAND: its share of the width and height, and where its middle is)
const TALL = 0.8, BAND = { w: 0.92, h: 0.64, y: 0 }, GAP = 0.045, WIDE = 2.4;

/** rows of `cols`, in order, each as wide as the set; the last no larger than the others. In units of that width */
function rows(set, cols) {
  const out = [];
  let top = 0, full = Infinity;
  for (let r = 0; r * cols < set.length; r++) {
    const row = set.slice(r * cols, r * cols + cols), sum = row.reduce((a, p) => a + p.def.ar, 0);
    const hr = Math.min(full, (1 - GAP * (row.length - 1)) / sum);
    if (row.length === cols) full = Math.min(full, hr);
    let x = -(hr * sum + GAP * (row.length - 1)) / 2;
    for (const p of row) { const w = hr * p.def.ar; out.push({ p, x: x + w / 2, y: top + hr / 2, hr }); x += w + GAP; }
    top += hr + GAP;
  }
  return { out, H: top - GAP };
}
/** the upright layout of a stop: how many to a row makes the pieces about largest, in the band of a view of `aspect` */
function tallPlan(set, aspect) {
  const band = (BAND.w * aspect) / BAND.h; // width / height of the band
  const all = set.map((_, i) => {
    const r = rows(set, i + 1), f = Math.min(1, 1 / (band * r.H)); // (its width, in widths of the band)
    return { ...r, area: f * f * r.out.reduce((a, o) => a + o.hr * o.hr * o.p.def.ar, 0) };
  });
  // the fewest to a row that is nearly as large as the largest: down the screen, more than across
  const most = Math.max(...all.map((r) => r.area)), best = all.find((r) => r.area >= 0.8 * most);
  const at = new Map();
  for (const o of best.out) at.set(o.p, { x: o.x * WIDE, y: (best.H / 2 - o.y) * WIDE, s: (o.hr * WIDE) / o.p.h });
  return { at, w: WIDE / BAND.w, h: (best.H * WIDE) / BAND.h };
}

function makePiece(p, back, i) {
  const h = p.h, w = h * p.ar, W = w + 2 * EDGE, H = h + 2 * EDGE, half = vec2(w / 2, h / 2), rad = (p.round ?? 0.03) * h;
  const u = { op: uniform(0), lit: uniform(1), hot: uniform(0), film: uniform(0) };
  const blank = new THREE.DataTexture(new Uint8Array([10, 7, 18, 255]), 1, 1);
  blank.colorSpace = THREE.SRGBColorSpace; blank.magFilter = THREE.LinearFilter; blank.minFilter = THREE.LinearMipmapLinearFilter; blank.needsUpdate = true;
  const play = new PlayButton();
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  keepTrue(mat);
  if (p.bend) mat.positionNode = Fn(() => { const q = positionLocal.toVar(); q.z.subAssign(q.x.div(w / 2).pow(2).mul(p.bend)); return q; })();
  const pic = texture(blank, uv()), rear = p.card ? texture(back, uv()) : null;
  const out = Fn(() => {
    const at = uv().sub(0.5).mul(vec2(W, H)).toVar(), q = abs(at).sub(half).add(rad);
    const d = length(max(q, 0.0)).add(min(max(q.x, q.y), 0.0)).sub(rad).toVar();
    const mask = smoothstep(0.0022, -0.0022, d).toVar();
    const st = vec2(at.x.div(w).add(0.5), float(0.5).sub(at.y.div(h)));
    const own = pic.sample(st).rgb, front = frames.raw ? mix(own, ofFilm(own), u.film) : own;
    const face = (rear ? select(frontFacing, front, rear.sample(vec2(st.x.oneMinus(), st.y)).rgb) : front).toVar();
    const rgb = face.mul(u.lit).toVar();
    if (p.film) If(play.u.on.greaterThan(0.001), () => { const b = play.draw(at); rgb.assign(mix(rgb, b.rgb, b.a)); });
    // a line round it while it is pointed at, and its shadow on what is behind
    rgb.assign(mix(rgb, color(PAL.pearl), smoothstep(-0.008, -0.005, d).mul(u.hot)));
    const shade = smoothstep(EDGE, 0, d).pow(2).mul(0.5);
    return vec4(rgb.mul(mask), max(mask, shade).mul(u.op));
  })();
  mat.colorNode = out.rgb; mat.opacityNode = out.a;
  mat.maskNode = insidePortal();
  const geo = new THREE.PlaneGeometry(W, H, p.bend ? 24 : 1, 1), mesh = new THREE.Mesh(geo, mat), mirror = new THREE.Mesh(geo, mat);
  for (const m of [mesh, mirror]) { m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false; }
  mirror.renderOrder = 0; // (under the floor, which goes over it)
  return { def: p, i, w, h, u, pic, play, mesh, mirror, hot: 0, up: 0, seen: 0, setBack: (t) => { if (rear) rear.value = t; }, x: null, y: null, prog: -1, frames: null,
    pos: new THREE.Vector3(), quat: new THREE.Quaternion(), size: 1 };
}

/** what is far behind a room (stages.js: scenery): one picture that keeps its distance from the camera, so it does not move */
function makeScenery(s) {
  const h = s.h, w = h * s.ar, u = { op: uniform(0), lit: uniform(1) };
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  blank.needsUpdate = true;
  const pic = texture(blank, uv());
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false });
  keepTrue(mat);
  const c = pic.sample(vec2(uv().x, uv().y.oneMinus())); // (pictures come in top first)
  mat.colorNode = c.rgb.mul(u.lit); mat.opacityNode = c.a.mul(u.op);
  mat.maskNode = insidePortal();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = -0.5;
  return { def: s, u, pic, mesh };
}

export function createStage(def, quality) {
  const group = new THREE.Group();
  group.visible = false;
  const back = new THREE.DataTexture(new Uint8Array([60, 24, 120, 255]), 1, 1);
  back.colorSpace = THREE.SRGBColorSpace; back.needsUpdate = true;
  const pieces = def.pieces.map((p, i) => makePiece(p, back, i));
  for (const p of pieces) group.add(p.mirror, p.mesh);
  const sky = def.scenery ? makeScenery(def.scenery) : null;
  if (sky) group.add(sky.mesh);
  const groups = def.stops.map((_, k) => pieces.filter((p) => p.def.stop === k));
  groups.forEach((set, k) => set.forEach((p, j) => { p.j = j; p.n = set.length; p.order = 1.9 - k * 0.1 + j * 0.005; }));

  let loading = null;
  const V = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, "YXZ"), E2 = new THREE.Euler(), one = new THREE.Vector3(), inv = new THREE.Matrix4(), O = new THREE.Vector3(), D = new THREE.Vector3();
  const A = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), hub: new THREE.Vector3() }, B = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), hub: new THREE.Vector3() };
  const ease = (f) => f * f * (3 - 2 * f);
  let plans = null, planned = 0;
  /** stop `k` held upright, or null */
  const tall = (k, aspect) => {
    if (aspect >= TALL || !groups[k]?.length) return null;
    if (planned !== aspect) { plans = []; planned = aspect; }
    return (plans[k] ||= tallPlan(groups[k], aspect));
  };

  /** the camera at stop `k` (1…), at rest: where it is, how it is turned, and what it turns around with the mouse */
  function restAt(k, aspect, tan, o) {
    const s = def.stops[k], t = tall(k, aspect), d = (t ? Math.max(t.h, t.w / aspect) : Math.max(s.h, s.w / aspect)) / (2 * tan), [y, look] = s.eye;
    E.set(Math.atan2(look - y, d), s.yaw, 0);
    o.quat.setFromEuler(E);
    o.hub.fromArray(s.at);
    o.pos.set(0, y, d).applyAxisAngle(UP, s.yaw).add(o.hub);
    return o;
  }
  /** where a ray meets a piece: its own units, or null */
  function meet(p, ray) {
    inv.copy(p.mesh.matrixWorld).invert();
    O.copy(ray.origin).applyMatrix4(inv); D.copy(ray.direction).transformDirection(inv);
    const t = -O.z / D.z;
    return t > 0 ? { x: O.x + D.x * t, y: O.y + D.y * t } : null;
  }
  const top = (a, b) => b.mesh.renderOrder - a.mesh.renderOrder;

  return {
    group,
    near: 0, // 0..1: a piece is up close
    pieces,
    load() {
      return (loading ||= (async () => {
        const get = (src) => picture(src, { widest: quality.widest, anisotropy: 8 });
        if (sky) get(sky.def.src).then((t) => { sky.pic.value = t; }).catch(() => {});
        get(def.back).then((t) => { for (const p of pieces) if (p.def.card) p.setBack?.(t); }).catch(() => {});
        for (const p of pieces) await get(p.def.src).then((t) => { p.cover = t; if (!p.frames) p.pic.value = t; }).catch((e) => console.warn("piece", p.def.src, e.message));
      })());
    },

    /** the camera at `cx` (0 = where a room opens: base, { pos, quat, hub }), into `o` */
    pose(cx, base, aspect, tan, o) {
      const i = Math.min(def.stops.length - 2, Math.floor(cx)), f = ease(Math.min(1, Math.max(0, cx - i)));
      const a = i === 0 ? base : restAt(i, aspect, tan, A), b = restAt(i + 1, aspect, tan, B);
      o.pos.lerpVectors(a.pos, b.pos, f);
      o.quat.slerpQuaternions(a.quat, b.quat, f);
      o.hub.lerpVectors(a.hub, b.hub, f);
      return o;
    },

    /** how the picture that opened the room gets out of the way: { x, y, z, ry, op } */
    lead(cx) {
      const e = ease(Math.min(1, Math.max(0, cx / 0.6)));
      return { x: -2.5 * e, y: 0.12 * e, z: 0.5 * e, ry: 1.15 * e, op: 1 - smooth(0.4, 0.62, cx) };
    },

    /** cx: how far along. rest: the camera without the mouse. ray: the pointer's, or null. zoom: the piece brought up close, or −1 */
    layout(dt, { cx, rest, aspect, tan, height, ray, zoom, calm, on }) {
      const now = performance.now() / 1000, here = Math.round(cx);
      let hit = null;
      if (ray && on) {
        const near = zoom >= 0 ? [pieces[zoom]] : groups[here].filter((p) => p.seen > 0.6).sort(top);
        for (const p of near) {
          const m = meet(p, ray);
          if (m && Math.abs(m.x) < p.w / 2 && Math.abs(m.y) < p.h / 2) { hit = p; p.x = m.x; p.y = m.y; break; }
        }
      }
      let closest = 0;
      for (const p of pieces) closest = Math.max(closest, p.up);
      this.near = closest;
      if (sky) { // behind the room, where the camera looks; it comes in as the room opens
        const op = (sky.def.op ?? 0.5) * (calm ? +(cx > 0.5) : smooth(0.25, 0.9, cx));
        sky.mesh.visible = op > 0.004;
        sky.u.op.value = op; sky.u.lit.value = 1 - 0.7 * closest;
        E2.setFromQuaternion(rest.quat, "YXZ");
        Q2.setFromAxisAngle(UP, E2.y);
        V.set(0, sky.def.y ?? 0, -(sky.def.back ?? 6)).applyQuaternion(Q2).add(rest.hub);
        sky.mesh.matrix.compose(V, Q2, one.setScalar(1));
        sky.mesh.matrixWorldNeedsUpdate = true;
      }
      for (const p of pieces) {
        const { def: g } = p, s = def.stops[g.stop], t = cx - g.stop;
        const isUp = zoom === p.i;
        p.up = calm ? +isUp : THREE.MathUtils.clamp(p.up + (isUp ? dt : -dt) / 0.42, 0, 1);
        // it comes in on the way there, one after another, and goes as the visitor moves on
        const lag = p.n > 1 ? p.j / (p.n - 1) : 0, start = -0.78 + 0.28 * lag;
        const a = calm ? +(t > -0.5) : out3(THREE.MathUtils.clamp((t - start) / 0.5, 0, 1)), b = calm ? +(t > 0.5) : ease(THREE.MathUtils.clamp((t - 0.06 - 0.1 * lag) / 0.6, 0, 1));
        const op = Math.min(smooth(0.02, 0.3, a), 1 - smooth(0.45, 0.95, b));
        p.seen = op;
        p.mesh.visible = op > 0.004;
        p.mirror.visible = p.mesh.visible && p.up < 0.5 && !quality.lean;
        const over = hit === p;
        p.hot += ((over ? 1 : 0) - p.hot) * (1 - Math.exp(-dt * (4 / REST)));
        if (!p.mesh.visible) { p.play.want = false; p.play.k = 0; continue; }
        // in the stop's own space
        const from = g.from, float_ = calm ? 0 : 1, ph = p.i * 1.7;
        // upright: its place in the rows, facing the view, at the band's middle
        const plan = tall(g.stop, aspect), T = plan?.at.get(p);
        const span = plan ? Math.max(plan.h, plan.w / aspect) : 0, mid = plan ? s.eye[1] + BAND.y * span : 0;
        const gpos = T ? [T.x, T.y + mid, 0.02 * p.j] : g.pos, grot = T ? [0, g.rot[1] * 0.15, 0] : g.rot, gs = T ? T.s : 1;
        const mix3 = (k, f0) => THREE.MathUtils.lerp(f0[k], gpos[k], a);
        p.pos.set(mix3(0, from.pos) + g.out.pos[0] * b, mix3(1, from.pos) + g.out.pos[1] * b, mix3(2, from.pos) + g.out.pos[2] * b);
        p.pos.y += Math.sin(now * 0.8 + ph) * 0.008 * float_;
        const r = (k) => THREE.MathUtils.lerp(from.rot[k], grot[k], a) + g.out.rot[k] * b;
        E2.set(r(0) + Math.sin(now * 0.6 + ph) * 0.008 * float_, r(1) + Math.sin(now * 0.5 + ph * 2) * 0.014 * float_, r(2), "YXZ");
        p.quat.setFromEuler(E2);
        // pointed at, it comes forward, and out of the hand
        const hot = p.hot * (1 - p.up);
        V.set(0, g.card ? 0.13 * hot : 0, 0).applyQuaternion(p.quat);
        p.pos.add(V); p.pos.z += 0.1 * hot;
        let size = THREE.MathUtils.lerp((from.size ?? 1) * gs, gs, a) * (1 + 0.03 * hot);
        // into the world
        Q2.setFromAxisAngle(UP, s.yaw);
        p.pos.applyQuaternion(Q2); p.pos.x += s.at[0]; p.pos.y += s.at[1]; p.pos.z += s.at[2];
        p.quat.premultiply(Q2);
        if (p.up > 0) { // up close: in front of the camera
          const k = p.up < 0.5 ? 4 * p.up ** 3 : 1 - (-2 * p.up + 2) ** 3 / 2;
          const dist = Math.max(p.h / 0.8, p.w / (0.84 * aspect)) / (2 * tan);
          V.set(0, 0, -dist).applyQuaternion(rest.quat).add(rest.pos);
          p.pos.lerp(V, k);
          p.quat.slerp(Q.copy(rest.quat), k);
          size = THREE.MathUtils.lerp(size, 1, k);
        }
        p.mesh.renderOrder = p.up > 0 ? 3 : p.order + (g.card && p.hot > 0.5 ? 0.05 : 0);
        p.mesh.matrix.compose(p.pos, p.quat, one.setScalar(size));
        p.mesh.matrixWorldNeedsUpdate = true;
        if (p.mirror.visible) {
          V.copy(p.pos); V.y = 2 * FLOOR_Y - V.y;
          Q.set(-p.quat.x, p.quat.y, -p.quat.z, p.quat.w);
          p.mirror.matrix.compose(V, Q, one.set(size, -size, size));
          p.mirror.matrixWorldNeedsUpdate = true;
        }
        p.u.op.value = op;
        p.u.hot.value = p.hot * (1 - p.up);
        p.u.lit.value = 1 - 0.78 * closest * (1 - p.up);
        if (g.film) { // (the button, on what has a film to open)
          const d = p.pos.distanceTo(rest.pos);
          p.play.want = on && Math.abs(t) < 0.3 && zoom < 0;
          p.play.place(p.w, p.h, (size * height) / (2 * tan * d), g.play === "mid");
          p.play.step(dt, over ? p.x : null, p.y, { calm, prog: p.prog });
        }
      }
      return hit;
    },

    /** what a ray is on, at stop `here`: { piece, play, box } or null */
    pick(ray, here, zoom, camera, width, height) {
      const near = zoom >= 0 ? [pieces[zoom]] : groups[here].filter((p) => p.seen > 0.6).sort(top);
      for (const p of near) {
        const m = meet(p, ray);
        if (!m || Math.abs(m.x) > p.w / 2 || Math.abs(m.y) > p.h / 2) continue;
        let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
        for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          V.set((x * p.w) / 2, (y * p.h) / 2, 0).applyMatrix4(p.mesh.matrixWorld).project(camera);
          const X = (V.x + 1) * 0.5 * width, Y = (1 - V.y) * 0.5 * height;
          l = Math.min(l, X); r = Math.max(r, X); t = Math.min(t, Y); b = Math.max(b, Y);
        }
        return { piece: p.i, play: !!p.def.film, box: { x: l, y: t, w: r - l, h: b - t } };
      }
      return null;
    },

    /** where the piece that opens live is in the window, while it is at rest and showing its button: "x,y,w,h" in px and its
     *  height in units, or "" */
    liveBox(camera, width, height) {
      const p = pieces.find((q) => q.def.live);
      if (!p || !p.mesh.visible || p.up > 0 || p.play.k < 0.9) return "";
      p.mesh.updateMatrixWorld();
      let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        V.set((x * p.w) / 2, (y * p.h) / 2, 0).applyMatrix4(p.mesh.matrixWorld).project(camera);
        const X = (V.x + 1) * 0.5 * width, Y = (1 - V.y) * 0.5 * height;
        l = Math.min(l, X); r = Math.max(r, X); t = Math.min(t, Y); b = Math.max(b, Y);
      }
      return [...[l, t, r - l, b - t].map(Math.round), p.h].join(","); // (and how tall it is, in units)
    },

    /** a frame of the film of piece `k` */
    frame(k, image, prog) {
      const p = pieces[k];
      if (!p) return image.close?.();
      p.frames ??= frameTexture();
      p.frames.push(image);
      p.pic.value = p.frames.tex; p.u.film.value = 1;
      p.prog = prog ?? -1;
    },
  };
}
