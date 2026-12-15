// FineTune V5 lab — the films: every "Watch film" opens this player, over the page. Nothing leads to another site.
//
//   a file       plays in a <video>. Files dropped in media/films/<project id>.mp4 take the place of the project's link;
//                a folder media/films/<project id>/ (NN-name.mp4) takes the place of all its films
//   YouTube and Vimeo   play in a frame that takes no clicks: the buttons are ours, and talk to it by messages
//   Behance      (Adobe's player) takes no messages: its own buttons are used

import { t } from "./lang.js";

const LOCAL = Object.fromEntries(Object.entries(import.meta.glob("./media/films/*.mp4", { query: "?url", import: "default", eager: true }))
  .map(([path, src]) => [path.match(/([^/]+)\.mp4$/)[1], src]));
const SETS = {};
for (const [path, src] of Object.entries(import.meta.glob("./media/films/*/*.mp4", { query: "?url", import: "default", eager: true })).sort()) {
  const [, id, name] = path.match(/([^/]+)\/(?:\d+-)?([^/]+)\.mp4$/);
  (SETS[id] ||= []).push({ kind: "file", id: src, name });
}

/** what content.json has as a film: a file, or the address of a player */
function source(u, base) {
  const yt = u.match(/(?:embed\/|[?&]v=|youtu\.be\/)([\w-]{11})/), vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/), ccv = u.match(/ccv\/([\w-]+)\/embed/);
  if (/youtu/.test(u)) return yt && { kind: "youtube", id: yt[1] };
  if (vm) return { kind: "vimeo", id: vm[1] };
  if (ccv) return { kind: "behance", id: ccv[1] };
  return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u) ? { kind: "file", id: new URL(u, base).href } : null;
}
/** all the films of a project: its main one, then those in its gallery. With a folder of its own, that folder,
 *  then `also`: [{ url, name }] players kept from elsewhere (case-copy.js) */
export function filmsOf(job, base, also = []) {
  if (SETS[job.id]) return [...SETS[job.id], ...also.map((a) => ({ ...source(a.url, base), name: a.name })).filter((f) => f.kind)];
  const list = [job.video, ...(job.gallery || [])].map((u) => (u ? source(u, base) : null)).filter(Boolean);
  if (LOCAL[job.id]) list[0] = { kind: "file", id: LOCAL[job.id] };
  list.push(...also.map((a) => ({ ...source(a.url, base), name: a.name })).filter((f) => f.kind));
  return [...new Map(list.map((f) => [f.kind + f.id, f])).values()];
}

