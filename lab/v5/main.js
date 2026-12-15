// FineTune V5 lab — page side (main thread): smooth scroll, HTML overlay, reel decode, and the bridge
// to the renderer (a Web Worker with OffscreenCanvas; falls back to the main thread, then to plain video).
//
// URL switches for testing:  ?debug  (HUD)   ?main  (no worker)   ?webgl  (force WebGL2)   ?no3d
//   ?q=medium|high   ?calm  (as with reduced motion)

import Lenis from "lenis";
import { BRANDS_AT, CARD_PAGE, PACE, TOTAL, at, drop, dwell, forTouch, local, roll, smooth, stepAt, stepOf, viewportsForIndex } from "./timeline.js";
import { calm, pickQuality } from "./quality.js";
import { createReel } from "./reel.js";
import { createCaseVideo } from "./case-video.js";
import { drawText, fontsReady, layoutText } from "./case-text.js";
import { CASE_COPY, SKILLS } from "./case-copy.js";
import { lang, startLang, t, told } from "./lang.js";
import { BRANDS, drawBrands } from "./brands.js";
import { drawCard } from "./card.js";
import { bare, drawPosters, drawStart } from "./posters.js";
import { createChip } from "./chip.js";
import { createSteps } from "./steps.js";
import { createNav } from "./nav.js";
import { createRoll } from "./roll.js";
import { createGesture } from "./gesture.js";
import { createFilm, filmsOf } from "./film.js";
import { STAGES as LAYOUTS } from "./stages.js";
import { CARD, TURNS, brandDrop, towerFov } from "./framing.js";

const params = new URLSearchParams(location.search);
const quality = pickQuality(params);
const reducedMQ = { get matches() { return calm(); } }; // (quality.js: the setting, or ?calm)
const $ = (s, r = document) => r.querySelector(s);
const root = document.documentElement;
/** the project that an address opens (?case=: as in the version before this one) */
const asked = (p) => p.get("work") ?? p.get("case");

// each clip opens and closes on a fade through black: seconds skipped at its head and cut at its tail (clip-01 to clip-08, as
// measured frame by frame), so the loop cuts from picture to picture. All zeros: the clips whole, as they were
const REEL_TRIM = [[0.42, 0.3], [0.26, 0.3], [0.05, 0.3], [0.26, 0.56], [0.26, 0.3], [0.26, 0.3], [0.26, 0.3], [0.26, 0.3]];
const REEL = REEL_TRIM.map(([head, tail], i) => ({ src: `/assets/reel/clip-0${i + 1}.webm`, head, tail }));
const REEL_STILL = "/assets/reel/still.webp"; // (a frame of clip-01: on the screen until the video has its first picture)
// the clips of the reel have no sound today (no audio stream in them): the sound control comes back, in the header only,
// when this is set to true by hand, once they do
const REEL_SOUND = false;
const FLAGSHIPS = ["hbo-bff", "bravecto", "implanta-it-solution-explainer-video", "craneleap", "yes", "ggcrafts-ecomerce", "combalista-making-of", "fuga"];
// jobs the site shows that content.json does not have (yet): their words are in case-copy.js, their pictures and films in media/
const SITE_JOBS = [{ id: "fuga", title: "FUGA Tropical Lager", year: "2026", tint: "#c72368", hidden: true }];
// short muted loops for the screens (6–10 s, ~1 MB). Provisional: cut here from the case's own video until
// the real case clips come out of AE. A case without a loop cycles through its stills.
const LOOPS = {
  bravecto: new URL("./media/bravecto-loop.webm", import.meta.url).href,
  "ggcrafts-ecomerce": new URL("./media/ggcrafts-loop.webm", import.meta.url).href,
  "hbo-bff": new URL("./media/hbo-loop.webm", import.meta.url).href,
  "implanta-it-solution-explainer-video": new URL("./media/implanta-loop.webm", import.meta.url).href,
  yes: new URL("./media/yes-loop.webm", import.meta.url).href,
  soon: new URL("./media/soon-loop.webm", import.meta.url).href,
};
// pictures made for this site: a folder media/stills/<case id> takes the place of the case's own gallery
const STILLS = {};
for (const [path, url] of Object.entries(import.meta.glob("./media/stills/*/*.webp", { eager: true, query: "?url", import: "default" })).sort())
  (STILLS[path.split("/")[3]] ||= []).push(new URL(url, location.href).href);
const ELSEWHERE = /video-9x16-093912/; // (in GGCRAFTS's gallery, but it is Combalista's)
const FILM = "#film"; // (a link that opens the player: only for screen readers, and where there is no 3D)
const isImage = (u) => /\.(webp|jpe?g|png|avif)$/i.test(u) && !/^https?:/i.test(u);

// ---------- content (same content.json the live site and Portfolio Update use) ----------
const txt = (x) => told(x) || "";
let skills = [];
let who = null; // the card on the LED wall
const plain = (s) => s.trim().replace(/\s+[—–]\s+/g, ", ").replaceAll(" · ", ", ");
let showreel = null; // the reel, whole, with its sound: { films, title }
let reelMain = null; // (?debug, window.__hero: as if the reel were the main one, or not, until the page is loaded again)
let book = null; // content.json
async function loadCases() {
  try {
    const r = await fetch("/v4/content.json", { cache: "no-cache" });
    book = await r.json();
    return readCases();
  } catch (e) {
    console.warn("content.json unavailable", e);
    return [];
  }
}
/** what it says, in the language the page is in */
function readCases() {
    const C = book, copies = told(CASE_COPY), base = new URL(C.media || "../v3/", new URL("/v4/", location.origin));
    const A = C.about || {};
    // the hero's facts line is the owner's own (content.json positioning.facts): the words in index.html only hold the place until then
    if (C.positioning?.facts) document.querySelectorAll("[data-fact='hero']").forEach((el) => { el.textContent = txt(C.positioning.facts); });
    who = { name: A.name || "Luiz Gustavo Czaika", role: txt(A.role), bio: txt(A.bio).split(" — ")[0].replace(/[.,]?$/, "."),
      photo: A.portrait ? new URL(A.portrait, base).href : "" };
    // what the card on the wall says, in words (scripts/seo-build.mjs writes the same into the served page)
    const free = txt(A.availability).trim();
    $(".card__text").textContent = `${who.name}. ${who.role}. ${who.bio}${free ? ` ${free.replace(/\.?$/, ".")}` : ""}`;
    const rolesOf = (s) => s.split(" · ").map((x) => t(x.trim()));
    const toolsOf = (ids) => (ids || []).map((id) => C.tools?.find((x) => x.id === id)).filter(Boolean)
      .map((x) => ({ label: x.label, mono: x.mono || x.label.slice(0, 2), icon: x.icon ? new URL(x.icon, base).href : "" }));
    const item = (j) => {
      const copy = copies[j.id] || {}; // the short words the rooms show
      const title = copy.title || txt(j.title).trim().split(/\s+[—–-]\s+/)[0];
      const role = txt(j.role), listed = FLAGSHIPS.includes(j.id), films = filmsOf({ ...j, gallery: (j.gallery || []).filter((u) => !ELSEWHERE.test(u)) }, base, copy.also).map((f, k) => ({ ...f, title: copy.films?.[k] }));
      const link = j.link?.url && !/youtube\.com\/redirect/.test(j.link.url) ? { url: j.link.url, label: txt(j.link.label) || t("View project") } : null;
      return {
        id: j.id, title, short: copy.short || title, listed, page: !j.hidden, // (page: it has a text page, /work/<id>/)
        client: copy.client || txt(j.client), year: copy.year || j.year || "", role: copy.role || plain(rolesOf(role).join(" · ")),
        line: copy.line || plain(txt(j.context)),
        facts: copy.facts || (role ? [{ label: t("Role"), value: rolesOf(role)[0], note: rolesOf(role).slice(1).join(", ") }] : []),
        tools: toolsOf(copy.tools || j.tools),
        // stills: the cover first, then the case's own images from its gallery
        slides: STILLS[j.id] || [...new Set([j.cover, ...(j.gallery || [])].filter((u) => u && isImage(u)))].map((u) => new URL(u, base).href),
        loop: LOOPS[j.id] || null,
        most: copy.most || 7, // pictures in its room
        tint: j.tint || null,
        link, films, links: [films.length && { film: true, url: FILM, label: t("Watch film") }, link].filter(Boolean),
      };
    };
    const cut = (C.reels || []).find((r) => r.kind === "main" && r.video) || (C.reels || []).find((r) => r.video);
    // main: the reel is the new main one, and then it is the first thing the hero offers (writeHero)
    if (cut) showreel = { title: txt(cut.name), films: filmsOf({ id: "reel", video: cut.video }, base), main: reelMain ?? cut.kind === "main" };
    for (const j of SITE_JOBS) if (!C.jobs.some((x) => x.id === j.id)) C.jobs.push(j);
    const picks = FLAGSHIPS.map((id) => C.jobs.find((j) => j.id === id)).filter(Boolean).map(item);
    // the selected ones first, in this order, then every other one that is not hidden
    const items = [...picks, ...C.jobs.filter((j) => !j.hidden && !FLAGSHIPS.includes(j.id)).map(item)];
    skills = told(SKILLS).map((s) => ({
      ...s, name: s.title.join(" "), tools: toolsOf(s.tools),
      // (places in state.items, where the reel is 0)
      proof: [...new Set(s.from.flatMap((id) => C.skills?.find((x) => x.id === id)?.jobs || []))].map((id) => items.findIndex((x) => x.id === id) + 1).filter((i) => i > 0),
      clip: new URL(`./media/skills/${s.id}.webm`, import.meta.url).href,
    }));
    return items;
}

