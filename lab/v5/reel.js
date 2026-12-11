// FineTune V5 lab — the reel source. Plays a playlist of clips in two <video> elements (the next one
// is always preloaded, so the cut is seamless) and hands every decoded frame to the renderer as a
// VideoFrame (or an ImageBitmap where VideoFrame is missing). Audio stays on the page: "sound on"
// simply unmutes the playing element.

/** thrift: the film stops while no one looks at it (with the sound off) */
export function createReel(sources, { onFrame, thrift = false }) {
  const host = document.createElement("div");
  host.className = "reel-src";
  host.setAttribute("aria-hidden", "true");
  document.body.append(host);

  const make = () => {
    const v = document.createElement("video");
    Object.assign(v, { muted: true, playsInline: true, preload: "auto", crossOrigin: "anonymous" });
    v.setAttribute("playsinline", "");
    host.append(v);
    return v;
  };
  const els = [make(), make()];
  let cur = 0, idx = 0, muted = true, paused = false, wanted = true, every = 1, count = 0;
  const hasVF = typeof VideoFrame === "function";
  const hasRVFC = "requestVideoFrameCallback" in HTMLVideoElement.prototype;

  const load = (el, i) => { el.src = sources[i % sources.length]; el.load(); };
  load(els[0], 0);
  load(els[1], 1);

  async function grab(el) {
    if (!wanted || el.readyState < 2 || count++ % every) return;
    try {
      const frame = hasVF ? new VideoFrame(el, { timestamp: el.currentTime * 1e6 }) : await createImageBitmap(el);
      onFrame(frame);
    } catch { /* frame not ready (e.g. during a source switch) */ }
  }

  function watch(el) {
    const gen = (el._gen = (el._gen || 0) + 1); // one frame loop per element at a time
    const alive = () => el === els[cur] && el._gen === gen;
    if (hasRVFC) {
      const tick = () => { if (alive()) { grab(el); el.requestVideoFrameCallback(tick); } };
      el.requestVideoFrameCallback(tick);
    } else {
      const tick = () => { if (alive()) { if (!el.paused) grab(el); requestAnimationFrame(tick); } };
      requestAnimationFrame(tick);
    }
  }

  function playCurrent() {
    const el = els[cur];
    els.forEach((e) => e.toggleAttribute("data-on", e === el)); // the no-WebGL fallback shows this one
    el.muted = muted;
    if (!paused && (wanted || !thrift || !muted)) el.play().catch(() => {});
    watch(el);
  }

  for (const el of els) {
    el.addEventListener("ended", () => {
      if (el !== els[cur]) return;
      idx++;
      cur = 1 - cur;
      playCurrent();
      load(el, idx + 1); // the one that just ended now preloads the clip after next
    });
  }
  playCurrent();

  return {
    get muted() { return muted; },
    setMuted(m) { muted = m; els[cur].muted = m; if (!m) els[cur].play().catch(() => {}); },
    /** stop sending frames (reel off screen / tab hidden) without stopping playback */
    setWanted(w) {
      if (w === wanted) return;
      wanted = w;
      if (thrift && !paused && muted) { if (w) els[cur].play().catch(() => {}); else els[cur].pause(); }
    },
    /** send only one in `n` frames */
    setEvery(n) { every = n; },
    setPaused(p) { paused = p; if (p) els[cur].pause(); else els[cur].play().catch(() => {}); },
    element: () => els[cur],
  };
}
