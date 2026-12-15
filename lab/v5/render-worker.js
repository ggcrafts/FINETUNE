// FineTune V5 lab — render worker. Owns the OffscreenCanvas and the whole 3D scene, so the page's
// main thread only handles scroll, text and video decode: scrolling never waits for the GPU.
import { createApp } from "./scene.js";

let app = null;
const queue = [];

self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === "init") {
    try {
      app = await createApp({ ...m, onStats: (s) => self.postMessage({ type: "stats", ...s }),
        onLost: (message) => self.postMessage({ type: "lost", message }),
        onPick: (p) => self.postMessage({ type: "pick", ...p }),
        onOpening: (t) => self.postMessage({ type: "opening", t }),
        onCard: (spot) => self.postMessage({ type: "card", spot }),
        onTvs: (boxes) => self.postMessage({ type: "tvs", boxes }),
        onLive: (box) => self.postMessage({ type: "live", box }),
        onClosed: () => self.postMessage({ type: "closed" }) });
      self.postMessage({ type: "ready", backend: app.backend });
      for (const q of queue.splice(0)) app.handle(q);
    } catch (err) {
      self.postMessage({ type: "error", message: String(err?.message || err) });
    }
    return;
  }
  if (app) app.handle(m);
  else if (m.frame && !m.still) m.frame.close?.(); // not ready yet: drop video frames, keep the rest (and the reel's still)
  else queue.push(m);
};