// ---------- renderer bridge ----------
let post = null;
let mode = "—";
// The picture fills the window. On a phone it is as tall as the window gets with the address bar out of the way, so
// that the bar can come and go without the renderer starting over (#gl in style.css has the same rule).
const touch = matchMedia("(hover: none) and (pointer: coarse)");
if (touch.matches) forTouch();
/** a phone: a tall window that is touched. Its LED wall has no words on it, they are under it */
const phone = () => touch.matches && innerWidth < innerHeight;
root.classList.toggle("phone", phone());
const ruler = document.createElement("div");
ruler.style.cssText = "position:fixed;top:0;width:0;height:100lvh;visibility:hidden";
document.body.append(ruler);
const glHeight = () => (touch.matches ? Math.max(innerHeight, ruler.offsetHeight) : innerHeight);
const dims = () => ({ width: innerWidth, height: glHeight(), dpr: devicePixelRatio || 1 });
/** a point of the window in the renderer's terms: −1..1, y up */
const aim = (e) => ({ px: (e.clientX / innerWidth) * 2 - 1, py: -((e.clientY / glHeight()) * 2 - 1) });

function fail(reason) {
  console.warn("3D off, falling back to plain video:", reason);
  root.classList.add("no-gl");
  post = null;
  worker?.terminate(); worker = null; // (a renderer that failed does not stay alive beside the flat page)
  rolling.lay();
  flatBrands();
  reveal();
  showFlat();
  hud({ backend: "off" });
}

const shown = ({ id, slides, most, films }) => ({ id, slides: slides.slice(0, most + 1), film: films.length > 0 });
let worker = null;
const spawnWorker = () => new Worker(new URL("./render-worker.js", import.meta.url), { type: "module" });
// The 3D engine is the biggest file of the page: it starts coming now, while the list of works is still on its way.
// It waits for its "init" (startRenderer) with the canvas; what is sent before it is ready waits for it too
let early = !params.has("no3d") && !params.has("main") && "transferControlToOffscreen" in HTMLCanvasElement.prototype && typeof Worker === "function" ? spawnWorker() : null;
async function startRenderer() {
  if (params.has("no3d")) return fail("asked for");
  const canvas = $("#gl");
  // WebGPU only where it has been seen to work: Chromium on a computer. Phones and tablets: WebGL 2 (in WebGPU the GPU of a real
  // Android phone leaves holes in every solid thing, only its edges are drawn); Safari and Firefox: WebGL 2 too, until they are
  // looked at. ?webgpu tries it anyway, ?webgl forces the other
  const chromium = !!navigator.userAgentData?.brands?.some((b) => b.brand === "Chromium");
  const webgl = params.has("webgl") || (!params.has("webgpu") && (!chromium || touch.matches || quality.touch || quality.tier === "phone"));
  const common = { ...dims(), quality, forceWebGL: webgl, reducedMotion: reducedMQ.matches, reelFilm: !!showreel?.films.length,
    cases: state.items.slice(1, state.count).map(shown),
    works: state.items.slice(1).map(shown) };
  if (!params.has("main") && "transferControlToOffscreen" in canvas && typeof Worker === "function") {
    mode = "worker";
    worker = early || spawnWorker();
    early = null;
    const off = canvas.transferControlToOffscreen();
    const mine = worker;
    worker.onmessage = (e) => { if (worker === mine) onMessage(e.data); };
    worker.onerror = (e) => fail(e.message || "worker error");
    worker.postMessage({ type: "init", canvas: off, ...common }, [off]);
    post = (m, transfer = []) => worker.postMessage(m, transfer);
    return;
  }
  mode = "main";
  try {
    const { createApp } = await import("./scene.js");
    const app = await createApp({ canvas, ...common, onStats: (s) => onMessage({ type: "stats", ...s }),
      onLost: (message) => onMessage({ type: "lost", message }),
      onPick: (p) => onMessage({ type: "pick", ...p }),
      onOpening: (t) => onMessage({ type: "opening", t }),
      onCard: (spot) => onMessage({ type: "card", spot }),
      onTvs: (boxes) => onMessage({ type: "tvs", boxes }),
      onLive: (box) => onMessage({ type: "live", box }),
      onClosed: () => onMessage({ type: "closed" }) });
    post = (m) => app.handle(m);
    mainApp = app;
    if (params.has("debug")) window.__app = app;
    onMessage({ type: "ready", backend: app.backend });
  } catch (e) { fail(e.message); }
}