// ---- one film, whatever plays it: { el, play(), pause(), seek(s), mute(on) }; tells say({ time, length, playing, ready, failed }) ----
function frame(src, allow = "autoplay; encrypted-media; picture-in-picture") {
  const el = document.createElement("iframe");
  Object.assign(el, { src, allow, title: "Film", referrerPolicy: "strict-origin-when-cross-origin" });
  return el;
}
const KINDS = {
  file({ id }, say) {
    const el = document.createElement("video");
    Object.assign(el, { src: id, playsInline: true, preload: "auto" });
    const tell = () => say({ time: el.currentTime, length: el.duration || 0, playing: !el.paused && !el.ended });
    for (const e of ["timeupdate", "durationchange", "play", "pause", "ended", "seeked"]) el.addEventListener(e, tell);
    el.addEventListener("loadedmetadata", () => say({ ar: el.videoWidth / el.videoHeight }));
    el.addEventListener("loadeddata", () => say({ ready: true }));
    el.addEventListener("error", () => say({ failed: true }));
    return { el, play: () => el.play().catch(() => {}), pause: () => el.pause(), seek: (s) => { el.currentTime = s; }, mute: (on) => { el.muted = on; }, stop: () => { el.pause(); el.removeAttribute("src"); el.load(); } };
  },
  youtube({ id }, say) {
    const el = frame(`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&controls=0&cc_load_policy=0&playsinline=1&rel=0&iv_load_policy=3&fs=0&disablekb=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`);
    const send = (m) => el.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: "widget", ...m }), "*");
    const call = (func, ...args) => send({ event: "command", func, args });
    let poll = 0;
    el.addEventListener("load", () => { // (it only answers once it has been spoken to, and not at once)
      let n = 0;
      clearInterval(poll);
      poll = setInterval(() => { send({ event: "listening" }); for (const e of ["onStateChange", "onError"]) call("addEventListener", e); if (++n > 20) clearInterval(poll); }, 300);
    });
    return {
      el, play: () => call("playVideo"), pause: () => call("pauseVideo"), seek: (s) => call("seekTo", s, true), mute: (on) => call(on ? "mute" : "unMute"), stop: () => clearInterval(poll),
      hear(data) {
        let m; try { m = JSON.parse(data); } catch { return; }
        if (m.event === "onError") return say({ failed: true });
        if (m.event === "onReady" || m.event === "initialDelivery") { clearInterval(poll); say({ ready: true }); call("unloadModule", "captions"); } // (no subtitles over the picture)
        const i = m.info;
        if (m.event === "onStateChange" && i === 1) call("unloadModule", "captions");
        if (m.event === "onStateChange") say({ playing: i === 1 || i === 3, ...(i === 1 ? { ready: true } : {}) });
        else if (i && typeof i === "object") say({
          ...(i.currentTime !== undefined ? { time: i.currentTime } : {}), ...(i.duration ? { length: i.duration } : {}),
          ...(i.playerState !== undefined ? { playing: i.playerState === 1 || i.playerState === 3 } : {}), ...(i.playerState === 1 ? { ready: true } : {}),
        });
      },
    };
  },
  vimeo({ id }, say) {
    const el = frame(`https://player.vimeo.com/video/${id}?autoplay=1&controls=0&title=0&byline=0&portrait=0&playsinline=1&dnt=1`);
    const call = (method, value) => el.contentWindow?.postMessage(JSON.stringify({ method, ...(value !== undefined ? { value } : {}) }), "*");
    let poll = 0;
    el.addEventListener("load", () => { // (like YouTube's: until it answers)
      let n = 0;
      clearInterval(poll);
      poll = setInterval(() => { for (const e of ["play", "pause", "ended", "timeupdate", "error"]) call("addEventListener", e); if (++n > 40) clearInterval(poll); }, 300);
    });
    return {
      el, play: () => call("play"), pause: () => call("pause"), seek: (s) => call("setCurrentTime", s), mute: (on) => call("setVolume", on ? 0 : 1), stop: () => clearInterval(poll),
      hear(data) {
        let m = data; if (typeof m === "string") try { m = JSON.parse(m); } catch { return; }
        if (m.event === "timeupdate" || m.event === "playProgress") { clearInterval(poll); say({ time: m.data.seconds, length: m.data.duration, ready: true, playing: true }); } // (it uses the old names too)
        else if (m.event === "ready") say({ ready: true });
        else if (m.event === "error") say({ failed: true });
        else if (["play", "pause", "ended", "finish"].includes(m.event)) say({ playing: m.event === "play" });
      },
    };
  },
  behance({ id }, say) {
    const src = `https://www-ccv.adobe.io/v1/player/ccv/${id}/embed?bgcolor=%2305090E&autoplay=true&api_key=BehancePro2View`;
    const el = frame(src, "autoplay; fullscreen; encrypted-media");
    el.allowFullscreen = true;
    el.addEventListener("load", () => say({ ready: true }));
    // (no second request to see whether it came: offline, the player says so at once, and otherwise after 8 s with nothing)
    return { el, own: true };
  },
};

