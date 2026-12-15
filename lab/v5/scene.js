// FineTune V5 lab — the 3D scene. Runs inside the render worker (OffscreenCanvas) or, as a fallback,
// on the main thread with the real canvas. Same message API either way: handle({ type, ... }).
//
// Phase 0: renderer (WebGPU, falls back to WebGL2 by itself), scroll-driven camera, adaptive pixel ratio,
//          lens pass (edge aberration, vignette, fine grain) in the v4 palette.
// Hero: the reel is projected in a room (hero.js, from the Blender scene); the camera dives into that picture.
// Behind the list: old screens hanging among cables, newer on the way down (tower.js), from the projector to the LED wall;
// the edge of the one in focus comes apart in pixels (pixels.js).
// Phase 1: the reel plays on a curved "monitor" that fills the screen, then shrinks into the first
//          screen of a vertical arc (drum) of work screens.
// Phase 2: case screens show the case's stills (cycling) and, for the case in focus, its video loop.
// Phase 3: "Open case" = the thumbnail keeps its size and the frame around it grows over the view, uncovering
//          the project room with that same picture as its front monitor (portal.js), in a dolly zoom: the
//          camera moves in while the lens widens. The project's words hang in the room too (room-text.js).
// Phase 4: past the last case the screens and cables behind the list run together into one trunk; the camera goes straight
//          down it to a computer with a brain in a jar (core.js), which feeds a kinetic LED wall (led-wall.js),
//          framed as in the Blender mockup: cabinets on actuators, a wave of light, the reel on the LEDs, pushed by the mouse.
// The brands: past the last project the view goes on down the cables, where they hang, three to a TV (tvs.js). The list has one
//          more screen for them, never seen: it keeps the pictures and the video of the work whose TV the camera goes into (lookAt).
// Skills: the wall turns one page after another (led-wall.js, turnTo), each in its own colour, which the whole set takes on (M),
//          and the jar boils more and more. Phase 5: with the contact text it cools down, and the wall shows a card (card.js).

import * as THREE from "three/webgpu";
import { Fn, uniform, vec2, vec3, vec4, float, smoothstep, mix, length, dot, color, screenUV, screenSize, pass, rand, time, exp, abs, max, sin, step, texture, If } from "three/tsl";
import { ASPECT, PAL, SHAPE, Screen, frameTexture, frames as films } from "./screen.js";
import { picture, thin, watchOpening } from "./load.js";
import { AROUND, CARD_PAGE, DARK_PAGE, FASTER, PACE, START_PAGE, at, beyond, drop, dwell, local, roll, damp, smooth, easeInOut, forTouch } from "./timeline.js";
import { createEnvironment } from "./environment.js";
import { createRoomText } from "./room-text.js";
import { LIST_FOV, frameHeight, listPictureY, roomFov, roomPictureY } from "./framing.js";
import { portal, portalDistance } from "./portal.js";
import { CALM, createLedWall } from "./led-wall.js";
import { PLACE, STILL, createCore } from "./core.js";
import { createHero } from "./hero.js";
import { createTower } from "./tower.js";
import { LONGER } from "./tower-cables.js";
import { createTvs } from "./tvs.js";
import { createStage } from "./stage.js";
import { STAGES } from "./stages.js";
import { air, createPixels } from "./pixels.js";

const WALL_Y = -3.4;      // the LED wall's camera sits below the arc: scrolling on reads as going down to it

// in a project the mouse turns the camera around the picture on show (rad, with the mouse at the edge)
const ORBIT_YAW = 0.24, ORBIT_PITCH = 0.12;
const ORBIT_Z = -0.13; // the axis runs through the middle of the curved screen, not its front: less sideways slip
// opening and closing a project (seconds); the frame is done early, the dolly zoom takes all of it
const OPEN_S = 0.95, CLOSE_S = 0.6, FRAME_PART = 0.58;
const DIVE_S = 0.42;     // before that, in the index: into the TV (and out of it, after)
const TEXT_NEAR = 0.16;  // where the words hang: this much of the way from the picture to the camera

const DRUM_R = 2.4;      // radius of the vertical arc of screens
const DRUM_STEP = 0.5;   // angle between two screens (rad)
const TURN = -1.7; // past the list (in viewports; below 0: the last of the brands): the view starts to turn, little by little, to how the LED wall's set is seen
const TURN_TALL = 0.12; // (the same, in a tall view)
const ARRIVE = 1.05, LAND = 3.05; // past the list (in viewports): where the camera moves to the LED wall's set, and where it comes to rest there
// the light round the screen in focus, and the pixels its edge comes apart in, age with it: a lamp's amber, a tube's phosphor, the LEDs' green
// right after the skills, while the jar cools down: the colour of the LEDs (kept low, so the wall never goes pale), and of the liquid
const ICE = { led: [0.05, 0.38, 0.48], liquid: [0.16, 0.95, 1.15] };
const RIMS = [[1, 0.6, 0.27], [0.56, 0.93, 0.85], null];

function makeDust(count) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, opacity: 0.55 });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const pearl = new THREE.Color(PAL.pearl), green = new THREE.Color(PAL.green);
  for (let i = 0; i < count; i++) {
    p.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 9, -1.5 - Math.random() * 9);
    const size = 0.006 + Math.random() ** 3 * 0.02;
    s.set(size, size, 1);
    mesh.setMatrixAt(i, m.compose(p, q, s));
    mesh.setColorAt(i, Math.random() < 0.12 ? green : pearl);
  }
  mesh.frustumCulled = false;
  return mesh;
}