// The piece of a room that runs live (the Combalista rig): a button over its top left corner opens it, and its bottom says what
// it is made in, beside its play button (box: "x,y,w,h" in the window, or "" while it is not at rest on show). Not on a phone,
// where the piece plays its film
const liveTry = $(".live-try");
let liveBox = null;
function overLive(box) {
  const on = !!box && !touch.matches;
  liveTry.hidden = touch.matches;
  liveTry.toggleAttribute("data-on", on);
  if (!on) return;
  const [x, y, w, h, units] = box.split(",").map(Number);
  liveBox = { x, y, w, h };
  // where the play button is, as play-button.js puts it
  const u = h / units, r = Math.min(0.18, Math.max(0.05, 23 / Math.max(1, u))), off = Math.max(0.085, r * 1.45) + r * 0.5;
  liveTry.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;--tag-r:${(off + r * 1.5) * u + 6}px;--tag-b:${off * u}px`;
  liveTry.firstElementChild.textContent = t("Try it online");
  liveTry.lastElementChild.textContent = t("Made in Rive");
}

// On a phone the LED wall is drawn too coarsely for its card: a sharp one goes over it once it is there (spot: the window's
// x, y of its four corners, or "" when it is not).
const idcard = $(".idcard");
let cardSheet = null, cardSpot = "";
function overCard(spot) {
  idcard.toggleAttribute("data-on", !!spot);
  if (!spot || !cardSheet || spot === cardSpot) return;
  cardSpot = spot;
  // laid on those corners a few rows at a time, pixel by pixel of the window: turned by the style sheet, it would be blurred
  const [x0, y0, x1, y1, x2, y2, x3, y3] = spot.split(",").map(Number), r = devicePixelRatio || 1, W = cardSheet.width, H = cardSheet.height;
  const left = Math.floor(Math.min(x0, x3)), top = Math.floor(y0), wide = Math.ceil(Math.max(x1, x2)) - left, tall = Math.ceil(y3) - top;
  const k = (x1 - x0) / (x2 - x3) - 1, f = y3 * (1 + k) - y0; // (in perspective: k, how much the rows close up on the way down)
  idcard.style.cssText = `left:${left}px;top:${top}px;width:${wide}px;height:${tall}px`;
  idcard.width = Math.round(wide * r); idcard.height = Math.round(tall * r);
  const g = idcard.getContext("2d"), N = 4, at = (j) => Math.min(1, Math.max(0, (top + j / r - y0) / (f - k * (top + j / r))));
  g.imageSmoothingQuality = "high";
  for (let j = 0; j < idcard.height; j += N) {
    const v0 = at(j), v1 = at(j + N), t = (top + (j + N / 2) / r - y0) / (y3 - y0);
    if (v1 <= v0) continue;
    const xl = x0 + (x3 - x0) * t, xr = x1 + (x2 - x1) * t, j0 = v0 > 0 ? j : (y0 - top) * r, j1 = v1 < 1 ? j + N : (y3 - top) * r;
    g.drawImage(cardSheet, 0, v0 * H, W, (v1 - v0) * H, (xl - left) * r, j0, (xr - xl) * r, j1 - j0);
  }
}

let cardJob = 0;
async function postCard() {
  if (!who) return;
  const job = ++cardJob, { bitmap, box, sheet } = await drawCard(who, innerWidth < innerHeight);
  if (job !== cardJob || !post) return bitmap.close();
  cardSheet = sheet; cardSpot = "";
  post({ type: "card", bitmap, box }, [bitmap]);
  if (!skills.length) return;
  const pages = phone() ? bare(skills.length) : await drawPosters(skills, innerWidth < innerHeight);
  const start = touch.matches ? null : await drawStart(innerWidth < innerHeight), all = [...pages, start].filter(Boolean);
  if (job !== cardJob || !post) return all.forEach((p) => p.bitmap.close());
  post({ type: "posters", start, pages: pages.map((p, k) => ({ ...p, led: skills[k].led, liquid: skills[k].liquid })) }, all.map((p) => p.bitmap));
}

// The GPU was taken away (see scene.js): put a fresh canvas and renderer in place, where the visitor was.
// A canvas can only ever belong to one renderer, so the old one goes.
let mainApp = null, restarts = 0, restarting = false;
function restartRenderer(reason) {
  if (restarting) return;
  console.warn("GPU lost, starting again:", reason);
  root.classList.remove("gl-ready");
  post = null;
  worker?.terminate(); worker = null;
  mainApp?.handle({ type: "visibility", hidden: true }); mainApp = null;
  if (++restarts > 3) return fail("the GPU keeps going away");
  restarting = true;
  const old = $("#gl"), fresh = old.cloneNode(false);
  old.replaceWith(fresh);
  setTimeout(async () => { // give the browser a moment to bring the GPU back
    restarting = false;
    await startRenderer();
    postTvs();
    if (room.open > 0) postEnter();
    postCard();
  }, 700 * restarts);
}

if (params.has("debug")) window.__post = (m) => post?.(m);
function onMessage(m) {
  if (m.type === "ready") hud({ backend: m.backend });
  else if (m.type === "tvs") overTvs(m.boxes);
  else if (m.type === "live") overLive(m.box);
  else if (m.type === "card") overCard(m.spot);
  else if (m.type === "opening") m.t < 1 ? (leader.to = m.t) : reveal();
  else if (m.type === "error") fail(m.message);
  else if (m.type === "stats") hud(m);
  else if (m.type === "pick") onPick(m);
  else if (m.type === "lost") restartRenderer(m.message);
  else if (m.type === "closed" && !reducedMQ.matches) closed(); // (with reduced motion a timer says it: see exitCase)
}

// ---------- loading: a film leader counts down where the picture will be ----------
const leader = { to: 0, at: 0, sweep: $(".leader__sweep"), n: $(".leader b") };
let shownUp;
const revealed = new Promise((r) => { shownUp = r; }); // (the picture is up: what is far down can be drawn now)
function reveal() {
  shownUp();
  leader.sweep = null;
  root.classList.add("gl-ready");
  root.classList.remove("loading");
}
setTimeout(reveal, 20000); // whatever happens, the page is not held back for longer than this
function countDown(dt) {
  if (!leader.sweep) return;
  leader.at += (leader.to - leader.at) * (1 - Math.exp(-dt * 5));
  const left = 5 * (1 - leader.at), n = Math.max(1, Math.ceil(left));
  leader.n.textContent = n;
  leader.sweep.style.strokeDasharray = `${((n - left) * 100).toFixed(1)} 100`;
}

// ---------- debug HUD ----------
const hudEl = $(".hud");
const hudState = {};
function hud(s) {
  if (!params.has("debug")) return;
  Object.assign(hudState, s);
  hudEl.hidden = false;
  hudEl.textContent = `${mode} · ${hudState.backend ?? "…"} · ${quality.tier} · ${hudState.fps ?? "–"} fps · slowest ${hudState.slow ?? "–"} ms · ${Math.round((hudState.tris ?? 0) / 1000)}k tris · dpr ${hudState.dpr ?? "–"} · v ${state.v.toFixed(2)}`;
}

// ---------- overlay ----------
// items: the reel, the selected projects and then the rest of the work; count: how many of them the first list has.
// active: the one in focus (−1: none); slot: the screen it is on (count: the index). rows: the projects that are on in the
// index; peek: the one pointed at there
const state = { v: 0, px: 0, py: 0, items: null, count: 1, active: -1, slot: -1, tv: -1, brand: -1, peek: -1, skill: -1, clip: null, fast: false };
const els = {
  hero: $(".hero"), hint: $(".hint"), index: $(".index"), list: $(".index ol"),
  cap: $(".caption"), capAt: $(".cap__at"), capAtN: $(".cap__at-n"), capMeta: $(".cap__meta"), capTitle: $(".cap__title"), capRole: $(".cap__role"), capOpen: $(".cap__open"), capFilm: $(".cap__film"),
};

// the reel says the name of the film that plays: the 2026 wording waits for the new main reel (content.json reels, kind "main")
const theReel = () => showreel?.main
  ? { short: "Reel 2026", title: t("3D & VFX Reel 2026"), client: "FineTune", year: "2026", role: t("3D, VFX, compositing, motion"), films: showreel.films || [] }
  : { short: showreel?.title || "Reel", title: showreel?.title || "Reel", client: "FineTune", year: "", role: t("3D, VFX, compositing, motion"), films: showreel?.films || [] };
function buildIndex(works) {
  const items = [theReel(), ...works];
  state.items = items;
  state.count = 1 + works.filter((w) => w.listed).length;
  els.list.innerHTML = items.slice(0, state.count).map((c, i) =>
    `<li><button type="button" data-i="${i}"><span class="n">${c.soon ? "" : `[${String(i).padStart(2, "0")}]`}</span> ${c.short}</button></li>`).join("");
  els.list.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-i]");
    if (!b) return;
    const i = +b.dataset.i;
    // the row in front acts: a project opens, the reel plays, "Under construction" has nothing to open; any other row rolls to its project
    if (i === state.slot && i === state.active) {
      if (i === 0) playFilm(0); else enterCase(i);
      return;
    }
    if (!rolling.go(i)) goTo(viewportsForIndex(i, state.count));
  });
}

// ---------- the index: the brands, three to a TV, on the way down the cables (tvs.js) ----------
// the renderer draws them, and says where each one is (onMessage, "tvs"); here are the buttons that go over them
const all = { box: $(".all") };
const brands = []; // those of brands.js, with { label: the name in one line, i: its project's place in state.items, or −1 }
const tvs = { list: $(".tvs"), n: 0, cells: [], boxes: [], timer: 0, over: -1,
  now: [] }; // n: how many TVs; now: the brand on each
const tileOf = (i) => (i > 0 ? i - 1 : -1);
/** the project of the brand that is on TV `k` */
const jobOn = (k) => brands[tvs.now[k]]?.i ?? -1;
function buildAll() {
  for (const b of BRANDS) brands.push({ ...b, label: b.name.replaceAll("\n", " "), i: b.job ? state.items.findIndex((c) => c.id === b.job) : -1 });
  $(".all__names").textContent = `${brands.map((b) => b.label).join(", ")}.`;
  const n = (tvs.n = Math.ceil(brands.length / TURNS));
  tvs.list.replaceChildren(...Array.from({ length: n }, (_, k) => {
    const li = document.createElement("li");
    li.dataset.tv = k;
    li.innerHTML = `<button class="tv" type="button"></button><button class="tv__film play" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6l11-6.8z"/></svg></button>`;
    return li;
  }));
  layTvs();
  tuneTvs(0);
  const on = (e) => +(e.target.closest("li")?.dataset.tv ?? -1);
  const peek = (k, ms) => { clearTimeout(tvs.timer); tvs.timer = setTimeout(() => { state.peek = jobOn(k) > 0 ? k : -1; }, ms); };
  tvs.list.addEventListener("pointermove", (e) => {
    const k = on(e);
    if (e.pointerType !== "mouse" || state.fast || k === tvs.over || root.classList.contains("from-tv")) return;
    tvs.over = k;
    peek(k, 60); // (passing over one is not pointing at it)
  });
  tvs.list.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { tvs.over = -1; peek(-1, 120); } });
  tvs.list.addEventListener("focusin", (e) => {
    if (!root.classList.contains("by-keys")) return;
    const k = on(e);
    peek(k, 0);
    // (those further down are not in the view yet: to where it shows a brand with a project, if it has one)
    if (k >= 0 && post && !tvInView(k)) lenis.scrollTo(spotOf(brandsOf(k).find((b) => brands[b].i > 0) ?? k + tvs.n) * unit, { duration: reducedMQ.matches ? 0 : 0.6, immediate: reducedMQ.matches, force: true });
  });
  tvs.list.addEventListener("focusout", () => { if (root.classList.contains("by-keys")) peek(-1, 60); });
  tvs.list.addEventListener("click", (e) => {
    const k = on(e), i = k < 0 ? +(e.target.closest("li")?.dataset.i ?? -1) : jobOn(k);
    if (i < 1) return;
    if (e.target.closest(".tv__film")) return playFilm(i);
    if (k >= 0) setActive(i, state.count, k);
    enterCase(i, { from: "index" });
  });
}
/** the brands of TV `k`, in the order it shows them */
const brandsOf = (k) => Array.from({ length: TURNS }, (_, j) => k + j * tvs.n).filter((b) => b < brands.length);
/** where the scroll has the TV of brand `b` well in the view */
const spotOf = (b) => Math.max(BRANDS_AT[0], Math.min(BRANDS_AT[1], tvs.cells[b % tvs.n].v));
const ON_AIR = 3.4; // seconds a TV is on one brand (long enough to read a logo and point at it)
/** what the pointer's chip says over the brand TVs: a TV pointed at whose brand has a project opens it (state.peek is -1 on the others) */
const tvChip = () => (state.peek >= 0 && tvs.over >= 0 && !touch.matches && !root.classList.contains("from-tv") ? `${t("Open case")} →` : "");
/** each TV changes brands by itself, one now and another then, but not the one that is pointed at (for who asked for less motion: as the scroll takes it up the view) */
function tuneTvs(v) {
  if (root.classList.contains("no-gl")) return; // (there, they are all in the view)
  const held = root.classList.contains("by-keys") ? +(document.activeElement?.closest(".tvs li")?.dataset.tv ?? -1) : tvs.over, time = performance.now() / 1000 / ON_AIR;
  tvs.cells.forEach((c, k) => {
    if (k === held) return;
    const set = brandsOf(k), j = reducedMQ.matches ? Math.min(set.length - 1, v < c.v - c.w ? 0 : v < c.v + c.w ? 1 : 2) : Math.floor(time + k * 0.618) % set.length;
    if (set[j] !== tvs.now[k]) putBrand(k, set[j]);
  });
}
/** TV `k` changes to brand `b` */
function putBrand(k, b) {
  const it = brands[b], c = state.items[it.i], li = tvs.list.children[k];
  tvs.now[k] = b;
  li.toggleAttribute("data-job", !!c);
  li.firstChild.setAttribute("aria-label", c && c.short !== it.label ? `${it.label}, ${c.title}` : it.label);
  li.lastChild.setAttribute("aria-label", `${t("Watch film")}: ${it.label}`);
  li.lastChild.hidden = !c?.films?.length;
  if (tvs.over === k) tvs.over = -1;
  post?.({ type: "brand", tv: k, brand: b });
}
/** the TV that the camera goes into for project `i`: the one pointed at, or one with a brand it was for, or the nearest one; { k, b: its brand } */
function tvFor(i) {
  if (state.tv >= 0 && jobOn(state.tv) === i) return { k: state.tv, b: tvs.now[state.tv] };
  const every = [...brands.keys()], has = every.filter((b) => brands[b].i === i), off = (b) => Math.abs(spotOf(b) - state.v);
  const b = (has.length ? has : every).reduce((p, q) => (off(q) < off(p) ? q : p));
  return { k: b % tvs.n, b };
}
/** is that TV well inside the window? */
const tvInView = (k) => { const b = tvs.boxes, y = b[k * 4 + 1], h = b[k * 4 + 3]; return !!b[k * 4 + 2] && y - h * 0.5 > innerHeight * 0.06 && y + h * 0.5 < innerHeight * 0.98; };
/** the buttons go over the TVs, wherever those are now */
function overTvs(boxes) {
  if (root.classList.contains("no-gl")) return;
  [...tvs.list.children].forEach((li, k) => {
    const [x, y, w, h] = boxes.subarray(k * 4, k * 4 + 4), was = tvs.boxes;
    if (w !== was[k * 4 + 2] || h !== was[k * 4 + 3]) { li.style.width = `${w}px`; li.style.height = `${h}px`; }
    if (x !== was[k * 4] || y !== was[k * 4 + 1] || w !== was[k * 4 + 2]) li.style.transform = w ? `translate3d(${x - w / 2}px,${y - h / 2}px,0)` : "translate3d(0,-200vh,0)";
  });
  tvs.boxes = boxes;
}
/** without 3D: all of them, as they are */
function flatBrands() {
  if (!brands.length) return;
  tvs.list.replaceChildren(...brands.map((b) => {
    const li = document.createElement("li"), box = li.appendChild(Object.assign(document.createElement(b.i > 0 ? "button" : "div"), { className: "tv", textContent: b.label }));
    if (b.i > 0) { li.dataset.i = b.i; box.type = "button"; }
    box.style.cssText = `background:${b.to ? `linear-gradient(135deg,${b.bg},${b.to})` : b.bg};color:${b.ink}`;
    return li;
  }));
  state.slot = -1; // (and the caption says so)
  cardsOnFlat();
}
/** their cards, with the logos, in place of the names */
async function cardsOnFlat() {
  const pic = await drawBrands(brands), el = Object.assign(document.createElement("canvas"), { width: pic.width, height: pic.height });
  el.getContext("2d").drawImage(pic, 0, 0);
  pic.close();
  const blob = await new Promise((done) => el.toBlob(done, "image/webp", 0.92));
  if (!blob) return;
  const { across } = CARD, down = Math.ceil(brands.length / across), url = URL.createObjectURL(blob);
  [...tvs.list.children].forEach((li, k) => {
    li.firstChild.style.cssText = `background:url(${url}) ${((k % across) / (across - 1)) * 100}% ${(Math.floor(k / across) / (down - 1)) * 100}%/${across * 100}% ${down * 100}%;color:transparent`;
  });
}
/** where each TV hangs */
function layTvs() {
  const { width, height } = dims(), aspect = width / height, before = (state.count - 1) * PACE.list; // (how far down the list has gone when it ends)
  tvs.cells = brandDrop(tvs.n, aspect, { from: at("index", 0.05), to: at("index", 1), end: at("index", 0.97), down: (v) => before + drop(v) });
  tvs.drop = { cells: tvs.cells, aspect, tan: Math.tan((towerFov(aspect) * Math.PI) / 360) };
  post?.({ type: "tvs-drop", ...tvs.drop });
}
/** what the renderer has to know about them */
async function postTvs({ brands: drawn = true } = {}) {
  const tell = (m, t) => post?.(m, t);
  tell({ type: "tvs-drop", ...tvs.drop });
  tell({ type: "feature", tile: state.slot === state.count ? tileOf(state.active) : -1, tv: state.tv, brand: state.brand });
  if (!drawn) return;
  const bitmap = await drawBrands(brands);
  if (post) post({ type: "brands", bitmap, n: brands.length, now: tvs.now }, [bitmap]); else bitmap.close();
}
/** where item `i` is, in viewports: in the index, or in the list of selected projects if it is there */
function placeOf(i, from = "list") {
  if (from !== "index" && i < state.count) return viewportsForIndex(i, state.count);
  const { k, b } = tvFor(i);
  return tvInView(k) && state.v > at("turn", 0.6) && state.v < at("core", 0.1) ? state.v : spotOf(b);
}

