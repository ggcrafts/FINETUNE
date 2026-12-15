// FineTune V5 lab — the Combalista rig, live, over the page: the .riv runs in the browser with its own scripts (Motor moves her,
// Painel draws its panel, Fala could play the test line inside the file: not offered here). Only her stage shows: the rig's panel is cut off, and
// this panel, in the site's style, writes the same view model (instance "Padrao") the rig's own panel does.
//
// Lines to speak: media/pieces/combalista-making-of/falas/NN-name.wav with NN-name.json ({ texto, perf }), made once, offline,
// by the rig's own servidor.py. The page plays one and writes mouth, pings and progress every frame, as the rig's web page does.
// Loaded only when a visitor opens the piece (main.js imports this file then), and never on a phone.

import { Rive, Layout, Fit, Alignment, RuntimeLoader } from "@rive-app/webgl2";
import wasm from "@rive-app/webgl2/rive.wasm?url";
import { t } from "./lang.js";

RuntimeLoader.setWasmUrl(wasm); // (from the site, not from a CDN)

const AB = { w: 1920, h: 1080 }, STAGE = 1264; // the artboard, and the width of her stage in it (the panel is to the right)

// the expressions, in the order of the rig's panel, and the mouth each one rests on between words (scripts/Motor.luau)
const EXPRS = [
  ["falando", "Talking", "fechada"], ["confiante", "Confident", "canto"], ["emburrada", "Sulking", "bico"], ["riso-contido", "Holding a laugh", "canto"],
  ["gargalhada", "Laughing", "gargalhada"], ["desconfiada", "Suspicious", "bico"], ["chocada", "Shocked", "a"], ["empolgada", "Excited", "largo"],
  ["pensativa", "Thinking", "mbp"], ["debochada", "Mocking", "canto"], ["vila", "Villain", "vila"], ["segredo", "Secret", "u"],
  ["apontando", "Pointing", "e"], ["facepalm", "Facepalm", "fechada"], ["brava", "Angry", "dentes"], ["piscadela", "Wink", "lingua"],
  ["muito-animada", "Thrilled", "gargalhada"], ["furia-total", "Full rage", "dentes"], ["choque-total", "Full shock", "a"], ["gargalhada-total", "Full laugh", "gargalhada"],
];
const REST = Object.fromEntries(EXPRS.map(([k, , m]) => [k, m]));
const SLIDERS = [
  ["zoom", "Zoom", 0.5, 2.5, 0.01], ["enfase", "Emphasis", 0, 1.5, 0.01], ["vento", "Wind", 0, 2, 0.01],
  ["antecipacao", "Anticipation", 0, 0.6, 0.01], ["fps", "FPS", 12, 60, 1],
];

const WAVS = import.meta.glob("./media/pieces/combalista-making-of/falas/*.wav", { query: "?url", import: "default", eager: true });
const LINES = Object.entries(import.meta.glob("./media/pieces/combalista-making-of/falas/*.json", { import: "default", eager: true }))
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, j]) => ({ ...j, wav: WAVS[path.replace(/\.json$/, ".wav")] }))
  .filter((l) => l.wav && l.perf);