export async function createApp(opts) {
  const { canvas, quality, onStats = () => {}, onPick = () => {}, onLost = () => {}, onOpening = () => {}, onTvs = () => {}, onCard = () => {}, onLive = () => {}, onClosed = () => {} } = opts;
  let { width, height, dpr } = opts;
  if (quality.touch) forTouch();

  const renderer = new THREE.WebGPURenderer({
    canvas, antialias: quality.antialias, forceWebGL: !!opts.forceWebGL, powerPreference: "high-performance",
  });
  await renderer.init();
  const backend = renderer.backend.isWebGPUBackend ? "webgpu" : "webgl2";
  films.raw = backend === "webgl2";
  // the browser can take the GPU away (driver reset, out of video memory): the canvas then stays blank for
  // good, so tell the page, which starts a fresh renderer
  renderer.onDeviceLost = (info) => {
    renderer._onDeviceLost(info); // three's own: stop drawing
    onLost(info.message || info.reason || "device lost");
  };

  let deviceDpr = dpr;
  let curDpr = Math.min(quality.dpr || quality.dprMax, deviceDpr);
  renderer.setPixelRatio(curDpr);
  renderer.setSize(width, height, false);

  const scene = new THREE.Scene();
  const uWall = uniform(0); // how lit the LED wall is: its set is a near-black green
  const uMood = uniform(new THREE.Color(...STILL)); // the colour of the liquid in the jar, in its air
  const uHero = uniform(0); // the same for the hero's
  const uTower = uniform(0); // the tower of screens behind the list
  const uRoom = uniform(0);  // a project is opening: the list is only outside its frame
  const uTvs = uniform(0);   // the brands' TVs are in front of it
  const uNear = uniform(0);  // the tower is all there is to see: in focus, and nothing darkened for the list's sake
  const uFog = uniform(0);   // the fog has closed in on it (on a phone)
  const uGone = uniform(-1); // it goes upwards, from the foot of the view (−0.3) to its top (1.3)
  const uTrue = uniform(0); // in a room the lens leaves the pictures alone: their colours, their whites
  const uFx = uniform(0);   // the lens of the project rooms and of the TVs: the hero's, with their own colours
  const uFilm = uniform(0); // how much the picture looks like an old film print (the hero; it clears during the dive)
  const tower = createTower(quality);
  const uTall = uniform(0);
  scene.backgroundNode = Fn(() => {
    const aspect = screenSize.x.div(screenSize.y);
    const c = screenUV.sub(vec2(0.62, 0.42)).mul(vec2(aspect, 1));
    const list = mix(color(PAL.black), color(PAL.deep), smoothstep(0.8, 0.0, length(c)).mul(0.6));
    const bare = mix(mix(list, vec3(0.0009, 0.0012, 0.001).add(vec3(uMood).mul(0.0012)), uWall), vec3(0.0012, 0.0027, 0.0014), uHero).toVar();
    If(uTower.greaterThan(0.001), () => {
      // out of focus (a disc of taps), and darker behind the project, behind the words and towards the edges
      const r = vec2(float(1).div(aspect), 1).mul(0.0026).mul(uNear.oneMinus());
      const TAPS = quality.lean ? 3 : 10;
      const far = texture(tower.target.texture, screenUV).rgb.toVar();
      const blur = () => {
        for (let i = 0; i < TAPS; i++) {
          const a = i * 2.39996, d = Math.sqrt((i + 0.8) / TAPS);
          far.addAssign(texture(tower.target.texture, screenUV.add(r.mul(vec2(Math.cos(a) * d, Math.sin(a) * d)))).rgb);
        }
        far.divAssign(TAPS + 1);
      };
      if (quality.lean) If(uFog.lessThan(0.5), blur); else blur(); // (nothing but fog: there is nothing to blur)
      const q = screenUV.sub(vec2(mix(float(0.585), float(0.5), uTall), mix(float(0.5), float(0.4), uTall))).mul(vec2(aspect, 1));
      const shade = smoothstep(0.15, 1.05, length(q)).mul(-0.5).add(1).mul(smoothstep(0.62, 0.2, length(q)).mul(0.3).oneMinus()).mul(mix(float(0.84), float(1.2), uTall)).toVar();
      const wide = max(smoothstep(0.36, 0.15, screenUV.x), smoothstep(0.72, 0.9, screenUV.x).mul(smoothstep(0.72, 0.86, screenUV.y)).mul(0.8));
      const words = mix(wide.mul(0.7), smoothstep(0.5, 0.66, screenUV.y).mul(0.6), uTall);
      shade.mulAssign(words.mul(uTvs.mul(0.5).oneMinus()).oneMinus());
      shade.assign(mix(shade, smoothstep(0.3, 1.2, length(q)).mul(-0.4).add(1.15), uNear).mul(uTvs.mul(0.3).oneMinus()));
      const listSide = mix(float(1), step(0, portalDistance()), uRoom);
      const left = smoothstep(-0.28, 0.28, screenUV.y.oneMinus().sub(uGone));
      bare.assign(mix(bare, far.mul(shade), uTower.mul(listSide).mul(left)));
    });
    return bare;
  })();

  const camera = new THREE.PerspectiveCamera(LIST_FOV, width / height, 0.05, 600); // (that far, or the mirrors cut what they show with a straight line: see ReflectorNode, its clip plane tilts the far one)
  camera.rotation.order = "YXZ";

  // ---- screens: [0] = reel, then the cases ----
  const screens = [new Screen(quality)];
  screens[0].film = !!opts.reelFilm;
  const drum = new THREE.Group();
  drum.add(screens[0].mesh);
  scene.add(drum);

  const dust = makeDust(quality.particles);
  dust.renderOrder = -1; // always behind the screens (it is one object, so depth sorting cannot place it)
  scene.add(dust);

  const env = createEnvironment(quality);
  scene.add(env.group);
  const stages = {}; // the rooms that have a layout of their own
  const stageOf = (id) => {
    if (!STAGES[id]) return null;
    if (!stages[id]) scene.add((stages[id] = createStage(STAGES[id], quality)).group);
    return stages[id];
  };
  const words = createRoomText();
  scene.add(words.group);

  const wall = createLedWall(quality);
  wall.standFor(0, WALL_Y, 3);
  scene.add(wall.group);
  const core = createCore(quality);
  wall.group.add(core.group);
  if (quality.lean) wall.aside = () => core.heavy; // (not in the mirror of the floor)

  watchOpening(quality.tier, (t) => onOpening(t * 0.99));
  const hero = createHero(quality);
  scene.add(hero.group);

  const tvs = createTvs(quality);
  scene.add(tvs.group);

  const pixels = createPixels(quality, ASPECT);
  scene.add(pixels.mesh);
  let vWas = 0;

  let looks = []; // the colours of the skills: { led, liquid }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const listPos = new THREE.Vector3(), listQ = new THREE.Quaternion();

  const rims = RIMS.map((c) => (c ? new THREE.Color(...c) : new THREE.Color(PAL.green))), white = new THREE.Color(1, 1, 1);
  const W = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), eul: new THREE.Euler(), tilt: new THREE.Quaternion(), hand: { c: 0, r: 0, on: 0 }, px: 0, py: 0, still: 9, warm: 0, over: false, click: { c: 0, r: 0 }, since: 9, idle: 0 }; // (since: seconds from the last click on the wall; idle: from the last thing that happened to it)
  const J = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), look: new THREE.Vector3(), level: new THREE.Quaternion(), x: 0, y: 0, lean: 0, by: 0 };
  // what the skills do to the set. page: the one on the wall; hue, liquid: the colours now; heat: how much the jar boils (0..1);
  // cool: seconds since it let that go (−1: it has not); jolt: seconds since the last one (a new page, or a click on the jar),
  // unrest: what is left of it (1..0: by then the wall can be read)
  const M = { page: -1, hue: new THREE.Color(...CALM), liquid: uMood.value, goal: new THREE.Color(), heat: 0, tint: 0, cool: -1, jolt: 99, unrest: 0, t: 0 };
  const UP = new THREE.Vector3(0, 1, 0);
  let cardAt = ""; // where the card is in the window, when it is there to be read
  const tapAt = { c: 0, r: 0 };

  /** the projector set, and the camera's dive into its picture. Returns how far in it is (1 = all the way) */
  function layoutHero(dt, v, aspect) {
    const t = hero.failed ? 1 : local(v, "dive");
    const e = easeInOut(t) * 0.5 + smooth(0, 1, t) * 0.5;
    // the set goes dark as its picture fills the view, and the reel's own screen takes over from the picture
    const power = 1 - smooth(0.8, 1, e);
    uHero.value = power;
    uFilm.value = 1 - smooth(0.4, 0.88, e);
    hero.update(dt, power, 1 - smooth(0.3, 0.85, e), S.reduced);
    if (e >= 1) return 1;
    const yaw = S.reduced ? 0 : S.sx * 0.066, pitch = S.reduced ? 0 : Math.max(-0.012, -S.sy * 0.034);
    const fov = hero.pose(aspect, yaw, pitch, W.pos, W.quat);
    // the picture grows at an even pace: the distance to it shrinks geometrically
    const far = W.pos.length(), near = camera.position.length();
    const h = (near * Math.pow(far / near, 1 - e) - near) / (far - near);
    camera.position.lerp(W.pos, h);
    camera.quaternion.slerp(W.quat, h);
    camera.fov = THREE.MathUtils.lerp(LIST_FOV, fov, h);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return e;
  }

  // what the mouse stirs: two springs that the cables hang from, one half of them from each
  const G = { px: 0, py: 0, x: [0, 0], y: [0, 0], vx: [0, 0], vy: [0, 0], stir: 0, burst: 0 };
  function stir(dt) {
    if (dt <= 0) return;
    const most = (d) => Math.max(-0.3, Math.min(0.3, d)), dx = S.reduced ? 0 : most(S.px - G.px), dy = S.reduced ? 0 : most(S.py - G.py);
    G.px = S.px; G.py = S.py;
    const fast = Math.min(1, (Math.hypot(dx, dy) / dt) * 0.4);
    G.stir = damp(G.stir, fast, fast > G.stir ? 9 : 2.4, dt);
    const step = Math.min(dt, 0.033);
    [4.1, 6.3].forEach((w, i) => {
      for (const [x, v, d] of [[G.x, G.vx, dx], [G.y, G.vy, dy]]) {
        v[i] += d * 0.05 - (w * w * x[i] + 0.22 * w * v[i]) * step;
        x[i] = Math.max(-0.05, Math.min(0.05, x[i] + v[i] * step));
      }
    });
    for (const it of [tower, tvs]) it.sway.set(G.x[0], G.y[0], G.x[1], G.y[1]);
    tower.stir = G.stir;
    G.burst *= Math.exp(-dt * 2.4);
    air.stir.value = G.stir;
    air.burst.value = damp(air.burst.value, G.burst, 22, dt);
  }
  /** a click, before the end: the film jumps in the projector; the cables swing, the old screens lose power and the pixels fly off */
  function shock(px, py) {
    if (S.reduced) return;
    if (uHero.value > 0.4) return hero.jolt();
    if (C.E > 0) return;
    const way = px > 0.15 ? -1 : 1;
    G.vx[0] += 0.17 * way; G.vx[1] += 0.24 * way; G.vy[0] += 0.12; G.vy[1] -= 0.16;
    G.burst = 1;
    tower.shock(px, py);
    tvs.shock(px, py, camera);
  }

  /** the play button on the screen in focus (s), if it is a film's */
  function layoutPlay(dt, s, room) {
    const tall = height / frameHeight(width / height);
    const all = room || C.E > 0 ? [...screens, ...Array.from({ length: env.count }, (_, k) => env.monitor(k))] : screens;
    for (const b of all) {
      const on = b === s && b.film && (room ? !C.stage || C.cx < 0.3 : (S.at > -1 && screens[0].u.bend.value > 0.94 * SHAPE.bend && Math.abs(S.at - Math.round(S.at)) < 0.36 && S.at < screens.length - (ix ? 1.64 : 0.64)));
      if (!on && b.play.k <= 0) continue;
      b.play.want = on;
      b.play.place(ASPECT, 1, tall);
      const list = room ? screens[C.index] : b;
      b.play.step(dt, on && b.near ? b.hx : null, b.hy, { calm: S.reduced, prog: list?.videoOn && list.prog !== undefined ? list.prog : -1 });
    }
  }
  /** what the pointer is on in the list: the play button of the screen in focus? */
  function listPlay(px, py) {
    const s = screens[Math.round(Math.min(screens.length - 1, Math.max(0, S.at)))];
    if (C.E > 0 || !s?.mesh.visible || !s.play.want) return null;
    camera.updateMatrixWorld();
    s.mesh.updateWorldMatrix(true, false);
    ray.setFromCamera(ndc.set(px, py), camera);
    const at = s.meet(ray.ray);
    return at && Math.hypot(at.x - s.play.home.x, at.y - s.play.home.y) < s.play.u.r.value * 1.9 ? s.box(camera, width, height) : null;
  }

  /** the pixels coming off the screen in focus */
  function layoutPixels(dt) {
    const room = C.E > 0 && C.index >= 0;
    const s = room ? env.monitor(C.E < 1 ? C.k : Math.round(Math.min(env.count - 1, Math.max(0, C.cx)))) : screens[Math.round(Math.min(screens.length - 1, Math.max(0, S.at)))];
    if (room && s) s.u.wear.value *= 1 - 0.45 * smooth(0.6, 1, C.E); // (less of it in the room: there is text to read)
    if (s && (s.u.wear.value > 0 || s.film)) {
      camera.updateMatrixWorld();
      s.mesh.updateWorldMatrix(true, false);
      ray.setFromCamera(ndc.set(S.px, S.py), camera);
      s.point(ray.ray, dt);
      if (S.reduced) s.u.hand.value.set(9, 9);
    }
    layoutPlay(dt, s, room);
    pixels.follow(s);
    air.move.value = S.reduced ? 0 : 1;
    // the scroll drags them: a screen that moves leaves them behind
    const speed = dt > 0 ? (S.v - vWas) / dt : 0;
    vWas = S.v;
    // the colours of a picture split only while the list travels (1.2 viewports a second), never at rest
    const goTravel = S.reduced || room ? 0 : Math.abs(speed) > 1.2 ? 1 : 0;
    air.travel.value = damp(air.travel.value, goTravel, goTravel ? 18 : 8.5, dt);
    air.wind.value = damp(air.wind.value, S.reduced || room ? 0 : Math.max(-0.4, Math.min(0.4, -speed * 0.16)), 5, dt);
  }

  /** a click on the wall: it does one thing or another, and the page (steps.js) goes on to the next */
  function press(c, r) {
    Object.assign(W.click, { c, r });
    W.since = W.idle = 0;
    wall.tap(c, r, S.tune === START_PAGE ? 0 : S.tune >= 0 && S.tune < CARD_PAGE ? S.tune + 1 : undefined);
    onPick({ wall: true });
  }

  /** the skills, and what comes after: which page is on the wall, and the state of the jar */
  function mood(dt, v, power) {
    const page = power > 0.02 ? S.tune : -1, n = looks.length || 4;
    W.since += dt; W.idle += dt;
    if (page !== M.page) {
      W.idle = 0;
      if (page === CARD_PAGE && M.page >= 0 && M.heat > 0.3 && !S.reduced) { M.cool = 0; core.think(1); wall.splash(0, PLACE.x, PLACE.z, 1.3); }
      else if (page !== CARD_PAGE) M.cool = -1;
      if (page >= 0 && page < CARD_PAGE && !S.reduced) { M.jolt = 0; wall.splash(0, PLACE.x, PLACE.z); }
      M.page = page;
    }
    if (M.cool >= 0) M.cool += dt;
    const on = page >= 0 && page < CARD_PAGE, look = on ? looks[page] : M.cool >= 0 && M.cool < 1.2 ? ICE : null;
    M.heat = damp(M.heat, on ? (page + 0.65) / n : 0, on ? 2 : 1.7, dt);
    M.tint = damp(M.tint, look ? 1 : 0, 3, dt);
    // (into the cool-down and out of it quickly: halfway from a skill's colour to ICE is a milky grey)
    const k = 1 - Math.exp(-dt * (on || M.cool >= 0 ? 4.5 : 2.2));
    M.hue.lerp(M.goal.setRGB(...(look?.led || CALM)), k);
    M.liquid.lerp(M.goal.setRGB(...(look?.liquid || STILL)), k);
    M.jolt += dt;
    M.unrest = smooth(0, 0.06, M.jolt) * (1 - smooth(0.15, 1.1, M.jolt));
    M.t += dt;
    wall.u.hue.value.copy(M.hue);
    // (from the last skill to the card it cools down first: all dark)
    wall.turnTo(page === CARD_PAGE && M.cool >= 0 && M.cool < 0.6 ? DARK_PAGE : page, W.since < 0.8 ? W.click : null);
    // it shows where to click, until somebody does
    const wait = page === START_PAGE ? 1.2 : 5;
    if (page >= 0 && page !== CARD_PAGE && !S.reduced && !quality.touch && W.idle > wait + 1.2 && (page === START_PAGE || W.hand.on < 0.2)) { wall.hint(); W.idle = wait - (page === START_PAGE ? 1.6 : 4); }
  }

  /** the end: straight down the trunk of cables, to the computer and the LED wall it feeds. Nothing comes closer, and the
   *  view turns as slowly as it can (TURN to LAND): what hangs over them goes up */
  function layoutEnd(dt, v, aspect, portrait) {
    const x = beyond(v);
    const there = x > ARRIVE; // the last project has left the view: the camera is now the wall's, high up
    const power = smooth(2.3, 3.05, x);
    uNear.value = smooth(0.1, 0.95, x);
    uWall.value = smooth(0.5, 1, x);
    // drawn once, dark, while a project is looked at (it holds the view up for a moment): their shaders are ready when the camera gets there
    const warm = W.warm < 3 && core.ready && C.E <= 0 && W.built && (quality.lean || (v > at("work", 0.1) && S.rest > 0.35) || v > at("work", 0.95));
    if (warm) W.warm++;
    if (v > at("work", quality.lean ? 0.4 : 0)) core.load();
    core.hang(tower.kit);
    if (core.ready && tower.kit && !W.building) { W.building = true; buildEnd(); }

    let rise = 32, soft = 9, out = false;
    const from = portrait ? TURN_TALL : TURN; // (a tall view has the brands in one column: it waits until the last of them has gone up)
    J.by = smooth(from, portrait ? 0.9 : 0.4, x);
    if (x > from) {
      // where it comes to rest: the mockup's framing, a slow sweep round the middle of the wall with the scroll, and the mouse
      const mid = smooth(at("wall", 0.2), at("skills", 1), v) - 0.5;
      // the contact section comes round to the front of it, for the card. A tall view has room for one thing at a time: it
      // comes down to the brain, and goes round to the front of the wall before that shows anything to read
      const [leave, get] = quality.touch ? AROUND.touch : AROUND.click;
      const end = portrait ? smooth(at("wall", leave), at("wall", get), v) : easeInOut(smooth(0, 1, (local(v, "contact") + local(v, "tail") * 0.3) / 1.3));
      out = aspect < 0.62 && there && end > 0.98; // (a phone then has the first columns of the wall in view, and nothing of the computer)
      const yaw = (portrait ? 0 : mid * 0.09 - end * 0.19) + (S.reduced ? 0 : S.sx * 0.12);
      const pitch = S.reduced ? 0 : Math.max(-0.045, Math.min(0.034, -S.sy * 0.05)); // (no lower: the floor)
      const fov = wall.pose(aspect, yaw, pitch, portrait ? 0 : 0.05 * (mid + 0.5) - 0.1 * end, end, W.pos, W.quat);
      if (!portrait) W.quat.multiply(W.tilt.setFromAxisAngle(UP, 0.015 * end));
      // how far over it the camera still is: the trunk goes by exactly as fast as the tower's does
      const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2)), view = tower.view(aspect);
      core.at(0, 14, 0, J.pos);
      // on the way there it turns from how the cables are seen among the brands (level, the trunk where the tower has it)
      const turned = smooth(from, LAND, x);
      if (turned < 1) {
        const heading = Math.atan2(W.pos.x - J.pos.x, W.pos.z - J.pos.z) + Math.atan(tower.trunkX(aspect) * tan * aspect);
        J.level.setFromAxisAngle(UP, heading);
        W.quat.copy(J.level.slerp(W.quat, turned));
      }
      const tall = 2 * tan * J.pos.sub(W.pos).dot(J.look.set(0, 0, -1).applyQuaternion(W.quat)); // (what the view holds there)
      W.pos.y += Math.max(0, S.foot - S.slow) * tall / view;
      // the tower's picture ends at a height (edge) of its own, where the computer's trunk takes over from it
      const seam = 0.5 + (S.slow - S.edge) / view;
      const spot = (m, into) => { core.at(0, m, 0, into).sub(W.pos).applyQuaternion(J.quat.copy(W.quat).conjugate()); return into.set(into.x / (-into.z * tan * aspect), into.y / (-into.z * tan), 0); };
      const a = spot(10, J.pos), b = spot(40, J.look), k = (seam * 2 - 1 - a.y) / (b.y - a.y);
      rise = 10 + 30 * k;
      soft = 0.28 * tall * 10;
      J.x = a.x + (b.x - a.x) * k; J.y = seam * 2 - 1;
      J.lean = Math.atan2((b.x - a.x) * aspect, b.y - a.y);
      uGone.value = seam;
      if (seam > 1.28) uTower.value = 0;
      if (there) {
        for (const s of screens) s.mesh.visible = false;
        camera.position.copy(W.pos);
        camera.quaternion.copy(W.quat);
        camera.fov = fov;
        // the set trembles with each page, more the more the jar boils, and then holds still: the wall is there to be read
        const q = M.unrest * (0.0011 + 0.0015 * M.heat);
        if (q > 1e-5) camera.quaternion.multiply(W.tilt.setFromEuler(W.eul.set(q * (Math.sin(M.t * 43) + 0.6 * Math.sin(M.t * 71)), q * (Math.sin(M.t * 37 + 1) + 0.5 * Math.sin(M.t * 17)), q * 0.8 * Math.sin(M.t * 53 + 2))));
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
      }
    } else uGone.value = -1;
    core.update(dt, { power: there ? 1 : warm ? 0.0011 : 0, rise, soft, beat: portrait && x < 2.2 ? 0 : wall.beat, kick: wall.kick, light: wall.light, px: S.sx, py: S.sy, reduced: S.reduced, hue: M.liquid, tint: M.tint, heat: M.heat, cool: M.cool });
    wall.group.visible = there || warm || core.group.visible;
    if (out) core.group.visible = false;
    wall.show(there || warm, x > 1.8 || warm);

    // the pointer is a hand on the wall while it moves; a moment after it stops, the cabinets let go
    const moved = Math.hypot(S.px - W.px, S.py - W.py);
    W.px = S.px; W.py = S.py;
    W.still = moved > 0.0008 ? 0 : W.still + dt;
    let hand = 0, jar = 0;
    if (power > 0.4 && !S.reduced) {
      ray.setFromCamera(ndc.set(S.px, S.py), camera);
      if (core.ready) jar = core.aim(ray.ray);
      const over = jar <= 0.2 && wall.hit(ray.ray, W.hand);
      if (over && jar <= 0 && W.still < 1.4) hand = 1;
      if (over !== W.over) onPick({ hover: true, wall: W.over = over });
    }
    core.hover(jar);
    W.hand.on = damp(W.hand.on, hand, hand ? 9 : 3, dt);
    W.on = power > 0.4;
    mood(dt, v, power);
    wall.update(dt, power, W.hand, S.reduced, { off: S.off, heat: M.heat });
    // the card, once it is all there: on portrait, where the wall is seen from the front, the page puts a sharper one over it
    const spot = portrait && there && wall.still === CARD_PAGE && M.unrest < 0.01 ? wall.corners(CARD_PAGE, camera, width, height).map((p) => Math.round(p * 4) / 4).join() : "";
    if (spot !== cardAt) onCard(cardAt = spot);
  }

  // each case screen: a set of stills it cycles through while in focus, and (optionally) a video that
  // the page decodes while the case is active; the video fades in over the stills
  const SLIDE_SECONDS = 3.2, TV_SECONDS = 1.8;
  const still = (url, widest = quality.widest) => picture(url, { widest }).then((tex) => ({ tex, aspect: tex.image.width / tex.image.height }));
  const works = opts.works || []; // everything the index lists: { id, slides }
  const loadTvs = () => tvs.load();
  let ix = null;                  // its screen: the last one, never seen (the TVs show what it has)
  const shelf = new Map();        // the pictures it has loaded, work by work: only the last few are kept
  function setCases(list) {
    for (let i = screens.length - 1; i >= 1; i--) drum.remove(screens.pop().mesh);
    [...list, ...(works.length ? [{}] : [])].forEach((item) => {
      const s = new Screen(quality);
      screens.push(s);
      drum.add(s.mesh);
      s.slideUrls = item.slides || [];
      s.slides = [];          // loaded { tex, aspect }, in order
      s.slide = 0;
      s.slideT = 0;
      s.video = null;         // frameTexture while the page sends this case's video
      s.videoOn = false;
      s.id = item.id;
      s.film = !!item.film;
      s.prog = -1;            // how much of its loop has played
      if (!item.id) { ix = s; s.work = -1; }
    });
  }
  /** the pictures of work `k`, loaded or to be loaded */
  function fromShelf(k) {
    const set = shelf.get(k) || [];
    shelf.delete(k); shelf.set(k, set); // (the latest goes last)
    for (const [old, pics] of shelf) {
      if (shelf.size <= 6) break;
      shelf.delete(old);
      for (const p of pics) if (p && p.tex !== ix.A.tex && p.tex !== ix.B.tex) p.tex.dispose();
    }
    return set;
  }
  /** the index's screen turns to work `k` */
  function lookAt(k) {
    if (!ix || !works[k] || ix.work === k) return;
    const set = fromShelf(k);
    ix.work = k; ix.id = works[k].id;
    ix.slideUrls = works[k].slides;
    ix.slides = set; ix.slide = 0; ix.slideT = 0;
    if (!set[0]) loadSlide(ix, 0);
    else if (!ix.videoOn) ix.fadeTo(set[0].tex, set[0].aspect, 0.3);
  }
  function loadSlide(s, k) {
    const url = s.slideUrls[k], into = s.slides, kept = [...shelf.values()].includes(into);
    if (!url || into[k] || into.busy) return;
    into.busy = true;
    return still(url, kept ? Math.min(1280, quality.widest) : quality.widest).then((pic) => {
      if (kept && ![...shelf.values()].includes(into)) return pic.tex.dispose(); // (gone off the shelf meanwhile)
      into[k] = pic;
      if (k) return;
      if (ix?.slides === into) { if (!ix.videoOn) ix.fadeTo(pic.tex, pic.aspect, 0.3); } else if (s.mesh && !s.A.tex) s.setTexture(pic.tex, pic.aspect);
    }).catch((e) => console.warn("still failed", e.message))
      .finally(() => { into.busy = false; });
  }
  function nextSlide(s) {
    if (s.slideUrls.length < 2) return;
    const k = (s.slide + 1) % s.slideUrls.length;
    if (!s.slides[k]) { loadSlide(s, k); return; } // try again on the next tick, once it has loaded
    s.slide = k;
    s.fadeTo(s.slides[k].tex, s.slides[k].aspect, 0.9);
  }
  // On a phone, what keeps the view from moving for a moment (files to unpack, shaders to build) waits until nothing moves.
  const idle = () => !quality.lean || S.rest > 0.3;
  const rest = () => new Promise((done) => { const look = setInterval(() => { if (idle()) { clearInterval(look); done(); } }, 100); });
  // The hero loads first, by itself. Then the rest, one thing at a time, in the order it comes into view; what the
  // visitor gets to before that is fetched there and then.
  let settled = false;
  hero.loaded.then(async () => {
    settled = true;
    if (thin()) return; // (stepCases fetches each thing as the visitor gets near it)
    await tower.load();
    const list = screens.slice(1).filter((s) => s !== ix);
    for (const s of list) await loadSlide(s, 0);
    if (quality.lean) { await rest(); await loadTvs(); await rest(); await core.load(); return; }
    if (quality.tier === "high") for (const s of list) await env.load(s.id);
    if (quality.tier === "high") { await loadTvs(); await core.load(); }
  });
  function stepCases(dt, focus) {
    const going = S.vT > at("dive", 0.05); // the visitor is on the way down
    if (going) tower.load();
    if (S.vT > at("work", 0.2)) loadTvs();
    for (let i = 1; i < screens.length; i++) {
      const s = screens[i];
      s.update(dt);
      const near = Math.abs(i - focus);
      if (going && near < 0.7 && s !== ix && idle()) { env.load(s.id); if (!quality.lean) stageOf(s.id)?.load(); }
      if (s.videoOn) continue;
      if (!s.slides[0]) { if (going && near < 1.6) loadSlide(s, 0); continue; }
      if (near < 1.6 && (s !== ix || s.slideT > 1) && idle()) loadSlide(s, (s.slide + 1) % Math.max(1, s.slideUrls.length)); // preload the next one
      if (near > 0.5 || (s === ix && tvs.tile !== s.work)) { s.slideT = 0; continue; }
      s.slideT += dt;
      if (s.slideT > (s === ix ? TV_SECONDS : SLIDE_SECONDS)) { s.slideT = 0; nextSlide(s); }
    }
  }
  setCases(opts.cases || []);

  // ---- video frames (VideoFrame or ImageBitmap, transferred from the page) ----
  const reel = frameTexture(), clip = frameTexture();
  function onFrame(m) {
    if (m.screen === "wall") { clip.push(m.frame); wall.setClip(clip.tex, clip.aspect, m.frame); return; }
    const i = m.screen || 0;
    const s = screens[i];
    if (!s) { m.frame.close?.(); return; }
    if (i === 0) {
      reel.push(m.frame); s.setTexture(reel.tex, reel.aspect);
      wall.setPicture(reel.tex, reel.aspect, m.frame);
      core.setPicture(reel.tex, reel.aspect);
      hero.setPicture(reel.tex, reel.aspect); hero.look(m.frame);
      tower.setPicture(reel.tex, reel.aspect); tower.look(m.frame);
      return;
    }
    s.video ??= frameTexture();
    s.video.push(m.frame);
    s.prog = m.prog ?? -1;
    if (!s.videoOn) { s.videoOn = true; s.fadeTo(s.video.tex, s.video.aspect, 0.5); }
    if (i === C.index && C.video && C.ET === 1) {
      const m0 = env.monitor(0);
      if (m0.showing !== s.video.tex) m0.fadeTo(s.video.tex, s.video.aspect, 0.5);
    }
  }
  function videoOff(i) {
    const s = screens[i];
    if (!s || !s.videoOn) return;
    s.videoOn = false;
    s.prog = -1;
    const pic = s.slides[s.slide] || s.slides[0];
    if (pic) s.fadeTo(pic.tex, pic.aspect, 0.5);
  }

  // the TV the camera goes into: z: how far into it (0..1); hold: seconds it waits half way out, for the next one.
  // want: the one pointed at, and its work
  const T = { z: 0, tile: -1, hold: 0, want: { tv: -1, tile: -1, brand: -1 }, boxes: "" };

  // ---- project room ----
  // E: 0 = the list, 1 = the room. k: the monitor that is the list's thumbnail (the one the frame grows from)
  // stage: its layout, if it has one of its own; far: how far along it the visitor was on leaving; zoom: the piece brought up close
  const C = { E: 0, ET: 0, index: -1, video: false, cx: 0, cxT: 0, k: 0, hover: null, tick: 0, pace: 1, R: 0, stage: null, far: 0, zoom: -1 };
  const open = { k: 0, pos: new THREE.Vector3(), rx: 0, ry: 0 }, at3 = new THREE.Vector3();
  const roomPos = new THREE.Vector3(), roomQ = new THREE.Quaternion(), orbit = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, "YXZ");
  const base0 = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), hub: new THREE.Vector3() }, turn3 = new THREE.Quaternion(); // the room's camera without the mouse
  const eye = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), tan: 1, dist: 1 }; // the room's camera at rest, for the words
  function slidePic(s, j) {
    const n = s.slideUrls.length;
    if (!n) return Promise.resolve(null);
    const k = ((j % n) + n) % n;
    if (s.slides[k]) return Promise.resolve(s.slides[k]);
    return still(s.slideUrls[k]).then((pic) => (s.slides[k] = pic)).catch(() => null);
  }
  function enterCase(m) {
    const s = screens[m.index];
    if (!s) return;
    if (s === ix && m.work >= 0) lookAt(m.work);
    C.index = m.index; C.video = !!m.video; C.ET = 1; C.cx = C.cxT = 0; C.k = 0; C.hover = null; C.zoom = -1;
    C.stage = stageOf(m.id);
    C.stage?.load();
    T.tile = m.work; T.hold = 0;
    const n = C.stage ? 1 : m.count; // (of the pictures in a ring)
    env.open(n, m.tint, m.id);
    for (let k = 0; k < n; k++) { // (it is the same screen: the same kind of pixel, in the same light)
      env.monitor(k).u.age.value = s.u.age.value;
      env.monitor(k).u.rimColor.value.copy(s.u.rimColor.value);
    }
    // monitor 0 is the screen the camera dives into: it starts on exactly what that screen shows
    const m0 = env.monitor(0);
    m0.film = !!m.film;
    if (s !== ix) m0.play.follow(s.play);
    if (s.showing && (s !== ix || s.videoOn || s.slides[s.slide])) m0.setTexture(s.showing, s.showingAspect);
    else slidePic(s, s.slide).then((pic) => { // opened before its still had loaded (a ?work= link)
      if (!pic || C.index !== m.index) return;
      if (!s.showing || s === ix) s.setTexture(pic.tex, pic.aspect); // the list's own load may have got there first
      m0.setTexture(s.showing, s.showingAspect);
    });
    // the others: the case video first (if any), then the stills, starting after the one on show
    const first = C.video ? 0 : s.slide + 1;
    for (let k = 1; k < n; k++) {
      const mon = env.monitor(k);
      slidePic(s, first + k - 1).then((pic) => pic && mon.setTexture(pic.tex, pic.aspect));
    }
    if (C.video && s.video && s.videoOn) m0.fadeTo(s.video.tex, s.video.aspect, 0.4);
  }
  function exitCase(next = -1) {
    if (C.ET === 0) return;
    C.ET = 0;
    if (next >= 0) { T.tile = next; T.hold = 1.6; } // (on to another of the TVs)
    // the monitor in front becomes the list's thumbnail again: the list takes over its picture
    C.k = Math.round(Math.min(env.count - 1, Math.max(0, C.cxT)));
    C.far = C.cx; C.zoom = -1;
    const s = screens[C.index], m = env.monitor(C.k);
    if (!s) return;
    if (s !== ix && m.film) s.play.follow(m.play);
    if (s.videoOn) { if (m.showing && m.showing !== s.video.tex) m.fadeTo(s.video.tex, s.video.aspect, 0.4); }
    else if (m.showing) {
      s.setTexture(m.showing, m.showingAspect);
      const j = Object.keys(s.slides).find((i) => s.slides[i]?.tex === m.showing);
      if (j !== undefined) s.slide = +j;
      s.slideT = 0;
    }
  }

  // ---- lens pass: edge aberration, vignette, fine grain; over the hero, an old film print (uFilm), and over the
  // project rooms and the brands' TVs most of it (uFx): the glow, the halation, the soft corners, the grain, half of the print ----
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera, quality.lean ? {} : { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); // (its glow)
  const tx = scenePass.getTextureNode("output");
  const glowLevels = quality.tier === "high" ? [[3, 0.3], [4, 0.36], [5.2, 0.34]] : [[3, 0.5], [4.6, 0.5]];
  /** a smooth read of a small mip */
  const soft = (st, lod) => {
    const o = vec2(0.7 * 2 ** lod).div(screenSize).toVar();
    const tap = (x, y) => tx.sample(st.add(o.mul(vec2(x, y)))).level(lod).rgb;
    return tap(1, 0.4).add(tap(-0.4, 1)).add(tap(-1, -0.4)).add(tap(0.4, -1)).mul(0.25);
  };
  /** the colours of an old print: deep shadows gone teal, warm creamy lights */
  const print = (c) => {
    const g = c.max(0).pow(1 / 2.2).toVar();
    const l = dot(g, vec3(0.3, 0.59, 0.11)).toVar();
    const x = g.mul(1.07);
    const s = mix(x, x.mul(x).mul(x.mul(-2).add(3)).clamp(0, 1.2), 0.36); // contrast
    const tint = mix(vec3(0.84, 1.03, 1.0), vec3(1.06, 1.0, 0.9), smoothstep(0.05, 0.5, l));
    const sat = mix(vec3(dot(s, vec3(0.3, 0.59, 0.11))), s, 0.94);
    return sat.mul(tint).add(vec3(0.012, 0.02, 0.018)).max(0).pow(2.2); // (its black is not quite black)
  };
  const uAb = uniform(0), /* (no colour fringes at the edges) */ uWords = uniform(0), uWordsTop = uniform(0.6);
  pipeline.outputNode = Fn(() => {
    const st = screenUV;
    const c = st.sub(0.5);
    const k = dot(c, c);
    // (not where a project's words are: the fringes would eat the letters)
    const clear = smoothstep(uWordsTop, uWordsTop.add(0.1), st.y).mul(uWords).mul(0.9).oneMinus().toVar();
    const off = c.mul(k).mul(uFx.mul(0.012).add(0.014)).mul(uAb).mul(clear).mul(uHero.mul(0.45).oneMinus()).mul(uTvs.mul(0.5).oneMinus());
    const lod = smoothstep(0.14, 0.5, k).mul(0.5).mul(max(uFilm, uFx.mul(clear))); // an old lens: soft towards the corners
    const raw = (quality.lean ? tx.sample(st) : tx.sample(st).level(0)).toVar(); // (a: none of it is a picture's: keepTrue in screen.js)
    const pure = smoothstep(0.3, 0.9, raw.a.oneMinus()).mul(uTrue).toVar();
    const col = (quality.lean ? raw.rgb : vec3(tx.sample(st.add(off)).level(lod).r, tx.sample(st).level(lod).g, tx.sample(st.sub(off)).level(lod).b)).toVar();
    // now and then, light leaking into the camera from the edges
    const leaked = () => {
      const leak = (x, y, wide, tall, speed, phase) => {
        const on = sin(time.mul(speed).add(phase)).mul(sin(time.mul(speed * 0.41).add(phase * 2))).max(0);
        return exp(abs(st.x.sub(x)).mul(-wide).sub(abs(st.y.sub(y)).mul(tall))).mul(on.mul(on));
      };
      return vec3(0.05, 0.015, 0.003).mul(leak(1, 0.75, 6, 2, 0.31, 1.1)).add(vec3(0.035, 0.014, 0.004).mul(leak(0, 0.1, 8, 2.4, 0.23, 4.2)));
    };
    if (quality.lean) If(uFilm.add(uFx).greaterThan(0.001), () => { // (no glow, and one print for all of it)
      If(uFilm.greaterThan(0.001), () => { col.addAssign(leaked()); });
      const made = print(col);
      col.assign(mix(col, mix(mix(col, made, 0.55), made, uFilm).mul(smoothstep(0.05, 0.5, k).mul(0.42).oneMinus()), max(uFilm, uFx)));
    }); else If(uFilm.add(uFx).greaterThan(0.001), () => {
      // the lights bloom, and burn a little red into the film around them
      const glow = vec3(0).toVar();
      for (const [l, w] of glowLevels) glow.addAssign(soft(st, l).mul(w));
      glow.mulAssign(clear.oneMinus().mul(0.75).oneMinus());
      const halation = max(dot(glow, vec3(0.4, 0.45, 0.15)).sub(0.05), 0).mul(vec3(0.34, 0.1, 0.03));
      const leaks = leaked();
      const corners = smoothstep(0.05, 0.5, k).mul(0.42).oneMinus().toVar();
      const film = print(mix(col, glow, 0.13).add(glow.mul(0.05)).add(halation).add(leaks));
      // in a room only what is bright glows (its blacks stay black), and it keeps more of its colours
      // (the light goes where there is room for it: what is already white stays a picture)
      const spill = glow.sub(0.05).max(0).mul(0.3).add(halation).mul(uTvs.mul(0.9).oneMinus()).mul(col.oneMinus().clamp(0.0, 1));
      const lit = mix(col, glow, uTvs.mul(-0.04).add(0.05)).add(spill).add(leaks.mul(0.7)).toVar();
      const room = mix(lit, print(lit), 0.55);
      col.assign(mix(col, mix(room, film, uFilm).mul(corners), max(uFilm, uFx)));
    });
    const vig = float(1).sub(smoothstep(0.1, 0.62, k).mul(0.42));
    // grain scales the light that is there (an added offset would turn the blacks milky in linear space)
    const old = max(uFilm, uFx.mul(0.8).mul(clear)), px = st.mul(screenSize), seed = vec2(17.13, 3.71);
    const fine = px.mul(0.5).add(time.mul(61).floor().mul(seed)), coarse = px.div(1.7).floor().add(time.mul(20).floor().mul(seed));
    const grain = quality.lean ? rand(mix(fine, coarse, step(0.3, old))).sub(0.5).mul(mix(float(0.07), float(0.24), old)) // (one or the other)
      : mix(rand(fine).sub(0.5).mul(0.07), rand(coarse).sub(0.5).mul(0.24), old);
    // the frame a project opens through, drawn as a travelling LED line
    const edge = abs(portalDistance());
    const led = () => color(PAL.green).mul(exp(edge.mul(-160)).mul(0.9).add(exp(edge.mul(-26)).mul(0.16)).mul(portal.rim));
    if (!quality.lean) return vec4(mix(col.mul(vig).mul(grain.add(1)), raw.rgb, pure).add(led()), 1);
    col.assign(mix(col.mul(vig.mul(grain.add(1))), raw.rgb, pure));
    If(portal.rim.greaterThan(0), () => { col.addAssign(led()); });
    return vec4(col, 1);
  })();

  // ---- state ----
  const S = { vT: 0, v: 0, vWas: 0, rest: 0, px: 0, py: 0, sx: 0, sy: 0, row: 0, slow: 0, at: 0, tune: -1, off: 0, rolls: 0, pull: 0, vB: 0, reduced: !!opts.reducedMotion };
  let last = performance.now(), statT = 0, frames = 0, cooldown = 1.5;

  function layout(dt) {
    // a ?work= link lands in the middle of the list: no rolling through everything above it
    S.rest = Math.abs(S.vT - S.vWas) < 0.002 ? S.rest + dt : 0;
    S.vWas = S.vT;
    S.v = S.reduced || (C.ET === 1 && Math.abs(S.vT - S.v) > 1) ? S.vT : damp(S.v, S.vT, 14, dt);
    S.sx = damp(S.sx, S.reduced ? 0 : S.px, 3.5, dt);
    S.sy = damp(S.sy, S.reduced ? 0 : S.py, 3.5, dt);
    const v = S.v;
    const aspect = width / height, portrait = aspect < 1;
    camera.fov = LIST_FOV; // a project room changes it, below
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tShrink = local(v, "shrink");
    const ts = easeInOut(tShrink), turn = local(v, "turn"), tvIn = smooth(0.2, 1, turn);

    // framing: "full" = the reel covers the viewport (letterboxed on portrait), "list" = screen in the arc
    const hFull = portrait ? ASPECT / aspect : Math.min(1, ASPECT / aspect) * 0.995;
    const hList = frameHeight(aspect);
    const dFull = hFull / (2 * tan);
    const dList = hList / (2 * tan);
    // (while the list goes by, the camera stands back: roll.js)
    const going = dt > 0 ? Math.min(1, Math.abs(S.v - S.vB) / dt * 0.55) : 0;
    S.vB = S.v;
    S.pull = damp(S.pull, S.reduced || C.E > 0 ? 0 : going * S.rolls * ts * (1 - turn), going > S.pull ? 7 : 4, dt);
    const d = THREE.MathUtils.lerp(dFull, dList, ts) + 0.34 * S.pull;
    const shiftX = portrait ? 0 : -hList * aspect * 0.085 * ts;
    // (on a tall view the picture sits above the middle, with room for its block under it; from the brands on, at 0.3 as before)
    const shiftY = (portrait ? -(0.5 - THREE.MathUtils.lerp(listPictureY(width, height), 0.3, tvIn)) : 0.0) * hList * ts;

    camera.position.set(shiftX + S.sx * 0.12 * ts, shiftY + S.sy * 0.08 * ts, d);
    camera.rotation.set(S.sy * 0.03, -S.sx * 0.042, 0);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    const inside = layoutHero(dt, v, aspect);

    // arc of screens
    const past = Math.max(0, beyond(v)); // (past the last one)
    const listed = screens.length - (ix ? 1 : 0), rolled = roll(v, listed); // (the index's screen comes after the listed ones)
    const held = S.rolls && rolled < listed - 1 ? dwell(rolled) : rolled;
    const r = held + past + past * past * 0.3;
    stepCases(dt, r);
    const show = smooth(0.3, 0.95, tShrink);
    drum.rotation.y = (-0.1 + S.sx * 0.1) * ts; // (it turns to the pointer)
    screens.forEach((s, i) => {
      const rel = i - r - (s === ix ? 0 : 1.2 * turn * turn); // (the last one leaves the way it came)
      const th = rel * DRUM_STEP * (0.6 + 0.4 * ts);
      s.mesh.position.set(0, -DRUM_R * Math.sin(th), DRUM_R * (Math.cos(th) - 1));
      s.mesh.rotation.x = th;
      const near = Math.abs(rel);
      if (S.rolls) { // (they wait further back, and only in the middle are they sharp)
        const away = smooth(0, 1, near) * ts * (1 - turn);
        s.mesh.position.z -= 1.0 * away;
        s.mesh.position.y -= (rel > 0 ? 0.24 : 0.12) * Math.sign(rel) * away;
      }
      s.u.grid.value = S.rolls * ts * 0.94 * smooth(0.06, 0.9, near) * (C.E > 0 && i === C.index ? 0 : 1);
      const vis = s === ix ? 0 : (i === 0 ? smooth(0.72, 0.96, inside) : show) * (1 - smooth(1.7, 2.6, near));
      s.u.opacity.value = vis;
      s.mesh.visible = vis > 0.002;
      // (on a phone, each is drawn once beforehand, unseen)
      const early = quality.lean && !s.drawn && settled && s.slides?.[0] && !s.mesh.visible && idle() && !screens.some((o) => o.early);
      s.early = early;
      s.mesh.frustumCulled = !early;
      if (early) s.mesh.visible = s.drawn = true;
      s.u.active.value = i === 0 && ts < 0.5 ? 1 : 1 - smooth(0.2, 0.8, near) * ts;
      s.u.bend.value = SHAPE.bend * ts;
      s.u.bulge.value = SHAPE.bulge * ts;
      s.u.radius.value = THREE.MathUtils.lerp(0.004, SHAPE.radius, ts);
      s.focus(ts * (1 - smooth(0.0, 0.6, near)));
      const age = listed > 1 ? Math.min(2, (i / (listed - 1)) * 2) : 0, k0 = Math.min(1, Math.floor(age));
      s.u.rimColor.value.copy(rims[k0]).lerp(rims[k0 + 1], age - k0);
      s.u.age.value = age;
    });

    // the screens behind them go by much slower than they do
    S.at = r;
    // (past the list they speed up, then the camera slows down to land at the computer's foot)
    const down = Math.min(rolled, listed - 1);
    S.era = Math.min(5, down + turn * 0.35 + past);
    const { brands } = PACE, list = -0.5 * (1 - ts) + down * PACE.list + drop(v), GAIN = 0.64, fall = (p) => list + p * brands / FASTER + p * p * GAIN, view = tower.view(aspect), P0 = 1.3;
    S.edge = 5.6 + LONGER + 0.78 * view;
    S.foot = S.edge + 0.8 * view;
    if (past < P0) S.row = fall(past);
    else {
      const k = Math.min(1, (past - P0) / (LAND - P0)), q = k * k, c = q * k;
      S.row = fall(P0) * (2 * c - 3 * q + 1) + (brands / FASTER + 2 * GAIN * P0) * (LAND - P0) * (c - 2 * q + k) + S.foot * (3 * q - 2 * c);
    }
    S.slow = S.reduced || quality.touch || tShrink <= 0 || Math.abs(S.row - S.slow) > 9 ? S.row : damp(S.slow, S.row, 3.2 + 3 * Math.max(turn, smooth(0.3, 1.3, past)), dt); // it drifts after the scroll (under a finger, it goes right with it)
    if (past < ARRIVE) S.slow = Math.min(S.slow, fall(ARRIVE));
    uTower.value = tower.ready && tower.warm ? smooth(0, 0.3, tShrink) : 0;
    uTall.value = portrait ? 1 : 0;
    tower.veil = quality.lean ? smooth(0.25, 1, turn) * (1 - smooth(0.45, 1.2, past)) : 0; // (a phone's view has little room: the brands have it to themselves)
    uFog.value = tower.veil > 0.995 ? 1 : 0;

    dust.rotation.y = Math.sin(performance.now() * 0.00004) * 0.08;
    dust.position.y = v * 0.35;
    dust.material.color.copy(rims[0]).lerp(white, smooth(0.3, 2, r)); // the hero's dust, thinning out
    dust.material.opacity = (tower.ready ? 0.5 - 0.38 * smooth(0, 3, r) : 0.55) * (1 - 0.85 * uWall.value) * (1 - uHero.value); // clean, dark sets

    layoutEnd(dt, v, aspect, portrait);
    uNear.value = Math.max(uNear.value, 0.7 * tvIn);
    const down0 = tower.pose({ row: S.slow, aspect, sx: S.sx, sy: S.sy, loose: 1.7 - 0.7 * tvIn, trunk: J });

    // ---- into / out of a TV of the index ----
    const tv = C.index >= 0 && screens[C.index] === ix;
    T.hold = C.E > 0 ? T.hold : Math.max(0, T.hold - dt);
    const zGoal = tv && (C.ET === 1 || C.E > 0) ? 1 : T.hold > 0 ? 0.55 : 0;
    if (S.reduced || !tvs.ready) T.z = zGoal;
    else T.z = zGoal > T.z ? Math.min(zGoal, T.z + dt * C.pace / DIVE_S) : Math.max(zGoal, T.z - dt * C.pace / DIVE_S);
    const before = C.E > 0 || tvs.aim(T.z > 0 ? T.tile : -1, dt, S.reduced);
    if (T.z <= 0 || T.want.tv >= 0) { // (the one it comes out of stays on until it is out)
      tvs.feature(T.want);
      if (T.want.tile >= 0) lookAt(T.want.tile);
    }

    // ---- into / out of the project room ----
    const eGoal = C.ET === 1 && (!tv || !tvs.ready || (T.z >= 1 && before)) ? 1 : 0;
    const wasE = C.E;
    if (S.reduced) C.E = eGoal; // (the page fades it in)
    C.E = eGoal > C.E ? Math.min(eGoal, C.E + dt * C.pace / OPEN_S) : Math.max(eGoal, C.E - dt * C.pace / (CLOSE_S + (C.stage ? 0.35 * Math.min(1, C.far) : 0)));
    if (wasE > 0 && C.E <= 0 && C.ET === 0) onClosed(); // (the frame has shut on the list: the page brings its words back)
    C.R = C.ET > 0 && C.E > 0.4 ? Math.min(1, C.R + dt * C.pace / 0.8) : Math.max(0, C.R - dt * C.pace / 0.2);
    const opening = C.E > 0 && C.E < 1;
    for (const s of screens) s.u.clip.value = opening ? -1 : 0;
    env.group.visible = C.E > 0;
    drum.visible = C.E < 1;
    portal.rim.value = 0;
    if (ix) tvs.follow(ix, ix.work === tvs.tile && (ix.videoOn || !!ix.slides[ix.slide]), dt);
    uTvs.value = tvIn * (1 - smooth(0, 0.7, past));
    const seen = tvs.layout(dt, { on: C.E < 1 && v > at("turn") - (quality.lean ? 0 : 0.3) && past < 1.4 && uTower.value > 0, eye: down0, camera, far: d, veil: 0.8 - 1.25 * (v - at("turn")) / (at("turn", 1) - at("turn")), late: 0.5 * (1 - smooth(0, 0.5, turn)), dive: easeInOut(T.z), yaw: drum.rotation.y, cut: opening, calm: S.reduced, px: S.sx, py: S.sy });
    tower.guests = tvs.lamps;
    if (seen && T.z < 0.3) {
      const boxes = tvs.boxes(camera, width, height), what = boxes.join();
      if (what !== T.boxes) { T.boxes = what; onTvs(boxes); }
    }
    uWords.value = C.R; uWordsTop.value = portrait ? 0.4 : 0.6;
    uRoom.value = C.E > 0 ? 1 : 0;
    uFx.value = Math.max(easeInOut(C.E), 0.72 * uTvs.value, 0.4 * M.heat * (0.4 + 0.6 * M.unrest) * (1 - uHero.value));
    uTrue.value = easeInOut(C.E);
    if (C.E >= 1) uTower.value = 0;
    words.group.visible = false;
    for (const id in stages) stages[id].group.visible = C.E > 0 && C.stage === stages[id];
    if (C.E <= 0) return;

    const t = easeInOut(C.E);
    // (leaving from far down the room, the camera rushes back up it)
    if (C.stage && C.ET === 0) C.cx = Math.min(C.cx, C.far * easeInOut(smooth(0.42, 1, C.E)));
    else C.cx = S.reduced ? C.cxT : damp(C.cx, C.cxT, C.stage ? 3.1 : 7, dt);
    const lerp = THREE.MathUtils.lerp;
    // dolly zoom: the lens widens and the camera comes closer by as much, so the picture keeps its size
    // while the room stretches away behind it
    roomPose(roomFov(aspect), hList, aspect, portrait);
    eye.pos.copy(roomPos); eye.quat.copy(roomQ);
    const full = roomPos.z;
    eye.tan = Math.tan(THREE.MathUtils.degToRad(roomFov(aspect) / 2));
    eye.dist = full * (1 - TEXT_NEAR);
    camera.fov = lerp(LIST_FOV, roomFov(aspect), t);
    camera.updateProjectionMatrix();
    const tanNow = roomPose(camera.fov, hList, aspect, portrait);
    camera.position.z = roomPos.z;
    const stage = C.stage, cx = stage ? 0 : C.cx, away = stage ? C.cx : 0;
    base0.pos.copy(roomPos); base0.quat.copy(roomQ); base0.hub.set(0, 0, ORBIT_Z);
    if (away > 0) stage.pose(away, { pos: roomPos, quat: roomQ, hub: base0.hub.clone() }, aspect, tanNow, base0);
    // the mouse swings that whole pose around the picture on show, which stands at the origin: it stays where
    // it is on screen and turns, while the room goes round it
    const less = (1 - 0.3 * Math.min(1, away)) * (1 - 0.8 * (stage?.near ?? 0));
    orbit.setFromEuler(eul.set(S.sy * ORBIT_PITCH * less, S.sx * ORBIT_YAW * less, 0));
    if (away > 0) { eul.setFromQuaternion(base0.quat); eul.set(0, eul.y, 0); turn3.setFromEuler(eul); orbit.premultiply(turn3).multiply(turn3.conjugate()); }
    camera.position.lerp(roomPos.copy(base0.pos).sub(base0.hub).applyQuaternion(orbit).add(base0.hub), t);
    camera.quaternion.slerp(roomQ.copy(base0.quat).premultiply(orbit), t);
    camera.updateMatrixWorld();
    words.layout(C.R * (1 - smooth(0.04, 0.3, away)), eye);
    uWords.value = C.R * (1 - smooth(0.04, 0.3, away));
    const lead = stage ? stage.lead(away) : null, travel = Math.max(0, full - base0.pos.z);
    if (stage) {
      ray.setFromCamera(ndc.set(S.px, S.py), camera);
      stage.layout(dt, { cx: away, rest: base0, aspect, tan: tanNow, height, ray: quality.touch ? null : ray.ray, zoom: C.zoom, calm: S.reduced, on: !opening });
    }
    // the piece that opens live: the page hangs its button on it
    const live = stage && !opening ? stage.liveBox(camera, width, height) : "";
    if (live !== C.live) onLive(C.live = live);
    if (!opening) { env.layout(dt, cx, null, portrait, S.reduced, lead, travel); portal.half.value.set(10, 10); return; }

    // the thumbnail: monitor k of the room stands in for it, exactly where the list has it
    const thumb = screens[C.index]?.mesh;
    open.t = t; open.k = C.k; open.pos.set(0, 0, 0); open.rx = open.ry = 0;
    if (thumb) {
      open.pos.copy(thumb.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, drum.rotation.y).multiplyScalar(1 - t);
      open.rx = thumb.rotation.x * (1 - t);
      open.ry = drum.rotation.y * (1 - t);
      thumb.visible = false;
    }
    env.layout(dt, cx, open, portrait, S.reduced, lead, travel);

    // the frame: from the edge of that picture to beyond the view
    const tf = easeInOut(Math.min(1, C.E / FRAME_PART));
    const m = env.monitor(C.k).mesh;
    at3.copy(m.position).applyMatrix4(camera.matrixWorldInverse);
    const h = 0.5 / (2 * tanNow * Math.max(0.1, -at3.z));
    at3.applyMatrix4(camera.projectionMatrix);
    portal.centre.value.set(at3.x * 0.5 * aspect * (1 - tf), -at3.y * 0.5 * (1 - tf));
    portal.half.value.set(lerp(h * ASPECT * 0.99, aspect / 2 + 0.08, tf), lerp(h * 0.99, 0.58, tf));
    portal.radius.value = 0.09 * h;
    portal.rim.value = 0.5 * smooth(0, 0.12, C.E) * (1 - smooth(0.75, 1, tf));
  }

  /** the room's camera through a lens of `fov`, the mouse at rest: roomPos, roomQ. Returns tan(fov / 2) */
  function roomPose(fov, h, aspect, portrait) {
    const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const d = h / (2 * tan), y = roomPictureY(aspect);
    // the picture sits above the middle, over the words: the camera goes down, or on portrait (where that
    // would take it under the floor) tilts down
    if (portrait) {
      roomPos.set(0, 0.12, d);
      roomQ.setFromEuler(eul.set(-Math.atan(y * tan) - Math.atan(0.12 / d), 0, 0));
    } else {
      roomPos.set(0, -y * h / 2, d);
      roomQ.identity();
    }
    return tan;
  }

  // what the pointer is on in the room: { k: a monitor (its index) or -1, text: the words?, link: an address? }
  function pick(px, py) {
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc.set(px, py), camera);
    const front = env.monitor(Math.round(Math.min(env.count - 1, Math.max(0, C.cx))));
    if (front.play.want) {
      const at = front.meet(ray.ray);
      if (at && Math.hypot(at.x - front.play.home.x, at.y - front.play.home.y) < front.play.u.r.value * 1.9) return { k: Math.round(C.cx), play: true, box: front.box(camera, width, height) };
    }
    const w = words.pick(ray);
    if (C.stage && !w) {
      const it = C.stage.pick(ray.ray, Math.round(C.cx), C.zoom, camera, width, height);
      if (it) return { k: -1, ...it };
    }
    return w ? { k: -1, text: true, link: w.link } : { k: env.pick(ray), text: false, link: null };
  }
  function hover() {
    if (++C.tick % 6) return;
    if (C.ET !== 1 || C.E < 0.6) {
      const on = C.E <= 0 && !!listPlay(S.px, S.py);
      if (on !== C.onPlay) onPick({ hover: true, list: true, play: C.onPlay = on });
      return;
    }
    const p = pick(S.px, S.py), key = `${p.k}${p.text}${p.link}${p.play}${p.piece}`;
    if (key !== C.hover) { C.hover = key; onPick({ hover: true, ...p }); }
  }

  // how sharp it is goes by the frame in the middle of each second: the odd slow one (a shader being built) is no reason to change it
  const times = [];
  let ceiling = Infinity, raised = -99, clock = 0, drops = 0, slowest = 0, was = { dpr: 0, usual: 0 };
  function adapt(dt) {
    statT += dt; frames++; cooldown -= dt; clock += dt;
    times.push(dt);
    if (statT < 1) return;
    const fps = frames / statT, usual = 1 / times.sort((a, b) => a - b)[times.length >> 1];
    const cap = Math.min(quality.dprMax, deviceDpr, ceiling);
    // (a change holds the view up for a moment: on a phone it waits until nothing moves, unless it is really slow)
    if (cooldown <= 0 && (idle() || usual < 30)) {
      if (usual >= 48) drops = 0;
      if (drops > 1 && usual < was.usual * 1.15) { // (fewer pixels do not make it faster: a phone that saves its battery, say. It may as well be sharp)
        curDpr = was.dpr; drops = 0; cooldown = 30; ceiling = Infinity;
        renderer.setPixelRatio(curDpr);
      } else if (usual < 48 && curDpr > quality.dprMin) {
        if (!drops++) was = { dpr: curDpr, usual };
        curDpr = Math.max(quality.dprMin, curDpr - (usual < 36 ? 0.3 : 0.15)); cooldown = 2;
        if (clock - raised < 9 || (quality.lean && clock > 15)) ceiling = curDpr; // (it had only just gone up: that was too much for it. A phone, once all has loaded, stays there)
        renderer.setPixelRatio(curDpr);
      } else if (usual > 57 && curDpr < cap) { curDpr = Math.min(cap, curDpr + (quality.lean ? 0.3 : 0.1)); cooldown = 4; raised = clock; renderer.setPixelRatio(curDpr); }
    }
    onStats({ fps: Math.round(fps), slow: Math.round(slowest), tris: renderer.info.render.triangles, dpr: +curDpr.toFixed(2), backend, tier: quality.tier });
    statT = 0; frames = 0; times.length = 0; slowest = 0;
  }

  // On a phone, the first time something is drawn would hold the view up for as long as its shaders take to build (a second,
  // for the larger things). This has them built meanwhile, a few at a time between frames: what `object` shows, as seen in
  // `into` by `view`. The frames that then draw it, unseen, only have to send it to the GPU.
  async function build(object, { into = scenePass.renderTarget, view = camera, world = scene } = {}) {
    const was = renderer.getRenderTarget(), seen = object.visible, culled = [];
    object.visible = true;
    object.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    renderer.setRenderTarget(into);
    const done = renderer.compileAsync(object, view, world); // (it takes note of what there is right away)
    renderer.setRenderTarget(was);
    object.visible = seen;
    for (const o of culled) o.frustumCulled = true;
    await done.catch((e) => console.warn("shaders", e));
  }
  if (quality.lean) tower.build = tvs.build = build;
  /** the same for the computer and its wall */
  async function buildEnd() {
    const g = wall.group, was = [g.visible, core.group.visible];
    g.visible = core.group.visible = true;
    wall.show(true, true);
    const done = build(g);
    [g.visible, core.group.visible] = was;
    await done;
    W.built = true;
  }

  // the page covers it until what it opens on can be seen: the hero or, through a link, the list
  let unveiled = 0;
  function opening() {
    if (unveiled > 3) return;
    const there = S.vT < at("dive", 0.8) ? hero.ready || hero.failed : tower.ready || tower.failed;
    if (there && ++unveiled > 3) onOpening(1);
  }

  function loop() {
    const now = performance.now();
    if (now - last < (quality.rest || 0)) return; // (a phone's screen that asks for 120 frames a second gets 60 of them, and stays cool)
    const dt = Math.min(0.1, (now - last) / 1000);
    slowest = Math.max(slowest, now - last);
    renderer.setRenderTarget(null); // (shaders that are being built meanwhile leave another: build)
    last = now;
    layout(dt);
    stir(dt);
    layoutPixels(dt);
    hover();
    // (its first frames are drawn unseen, during the hero, so that its shaders are ready)
    tower.shown = uTower.value > 0.001;
    if (tower.ready && (uTower.value > 0.001 || !tower.warm)) { tower.reduced = S.reduced; tower.resize(width, height); tower.render(renderer, { row: S.slow, at: S.era, sx: S.sx, sy: S.sy }); }
    if (!quality.lean) scenePass.renderTarget.texture.mipmapsAutoUpdate = uFilm.value + uFx.value > 0.001; // only the hero, the rooms and the TVs glow
    pipeline.render();
    opening();
    adapt(dt);
  }
  renderer.setAnimationLoop(loop);

  return {
    backend,
    debug: { quality, screens, env, renderer, scene, pipeline, wall, core, hero, tower, tvs, camera },
    handle(m) {
      switch (m.type) {
        case "input": S.vT = m.scroll; S.rolls = m.rolls ? 1 : 0; S.px = quality.touch ? 0 : m.px; S.py = quality.touch ? 0 : m.py; // (a finger is there to scroll: nothing leans after it)
          S.reduced = m.reduced; C.cxT = m.cx ?? 0; S.tune = m.tune ?? -1; S.off = m.off || 0; break;
        case "feature": T.want = m; break;
        case "tvs-drop": tvs.setDrop(m); break;
        case "brands": tvs.setBrands(m.bitmap, m.n, m.now); break;
        case "brand": tvs.setBrand(m.tv, m.brand); break;
        case "enter": enterCase(m); break;
        case "exit": exitCase(m.next); break;
        case "words": words.set(m); break;
        case "card": wall.setPage(CARD_PAGE, m.bitmap, m.box, null); break;
        case "posters": looks = m.pages.map(({ led, liquid }) => ({ led, liquid })); m.pages.forEach((p, k) => wall.setPage(k, p.bitmap, p.box, p.win, null, p.duo)); if (m.start) wall.setPage(START_PAGE, m.start.bitmap, m.start.box, null, m.start.spot); break;
        case "pick":
          if (C.ET === 1) onPick(pick(m.px, m.py));
          else { const box = listPlay(m.px, m.py); onPick({ list: true, play: !!box, box }); }
          break;
        case "frame": onFrame(m); break;
        case "piece": if (C.stage) C.stage.frame(m.piece, m.frame, m.prog); else m.frame.close?.(); break;
        case "zoom": C.zoom = m.piece; break;
        case "video-off": videoOff(m.screen); break;
        case "resize":
          width = m.width; height = m.height; deviceDpr = m.dpr;
          curDpr = Math.min(curDpr, quality.dprMax, deviceDpr);
          renderer.setPixelRatio(curDpr);
          renderer.setSize(width, height, false);
          break;
        // ?debug only, from the console: __post({ type: "lose-gpu" }) tries the recovery, "pace" slows the frame
        case "lose-gpu": renderer.backend.device?.destroy(); renderer.onDeviceLost({ api: backend, message: "test" }); break;
        case "pace": C.pace = m.value; break;
        case "power-cut": tower.fail(); break;
        case "cases": setCases(m.cases); break;
        case "tap": // anywhere; at the end: the jar gets a shock, the wall does one thing or another, the floor carries a wave
          if (!W.on) { shock(m.px, m.py); break; }
          ray.setFromCamera(ndc.set(m.px, m.py), camera);
          if (core.ready && core.aim(ray.ray) > 0.2) { core.zap(); wall.surge(); wall.splash(0, PLACE.x, PLACE.z); if (!S.reduced) M.jolt = 0; }
          else if (wall.hit(ray.ray, tapAt)) press(tapAt.c, tapAt.r);
          else { const spot = wall.floorAt(ray.ray); if (spot) wall.splash(1, spot.x, spot.z, 1.2); }
          break;
        case "press": if (W.on) press(10.5, 2.5); break; // (with the keyboard)
        case "visibility": renderer.setAnimationLoop(m.hidden ? null : (last = performance.now(), loop)); break;
      }
    },
  };
}