// ---------- skills: the LED wall is tuned to them ----------
const tuner = { box: $(".skills"), n: $(".skills__n"), name: $("#skillName"), line: $(".skills__line"), tools: $(".skills__tools"), proof: $(".skills__proof"),
  all: $(".skills__all"), list: $(".tuner ol") };
const writeSkills = () => {
  tuner.list.innerHTML = skills.map((s, k) => `<li><button type="button" data-k="${k}">${s.short.replace("&", "&amp;")}</button></li>`).join("");
  // all four in words, for who does not see the wall (scripts/seo-build.mjs writes the same into the served page)
  tuner.all.replaceChildren(...skills.map((s) => Object.assign(document.createElement("li"), { textContent: `${s.name}. ${s.line} ${s.tools.map((x) => x.label).join(", ")}.` })));
};
function buildSkills() {
  tuner.box.style.setProperty("--n", skills.length);
  writeSkills();
  tuner.list.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) goTo(stepAt("skills", +b.dataset.k, skills.length)); });
  tuner.proof.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) visit(+b.dataset.i); });
}
function setSkill(k) {
  if (k === state.skill || !skills[k]) return;
  state.skill = k;
  const s = skills[k];
  tuner.n.textContent = `${k + 1}/${skills.length}`;
  tuner.box.style.setProperty("--hue", s.color);
  tuner.name.replaceChildren(...s.title.flatMap((t, i) => [...(i ? [" "] : []), Object.assign(document.createElement("span"), { textContent: t })]));
  tuner.line.textContent = s.line;
  tuner.tools.replaceChildren(...s.tools.map((t) => {
    const li = document.createElement("li");
    li.title = t.label;
    li.setAttribute("aria-label", t.label);
    const p = document.createElement(t.icon ? "i" : "b");
    if (t.icon) p.style.maskImage = p.style.webkitMaskImage = `url("${t.icon}")`; else p.textContent = t.mono;
    li.append(p, Object.assign(document.createElement("span"), { textContent: t.label }));
    return li;
  }));
  tuner.proof.replaceChildren(...s.proof.slice(0, 2).map((i) => {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: `${state.items[i].short} →` });
    b.dataset.i = i;
    b.setAttribute("aria-label", `${t("See")} ${state.items[i].title}`);
    return b;
  }));
  if (phone() && !reducedMQ.matches) [tuner.name.parentNode, tuner.tools.parentNode].forEach((el) => el.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 450, easing: "cubic-bezier(.22,1,.36,1)" }));
  tuner.list.querySelectorAll("button").forEach((b, j) => { b.toggleAttribute("data-on", j === k); if (j === k) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
}
/** a cut to another part of the page, through black */
async function cut(v, then) {
  const gl = $("#gl"), ms = reducedMQ.matches ? 0 : 260;
  const out = gl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: "ease-in", fill: "forwards" });
  await new Promise((r) => setTimeout(r, ms));
  lenis.scrollTo(v * unit, { immediate: true, force: true });
  await new Promise((r) => setTimeout(r, 120));
  then?.();
  out.cancel();
  gl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: "ease-out" });
}
/** to a project from the skills, and back there when it is closed */
function visit(i) {
  const home = state.v, from = i < state.count ? "list" : "index";
  cut(placeOf(i, from), () => { room.home = home; enterCase(i, { from }); });
}

