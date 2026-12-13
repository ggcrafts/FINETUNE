// FineTune V5 lab — the reel source. Plays a playlist of clips in two <video> elements (the next one
// is always preloaded, so the cut is seamless) and hands every decoded frame to the renderer as a
// VideoFrame (or an ImageBitmap where VideoFrame is missing). Audio stays on the page: "sound on"
// simply unmutes the playing element.
//
// The clips open and close on a fade through black: each one starts `head` seconds in and is cut `tail` seconds before its
// end, at the frame, once the next one is ready to show, so the loop goes from picture to picture. Until the first frame of
// video there is a still; a clip that fails to load is skipped, and if all fail the still stays.

/** sources: [{ src, head, tail }] (seconds). still: a picture to show first. thrift: the film stops while no one looks at it (with the sound off).
 *  probe: log how bright the frames on both sides of each cut are (?debug) */
export function createReel(sources, { onFrame, thrift = false, still = "", probe = false }) {
  const host = document.createElement("div");
  host.className = "reel-src";
  host.setAttribute("aria-hidden", "true");
  document.body.append(host);

  const n = sources.length;
  const make = () => {
    const v = document.createElement("video");
    Object.assign(v, { muted: true, playsInline: true, preload: "auto", crossOrigin: "anonymous" });
    v.setAttribute("playsinline", "");
    if (still) v.poster = still; // (the page without 3D shows the elements themselves)
    host.append(v);
    return v;
  };
  const els = [make(), make()];
  let cur = 0, muted = true, paused = false, wanted = true, every = 1, count = 0, sent = 0;
  const failed = new Set();
  const hasVF = typeof VideoFrame === "function";
  const hasRVFC = "requestVideoFrameCallback" in HTMLVideoElement.prototype;
  const clip = (el) => sources[el._i % n];
  // (the clip after next is fetched this long before the cut to it, not as soon as the cut before: a visit that stays a few
  //  seconds downloads only the clips it plays)
  const LEAD = 3;
  let later = null; // [element, clip]: the load that waits for that

  /** element `el` takes clip `i` (or the first after it that has not failed) */
  function load(el, i) {
    if (failed.size >= n) return;
    while (failed.has(i % n)) i++;
    el._i = i; el._headed = false;
    el.src = sources[i % n].src;
    el.load();
  }
  for (const el of els) {
    el.addEventListener("loadedmetadata", () => {
      const head = clip(el).head || 0;
      if (head > 0) el.currentTime = head; else el._headed = true;
    });
    el.addEventListener("seeked", () => { el._headed = true; });
    el.addEventListener("error", () => {
      if (el._i === undefined || !el.getAttribute("src")) return;
      failed.add(el._i % n);
      if (failed.size >= n) { els.forEach((e) => e.pause()); return; } // (the still stays)
      if (el === els[cur]) advance(true); else load(el, els[cur]._i + 1);
    });
    el.addEventListener("ended", () => { if (el === els[cur]) advance(true); });
  }
  load(els[0], 0);
  load(els[1], 1);

  /** the other element is ready to be cut to: its first picture is decoded, at its head */
  const ready = (el) => el._headed && el.readyState >= 2 && !el.seeking;
  const inTail = (el, time) => { const d = el.duration, tail = clip(el).tail || 0; return tail > 0 && Number.isFinite(d) && d - time <= tail; };

  async function grab(el) {
    if (!wanted || el.readyState < 2 || count++ % every) return;
    try {
      if (probe) measure(el);
      const frame = hasVF ? new VideoFrame(el, { timestamp: el.currentTime * 1e6 }) : await createImageBitmap(el);
      sent++;
      onFrame(frame);
    } catch { /* frame not ready (e.g. during a source switch) */ }
  }

  /** each frame of the playing clip: into its tail, the cut to the next one (if that is not ready, the last picture holds) */
  function onTime(el, time) {
    if (later && (!Number.isFinite(el.duration) || el.duration - (clip(el).tail || 0) - time <= LEAD)) { const [o, i] = later; later = null; load(o, i); }
    if (inTail(el, time)) { if (ready(els[1 - cur])) advance(false); return; }
    grab(el);
  }
  function watch(el) {
    const gen = (el._gen = (el._gen || 0) + 1); // one frame loop per element at a time
    const alive = () => el === els[cur] && el._gen === gen;
    if (hasRVFC) {
      const tick = (_, meta) => { if (alive()) { onTime(el, meta?.mediaTime ?? el.currentTime); el.requestVideoFrameCallback(tick); } };
      el.requestVideoFrameCallback(tick);
    } else {
      const tick = () => { if (alive()) { if (!el.paused) onTime(el, el.currentTime); requestAnimationFrame(tick); } };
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

  /** to the next clip; ended: the one playing has stopped by itself (or failed) */
  function advance(ended) {
    if (failed.size >= n) return;
    if (later) { const [o, i] = later; later = null; load(o, i); } // (the clip it goes to had not been fetched yet)
    const old = els[cur], next = els[1 - cur];
    if (probe) cutAt = { from: old.src.split("/").pop(), to: next.src.split("/").pop(), before: lastY };
    cur = 1 - cur;
    if (!ended) old.pause();
    playCurrent();
    later = [old, next._i + 1]; // the one that just played preloads the clip after next, LEAD s before it is needed (onTime)
  }

  // ?debug: how bright the last picture sent before a cut and the first sent after it are (16..235, as a video measures it; 16 is black)
  let eye = null, lastY = -1, cutAt = null;
  function measure(el) {
    eye ||= Object.assign(document.createElement("canvas"), { width: 64, height: 36 }).getContext("2d", { willReadFrequently: true });
    try {
      eye.drawImage(el, 0, 0, 64, 36);
      const d = eye.getImageData(0, 0, 64, 36).data;
      let y = 0;
      for (let i = 0; i < d.length; i += 4) y += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      lastY = Math.round(16 + (y / (d.length / 4)) * (219 / 255));
    } catch { lastY = -1; }
    if (!cutAt) return;
    const row = { ...cutAt, after: lastY };
    cutAt = null;
    (globalThis.__reelCuts ||= []).push(row);
    console.info("reel cut", row.from, "→", row.to, "luma", row.before, row.after);
  }

  playCurrent();

  // the still, until the first picture of the video (the renderer keeps it if no clip can play)
  if (still) {
    fetch(still).then((r) => (r.ok ? r.blob() : Promise.reject())).then(createImageBitmap)
      .then((bitmap) => { if (!sent) onFrame(bitmap, true); else bitmap.close(); }, () => {});
  }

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
    setEvery(k) { every = k; },
    setPaused(p) { paused = p; if (p) els[cur].pause(); else els[cur].play().catch(() => {}); },
    element: () => els[cur],
  };
}
