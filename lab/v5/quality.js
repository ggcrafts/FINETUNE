// FineTune V5 lab — quality profile, chosen once on the page and sent to the renderer.
// "high" for desktops, "medium" for tablets and small computers, "phone" for phones, however strong they say they are.
// The renderer then adapts the pixel ratio live from measured frame times (see scene.js).

const PROFILES = {
  high: { tier: "high", dprMax: 1.75, dprMin: 0.85, antialias: true, particles: 520, aberration: true, widest: 2048 },
  medium: { tier: "medium", dprMax: 1.25, dprMin: 0.7, antialias: false, particles: 220, aberration: false, widest: 1280, mirror: 2 },
  // (dpr: what it starts at; lean: no glow in the lens, fewer reads of every blurry thing; map: the models' textures, pixels, at most; mirror: a floor's
  // reflection is drawn every so many frames; look: how long between two looks at a film for its colours, ms; rest: the least time between two frames, ms)
  phone: { tier: "phone", dprMax: 1.6, dpr: 1.3, dprMin: 0.75, antialias: false, particles: 80, aberration: false, widest: 768, lean: true, rest: 10, map: 1024, mirror: 2, look: 300 },
};

export function pickQuality(params = new URLSearchParams(location.search)) {
  const coarse = matchMedia("(pointer: coarse)").matches, touch = coarse && matchMedia("(hover: none)").matches; // touch: no pointer to follow
  const forced = params.get("q");
  if (forced && PROFILES[forced]) return { ...PROFILES[forced], touch };
  const memory = navigator.deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  const small = Math.min(screen.width, screen.height) < 600;
  const tier = coarse && small ? "phone" : memory <= 4 || cores <= 4 || touch ? "medium" : "high";
  return { ...PROFILES[tier], touch };
}

let reduce = null;
/** less motion, please: the visitor's setting, or ?calm in the address (to see here what those visitors get). For the page only
 *  (the renderer is told by it); the query is made once, on the first ask */
export function calm() {
  reduce ??= { asked: new URLSearchParams(location.search).has("calm"), query: matchMedia("(prefers-reduced-motion: reduce)") };
  return reduce.asked || reduce.query.matches;
}

/** has a mirror (a reflector node) drawn only every `n` frames: what is in it is blurred, and one frame old at the most or so */
export function sparing(refl, n = 1, without = () => []) {
  const base = refl.reflector, draw = base.updateBefore;
  let k = 0;
  if (n > 1) base.updateBefore = function (frame) {
    if (this.hasOutput && k++ % n) return;
    const off = without().filter((o) => o.visible);
    for (const o of off) o.visible = false;
    const result = draw.call(this, frame);
    for (const o of off) o.visible = true;
    return result;
  };
  return refl;
}