/** item `i` is in focus, at that place of the list. state.count: at the TVs; tv: the one pointed at there (−1: none) */
function setActive(i, slot, tv = -1) {
  const brand = tv < 0 ? -1 : tvs.now[tv];
  if ((i === state.active && slot === state.slot && tv === state.tv && brand === state.brand) || !state.items) return;
  const same = i === state.active, at = slot === state.count;
  Object.assign(state, { active: i, slot, tv, brand });
  els.list.querySelectorAll("button").forEach((b, j) => { b.toggleAttribute("data-on", j === slot); if (j === slot) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
  for (const li of tvs.list.children) li.toggleAttribute("data-on", tv >= 0 && +li.dataset.tv === tv);
  post?.({ type: "feature", tile: at ? tileOf(i) : -1, tv, brand });
  els.cap.toggleAttribute("data-idle", i < 0);
  writeCaption();
  const c = state.items[i];
  caseVideo?.focus(slot, (i > 0 && c.loop) || null);
  if (!same) showFlat();
}
/** the words of what is in focus */
function writeCaption() {
  const { active: i, slot, brand } = state, at = slot === state.count;
  const c = state.items[i], b = !c || brands[brand]?.i === i ? brands[brand] : null;
  const words = !at ? [[c.client, c.year], c.title, c.role] : b ? [c ? [!b.label.startsWith(c.short) && c.short, c.year] : [], b.label, c?.role]
    : c ? [[c.client, c.year], c.title, c.role] : [[], `${brands.length} ${t("brands")}`];
  // (a phone: where in the list this is. The bar counts every entry, the number only those that open a case)
  const n = state.count, opens = (x) => !x.soon, place = !at && i > 0 && c && opens(c) ? state.items.slice(1, i + 1).filter(opens).length : 0;
  const two = (k) => String(k).padStart(2, "0");
  els.capAt.hidden = at;
  els.cap.style.setProperty("--list-at", at ? "0" : ((i + 1) / n).toFixed(3));
  els.capAtN.textContent = place ? `${two(place)} / ${two(state.items.slice(1, n).filter(opens).length)}` : "";
  els.capMeta.textContent = words[0].filter(Boolean).join(", ");
  els.capTitle.textContent = words[1];
  els.capRole.textContent = words[2] || "";
  // the reel plays, "Under construction" leads to an e-mail, a project opens
  // (the address is the project's text page, for a new tab and for crawlers; a plain click opens the room: the click handler)
  els.capOpen.href = c?.soon ? "mailto:lgczaika@gmail.com" : i === 0 || !c?.id ? "#" : c.page ? `${lang() === "pt" ? "/pt" : ""}/work/${c.id}/` : `?work=${c.id}`;
  els.capOpen.replaceChildren(t(i === 0 ? "Watch reel" : c?.soon ? "Let's talk" : "Open case"), glyph(i === 0 ? "▶" : "→"));
  els.capOpen.toggleAttribute("data-soon", !!c?.soon);
  els.capOpen.hidden = i === 0 && !showreel?.films.length;
  els.capFilm.hidden = i === 0 || !c?.films?.length; // (on the reel the action above is that already)
  els.capFilm.firstChild.textContent = `${t("Watch film")} `;
}
/** an arrow or a play sign beside a word: not read out, and not part of the word */
function glyph(g) {
  const i = document.createElement("i");
  i.setAttribute("aria-hidden", "true");
  i.textContent = g;
  return i;
}
/** a phone, or a tablet held upright: the list of names gives way to one block at the foot (style.css, .small); its rows are not to be landed on */
function setSmall() {
  const on = phone() || (innerWidth <= 820 && innerHeight > 480);
  // (a phone lying down: the words go to the left of the picture, and the names leave too: style.css, .short)
  const short = touch.matches && innerWidth > innerHeight && innerHeight <= 480;
  root.classList.toggle("small", on);
  root.classList.toggle("short", short);
  els.list.querySelectorAll("button").forEach((b) => { if (on || short) b.tabIndex = -1; else b.removeAttribute("tabindex"); });
}
/** where an element is in the window, for the player to grow out of it */
const boxOf = (el) => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
/** the hero's two buttons: the reel goes first, in green, when it is the new main one; with no reel, only the work */
function writeHero() {
  const reelBtn = $("[data-reel]"), work = $("[data-work]"), has = !!showreel?.films.length, first = has && showreel.main;
  // the eyebrow names the year only with the main reel of that year
  const eyebrow = $(".hero__l>.label").firstChild;
  if (eyebrow?.nodeType === 3) eyebrow.nodeValue = showreel?.main ? "// Reel 2026 " : "// Reel ";
  reelBtn.hidden = !has;
  reelBtn.className = first ? "btn" : "btn btn--quiet";
  work.className = first ? "btn btn--quiet" : "btn";
  if (first) work.before(reelBtn); else work.after(reelBtn);
}
if (params.has("debug")) window.__hero = (main) => { reelMain = main; if (showreel) showreel.main = main; writeHero(); };
/** scrolls to a place of the timeline (in viewports), out of the project first if one is open */
function goTo(v, { immediate = false } = {}) {
  const inCase = room.open > 0;
  exitCase();
  clearTimeout(room.go);
  const far = Math.abs(v - state.v);
  room.go = setTimeout(() => {
    closed(); // (the list takes the scroll back first: Lenis's start() resets it, so it must come before the jump, not after)
    lenis.scrollTo(v * unit, immediate || reducedMQ.matches ? { immediate: true, force: true } : { duration: Math.min(2.6, 1.1 + far * 0.16), force: true });
  }, inCase ? 560 : 0);
}

/** without 3D: the pictures of the project in focus, as they are */
const flat = $(".flat");
function showFlat() {
  if (!root.classList.contains("no-gl") || !state.items) return;
  const c = state.items[Math.max(0, state.active)];
  flat.replaceChildren(...(c.slides || []).slice(0, c.most).map((src, k) => Object.assign(new Image(), { src, alt: `${c.title}, ${t("picture")} ${k + 1}`, loading: k ? "lazy" : "eager", decoding: "async" })));
  flat.scrollLeft = 0;
}

// ---------- project room (phase 3) ----------
// count: how many pictures, and so how many steps the arrows take
// layout: its own, if it has one (stages.js); zoom: the piece of it brought up close (−1: none)
const room = { layout: null, zoom: -1, open: -1, from: "list", home: -1, cxT: 0, count: 0, words: 0, snap: 0, dragged: false, closedAt: -1e9, go: 0 };
const roomEls = {
  meta: $(".case__meta"), title: $(".case__title"), story: $(".case__story"), tags: $(".case__tags"),
  link: $(".case__link"), stop: $(".case__stop"), count: $(".case__count"), next: $(".case__next"), hint: $(".case__hint"), touch: $(".case__touch"),
};
const TOUCH_HINT = "ft5-swipe"; // (sessionStorage: the hint for a finger has been shown in this visit)
const layoutOf = (c) => (post && !root.classList.contains("no-gl") && LAYOUTS[c.id]) || null;
// as many monitors as the job has pictures (its film counts as one): a picture is never shown twice
const monitorsFor = (c) => layoutOf(c)?.stops.length ?? Math.min(c.most, root.classList.contains("no-gl") ? Math.max(1, c.slides.length) : Math.max(1, (c.loop && c.listed ? 1 : 0) + c.slides.length));

/** from: the list or the index, whichever its thumbnail is in (if not said, the one on show) */
function enterCase(i, { push = true, from = i >= state.count || state.slot === state.count ? "index" : "list" } = {}) {
  const c = state.items?.[i];
  if (!c || c.soon || i === 0 || room.open === i) return;
  clearTimeout(room.go);
  closed(false);
  room.open = i; room.from = from; room.cxT = 0; room.count = monitorsFor(c); room.layout = layoutOf(c); room.zoom = -1;
  root.classList.toggle("own-layout", !!room.layout);
  root.classList.remove("case-moved");
  updateCount();
  root.classList.toggle("one-pic", room.count < 2);
  touchHint();
  if (push) history.pushState({ work: c.id }, "", `?work=${c.id}`);
  lenis.stop();
  // settle the list on this screen while its frame opens
  const y = placeOf(i, from) * unit;
  if (from === "index") {
    const { k, b } = tvFor(i);
    state.peek = -1; clearTimeout(tvs.timer);
    if (tvs.now[k] !== b) putBrand(k, b);
    setActive(i, state.count, k);
  }
  if (Math.abs(lenis.scroll - y) > 1) lenis.scrollTo(y, { duration: 0.45, force: true });
  root.classList.add("in-case");
  root.removeAttribute("data-over");
  writeRoom();
  postEnter();
  if (reducedMQ.matches) fadeIn();
  $(".case__back").focus({ preventScroll: true });
}
/** the words of the project that is open */
function writeRoom() {
  const { open: i, from } = room, c = state.items[i];
  roomEls.meta.textContent = [c.client, c.year].filter(Boolean).join(", ");
  roomEls.title.textContent = c.title;
  roomEls.tags.textContent = c.role;
  // the visible words are drawn in the room (case-text.js); these are the same ones for screen readers
  const facts = [
    ["", c.line], ...c.facts.map((f) => [f.label, [f.value, f.note].filter(Boolean).join(", ").replaceAll("\n", ", ")]),
    ["Software", c.tools.map((t) => t.label).join(", ")],
  ];
  roomEls.story.replaceChildren(...facts.filter(([, text]) => text).flatMap(([label, text]) => {
    const h = document.createElement("h3"), p = document.createElement("p");
    h.textContent = label; p.textContent = text;
    return label ? [h, p] : [p];
  }));
  document.querySelectorAll(".case__link ~ .case__link").forEach((el) => el.remove());
  roomEls.link.hidden = !c.links.length;
  c.links.forEach((l, k) => {
    const el = k ? roomEls.link.parentNode.appendChild(roomEls.link.cloneNode(true)) : roomEls.link;
    el.href = l.url;
    el.toggleAttribute("data-film", !!l.film);
    el.target = l.film ? "" : "_blank";
    el.firstChild.textContent = `${l.label} `;
    el.lastElementChild.textContent = l.film ? "▶" : "↗";
  });
  // how to move and how to leave (with one picture there is nowhere to move to)
  const one = room.count < 2;
  roomEls.hint.textContent = t(one ? "Click outside to close" : "Drag or scroll · click outside to close");
  roomEls.touch.textContent = t(one ? "Tap outside to close" : "Swipe · tap outside to close");
  $(".case__back").textContent = room.home >= 0 ? "← Skills" : t(from === "index" ? "← Brands" : "← All work");
  const ring = state.items.slice(1, from === "index" ? undefined : state.count).flatMap((o, k) => (o.soon ? [] : [k + 1])), nx = ring[(ring.indexOf(i) + 1) % ring.length];
  roomEls.next.replaceChildren(t("Next"), Object.assign(document.createElement("span"), { textContent: `: ${state.items[nx].short}` }), glyph("→"));
  roomEls.next.dataset.i = String(nx);
}
/** on a touch screen, the first project of the visit says how it works there, for 4 s or until the first swipe */
function touchHint() {
  clearTimeout(room.hintOff);
  root.classList.remove("touch-hint");
  if (!touch.matches) return;
  try { if (sessionStorage.getItem(TOUCH_HINT)) return; sessionStorage.setItem(TOUCH_HINT, "1"); } catch { /* (shown each time, then) */ }
  root.classList.add("touch-hint");
  room.hintOff = setTimeout(() => root.classList.remove("touch-hint"), 4000);
}
/** for who asked for less motion: the room is cut to, through black, instead of opening up */
const fadeIn = () => $("#gl").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: "ease-out" });
function postEnter() {
  const i = room.open, c = state.items[i];
  post?.({ type: "enter", index: room.from === "index" ? state.count : i, work: i - 1, id: c.id, count: room.count, video: !!c.loop, tint: c.tint, film: c.films.length > 0 });
  postWords();
}
/** sets the case's words for this window, and sends them to be hung in the room */
async function postWords() {
  const i = room.open, job = ++room.words;
  if (i < 0) return;
  // (measuring the words takes a while: the click that opened the room gets its frame first; the room's way in hides the wait)
  await (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => setTimeout(r, 0)));
  if (job !== room.words || room.open !== i) return;
  const c = state.items[i], L = layoutText({ ...c, links: c.links.filter((l) => !l.film) }, innerWidth, glHeight(), innerHeight); // (the film has its button on the picture)
  const { bitmap, quads } = await drawText(L);
  if (job !== room.words || room.open !== i || !post) { bitmap.close(); return; }
  post({ type: "words", bitmap, quads, W: L.W, H: L.H, scrim: L.scrim }, [bitmap]);
}

/** next: in the index, the one it goes on to */
function exitCase({ push = true, next = -1 } = {}) {
  clearTimeout(room.go);
  if (room.open < 0) return;
  room.open = -1;
  room.closedAt = performance.now();
  clearTimeout(room.snap);
  room.cxT = Math.round(room.cxT);
  room.layout = null; room.zoom = -1;
  root.classList.remove("up-close");
  stopPieces();
  if (push) history.pushState({}, "", location.pathname);
  // the list's words stay away until the frame has shut on its picture (the renderer says when: "closed"), and the list holds still till then
  const shutting = !!post && !reducedMQ.matches;
  root.classList.toggle("closing", shutting);
  clearTimeout(room.shut);
  if (shutting) room.shut = setTimeout(closed, 1100); // (in case the renderer does not say)
  else if (post && reducedMQ.matches) { // (reduced motion: the room fades out in .2s; the list's words wait for that)
    root.classList.add("closing");
    room.shut = setTimeout(closed, 200);
  }
  root.classList.remove("in-case");
  const tv = room.from === "index" ? tvs.list.querySelector(`li[data-on] .tv`) : null, inside = $(".case").contains(document.activeElement);
  if (tv && post && !reducedMQ.matches) { // (nothing over the wall until the camera is out of the TV)
    root.classList.add("from-tv");
    clearTimeout(room.out);
    room.out = setTimeout(() => {
      root.classList.remove("from-tv");
      if (inside && room.open < 0) tv.focus({ preventScroll: true });
    }, 980);
  }
  post?.({ type: "exit", next: tileOf(next) });
  if (reducedMQ.matches) fadeIn();
  if (inside) (tv || els.capOpen).focus({ preventScroll: true });
  if (!shutting) lenis.start();
  const home = room.home;
  room.home = -1;
  if (home >= 0) room.go = setTimeout(() => cut(home), reducedMQ.matches ? 0 : 520);
}

