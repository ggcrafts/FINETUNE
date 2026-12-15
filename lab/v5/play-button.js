// FineTune V5 lab — the play button in the bottom right corner (or the middle of the bottom) of every picture that is a film, drawn by the picture's
// own shader, so it turns and bends with it. The pointer pulls it along from a little way off; under the pointer it
// fills with green. Round it, a ring says how much of the loop has played (or turns, when there is none).
import * as THREE from "three/webgpu";
import { uniform, vec2, vec3, vec4, float, color, length, max, dot, atan, fract, mix, smoothstep, step, select, time } from "three/tsl";

const GREEN = "#78D98A", INK = "#05090E", PEARL = "#E9F0F4";

export class PlayButton {
  constructor() {
    this.u = {
      on: uniform(0),                          // 0..1 there at all
      at: uniform(new THREE.Vector2(9, 9)),    // its middle, on the picture (the pull of the pointer included)
      r: uniform(0.05),
      hot: uniform(0),                         // the pointer is on it
      ping: uniform(1),                        // 0..1 a ring that goes out from it
      prog: uniform(-1),                       // how much of the loop has played (below 0: not known)
    };
    this.home = new THREE.Vector2();           // where it is when nothing pulls it
    this.want = false;                         // there is a film
    this.over = false;
    this.k = 0; this.t = 0; this.x = 0; this.y = 0;
  }

  /** in its picture's shader, p: the place on the picture. Returns what goes over the picture: colour, and how much of it */
  draw(p) {
    const { u } = this, soft = float(0.0032);
    const q = p.sub(u.at).toVar(), r = u.r.mul(u.on).mul(u.hot.mul(0.16).add(1)).toVar(), d = length(q).toVar();
    const disc = smoothstep(soft, soft.negate(), d.sub(r));
    // the triangle, its middle on the middle of the disc
    const s = r.mul(0.34), t = q.sub(vec2(r.mul(0.05), 0)).toVar();
    const tri = max(t.x.negate(), max(dot(t, vec2(0.5, 0.866)), dot(t, vec2(0.5, -0.866)))).sub(s.mul(0.62));
    const mark = smoothstep(soft, soft.negate(), tri);
    const rim = r.mul(1.26), line = (at, w) => smoothstep(w.add(soft), w, d.sub(at).abs());
    const turn = fract(atan(q.x, q.y).div(Math.PI * 2).add(1)); // clockwise, from the top
    const played = select(u.prog.lessThan(0), smoothstep(0, 0.8, fract(turn.sub(time.mul(0.16)))).mul(0.75), step(turn, u.prog));
    const ring = line(rim, float(0.0022)).mul(mix(float(0.32), float(1), max(played, u.hot)));
    const wave = line(r.mul(u.ping.mul(1.1).add(1.26)), float(0.0018)).mul(u.ping.oneMinus().mul(u.ping.oneMinus())).mul(0.9);
    const green = color(GREEN);
    const face = mix(mix(color(INK), green, u.hot), mix(color(PEARL), color(INK), u.hot), mark);
    const inside = disc.mul(mix(float(0.72), float(1), max(u.hot, mark)));
    const a = max(inside, max(ring, wave)).mul(smoothstep(0, 0.2, u.on));
    return vec4(mix(green, face, step(d, r.add(soft))), a);
  }

  /** where it sits on a picture of this size, and how big. tall: the picture's height on the window, px; mid: at the middle of the bottom */
  place(w, h, tall, mid = false) {
    const r = Math.min(0.12 * h, Math.max(0.05, 23 / Math.max(1, tall)));
    this.u.r.value = r;
    this.home.set(mid ? 0 : w / 2 - Math.max(0.085, r * 1.45) - r * 0.5, -h / 2 + Math.max(0.085, r * 1.45) + r * 0.5);
  }

  /** x, y: where the pointer is on the picture (null: nowhere near) */
  step(dt, x, y, { calm = false, prog = -1 } = {}) {
    const { u, home } = this, k = (v) => 1 - Math.exp(-v * dt);
    this.k = Math.min(1, Math.max(0, this.k + (this.want ? dt / 0.4 : -dt / 0.2)));
    const e = this.k - 1;
    u.on.value = this.want && !calm ? Math.max(0, 1 + 2.7 * e * e * e + 1.7 * e * e) : this.k; // (it pops out)
    u.prog.value = prog;
    const r = u.r.value, dx = x === null ? 9 : x - home.x, dy = x === null ? 9 : y - home.y, far = Math.hypot(dx, dy);
    const over = this.want && far < r * 1.6;
    if (over && !this.over) this.t = 0;
    this.over = over;
    u.hot.value += ((over ? 1 : 0) - u.hot.value) * k(over ? 16 : 9);
    const pull = calm ? 0 : Math.max(0, 1 - far / (r * 4.5)) * 0.55;
    this.x += (dx * pull - this.x) * k(11); this.y += (dy * pull - this.y) * k(11);
    u.at.value.set(home.x + this.x, home.y + this.y);
    // the ring goes out every few seconds, and when the pointer gets there
    this.t += dt;
    if (this.t > 4.2) this.t = 0;
    u.ping.value = calm ? 1 : Math.min(1, this.t / 0.9);
    return over;
  }

  /** takes the place of another, as it is */
  follow(o) {
    this.want = o.want; this.k = o.k; this.x = o.x; this.y = o.y; this.t = o.t; this.over = o.over;
    for (const n of ["on", "r", "hot", "ping", "prog"]) this.u[n].value = o.u[n].value;
    this.home.copy(o.home); this.u.at.value.copy(o.u.at.value);
  }
}
