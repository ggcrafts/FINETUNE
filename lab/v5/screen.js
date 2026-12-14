// FineTune V5 lab — the curved monitor used everywhere (the reel, the list, the project rooms),
// plus the texture helpers that feed it (still images, and video frames sent from the page).
import * as THREE from "three/webgpu";
import {
  Fn, uniform, texture, uv, vec2, vec3, vec4, float, positionLocal, smoothstep, mix, length, max, min,
  abs, dot, exp, If, floor, step, hash,
} from "three/tsl";
import { air, clipped, wornEdge } from "./pixels.js";
import { PlayButton } from "./play-button.js";

export const ASPECT = 16 / 9;   // every screen is 16:9, height = 1 world unit
const GLOW = 0.07;       // margin around a screen for the LED rim light
// the shape of a screen at rest (the list, the rooms): a little curved, its corners a little round, the picture flat
export const SHAPE = { bend: 0.07, bulge: 0, radius: 0.026 };

// v4 palette — the only colours this scene uses
export const PAL = { black: "#05090E", midnight: "#0A1320", deep: "#0f1d33", pearl: "#E9F0F4", green: "#78D98A" };

function placeholder() {
  const t = new THREE.DataTexture(new Uint8Array([10, 19, 32, 255]), 1, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** In WebGL 2 the frames of a film reach the shaders as they are encoded, brighter than they are (a picture's are decoded on the way, as everything is in
 *  WebGPU), and three only sees to it for what is in a texture when the shader is built. So here it is always seen to. raw: it is WebGL 2 (scene.js) */
export const frames = { raw: false };
/** the colour of a film, in linear light (much nearer sRGB's curve than a power of 2.2) */
export const ofFilm = (c) => (frames.raw ? c.mul(c.mul(c.mul(0.305306011).add(0.682171111)).add(0.012522878)) : c);

/** a picture says, in the alpha of what is drawn, how much of the view it takes there: the lens leaves that as it is (scene.js) */
export function keepTrue(mat) {
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.SrcAlphaFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
}

const M = new THREE.Matrix4(), O = new THREE.Vector3(), D = new THREE.Vector3(), V = new THREE.Vector2();

const fitFor = (aspect, v) => (aspect > ASPECT ? v.set(ASPECT / aspect, 1) : v.set(1, aspect / ASPECT)); // "cover" in 16:9

/**
 * One curved monitor. It holds two pictures, A and B, and cross-fades from A to B (cover → video,
 * still → next still). A picture is any texture: an image, or a VideoFrameTexture fed from the page.
 */
export class Screen {
  constructor(quality) {
    const W = ASPECT + 2 * GLOW, H = 1 + 2 * GLOW;
    const blank = placeholder();
    // the shader is built lazily (the first time the screen is drawn), so the texture a slot holds at
    // that moment is used, and later swaps go to every node created for that slot
    const slot = () => ({ tex: null, aspect: ASPECT, nodes: [], fit: uniform(new THREE.Vector2(1, 1)), film: uniform(0) }); // (film: 1 = it is a film's frames)
    this.A = slot();
    this.B = slot();
    const sample = (sl, uvNode) => { const n = texture(sl.tex || blank, uvNode); sl.nodes.push(n); return n; };
    const right = (sl, rgb) => (frames.raw ? mix(rgb, ofFilm(rgb), sl.film) : rgb);

    const u = (this.u = {
      bend: uniform(0),        // how far the edges curve back (convex glass)
      bulge: uniform(0),       // barrel distortion of the picture
      radius: uniform(0.01),   // corner radius
      active: uniform(1),      // 1 = in focus, 0 = dimmed
      rim: uniform(0),         // LED rim light
      wear: uniform(0),        // how much its edge comes apart in pixels (pixels.js)
      age: uniform(2),         // what kind of pixel: 0 film, 1 a tube's, 2 LEDs
      hand: uniform(new THREE.Vector2(9, 9)), // where the pointer is on it
      rimColor: uniform(new THREE.Color(PAL.green)),
      opacity: uniform(1),
      blend: uniform(0),       // 0 = picture A, 1 = picture B
      aberr: uniform(0),       // (colour fringes at the edges: none now)
      sat: uniform(1.12),      // saturation of the picture (1 = as encoded)
      pure: uniform(0),        // 1 = the picture exactly as it is: none of the above, nor the glass
      // the frame a project opens through (portal.js): 0 = ignore it, 1 = show only inside it, -1 = only outside,
      // 2 = the thumbnail it opens from: whole, but its reflection in the floor only inside
      clip: uniform(0),
      grid: uniform(0),        // (roll.js) how much of it is down to large pixels, 0..1
    });
    const half = vec2(ASPECT / 2, 0.5);
    this.play = new PlayButton();
    this.film = false;         // it is (the cover of) a film

    // double-sided: the same mesh drawn upside down under the floor is its reflection
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    keepTrue(mat);

    mat.positionNode = Fn(() => {
      const p = positionLocal.toVar();
      const n = p.xy.div(half);
      p.z.subAssign(u.bend.mul(dot(n, n)));
      return p;
    })();

    const out = Fn(() => {
      const p = uv().sub(0.5).mul(vec2(W, H)).toVar();                // position in screen units
      const sdf = (p) => { // a rounded rectangle
        const q = abs(p).sub(half).add(u.radius);
        return length(max(q, 0.0)).add(min(max(q.x, q.y), 0.0)).sub(u.radius);
      };
      const d = sdf(p).toVar();
      const mask = smoothstep(0.0025, -0.0025, d).toVar();

      const c = p.div(vec2(ASPECT, 1)).toVar();                         // -0.5..0.5 across the picture
      const k = dot(c, c);
      const cb = c.mul(float(1).add(u.bulge.mul(k))).toVar();
      // (the pointer no longer drags the picture along)
      const to = p.sub(u.hand).toVar(), pull = exp(dot(to, to).mul(-14)).mul(air.stir).toVar();
      const flip = (v) => vec2(v.x, float(1).sub(v.y));
      const off = cb.mul(u.aberr).mul(u.pure.oneMinus()).mul(k.mul(4).mul(air.travel).add(pull.mul(5))).mul(air.burst.mul(9).add(1));
      const picOf = (sl) => {
        const cu = cb.mul(sl.fit).add(0.5);
        return right(sl, vec3(sample(sl, flip(cu.add(off))).r, sample(sl, flip(cu)).g, sample(sl, flip(cu.sub(off))).b).toVar());
      };
      const pic = mix(picOf(this.A), picOf(this.B), u.blend).toVar();
      const spark = float(0).toVar();
      // not the one in focus: cell by cell, it is only a few pixels
      If(u.grid.greaterThan(0.001), () => {
        const cell = vec2(1 / 36), id = floor(p.div(cell)), at = id.add(0.5).mul(cell).clamp(half.negate().add(0.012), half.sub(0.012)).div(vec2(ASPECT, 1));
        const few = (sl) => right(sl, sample(sl, flip(at.mul(sl.fit).add(0.5))).level(3).rgb);
        const on = step(hash(id.x.add(90).add(id.y.add(90).mul(183))), u.grid);
        pic.assign(mix(pic, mix(few(this.A), few(this.B), u.blend), on));
      });
      // the edge of the one in focus wears away, cell by cell
      If(u.wear.greaterThan(0.001).and(d.greaterThan(-0.1)), () => {
        const worn = wornEdge(p, sdf, u.wear, u.hand);
        const at = worn.at.clamp(half.negate().add(0.012), half.sub(0.012)).div(vec2(ASPECT, 1));
        const whole = (sl) => right(sl, sample(sl, flip(at.mul(sl.fit).add(0.5))).level(2).rgb);
        const near = smoothstep(-0.09, -0.075, d);
        pic.assign(mix(pic, mix(whole(this.A), whole(this.B), u.blend), worn.blocky.mul(near)));
        mask.assign(mix(mask, worn.here, near));
        spark.assign(worn.spark.mul(near));
      });

      const glass = u.pure.oneMinus();
      const vig = float(1).sub(smoothstep(0.16, 0.62, length(c.mul(vec2(1.0, 1.25)))).mul(0.3).mul(glass));
      // colour stays as rich as the source: a touch of extra saturation, and the glass sheen only
      // brightens what is there (adding light in linear space would lift the blacks into a grey haze)
      const luma = dot(pic, vec3(0.2126, 0.7152, 0.0722));
      const rich = max(mix(vec3(luma), pic, mix(u.sat, float(1), u.pure)), 0.0);
      const sheen = smoothstep(0.55, -0.4, c.y.add(c.x.mul(0.35))).mul(0.06).mul(u.active).mul(glass);
      const lit = rich.mul(vig).mul(sheen.add(1)).mul(mix(float(0.26), float(1), u.active)).add(vec3(u.rimColor).mul(spark.mul(0.7))).toVar();
      If(this.play.u.on.greaterThan(0.001), () => {
        const b = this.play.draw(p);
        lit.assign(mix(lit, b.rgb, b.a));
      });

      const outside = smoothstep(-0.001, 0.003, d);
      const glow = exp(max(d, 0.0).mul(-38)).mul(u.rim).mul(outside);
      const rgb = mix(vec3(u.rimColor).mul(glow), lit, mask);
      return vec4(rgb, max(mask, glow.mul(0.6)).mul(u.opacity).mul(clipped(u.clip)));
    })();
    mat.colorNode = out.rgb;
    mat.opacityNode = out.a;

    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H, 48, 28), mat);
    this.mesh.frustumCulled = false;
    this.fade = 0;      // seconds left in the current cross-fade (0 = none)
    this.fadeLen = 0.6;
  }

  put(sl, tex, aspect) {
    sl.tex = tex;
    sl.aspect = aspect;
    sl.film.value = tex.isVideoTexture ? 1 : 0;
    for (const n of sl.nodes) n.value = tex;
    fitFor(aspect, sl.fit.value);
  }

  /** what the screen shows, or is fading to */
  get showing() { return this.fade > 0 ? this.B.tex : this.A.tex; }
  get showingAspect() { return this.fade > 0 ? this.B.aspect : this.A.aspect; }

  /** show a picture at once */
  setTexture(tex, aspect) {
    if (this.A.tex === tex && this.fade === 0) { fitFor(aspect, this.A.fit.value); return; }
    this.fade = 0;
    this.u.blend.value = 0;
    this.put(this.A, tex, aspect);
  }

  /** cross-fade to a picture (instant if nothing is shown yet) */
  fadeTo(tex, aspect, seconds = 0.6) {
    if (!this.A.tex) return this.setTexture(tex, aspect);
    if (this.showing === tex) return;
    if (this.fade > 0) this.put(this.A, this.B.tex, this.B.aspect); // a fade in progress: start from its target
    this.put(this.B, tex, aspect);
    this.fadeLen = seconds;
    this.fade = seconds;
    this.u.blend.value = 0;
  }

  /** 1 = the one in focus: its edge glows a little (it no longer comes apart in pixels) */
  focus(k) {
    this.u.rim.value = 0.22 * k;
    this.u.wear.value = 0;
  }

  /** where a ray meets the glass, in the picture's own units (null: behind it) */
  meet(ray) {
    const inv = M.copy(this.mesh.matrixWorld).invert(), o = O.copy(ray.origin).applyMatrix4(inv), d = D.copy(ray.direction).transformDirection(inv);
    let x = 0, y = 0, t = 0;
    for (let i = 0, z = 0; i < 4; i++) { // (it is curved)
      t = (z - o.z) / d.z; x = o.x + d.x * t; y = o.y + d.y * t;
      z = -this.u.bend.value * Math.min(2.4, (x / (ASPECT / 2)) ** 2 + (y / 0.5) ** 2);
    }
    return t > 0 ? V.set(x, y) : null;
  }

  /** the pointer's ray (null: there is none): what it drags along, and the button */
  point(ray, dt) {
    const h = this.u.hand.value, at = ray ? this.meet(ray) : null;
    this.near = !!at;
    if (!at) { h.set(9, 9); this.hx = this.hy = null; return; }
    const { x, y } = at, k = h.x > 8 ? 1 : 1 - Math.exp(-10 * dt);
    this.hx = x; this.hy = y;
    h.set(h.x + (x - h.x) * k, h.y + (y - h.y) * k);
  }

  /** the corners of the picture in the window: { x, y, w, h } */
  box(camera, width, height) {
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const v = O.set((x * ASPECT) / 2, y / 2, -2 * this.u.bend.value * 0.6).applyMatrix4(this.mesh.matrixWorld).project(camera);
      const px = (v.x + 1) * 0.5 * width, py = (1 - v.y) * 0.5 * height;
      l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py);
    }
    return { x: l, y: t, w: r - l, h: b - t };
  }

  update(dt) {
    if (this.fade <= 0) return;
    this.fade = Math.max(0, this.fade - dt);
    const t = 1 - this.fade / this.fadeLen;
    this.u.blend.value = t * t * (3 - 2 * t);
    if (this.fade === 0) { this.put(this.A, this.B.tex, this.B.aspect); this.u.blend.value = 0; }
  }
}

/** A texture fed with VideoFrames (or ImageBitmaps) transferred from the page; closes each old frame. */
export function frameTexture() {
  const tex = new THREE.VideoFrameTexture();
  tex.colorSpace = frames.raw ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.flipY = false;
  return {
    tex,
    aspect: ASPECT,
    push(frame) {
      const old = tex.image;
      if (old && old !== frame && typeof old.close === "function") old.close();
      tex.setFrame(frame);
      this.aspect = (frame.displayWidth || frame.width) / (frame.displayHeight || frame.height);
    },
  };
}