/** the frame has shut (back: the list comes back now; false: a project opens again before it did) */
function closed(back = true) {
  clearTimeout(room.shut);
  if (!root.classList.contains("closing")) return;
  root.classList.remove("closing");
  if (!back || room.open >= 0) return;
  root.classList.add("reopen"); // (its words fade in, this once: otherwise they follow the scroll as they are)
  clearTimeout(room.reopen);
  room.reopen = setTimeout(() => root.classList.remove("reopen"), 400);
  if (!nav.isOpen && !film.isOpen) lenis.start();
}
/** case → case: the frame closes on the thumbnail, the list rolls to the other one, and that one opens */
function goToCase(i) {
  const { from, home } = room;
  room.home = -1; // (not yet)
  exitCase({ push: false, next: from === "index" ? i : -1 });
  room.home = home;
  room.go = setTimeout(() => {
    if (from === "index") return enterCase(i, { from }); // (the camera goes from one TV to the other)
    closed(); // (as in goTo: Lenis restarts before the roll, or its start() would cut the roll short)
    lenis.scrollTo(placeOf(i, from) * unit, { duration: 0.6, immediate: reducedMQ.matches, force: true });
    room.go = setTimeout(() => enterCase(i, { from }), 620);
  }, 560);
}

// ---------- the films ----------
function hold(open) { // the page under a film holds still, and is quiet
  root.classList.toggle("film-on", open);
  if (open) lenis.stop(); else if (room.open < 0 && !nav.isOpen) lenis.start();
  reel?.setPaused(open);
  caseVideo?.setWanted(!open);
  wallVideo?.setWanted(!open);
  for (const v of live) v.setWanted(!open);
  post?.({ type: "visibility", hidden: open });
}
const films = createFilm({ calm: () => reducedMQ.matches, onToggle: hold });
// a piece with `live` (the Combalista rig) opens the rig itself, over the page like a film; its code comes only then.
// The rest of the page sees the two as one player
let rig = null;
const film = {
  open: films.open,
  close: (o) => (rig?.isOpen ? rig.close(o) : films.close(o)),
  get isOpen() { return films.isOpen || !!rig?.isOpen; },
  get leaving() { return films.leaving || !!rig?.leaving; },
  set leaving(v) { films.leaving = v; if (rig) rig.leaving = v; },
};
async function openRig(i, box, spec) {
  rig ||= (await import("./live-rig.js")).createRig({ calm: () => reducedMQ.matches, onToggle: hold });
  if (room.open === i && !films.isOpen) rig.open({ riv: spec.riv, title: t("Combalista, live rig"), from: box });
}
/** the film of item `i`: in its room, the one the picture in front is of, if it has a name (the picture's file has it too).
 *  box: where that picture is in the window: it grows out of it */
function playFilm(i, box = null, name = "") {
  const c = state.items?.[i];
  if (!c?.films?.length) return;
  const pic = room.open === i && c.loop && !room.layout ? c.slides[Math.round(room.cxT) - (root.classList.contains("no-gl") ? 0 : 1)] : "";
  const start = Math.max(0, c.films.findIndex((f) => f.name && (name ? f.name === name : pic?.includes(f.name))));
  film.open({ films: c.films, title: i === 0 ? showreel.title : c.title, poster: pic || c.slides?.[0] || "", start, from: box });
}

// what the pointer is on in the room (the renderer knows where the monitors are)
function onPick({ hover, k, text, link, list, play, box, piece, wall }) {
  if (hover && wall !== undefined) { state.onWall = wall; return; }
  if (wall) return touch.matches || steps.next(); // (the LED wall has been clicked)
  if (list) return onListPick({ hover, play, box });
  if (room.open < 0) return;
  const front = Math.round(room.cxT);
  const it = room.layout?.pieces[piece];
  if (hover) root.dataset.over = room.zoom >= 0 ? "back" : play ? "play" : it ? "near" : link ? "link" : text ? "text" : k < 0 ? "out" : k === front ? "front" : "side";
  else if (room.zoom >= 0) zoomTo(-1);               // whatever was clicked: it goes back to its place
  else if (play && it?.live && !touch.matches) openRig(room.open, box, it.live);
  else if (play) playFilm(room.open, box, it?.film);
  else if (it) zoomTo(piece);
  else if (link) window.open(link, "_blank", "noopener");
  else if (text) return;
  else if (k < 0) exitCase();                        // clicked away from the monitors: back to the list
  else if (k !== front) browse(k, false);            // clicked one of the others: bring it to the front
}
/** the same in the list, where there is only the play button of the picture in focus; anywhere else on it opens the project */
function onListPick({ hover, play, box }) {
  if (hover) { root.toggleAttribute("data-play", !!play); return; }
  if (room.open >= 0 || film.isOpen) return;
  if (play) playFilm(Math.max(0, state.active), box);
  else if (listClick) { const go = listClick; listClick = null; go(); }
}
let listClick = null; // what a click in the list does, unless it was on the button
const inBox = (el, e) => { const b = el.getBoundingClientRect(); return b.width > 0 && e.clientX > b.left - 12 && e.clientX < b.right + 12 && e.clientY > b.top - 12 && e.clientY < b.bottom + 12; };

/** brings piece `k` of the room up close (−1: none) */
function zoomTo(k) {
  if (room.zoom === k) return;
  room.zoom = k;
  root.removeAttribute("data-over");
  root.classList.toggle("up-close", k >= 0);
  post?.({ type: "zoom", piece: k });
}
// the pieces that are films play while the visitor is at their place
const live = [];
function tunePieces(stop) {
  if (!room.layout) return;
  let n = 0;
  room.layout.pieces.forEach((p, k) => {
    if (!p.loop || (quality.lean && n)) return; // (a phone plays one)
    live[n] ||= createCaseVideo({
      settle: 60,
      onFrame(piece, frame, prog) { if (post && room.layout) post({ type: "piece", piece, frame, prog }, [frame]); else frame.close?.(); },
    });
    live[n++].focus(k, p.stop === stop ? p.loop : null);
  });
}
const stopPieces = () => { for (const v of live) v.stop(); };

function updateCount() {
  const k = Math.round(room.cxT), at = room.layout?.stops[k];
  if (at?.title) { roomEls.stop.children[0].textContent = t(at.title); roomEls.stop.children[1].textContent = t(at.note); }
  root.classList.toggle("at-stop", !!at?.title);
  if (room.open > 0) tunePieces(k);
  if (room.open > 0 && k !== 0) { root.classList.add("case-moved"); root.classList.remove("touch-hint"); } // (the hints have done their work)
  roomEls.count.textContent = `${String(k + 1).padStart(2, "0")} / ${String(room.count).padStart(2, "0")}`;
}
function browse(to, snapLater = true) {
  zoomTo(-1);
  const way = to - room.cxT;
  room.cxT = Math.min(room.count - 1, Math.max(0, to));
  updateCount();
  if (!post) { const pic = flat.children[Math.round(room.cxT)]; if (pic) flat.scrollTo({ left: pic.offsetLeft, behavior: reducedMQ.matches ? "auto" : "smooth" }); }
  clearTimeout(room.snap);
  // (from one place to the next, a nudge is enough)
  if (snapLater) room.snap = setTimeout(() => { room.cxT = room.layout ? (way > 0 ? Math.ceil(room.cxT - 0.12) : Math.floor(room.cxT + 0.12)) : Math.round(room.cxT); updateCount(); }, room.layout ? 220 : 160);
}

// one turn of the wheel, or one stroke of a trackpad, brings the next picture to the front (a brush of 12 px does not); at the first
// and the last there is nothing more that way
createGesture({
  on: () => room.open >= 0 && !nav.isOpen && !film.isOpen, start: 30, prevent: true,
  step(dir) {
    const to = dir > 0 ? Math.floor(room.cxT + 0.001) + 1 : Math.ceil(room.cxT - 0.001) - 1;
    if (to >= 0 && to < room.count) browse(to, false);
  },
});
let drag = null;
addEventListener("keydown", () => root.classList.add("by-keys"), true);
addEventListener("pointerdown", (e) => {
  root.classList.remove("by-keys");
  room.dragged = false;
  if (room.open > 0 && post && !e.target.closest("a,button,.hdr")) drag = { x: e.clientX, cx: room.cxT };
});
addEventListener("pointermove", (e) => {
  if (!drag) return;
  if (!room.dragged && Math.abs(e.clientX - drag.x) < 6) return; // still a click
  room.dragged = true;
  browse(drag.cx - (e.clientX - drag.x) / (innerWidth * 0.28));
}, { passive: true });
const dragEnd = () => { if (drag && room.dragged) browse(Math.round(room.cxT), false); drag = null; };
const pointerOff = (e) => {
  dragEnd();
  // a finger leaves no pointer behind: the room turns back to face the picture
  if (room.open > 0 && e.pointerType === "touch") state.px = state.py = 0;
};
addEventListener("pointerup", pointerOff);
addEventListener("pointercancel", pointerOff);
addEventListener("keydown", (e) => {
  if (room.open < 0 || nav.isOpen || film.isOpen) return;
  if (e.key === "Escape") { if (room.zoom >= 0) zoomTo(-1); else exitCase(); }
  else if (e.key === "ArrowRight") browse(Math.round(room.cxT) + 1, false);
  else if (e.key === "ArrowLeft") browse(Math.round(room.cxT) - 1, false);
});
addEventListener("popstate", () => {
  if (film.leaving) { film.leaving = false; return; } // (it took its own step of the history with it)
  if (film.isOpen) { film.close({ popped: true }); return; }
  const id = asked(new URLSearchParams(location.search));
  const i = id ? state.items.findIndex((c) => c.id === id) : -1;
  if (i > 0) { jumpToCase(i); enterCase(i, { push: false, from: i < state.count ? "list" : "index" }); } else exitCase({ push: false });
});
function jumpToCase(i) { lenis.scrollTo(placeOf(i) * unit, { immediate: true, force: true }); }

