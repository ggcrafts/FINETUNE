// FineTune V5 lab — the video of the case in focus. One <video> for all cases: only the active case
// decodes (so mobile never runs more than two decoders: this and the reel), and its frames go to that
// case's screen. (Another one plays the skills' clips for the LED wall.) It starts a moment after a case settles, so a fast scroll past it decodes nothing.

export function createCaseVideo({ onFrame, onStop = () => {}, settle = 350 }) {
  const el = document.createElement("video");
  Object.assign(el, { muted: true, loop: true, playsInline: true, preload: "auto", crossOrigin: "anonymous" });
  el.setAttribute("playsinline", "");
  (document.querySelector(".reel-src") ?? document.body).append(el); // off-screen: loose in the page it would widen it on phones

  const hasVF = typeof VideoFrame === "function";
  let screen = -1, gen = 0, timer = 0, wanted = true;

  async function grab() {
    if (!wanted || el.readyState < 2) return;
    try {
      onFrame(screen, hasVF ? new VideoFrame(el, { timestamp: el.currentTime * 1e6 }) : await createImageBitmap(el), el.duration > 0 ? el.currentTime / el.duration : -1);
    } catch { /* not ready during a source switch */ }
  }
  function watch() {
    const g = ++gen;
    if ("requestVideoFrameCallback" in el) {
      const tick = () => { if (g === gen) { grab(); el.requestVideoFrameCallback(tick); } };
      el.requestVideoFrameCallback(tick);
    } else {
      const tick = () => { if (g === gen) { if (!el.paused) grab(); requestAnimationFrame(tick); } };
      requestAnimationFrame(tick);
    }
  }
  function stop() {
    clearTimeout(timer);
    if (screen < 0) return;
    gen++;
    el.pause();
    onStop(screen);
    screen = -1;
  }

  return {
    /** focus a case: play `src` on screen `i` after a short settle, or stop when there is no src */
    focus(i, src) {
      if (i === screen && src) return;
      stop();
      if (!src) return;
      timer = setTimeout(() => {
        screen = i;
        if (el.src !== src) el.src = src;
        el.play().catch(() => {});
        watch();
      }, settle);
    },
    setWanted(w) { wanted = w; if (!w) el.pause(); else if (screen >= 0) el.play().catch(() => {}); },
    stop,
  };
}