/** calm(): less motion, please; onToggle(open): the rest of the page can rest meanwhile */
export function createRig({ calm = () => false, onToggle = () => {} } = {}) {
  const box = document.createElement("dialog");
  box.className = "film rig";
  box.setAttribute("aria-labelledby", "rig-title");
  const button = (cls, attrs, text) => `<button type="button" class="${cls}" ${attrs}>${text}</button>`;
  box.innerHTML = `<div class="film__box rig__box">
    <header class="film__top"><h2 class="film__title" id="rig-title"></h2><button class="film__close" type="button" data-do="close">${t("Close")} <i aria-hidden="true">✕</i></button></header>
    <div class="rig__body">
      <div class="rig__stage"><canvas></canvas><p class="film__wait" role="status"></p></div>
      <div class="rig__panel">
        <section><h3>${t("Speak")}</h3>
          <div class="rig__lines">${LINES.map((l, i) => button("rig__line", `data-line="${i}" aria-pressed="false"`, l.texto)).join("")}</div>
          <i class="rig__progress" aria-hidden="true"></i></section>
        <section><h3>${t("Expression")} ${button("rig__free", 'data-expr="manual" aria-pressed="false"', t("Free"))}</h3>
          <div class="rig__exprs">${EXPRS.map(([k, en]) => button("rig__expr", `data-expr="${k}" aria-pressed="false"`, t(en))).join("")}</div></section>
        <section><h3>${t("Head")}</h3>
          <div class="rig__head"><div class="rig__pad" role="slider" tabindex="0" aria-label="${t("Turn the head")}" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="0"><i></i></div>
            <div class="rig__keys"><label>${t("Roll")}<input type="range" data-num="roll" min="-0.4" max="0.4" step="0.01"></label>
              ${button("", 'data-do="down"', t("Ping down"))}${button("", 'data-do="tilt"', t("Ping tilt"))}${button("", 'data-do="center"', t("Center"))}</div></div></section>
        <section><h3>${t("Settings")} <label class="rig__toggle"><input type="checkbox" data-bool="posterizar">${t("Posterize")}</label></h3>
          <div class="rig__sliders">${SLIDERS.map(([k, en, a, b, s]) => `<label>${t(en)}<input type="range" data-num="${k}" min="${a}" max="${b}" step="${s}"></label>`).join("")}</div></section>
      </div>
    </div>
  </div>`;
  document.body.append(box);
  const $ = (s) => box.querySelector(s);
  const el = { inner: $(".rig__box"), title: $(".film__title"), stage: $(".rig__stage"), canvas: $("canvas"), wait: $(".film__wait"), pad: $(".rig__pad"), dot: $(".rig__pad i"), bar: $(".rig__progress") };
  const S = { open: false, r: null, vm: null, audio: null, line: null, from: null, back: null, raf: 0, side: 1, sized: null };

  // ---- the view model ----
  const prop = (kind, name) => { try { return S.vm?.[kind](name) ?? null; } catch { return null; } };
  const put = (kind, name, v) => { const p = prop(kind, name); if (p) p.value = v; };
  const get = (kind, name, d) => { const p = prop(kind, name); return p ? p.value : d; };
  const fire = (name) => prop("trigger", name)?.trigger();
  const rest = () => REST[get("enum", "expressao", "manual")] || "fechada";

  function load(riv) {
    el.wait.textContent = t("Loading");
    box.removeAttribute("data-ready");
    const r = S.r = new Rive({
      src: riv, canvas: el.canvas, artboard: "Combalista", stateMachine: "Combalista", autoplay: true, autoBind: true,
      layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
      onLoad: () => {
        if (S.r !== r) return;
        r.resizeDrawingSurfaceToCanvas();
        S.vm = r.viewModelInstance;
        put("boolean", "web", true);
        put("string", "texto", "");
        for (const i of box.querySelectorAll("[data-num]")) i.value = get("number", i.dataset.num, +i.value);
        for (const i of box.querySelectorAll("[data-bool]")) i.checked = get("boolean", i.dataset.bool, i.checked);
        el.wait.textContent = "";
        box.setAttribute("data-ready", "");
      },
      onLoadError: () => { if (S.r === r) el.wait.textContent = t("This film could not be loaded."); },
    });
  }

  // ---- a line to speak ----
  function sound() {
    S.audio ||= new AudioContext();
    if (S.audio.state === "suspended") S.audio.resume();
    return S.audio;
  }
  async function speak(i) {
    const was = S.line?.i;
    hush();
    if (was === i || !S.vm) return;                         // (the same line again: it only stops)
    put("boolean", "falar", false);                         // (the test line gives way)
    const l = LINES[i], a = sound(), mine = { i, wait: true };
    S.line = mine;
    put("boolean", "falandoTexto", true);
    try {
      const buf = await a.decodeAudioData(await (await fetch(l.wav)).arrayBuffer());
      if (S.line !== mine) return;
      const src = a.createBufferSource();
      src.buffer = buf;
      src.connect(a.destination);
      const t0 = a.currentTime + 0.05;
      src.start(t0);
      Object.assign(mine, { wait: false, perf: l.perf, src, t0, ping: 0, step: -1, mouth: "fechada" });
    } catch { if (S.line === mine) hush(); }
  }
  function hush() {
    const l = S.line;
    S.line = null;
    try { l?.src?.stop(); } catch {}
    if (!S.vm) return;
    put("boolean", "falandoTexto", false);
    put("number", "falaProgresso", 0);
    put("enum", "boca", rest());
  }
  /** the mouth at time s: the last one at or before it; a pause is the rest mouth of the expression */
  const mouth = (perf, s) => { let v = null; for (const c of perf.vis) { if (c.t <= s) v = c.v; else break; } return v || rest(); };

  function frame() {
    S.raf = requestAnimationFrame(frame);
    const c = el.canvas.getBoundingClientRect();
    if (S.r && (!S.sized || S.sized.w !== c.width || S.sized.h !== c.height)) { S.sized = { w: c.width, h: c.height }; S.r.resizeDrawingSurfaceToCanvas(); }
    if (!S.vm) return;
    const l = S.line;
    let at = 0;
    if (l && !l.wait) {
      const s = S.audio.currentTime - l.t0, p = l.perf;
      if (s >= p.dur) hush();
      else if (s >= 0) {
        at = s / p.dur;
        put("number", "falaProgresso", at);
        while (l.ping < p.pings.length && p.pings[l.ping].t <= s) {
          const e = p.pings[l.ping++];
          if (e.tipo !== "baixo") put("number", "pingLado", e.s || 1);
          fire(e.tipo === "baixo" ? "pingBaixo" : "pingInclina");
        }
        // a new drawing only on the frames the mouth may change on (posterized, as in the rig), written every frame
        const fps = Math.max(6, get("number", "fps", 24));
        const step = get("boolean", "posterizar", true) ? Math.max(1, get("number", "passoBoca", 1)) : 1;
        const q = Math.floor(Math.floor(s * fps) / step);
        if (q !== l.step) { l.step = q; l.mouth = mouth(p, s + get("number", "adiantaBoca", 0.05)); }
        put("enum", "boca", l.mouth);
      }
    }
    el.bar.style.setProperty("--at", `${(at * 100).toFixed(1)}%`);
    // what is on: the expression, the line playing, where the head points
    const ex = get("enum", "expressao", "manual");
    for (const b of box.querySelectorAll("[data-expr]")) mark(b, b.dataset.expr === ex);
    for (const b of box.querySelectorAll("[data-line]")) mark(b, S.line?.i === +b.dataset.line);
    const yaw = get("number", "yaw", 0), pitch = get("number", "pitch", 0);
    el.dot.style.left = `calc(${50 + yaw * 50}% - 6px)`;
    el.dot.style.top = `calc(${50 + pitch * 50}% - 6px)`;
    // the pad says where the head points (across is its value; up or down goes in the words)
    const now = String(Math.round(yaw * 100));
    if (el.pad.getAttribute("aria-valuenow") !== now || el.pad.dataset.pitch !== String(Math.round(pitch * 100))) {
      el.pad.dataset.pitch = Math.round(pitch * 100);
      el.pad.setAttribute("aria-valuenow", now);
      const side = Math.abs(yaw) < 0.05 ? t("ahead") : `${Math.round(Math.abs(yaw) * 100)}% ${t(yaw < 0 ? "left" : "right")}`;
      const up = Math.abs(pitch) < 0.05 ? "" : `, ${Math.round(Math.abs(pitch) * 100)}% ${t(pitch < 0 ? "up" : "down")}`;
      el.pad.setAttribute("aria-valuetext", side + up);
    }
  }

  /** on or off, for the eye (data-on) and for a screen reader (aria-pressed); only touched when it changes */
  function mark(b, on) { if (b.hasAttribute("data-on") !== on) { b.toggleAttribute("data-on", on); b.setAttribute("aria-pressed", on); } }

  // ---- the head pad: drag = turn (across) and look up or down; while it is held the rig drops its effects ----
  const aim = (e) => {
    const b = el.pad.getBoundingClientRect(), k = (v) => Math.max(-1, Math.min(1, v));
    put("number", "yaw", k(((e.clientX - b.left) / b.width) * 2 - 1));
    put("number", "pitch", k(((e.clientY - b.top) / b.height) * 2 - 1));
  };
  el.pad.addEventListener("pointerdown", (e) => { el.pad.setPointerCapture(e.pointerId); put("boolean", "cabecaDireta", true); aim(e); });
  el.pad.addEventListener("pointermove", (e) => { if (el.pad.hasPointerCapture(e.pointerId)) aim(e); });
  const let_go = () => put("boolean", "cabecaDireta", false);
  el.pad.addEventListener("pointerup", let_go);
  el.pad.addEventListener("lostpointercapture", let_go);
  el.pad.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const k = (v) => Math.max(-1, Math.min(1, v));
    put("number", "yaw", k(get("number", "yaw", 0) + d[0]));
    put("number", "pitch", k(get("number", "pitch", 0) + d[1]));
  });

  const act = {
    close: () => close(),
    down: () => fire("pingBaixo"),
    tilt() { S.side = -S.side; put("number", "pingLado", S.side); fire("pingInclina"); },
    center() { for (const k of ["yaw", "pitch", "roll"]) put("number", k, 0); $('[data-num="roll"]').value = 0; },
  };
  box.addEventListener("click", (e) => {
    e.stopPropagation();
    const b = e.target.closest("[data-do],[data-expr],[data-line]");
    if (b?.dataset.do) act[b.dataset.do]();
    else if (b?.dataset.expr) put("enum", "expressao", b.dataset.expr);
    else if (b?.dataset.line) speak(+b.dataset.line);
    else if (e.target === box || e.target === el.inner) close();
  });
  box.addEventListener("input", (e) => {
    const i = e.target;
    if (i.dataset.num) put("number", i.dataset.num, +i.value);
    if (i.dataset.bool) put("boolean", i.dataset.bool, i.checked);
  });
  for (const k of ["pointerdown", "pointermove", "pointerup", "wheel"]) box.addEventListener(k, (e) => e.stopPropagation(), { passive: true }); // (not for the page under it)
  box.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  box.addEventListener("close", () => { if (S.open && !going) close({ gone: true }); }); // (closed by the browser itself: still let go of everything)
  box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); close(); } });

  /** from: the picture it grows out of, in the window: { x, y, w, h } */
  const grown = (from) => {
    const to = el.stage.getBoundingClientRect(), s = Math.max(0.05, Math.min(from.w / to.width, from.h / to.height));
    return { transform: `translate(${from.x + from.w / 2 - to.x - to.width / 2}px,${from.y + from.h / 2 - to.y - to.height / 2}px) scale(${s})`, borderRadius: "28px" };
  };
  function open({ riv, title, from = null }) {
    if (S.open) return;
    Object.assign(S, { open: true, from, back: document.activeElement, sized: null });
    el.title.textContent = title;
    box.showModal();
    sound(); // (the click that opened it lets sound play)
    load(riv);
    $('[data-do="close"]').focus({ preventScroll: true });
    history.pushState({ ...history.state, film: true }, "", location.href);
    onToggle(true);
    S.raf = requestAnimationFrame(frame);
    box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
    if (from && !calm()) el.stage.animate([grown(from), { transform: "none", borderRadius: "0px" }], { duration: 560, easing: "cubic-bezier(.22,1,.36,1)" });
  }
  let going = false;
  async function close({ popped = false, gone = false } = {}) {
    if (!S.open || going) return;
    going = true;
    hush();
    const ms = gone || calm() ? 0 : 280;
    if (ms) await box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: "forwards" }).finished;
    cancelAnimationFrame(S.raf);
    S.r?.cleanup();
    Object.assign(S, { r: null, vm: null });
    S.audio?.suspend();
    box.getAnimations().forEach((a) => a.cancel());
    S.open = going = false;
    box.close();
    onToggle(false);
    if (S.back?.isConnected && S.back !== document.body) S.back.focus({ preventScroll: true });
    S.back = null;
    if (!popped && history.state?.film) { api.leaving = true; history.back(); }
  }

  const api = { open, close, get isOpen() { return S.open; }, leaving: false };
  return api;
}