document.addEventListener("click", (e) => {
  if (e.target.closest(".hdr")) return;
  const reelBtn = e.target.closest("[data-reel]");
  if (reelBtn) { e.preventDefault(); playFilm(0, boxOf(reelBtn)); return; }
  if (e.target.closest(".cap__film")) { playFilm(state.active); return; }
  if (e.target.closest("[data-film]")) { e.preventDefault(); playFilm(room.open); return; }
  if (e.target.closest(".live-try__go")) {
    const p = room.layout?.pieces.find((x) => x.live);
    if (p && liveBox) openRig(room.open, liveBox, p.live);
    return;
  }
  const open = e.target.closest(".cap__open");
  if (open) {
    if (open.hasAttribute("data-soon")) return; // (the e-mail opens)
    if (state.active > 0 && (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return; // (a new tab or window: the text page; the reel's is nowhere)
    e.preventDefault();
    if (state.active === 0) playFilm(0); else enterCase(state.active);
    return;
  }
  if (e.target.closest(".case__back")) { e.preventDefault(); exitCase(); return; }
  const nb = e.target.closest(".case__next");
  if (nb) { e.preventDefault(); goToCase(+nb.dataset.i); return; }
  if (e.target.closest(".case__prev-m")) { browse(Math.round(room.cxT) - 1, false); return; }
  if (e.target.closest(".case__next-m")) { browse(Math.round(room.cxT) + 1, false); return; }
  // in a room, a click anywhere but on a monitor, the text or a control goes back to the list
  if (room.open > 0) {
    if (room.dragged || e.target.closest("a,button") || inBox($(".case__nav"), e)) return;
    if (post) post({ type: "pick", ...aim(e) });
    else if (!e.target.closest(".flat img,.case__body")) exitCase();
    return;
  }
  if (performance.now() - room.closedAt < 650) return; // the second half of a double click
  if (nav.isOpen || film.isOpen || e.target.closest("a,button,dialog")) return;
  // in the list, a click on the screen itself (the middle of the view) opens the case too
  const spot = aim(e), tap = () => post?.({ type: "tap", ...spot }); // (elsewhere it stirs things up: scene.js)
  if (room.open < 0 && root.classList.contains("list-on") && state.slot < state.count) {
    const x = e.clientX / innerWidth, y = e.clientY / innerHeight, i = state.active;
    const mid = x > 0.3 && x < 0.9 && y > 0.25 && y < 0.75;
    const go = () => { if (i > 0 && !state.items[i].soon && mid) enterCase(i); else if (i === 0 && mid && state.items[0].films?.length) playFilm(0); else tap(); };
    if (!post) return go();
    listClick = () => rolling.click(e) || (rolling.on ? tap() : go());
    post({ type: "pick", ...spot }); // (the play button is in the picture: the renderer knows)
    return;
  }
  tap();
});

const vars = {};
/** a value for the style sheet (only when it changes: the whole page is styled anew each time) */
const put = (name, x) => { if (vars[name] !== x) root.style.setProperty(name, vars[name] = x); };
function updateOverlay(v) {
  // (on a phone the words are gone sooner: the dive goes on without them)
  const heroOut = smooth(at("reel", 0.3), at("dive", touch.matches ? 0.2 : 0.45), v);
  els.hero.style.opacity = String(1 - heroOut);
  els.hero.style.transform = `translate3d(0, ${(-heroOut * 6).toFixed(2)}vh, 0)`;
  els.hero.style.visibility = heroOut > 0.96 ? "hidden" : "visible";
  els.hero.inert = heroOut > 0.5; // (its buttons, fading, can no longer be hit or reached)
  els.hint.style.opacity = String((1 - smooth(0.02, at("reel", 0.4), v)) * 0.85);
  const listIn = smooth(at("shrink", 0.6), at("shrink", 1), v);
  // the brands hand over to the computer under them, then the LED wall's text comes in once the camera is there
  const leave = smooth(at("core", 0), at("core", 0.22), v);
  // the selected projects give way to the brands
  const sel = listIn * (1 - smooth(at("turn", 0.1), at("turn", 0.45), v));
  const ix = smooth(at("turn", 0.5), at("turn", 1), v) * (1 - leave);
  // (the shade under the list's text would hide what comes next)
  const wall = smooth(at("core", 0.04), at("core", 0.3), v);
  put("--wall", wall.toFixed(3));
  put("--list", listIn.toFixed(3));
  put("--leave", leave.toFixed(3));
  put("--sel", sel.toFixed(3));
  put("--ix", ix.toFixed(3));
  root.classList.toggle("sel-in", sel > 0.01);
  root.classList.toggle("sel-on", sel > 0.5);
  root.classList.toggle("ix-in", ix > 0.01);
  root.classList.toggle("ix-on", ix > 0.5);
  root.classList.toggle("ix-soon", ix <= 0.5 && !!state.items[state.count - 1]?.soon && roll(v, state.count) >= state.count - 0.5);
  if (root.classList.contains("no-gl")) tvs.list.scrollTop = local(v, "index") * (tvs.list.scrollHeight - tvs.list.clientHeight); // (without 3D, the scroll goes along the grid)
  // skills: on the LED wall (steps.js). Without 3D, here
  const sk = smooth(at("skills", 0), at("skills", 0.05), v) * (1 - smooth(at("skills", 0.97), at("contact", 0.1), v)) * (skills.length ? 1 : 0);
  const on = stepOf(v, "skills", skills.length), page = steps.page();
  put("--skills", sk.toFixed(3));
  root.classList.toggle("skills-on", sk > 0.02);
  tuner.box.style.setProperty("--at", `${(local(v, "skills") * 100).toFixed(2)}%`);
  setSkill(skills[page] ? page : on.k);
  const clip = skills[page]?.clip || null, edge = Math.min(on.k > 0 ? on.f : 1, on.k < skills.length - 1 ? 1 - on.f : 1);
  state.tune = page;
  state.off = steps.on >= 0 ? 0 : 1 - smooth(0, 0.16, edge);
  const wanted = room.open < 0 ? clip : null;
  if (wallVideo && wanted !== state.clip) wallVideo.focus(page, state.clip = wanted);
  // contact: its text takes the place of the wall's
  const contact = smooth(at("contact", 0.15), at("contact", 0.45), v) * steps.cooled;
  put("--contact", contact.toFixed(3));
  root.classList.toggle("contact-on", contact > 0.02);
  root.classList.toggle("list-on", listIn > 0.5 && leave < 0.5);
  root.classList.toggle("list-in", listIn > 0.01 && leave < 0.99);
  nav.show(v < at("shrink", 0.5) ? "" : v < at("turn", 0.5) ? "work" : v < at("core", 0.5) ? "brands" : page !== CARD_PAGE && v < at("contact", 0.1) ? "skills" : "about");
  const n = state.count, r = roll(v, n);
  // (a phone: between two pictures the block under them fades, so its words never name the wrong one. With a mouse, roll.js does it)
  if (root.classList.contains("small") && !root.classList.contains("rolls")) {
    const c = Math.min(n, Math.max(0, r)), k = Math.min(n - 1, Math.round(c)), d = (c <= n - 1 ? dwell(c) : c) - k;
    put("--near", (1 - smooth(0.12, 0.4, Math.abs(d))).toFixed(3));
  }
  if (r < n - 0.5) setActive(Math.min(n - 1, Math.round(r)), Math.min(n - 1, Math.round(r)));
  else {
    const byKeys = root.classList.contains("by-keys") && tvs.list.contains(document.activeElement); // (the scroll then goes to the one it is on)
    if (state.fast && !touch.matches && !byKeys || ix < 0.2) state.peek = -1;
    if (room.open < 0) { tuneTvs(v); const i = jobOn(state.peek); setActive(i, n, i > 0 ? state.peek : -1); } // (in a project, it is that one)
  }
  // the reel plays all the way down (its screen, the tower, the LED wall); in a project it can rest
  // (on a phone, not while the wall has a skill or the card on, nor among the brands, where it is nowhere to be seen; and around those it need not be smooth)
  reel?.setWanted(!document.hidden && (room.open < 0 || r < 2.7) && !(quality.lean && (v > at("skills", 0.08) || (v > at("turn", 0.95) && v < at("core", 0.1)))));
  reel?.setEvery(quality.lean && v > at("turn", 0.5) ? 2 : 1);
  if (root.classList.contains("by-keys")) rescueFocus();
}
/** with the keyboard: the control that has the focus may fade out with its stage (a film closed, the scroll moved on). Then the focus goes to the main control of what is on screen */
const onScreen = (el) => !!el?.isConnected && !el.hidden && (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : getComputedStyle(el).visibility !== "hidden");
const mainControl = () => (!els.hero.inert ? $(".hero [data-work]") : root.classList.contains("list-in") && onScreen(els.capOpen) ? els.capOpen : root.classList.contains("contact-on") && onScreen($(".contact__mail")) ? $(".contact__mail") : $(".brand"));
function rescueFocus() {
  const f = document.activeElement;
  if (room.open >= 0 || root.classList.contains("from-tv") || root.classList.contains("closing")) return; // (a room opening or closing hands the focus on by itself)
  if (!f || f === document.body || !f.closest(".caption,.index,.all,.tvs,.skills,.contact") || onScreen(f)) return;
  mainControl()?.focus({ preventScroll: true });
}
// (where the keyboard was last: the browser starts the next Tab from there even once it is hidden or the film it was in has closed, and then finds nothing on screen)
let lastFocus = null;
addEventListener("focusin", (e) => { lastFocus = e.target; });
addEventListener("pointerdown", () => { lastFocus = null; }, true);
addEventListener("keydown", (e) => {
  if (e.key !== "Tab" || document.activeElement !== document.body || !lastFocus || onScreen(lastFocus) || room.open >= 0 || nav.isOpen || film.isOpen) return;
  const to = mainControl();
  if (!to) return;
  e.preventDefault();
  to.focus({ preventScroll: true });
}, true);

// ---------- scroll + input ----------
// the page decides where it opens (top, or a ?work= deep link): a restored scroll position would race it
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
const track = $(".track");
// one "viewport" of the timeline, in px. The browser keeps the scroll in px, so when the window changes
// height the position is restored in viewports. On a phone the address bar showing or hiding also changes
// the height: that is not a new layout, and moving the page under the finger would fight the gesture.
let unit = innerHeight, unitW = innerWidth;
const sizeTrack = () => { track.style.height = `${(TOTAL + 1) * unit}px`; };
sizeTrack();

// (roll.js: while a turn of the wheel takes the list to a place, the same turn does not also scroll the page)
let holdWheel = () => false;
const lenis = new Lenis({ autoRaf: false, lerp: reducedMQ.matches ? 1 : 0.09, smoothWheel: !reducedMQ.matches,
  virtualScroll: ({ event }) => { if (!holdWheel(event)) return true; if (event.cancelable) event.preventDefault(); return false; } });
addEventListener("pointermove", (e) => {
  const { px, py } = aim(e);
  state.px = px; state.py = py;
}, { passive: true });
let tall = innerWidth < innerHeight;
addEventListener("resize", () => {
  if (touch.matches && innerWidth === unitW) return; // only the address bar
  const v = lenis.scroll / unit;
  unit = innerHeight; unitW = innerWidth;
  sizeTrack();
  lenis.resize();
  lenis.scrollTo(v * unit, { immediate: true, force: true });
  post?.({ type: "resize", ...dims() });
  rolling.lay();
  setSmall();
  clearTimeout(room.relay);
  layTvs();
  root.classList.toggle("phone", phone());
  room.relay = setTimeout(() => { postWords(); if (innerWidth < innerHeight !== tall) { tall = !tall; postCard(); } }, 120);
});
document.addEventListener("visibilitychange", () => {
  const on = !document.hidden && !film.isOpen;
  post?.({ type: "visibility", hidden: !on });
  if (!on) reel?.setWanted(false); // (updateOverlay has it back)
  caseVideo?.setWanted(on);
  for (const v of live) v.setWanted(on);
  wallVideo?.setWanted(on);
});

// the menu. Where its links lead, in viewports
const nav = createNav({
  places: { top: () => 0, work: () => viewportsForIndex(1, state.count), brands: () => BRANDS_AT[0], index: () => BRANDS_AT[0], lab: () => steps.stop(0),
    skills: () => steps.stop(touch.matches || root.classList.contains("no-gl") ? 1 : 0), about: () => at("contact", 0.95) },
  goTo,
  onToggle(open) { if (open) lenis.stop(); else if (room.open < 0) lenis.start(); },
});

// the selected work scrolls from one project to the next (roll.js), and at the LED wall a click goes from one skill to the next (steps.js)
const chip = touch.matches ? null : createChip(root);
const steps = createSteps({ lenis, state, unit: () => unit, names: () => skills.map((s) => s.name), press: () => post?.({ type: "press" }), wheel: !touch.matches && !quality.lean, touch: touch.matches,
  free: () => room.open < 0 && !nav.isOpen && !film.isOpen && !!post && !!state.items && !root.classList.contains("no-gl") });
const rolling = createRoll({ root, lenis, state, unit: () => unit, p: chip?.p, off: touch.matches || quality.lean || root.classList.contains("no-gl") || params.has("no3d"), open: (i) => (i === 0 ? playFilm(0) : enterCase(i)),
  end: () => steps.stop(0), beyond: () => steps.here() >= 0,
  free: () => room.open < 0 && !nav.isOpen && !film.isOpen && !!post && !!state.items && !root.classList.contains("closing") });
holdWheel = rolling.holds;

let lastT = 0;
function frame(t) {
  lenis.raf(t);
  const dt = Math.min(0.1, (t - lastT) / 1000);
  countDown(dt);
  lastT = t;
  const v = lenis.scroll / unit;
  state.fast = Math.abs(v - state.v) > 0.003; // (more than a couple of pixels since the last frame)
  state.v = v;
  steps.update(v, dt);
  updateOverlay(state.v);
  const says = rolling.update(v, dt);
  const can = !!chip?.p.over && steps.can;
  const tvSays = chip ? tvChip() : "";
  chip?.update(dt, says || (can && performance.now() - chip.p.at < 3000 ? steps.says() : "") || tvSays, !!says || can || !!tvSays);
  post?.({ type: "input", scroll: state.v, px: state.px, py: state.py, reduced: reducedMQ.matches, cx: room.cxT,
    tune: state.tune, off: state.off, rolls: rolling.on });
  if (params.has("debug")) hud({});
  requestAnimationFrame(frame);
}

// ---------- the other language ----------
function rewrite() {
  if (!book || !state.items) return; // (it is not there yet: it will come in that one)
  const works = readCases(); // (first: it sets the reel's name in the new language, which theReel() reads)
  [theReel(), ...works].forEach((it, i) => Object.assign(state.items[i], it));
  els.list.querySelectorAll("button").forEach((b, i) => { b.lastChild.nodeValue = ` ${state.items[i].short}`; });
  writeSound();
  writeHero();
  writeCaption();
  writeSkills();
  state.skill = -1;
  if (!root.classList.contains("no-gl")) tvs.now.forEach((b, k) => putBrand(k, b));
  if (room.open > 0) { writeRoom(); updateCount(); postWords(); }
  showFlat();
  postCard();
}

// ---------- sound ----------
let reel = null;
let caseVideo = null, wallVideo = null;
function toggleSound(e) {
  e?.preventDefault();
  if (!reel || !REEL_SOUND) return;
  reel.setMuted(!reel.muted);
  root.classList.toggle("sound-on", !reel.muted);
  writeSound();
}
const soundWord = () => t(!reel || reel.muted ? "Sound on" : "Sound off"); // (what the button does)
function writeSound() {
  if (!REEL_SOUND) return; // (the control stays hidden: there is nothing to hear)
  const label = soundWord(), b = $(".hdr__sound");
  document.querySelectorAll("[data-sound-label]").forEach((el) => { el.textContent = label; });
  b.hidden = false;
  b.setAttribute("aria-label", label);
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-sound]")) toggleSound(e);
});