const ICON = {
  play: '<path d="M7 4.5v15l12-7.5z"/>', pause: '<path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z"/>',
  sound: '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  mute: '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z"/><path d="m15.5 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  full: '<path d="M5 9.5V5h4.5M14.5 5H19v4.5M19 14.5V19h-4.5M9.5 19H5v-4.5" fill="none" stroke="currentColor" stroke-width="1.6"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${ICON[k]}</svg>`;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** calm(): less motion, please; onToggle(open): the rest of the page can rest meanwhile */
export function createFilm({ calm = () => false, onToggle = () => {} } = {}) {
  const box = document.createElement("dialog");
  box.className = "film";
  box.setAttribute("aria-labelledby", "film-title");
  box.innerHTML = `<div class="film__box">
    <header class="film__top"><h2 class="film__title" id="film-title"></h2><p class="film__pick"><button type="button" data-do="prev" aria-label="Previous film">←</button><span></span><button type="button" data-do="next" aria-label="Next film">→</button></p><button class="film__close" type="button" data-do="close">Close <i aria-hidden="true">✕</i></button></header>
    <div class="film__stage"><div class="film__pic"></div><p class="film__wait" role="status"></p></div>
    <div class="film__bar"><button type="button" data-do="play"></button><output></output><input type="range" min="0" max="1000" value="0" step="1" aria-label="Position"><output></output><button type="button" data-do="mute"></button><button type="button" data-do="full" aria-label="Full screen">${icon("full")}</button></div>
  </div>`;
  document.body.append(box);
  const $ = (s) => box.querySelector(s), does = (k) => $(`[data-do="${k}"]`);
  const el = { inner: $(".film__box"), title: $(".film__title"), pick: $(".film__pick"), pic: $(".film__pic"), stage: $(".film__stage"), wait: $(".film__wait"), bar: $("input"), now: $("output"), all: $(".film__bar output:last-of-type") };
  const shape = (ar) => { if (ar > 0) el.stage.style.setProperty("--ar", ar.toFixed(4)); };
  const F = { list: [], k: 0, p: null, title: "", poster: "", time: 0, length: 0, playing: false, ready: false, failed: false, soft: false, muted: false, held: false, seeking: 0, idle: 0, late: 0, open: false, back: null };
  const iPhone = () => !el.inner.requestFullscreen && HTMLVideoElement.prototype.webkitEnterFullscreen;

  function draw() {
    does("play").innerHTML = icon(F.playing ? "pause" : "play");
    does("play").setAttribute("aria-label", t(F.playing ? "Pause" : "Play"));
    does("mute").innerHTML = icon(F.muted ? "mute" : "sound");
    does("mute").setAttribute("aria-label", t(F.muted ? "Sound on" : "Sound off"));
    el.now.textContent = clock(F.time);
    el.all.textContent = F.length ? clock(F.length) : "–:––";
    if (!F.held) el.bar.value = F.length ? (F.time / F.length) * 1000 : 0;
    el.bar.style.setProperty("--at", `${el.bar.value / 10}%`);
    el.bar.setAttribute("aria-valuetext", `${clock(F.time)} ${t("of")} ${clock(F.length)}`);
    box.toggleAttribute("data-playing", F.playing);
    box.toggleAttribute("data-ready", F.ready);
  }
  /** it did not come: says so, and the way out is where the keyboard is. soft: only slow or offline so far, so a late "ready" still counts */
  function failed(soft = false) {
    clearTimeout(F.late);
    Object.assign(F, { failed: true, soft, ready: false, playing: false });
    el.wait.textContent = t("This film could not be loaded.");
    does("close").focus({ preventScroll: true });
    draw();
  }
  function say(m) {
    if (F.failed) {
      if (!(F.soft && m.ready)) return;
      Object.assign(F, { failed: false, soft: false }); // (it came after all: the picture shows and the buttons work again)
      el.wait.textContent = "";
    }
    if (m.failed) return failed();
    if (m.time !== undefined && performance.now() < F.seeking) delete m.time; // (it has not got there yet)
    if (m.ar) { F.list[F.k].ar = m.ar; shape(m.ar); delete m.ar; }
    if (m.ready && !F.ready) { el.wait.textContent = ""; clearTimeout(F.late); } // (a frame with its own buttons says nothing more after this)
    Object.assign(F, m);
    if (F.playing && F.time > 0) { box.setAttribute("data-started", ""); el.wait.textContent = ""; clearTimeout(F.late); }
    draw();
  }
  function load(k) {
    const f = F.list[k];
    F.p?.stop?.();
    Object.assign(F, { k, time: 0, length: 0, playing: false, ready: false, failed: false, soft: false });
    box.removeAttribute("data-started");
    shape(f.ar || 16 / 9);
    const p = F.p = KINDS[f.kind](f, (m) => { if (F.p === p) say(m); });
    el.pic.replaceChildren(p.el);
    box.toggleAttribute("data-own", !!p.own);
    el.title.textContent = [F.title, f.title].filter(Boolean).join(": ");
    if (p.el.tagName === "IFRAME") p.el.title = el.title.textContent || t("Film"); // (what a screen reader says for the player)
    el.pick.hidden = F.list.length < 2;
    el.pick.querySelector("span").textContent = `${k + 1}/${F.list.length}`;
    does("full").hidden = !!p.own || !(el.inner.requestFullscreen || (iPhone() && f.kind === "file"));
    el.wait.textContent = t("Loading");
    clearTimeout(F.late);
    // offline, or nothing after 8 s: it is not coming
    if (!navigator.onLine) setTimeout(() => { if (F.p === p) failed(true); });
    else F.late = setTimeout(() => { if (F.p === p && !F.ready) failed(true); }, 8000);
    p.mute?.(F.muted);
    if (f.kind === "file") p.play();
    draw();
  }
  const act = {
    play() { F.playing ? F.p.pause?.() : F.p.play?.(); if (F.p.el.tagName === "IFRAME") say({ playing: !F.playing }); },
    mute() { F.muted = !F.muted; F.p.mute?.(F.muted); draw(); },
    prev: () => load((F.k + F.list.length - 1) % F.list.length),
    next: () => load((F.k + 1) % F.list.length),
    full() { if (document.fullscreenElement) document.exitFullscreen(); else if (el.inner.requestFullscreen) el.inner.requestFullscreen().catch(() => {}); else F.p.el.webkitEnterFullscreen?.(); },
    close: () => close(),
  };
  const jump = (s) => { if (!F.length) return; const t = Math.min(F.length, Math.max(0, s)); F.time = t; F.seeking = performance.now() + 700; F.p.seek?.(t); draw(); };

  /** from: the picture it grows out of, in the window: { x, y, w, h } */
  const grown = (from) => {
    const to = el.stage.getBoundingClientRect(), s = Math.max(0.05, Math.min(from.w / to.width, from.h / to.height));
    return { transform: `translate(${from.x + from.w / 2 - to.x - to.width / 2}px,${from.y + from.h / 2 - to.y - to.height / 2}px) scale(${s})`, borderRadius: "28px" };
  };
  function open({ films, title, poster = "", start = 0, from = null }) {
    if (F.open || !films?.length) return;
    Object.assign(F, { list: films, title, open: true, muted: false, from, back: document.activeElement });
    el.stage.style.backgroundImage = poster ? `linear-gradient(rgba(5,9,14,.72),rgba(5,9,14,.72)),url("${poster}")` : "";
    box.showModal();
    load(start);
    does("play").focus({ preventScroll: true });
    if (box.hasAttribute("data-own")) does("close").focus({ preventScroll: true });
    history.pushState({ ...history.state, film: true }, "", location.href);
    onToggle(true);
    // it comes on like a television
    box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
    if (from && !calm()) el.stage.animate([grown(from), { transform: "none", borderRadius: "0px" }], { duration: 560, easing: "cubic-bezier(.22,1,.36,1)" });
    else if (!calm()) el.stage.animate([{ transform: "scale(.7,.006)", filter: "brightness(6)" }, { transform: "scale(1,.006)", filter: "brightness(6)", offset: 0.4 }, { transform: "none", filter: "none" }], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" });
  }
  let going = false;
  async function close({ popped = false, gone = false } = {}) {
    if (!F.open || going) return;
    going = true;
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    F.p?.pause?.();
    const ms = gone || calm() ? 0 : F.from ? 340 : 240;
    if (ms && F.from) {
      el.inner.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: ms, fill: "forwards" });
      el.stage.animate([{ transform: "none", borderRadius: "0px" }, grown(F.from)], { duration: ms, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" });
    } else if (ms) el.stage.animate([{ transform: "none", filter: "none" }, { transform: "scale(1,.006)", filter: "brightness(6)", offset: 0.6 }, { transform: "scale(0,.006)", filter: "brightness(8)" }], { duration: ms, easing: "ease-in", fill: "forwards" });
    await new Promise((r) => setTimeout(r, ms));
    F.p?.stop?.();
    el.pic.replaceChildren();
    for (const it of [el.stage, el.inner]) it.getAnimations().forEach((a) => a.cancel());
    F.p = null; F.open = going = false;
    box.close();
    onToggle(false);
    if (F.back?.isConnected && F.back !== document.body) F.back.focus({ preventScroll: true }); // (back where it was opened from)
    F.back = null;
    if (!popped && history.state?.film) { api.leaving = true; history.back(); }
  }

  box.addEventListener("click", (e) => {
    e.stopPropagation();
    const b = e.target.closest("[data-do]");
    if (b) act[b.dataset.do]();
    else if (e.target.closest(".film__stage")) { if (!F.p.own) act.play(); }
    else if (e.target === box || e.target === el.inner) close();
  });
  for (const k of ["pointerdown", "pointermove", "pointerup", "wheel"]) box.addEventListener(k, (e) => e.stopPropagation(), { passive: true }); // (they are not for the page under it)
  box.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  // the browser may close it on its own (a back gesture with no tap since it opened): the film still stops and the page comes back
  box.addEventListener("close", () => { if (F.open && !going) close({ gone: true }); });
  box.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (box.hasAttribute("data-full")) wake(); // (the keyboard wakes the buttons as the mouse does)
    const on = e.target, k = e.key.toLowerCase();
    if (k === "escape") { e.preventDefault(); close(); return; }
    if (F.p?.own || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((k === " " && on.tagName !== "BUTTON") || k === "k") act.play();
    else if (k === "m") act.mute();
    else if (k === "f") act.full();
    else if (k === "arrowleft" || k === "arrowright") jump(F.time + (k === "arrowleft" ? -5 : 5));
    else return;
    e.preventDefault();
  });
  el.bar.addEventListener("input", () => { F.held = true; F.time = (el.bar.value / 1000) * F.length; draw(); });
  el.bar.addEventListener("change", () => { F.held = false; jump((el.bar.value / 1000) * F.length); });
  addEventListener("message", (e) => { if (F.p?.hear && e.source === F.p.el.contentWindow) F.p.hear(e.data); });
  // in full screen the buttons go away while nothing moves
  const wake = () => { box.removeAttribute("data-idle"); clearTimeout(F.idle); F.idle = setTimeout(() => F.playing && box.setAttribute("data-idle", ""), 2200); };
  box.addEventListener("pointermove", wake); box.addEventListener("pointerdown", wake);
  el.inner.addEventListener("fullscreenchange", () => { box.toggleAttribute("data-full", !!document.fullscreenElement); wake(); });

  const api = { open, close, get isOpen() { return F.open; }, leaving: false };
  return api;
}