// ---------- the e-mail links: they open the mail program, and the address is copied too (for who has none) ----------
// The control says so for 2 s: the contact in its status line; the others in their own words, and a hidden status line speaks for them
const copied = new Map(); // control → { timer, node: its words, was: what they said }
function sayCopied(a, status) {
  const word = t("E-mail copied"), last = copied.get(a);
  // (the stored words only while they are still in the page: a language switch rewrites the caption's link)
  const node = (last?.node?.isConnected ? last.node : null) ?? (a.matches(".contact__mail") ? null : [...a.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.trim()));
  const was = node && node === last?.node ? last.was : node?.nodeValue;
  if (node) node.nodeValue = word;
  status.textContent = word;
  clearTimeout(last?.timer);
  copied.set(a, { node, was, timer: setTimeout(() => {
    copied.delete(a);
    status.textContent = "";
    if (node?.nodeValue === word) node.nodeValue = was; // (unless the language changed them meanwhile)
  }, 2000) });
}
document.addEventListener("click", (e) => {
  const mail = e.target.closest('a[href^="mailto:"]');
  if (!mail || !mail.closest(".hdr,.nav__more,.caption,.contact") || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const status = mail.matches(".contact__mail") ? mail.parentNode.querySelector(".contact__status") : $(".hdr__status");
  navigator.clipboard?.writeText(mail.getAttribute("href").replace(/^mailto:/, "")).then(() => sayCopied(mail, status), () => {}); // (not allowed: the mail program is enough)
});

// ---------- boot ----------
(async () => {
  fontsReady();
  startLang(rewrite);
  buildIndex(await loadCases());
  setSmall();
  writeHero();
  writeSound();
  buildAll();
  buildSkills();
  requestAnimationFrame(frame);
  await startRenderer();
  // The ID card, the skills posters and the brands are drawn on the LED wall and the TVs, far down the page: they wait
  // until the picture is up and the page has nothing else to do, unless the visit starts down there
  const deep = !!asked(params) || /^#(skills|about|brands|work)/.test(location.hash);
  if (deep) { postCard(); postTvs(); }
  else {
    postTvs({ brands: false });
    revealed.then(() => (globalThis.scheduler?.postTask ? scheduler.postTask(() => { postCard(); postTvs(); }, { priority: "background" }) : setTimeout(() => { postCard(); postTvs(); }, 200)));
  }
  reel = createReel(REEL, {
    thrift: quality.lean, still: REEL_STILL, probe: params.has("debug"),
    onFrame(frame, still = false) {
      if (post && !root.classList.contains("no-gl")) post({ type: "frame", frame, still }, [frame]);
      else frame.close?.();
    },
  });
  caseVideo = createCaseVideo({
    onFrame(screen, frame, prog) {
      if (post && !root.classList.contains("no-gl")) post({ type: "frame", screen, frame, prog }, [frame]);
      else frame.close?.();
    },
    onStop(screen) { post?.({ type: "video-off", screen }); },
  });
  wallVideo = createCaseVideo({
    settle: 180,
    onFrame(_, frame) {
      if (post && !root.classList.contains("no-gl")) post({ type: "frame", screen: "wall", frame }, [frame]);
      else frame.close?.();
    },
  });
  state.active = -1; // (the case in focus starts its video now)
  // deep links: #work, #brands, #skills, #about
  if (!asked(params)) nav.follow(location.hash);
  // and ?work=<id> opens straight into that project's room
  const id = asked(params);
  const i = id ? state.items.findIndex((c) => c.id === id) : -1;
  if (i > 0) { jumpToCase(i); setTimeout(() => enterCase(i, { push: false, from: i < state.count ? "list" : "index" }), 300); }
})();
