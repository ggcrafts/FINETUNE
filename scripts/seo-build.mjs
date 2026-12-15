// FineTune: machine-readable layer, generated after `vite build` (npm "postbuild").
//
// Everything comes from public/v4/content.json (Portfolio Update), lab/v5/case-copy.js (the short words the home shows)
// and deploy/site.json (domain). Nothing here changes the interactive site; it only adds what search engines, recruiting
// tools and AI crawlers need to read it:
//
//   /                 the home (lab/v5), with the real text already in the HTML (EN)
//   /pt/              the same home in Portuguese
//   /work/<id>/       one page per visible job (EN)  ·  /pt/work/<id>/ (PT)
//   /about/           About / CV in plain text (EN)  ·  /pt/about/ (PT)
//   /robots.txt  /sitemap.xml  /llms.txt  /404.html  /og/*.jpg (share images)
//   /v2/ /v3/ /v4/    previous versions, kept online but out of search results (noindex)
//
// It moves things around in dist/: run it through `npm run build`. At the end it checks what it wrote (check()) and
// stops the build when a page lacks its head, links to a file that is not there, or repeats a title.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { CASE_COPY, SKILLS } from "../lab/v5/case-copy.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const read = (p) => fs.readFileSync(p, "utf8");
const write = (rel, body) => { const f = path.join(DIST, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
const warn = (m) => console.warn("  [seo] " + m);
const stop = (m) => { console.error("[seo] BUILD STOPPED: " + m); process.exit(1); };

if (!fs.existsSync(path.join(DIST, "v4", "content.json"))) stop("dist/v4/content.json not found, run `npm run build` first.");

/* ───────────── ffmpeg: the share pictures are cut with it ───────────── */
// ffmpeg-static's own binary when its install step put it there; otherwise the ffmpeg of the PATH. Its install script is
// never run from here (it downloads). Without either: a CI build stops, a local one goes on and says so at the end.
async function findFfmpeg() {
  try { const p = (await import("ffmpeg-static")).default; if (p && fs.existsSync(p)) return p; } catch { /* (not installed) */ }
  try { if (spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0) return "ffmpeg"; } catch { /* (not on the PATH) */ }
  return null;
}
const FFMPEG = await findFfmpeg();
const NO_FFMPEG = "SHARE PICTURES NOT BUILT: no ffmpeg";
if (!FFMPEG) { if (process.env.CI) stop(NO_FFMPEG); console.warn(NO_FFMPEG); }
/** a picture derived from one of the project's files (share crops, and any later one): true when it was written */
function derive(args) {
  if (!FFMPEG) return false;
  execFileSync(FFMPEG, ["-y", "-loglevel", "error", ...args], { stdio: "pipe" });
  return true;
}

const SITE_CFG = JSON.parse(read(path.join(ROOT, "deploy", "site.json")));
const SITE = (process.env.SITE_URL || SITE_CFG.url).replace(/\/+$/, "");
const abs = (rel = "") => SITE + "/" + rel.replace(/^\/+/, "");
const C = JSON.parse(read(path.join(DIST, "v4", "content.json")));
const TEMPLATE = read(path.join(ROOT, "public", "v4", "index.html")); // the source page (dist/v4/index.html becomes a redirect)
const BUILT = new Date().toISOString().slice(0, 10);
const PAGES_REV = "2026-12-13"; // bumped by hand when the text pages change (file dates are the checkout time on CI)

/* ───────────── text helpers ───────────── */
const tx = (v, l) => (v == null ? "" : typeof v === "string" ? v.trim() : ((v[l] || "").trim() || (v.en || "").trim() || (v.pt || "").trim()));
/** { en, pt } or a plain string, anywhere inside x (as lang.js told() does) */
const pick = (x, l) => (Array.isArray(x) ? x.map((y) => pick(y, l)) : x && typeof x === "object" && "en" in x ? (x[l] || x.en || x.pt || "") : x);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** the rule of the home (lab/v5/main.js): a spaced dash or a middle dot becomes a comma */
const plain = (s) => String(s ?? "").trim().replace(/\s+[—–]\s+/g, ", ").replaceAll(" · ", ", ").replace(/\s+/g, " ");
const period = (s) => (s = String(s || "").trim()) && (/[.!?]$/.test(s) ? s : s + ".");
const unperiod = (s) => String(s || "").trim().replace(/\.$/, "");
/** the first letter in lower case, unless the word is an acronym ("VFX", "HBO" stay) or a word that keeps its capital; "A VR film" becomes "a VR film" */
const lc = (s) => (/^\p{Lu}(?:\p{Ll}|\s)/u.test(s) && !/^(I|Christmas|Natal)\b/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/** whole sentences, as many as fit in n characters; never an ellipsis */
function clip(s, n = 155) {
  const parts = plain(s).split(/(?<=[.!?])\s+/);
  let out = parts[0] || "";
  for (const p of parts.slice(1)) { if ((out + " " + p).length > n) break; out += " " + p; }
  return out;
}
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const SPLIT = /\s+(?:·|-|•)\s+/;

const LBL = {
  en: { work: "Work", about: "About", skills: "Skills", tools: "Tools", client: "Client", year: "Year", role: "My role", roleShort: "Role", disc: "Disciplines",
    challenge: "Challenge", idea: "Idea", execution: "Execution", outcome: "Outcome", open: "Open case", next: "Next case",
    selected: "Selected work", contact: "Contact", languages: "Languages", education: "Education", availability: "Availability", breakdown: "Breakdown", video: "Video",
    still: "still", of: "of", by: "By", experience: "of experience", aboutTail: "Skills, software, work and contact.", and: "and", in: "in",
    rings: { core: "Core: what I'm hired for", adjacent: "Adjacent: delivered at senior level", edge: "Edge: speeds up the pipeline" },
    notFound: "This page does not exist.", home: "Back to the portfolio", profiles: "Profiles", cv: "About / CV", main: "Main",
    remote: "Remote and international work.", print: "Save as PDF", more: "More work", brands: "Brands I've worked with" },
  pt: { work: "Trabalhos", about: "Sobre", skills: "Skills", tools: "Ferramentas", client: "Cliente", year: "Ano", role: "Meu papel", roleShort: "Função", disc: "Disciplinas",
    challenge: "Desafio", idea: "Ideia", execution: "Execução", outcome: "Resultado", open: "Abrir case", next: "Próximo case",
    selected: "Trabalhos selecionados", contact: "Contato", languages: "Idiomas", education: "Formação", availability: "Disponibilidade", breakdown: "Breakdown", video: "Vídeo",
    still: "imagem", of: "de", by: "Por", experience: "de experiência", aboutTail: "Skills, software, trabalhos e contato.", and: "e", in: "em",
    rings: { core: "Núcleo: o que me contratam para fazer", adjacent: "Adjacente: entrego em nível sênior", edge: "Diferencial: acelera o pipeline" },
    notFound: "Esta página não existe.", home: "Voltar ao portfólio", profiles: "Perfis", cv: "Sobre / CV", main: "Principal",
    remote: "Trabalho remoto e internacional.", print: "Salvar em PDF", more: "Mais trabalhos", brands: "Marcas com que já trabalhei",
    // the discipline and role words the home's dictionary does not have (looked up first; Motion Design, VFX, 3D, WebGL and the like stay as written)
    disc_words: { "Project Direction": "Direção de projeto", "Video Production": "Produção de vídeo", Campaign: "Campanha", Study: "Estudo",
      "Creative Direction": "Direção criativa", "Opening Titles": "Aberturas", Automation: "Automação", "Music Video": "Videoclipe",
      "AI Pipeline": "Pipeline com IA", "AI-Assisted Development": "Desenvolvimento assistido por IA", "Game Art": "Arte para games" } },
};
const DISC_PT = new Map(Object.entries(LBL.pt.disc_words).map(([en, pt]) => [en.toLowerCase(), pt]));

/* ───────────── content model (mirrors public/v4/model.js) ───────────── */
const A = C.about || {}, P = C.positioning || {};
const NAME = (A.name || "Luiz Gustavo Czaika").trim();
const TIERS = ["flagship", "featured", "lab", "archive"];
const tools = new Map((C.tools || []).map((t) => [t.id, t]));
const toolLabels = (ids) => (ids || []).filter((id) => tools.has(id)).map((id) => tools.get(id).label);
const jobs = (C.jobs || []).filter((j) => !j.hidden && j.id).map((j) => ({ ...j, tier: TIERS.includes(j.tier) ? j.tier : "archive" }));
const ordered = TIERS.flatMap((t) => jobs.filter((j) => j.tier === t));
const RINGS = ["core", "adjacent", "edge"];
const skills = (C.skills || []).map((s, k) => ({ ...s, ring: RINGS.includes(s.ring) ? s.ring : "adjacent", k }))
  .sort((a, b) => RINGS.indexOf(a.ring) - RINGS.indexOf(b.ring) || a.k - b.k);
const skillsOf = (j) => skills.filter((s) => (s.jobs || []).includes(j.id));
const specialty = (l) => tx(P.specialty, l) || "Senior 3D Motion Designer";
const extraLinks = String(A.links || "").split(/\s+/).map((s) => s.trim()).filter((s) => /^https?:\/\//.test(s));
const profileLinks = [A.linkedin, A.behance, ...extraLinks].filter(Boolean);
const usedTools = [...new Set([...skills.flatMap((s) => s.tools || []), ...jobs.flatMap((j) => j.tools || [])])].filter((id) => tools.has(id)).map((id) => tools.get(id).label);
const UPDATED = (C.updated || new Date().toISOString()).slice(0, 10);
const LATER = UPDATED > PAGES_REV ? UPDATED : PAGES_REV; // (About and the cases change with the database and with this script)
/** an About fact by its English label ("Based in", "Working", "Experience") */
const fact = (en, l) => { const f = (A.facts || []).find((x) => tx(x.label, "en") === en); return f ? { label: tx(f.label, l), value: tx(f.value, l) } : { label: "", value: "" }; };
const bioHead = (l) => period(tx(A.bio, l).split(/\s+[—–]\s+/)[0]); // (the bio up to its dash: what the ID card on the wall says)
const roleOf = (l) => tx(A.role, l); // "Senior 3D Motion Designer · Art Director"
/** the education line, its dash said as parentheses: "Industrial Design (Visual Programming). Postgraduate…" */
const edu = (l) => tx(A.education, l).replace(/\s+—\s+([^.]+)\./g, " ($1).");

/* the Portuguese of the home's words (lab/v5/lang.js), also for the roles of content.json */
let V5_PT = {};
try { V5_PT = Function(`"use strict";return (${read(path.join(ROOT, "lab", "v5", "lang.js")).replace(/\r\n/g, "\n").match(/const PT = (\{[\s\S]*?\n\});/)[1]})`)(); } catch { warn("PT words not found in lab/v5/lang.js: the Portuguese home stays in English until it loads"); }
const PT_LOWER = new Map(Object.entries(V5_PT).map(([en, pt]) => [en.toLowerCase(), pt]));

/* one fact set for every text output: a job as the home shows it */
const BAD_LINK = /youtube\.com\/redirect/; // (a redirect page of YouTube's, not the film: the home leaves it out too)
function view(j, l) {
  const copy = CASE_COPY[j.id] || {};
  const dbClient = String(j.client || "").trim(), copyClient = copy.client;
  const copyClients = copyClient == null ? [] : typeof copyClient === "string" ? [copyClient] : [copyClient.en, copyClient.pt].filter(Boolean);
  const clientOk = !!dbClient && (!copyClients.length || copyClients.some((c) => norm(c) === norm(dbClient)));
  const year = String(pick(copy.year, l) || j.year || "").trim();
  const line = period(pick(copy.line, l) || plain(tx(j.context, l)));
  const dbRole = String(j.role || "").trim();
  // (each word with a capital, as the home's dictionary gives them: "Direção de projeto, Direção de arte, 3D"; a word with no entry stays as written)
  const said = (list) => list.split(SPLIT).map((x) => (x = x.trim(), l === "pt" ? DISC_PT.get(x.toLowerCase()) || PT_LOWER.get(x.toLowerCase()) || x : x)).join(", ");
  const role = plain(pick(copy.role, l) || said(dbRole));
  return {
    title: plain(copy.title || String(j.title || "").trim().split(/\s+[—–-]\s+/)[0]),
    client: plain(pick(copyClient, l) || dbClient), year, line, role,
    lead: period(plain(tx(j.context, l))) || line,
    clientOk, yearOk: !!String(j.year || "").trim(),
    // (content.json and case-copy.js name different clients: the text pages leave the row out until the owner says which)
    clientClash: !!dbClient && copyClients.length > 0 && !clientOk,
    head: pick(copy.head, l) || "",
    link: j.link && j.link.url && !BAD_LINK.test(j.link.url) ? j.link.url : "",
    disciplines: plain(said(String(j.disciplines || "").trim())),
  };
}
/** client and year as the machine-readable outputs may say them: only what content.json confirms */
const confirmed = (v) => [v.clientOk && v.client, v.yearOk && v.year].filter(Boolean).join(", ");

/* the brands of the home, from lab/v5/brands.js (it imports browser modules: read as text) */
const BRANDS_SRC = read(path.join(ROOT, "lab", "v5", "brands.js")).replace(/\r\n/g, "\n");
const BRANDS_BLOCK = (BRANDS_SRC.match(/export const BRANDS = \[([\s\S]*?)\n\];/) || [, ""])[1];
const BRAND_NAMES = [...BRANDS_BLOCK.matchAll(/\{ id: "([\w-]+)", name: "([^"]*)"/g)].map((m) => m[2].replace(/\\n/g, " ").trim());
const BRAND_IDS = (BRANDS_BLOCK.match(/\{ id: "/g) || []).length;
if (!BRAND_NAMES.length || BRAND_NAMES.length !== BRAND_IDS) stop(`lab/v5/brands.js: ${BRAND_NAMES.length} brand names read for ${BRAND_IDS} entries`);

/* the four skills of the home's LED wall, in words */
const skillWords = (l) => SKILLS.map((s) => `${pick(s.title, l).join(" ")}. ${pick(s.line, l)} ${toolLabels(s.tools).join(", ")}.`);
const cardText = (l) => `${NAME}. ${roleOf(l)}. ${bioHead(l)} ${period(tx(A.availability, l))}`.trim();

/* media: content.json paths are relative to v4/ (C.media, usually "../v3/") → site paths */
const MEDIA_DIR = path.posix.normalize(path.posix.join("v4/", typeof C.media === "string" ? C.media : "../v3/")).replace(/^\/+/, "");
const isExt = (p) => /^(https?:|data:)/.test(p || "");
const isVideo = (p) => /\.(mp4|webm|mov)(\?|$)/i.test(p || "");
const sitePath = (p) => (!p ? "" : isExt(p) ? p : MEDIA_DIR + p.replace(/^\.?\//, ""));
const rel = (up, p) => (!p ? "" : isExt(p) ? p : up + p);

function embed(url) {
  const u = (url || "").trim(); if (!u) return null;
  let m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0&modestbranding=1`, page: `https://www.youtube.com/watch?v=${m[1]}`, thumb: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` };
  m = u.match(/vimeo\.com\/(?:video\/)?(\d+)(?:\/([\da-f]+))?/);
  if (m) { const h = m[2] || (u.match(/[?&]h=([\da-f]+)/) || [])[1]; return { kind: "iframe", src: `https://player.vimeo.com/video/${m[1]}?dnt=1${h ? "&h=" + h : ""}`, page: `https://vimeo.com/${m[1]}` }; }
  if (isVideo(u)) return { kind: "video", path: sitePath(u) };
  if (/^https:\/\//.test(u)) return { kind: "iframe", src: u };
  return null;
}

/* ───────────── share images (1200×630 JPG cut with ffmpeg; without it, the original file) ───────────── */
function ogImage(name, mediaPath, { top = 0.5 } = {}) {
  const src = sitePath(mediaPath); if (!src || isExt(src)) return src || "";
  const file = path.join(DIST, src);
  if (!fs.existsSync(file)) { warn(`image not found: ${src}`); return ""; }
  if (!FFMPEG) return src;
  const out = `og/${name}.jpg`;
  try {
    fs.mkdirSync(path.join(DIST, "og"), { recursive: true });
    const vf = `scale=1200:630:force_original_aspect_ratio=increase,crop=1200:630:(iw-1200)/2:(ih-630)*${top}`;
    derive([...(isVideo(src) ? ["-ss", "1"] : []), "-i", file, "-frames:v", "1", "-vf", vf, "-q:v", "3", path.join(DIST, out)]);
    return out;
  } catch (e) { warn(`share image failed for ${name}: ${String(e.message).split("\n")[0]}`); return src; }
}
// a film's poster further down a page: a smaller copy of its picture under a name of its own, so that it is not the same
// file as a lazy still of the gallery, and weighs little when the browser fetches it with the page. Without ffmpeg: none
const POSTERS = new Map();
function posterOf(name, mediaPath) {
  const src = sitePath(mediaPath); if (!src || isExt(src) || !FFMPEG) return "";
  if (POSTERS.has(name)) return POSTERS.get(name);
  const file = path.join(DIST, src), out = `posters/${name}.jpg`;
  let got = "";
  if (fs.existsSync(file)) {
    try {
      fs.mkdirSync(path.join(DIST, "posters"), { recursive: true });
      derive(["-i", file, "-frames:v", "1", "-vf", "scale='min(960,iw)':-2", "-q:v", "5", path.join(DIST, out)]);
      got = out;
    } catch (e) { warn(`poster failed for ${name}: ${String(e.message).split("\n")[0]}`); }
  }
  POSTERS.set(name, got);
  return got;
}
// the home's and About's own picture: the ID card, laid out for a shared link (made by lab/v5/source/share/card.html), in each
// language; its address changes with it, so that a new one is not taken for the old. Without it: the reel's poster, the portrait
function card(l) {
  const rel = `assets/brand/share-${l}.jpg`, file = path.join(DIST, rel);
  return fs.existsSync(file) ? `${rel}?v=${createHash("md5").update(fs.readFileSync(file)).digest("hex").slice(0, 8)}` : "";
}
const OG_REEL = ogImage("home", P.poster || (ordered[0] && ordered[0].cover));
const OG_HOME = { en: card("en") || OG_REEL, pt: card("pt") || card("en") || OG_REEL };
const OG_ABOUT = { en: card("en") || (A.portrait ? ogImage("about", A.portrait, { top: 0.22 }) : OG_REEL), pt: card("pt") || card("en") || OG_REEL };
const OG_JOB = new Map(ordered.map((j) => [j.id, (j.cover && ogImage("work-" + j.id, j.cover)) || OG_HOME.en]));

/* the portrait, under a name that says who it is (the database keeps its own file name) */
function webpSize(file) {
  const b = fs.readFileSync(file);
  if (b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WEBP") return null;
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (kind === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  if (kind === "VP8L") { const n = b.readUInt32LE(21); return { w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 }; }
  return null;
}
let PORTRAIT = null; // { src: site path, w, h }
if (A.portrait) {
  const from = path.join(DIST, sitePath(A.portrait));
  if (fs.existsSync(from) && /\.webp$/i.test(from)) {
    const src = "assets/brand/luiz-gustavo-czaika.webp";
    fs.mkdirSync(path.join(DIST, "assets", "brand"), { recursive: true });
    fs.copyFileSync(from, path.join(DIST, src));
    const size = webpSize(from) || { w: 960, h: 1200 };
    PORTRAIT = { src, ...size };
  } else warn(`portrait not found or not webp: ${sitePath(A.portrait)}`);
}
const portraitAlt = (l) => `${NAME}, ${specialty(l)}`;

/* ───────────── structured data ───────────── */
const PERSON_ID = abs("#person"), WEBSITE_ID = abs("#website");
function person(l) {
  const cut = NAME.lastIndexOf(" ");
  const o = {
    "@type": "Person", "@id": PERSON_ID, name: NAME, givenName: NAME.slice(0, cut), familyName: NAME.slice(cut + 1), url: abs(), jobTitle: specialty(l),
    mainEntityOfPage: abs(l === "pt" ? "pt/about/" : "about/"),
    description: [plain(tx(A.bio, l)), plain(edu(l))].filter(Boolean).join(" "),
    address: { "@type": "PostalAddress", addressLocality: "Curitiba", addressRegion: "PR", addressCountry: "BR" },
    knowsLanguage: [{ "@type": "Language", name: "Portuguese", alternateName: "pt" }, { "@type": "Language", name: "English", alternateName: "en" }],
    knowsAbout: [...skills.map((s) => tx(s.name, "en")), ...usedTools].filter(Boolean),
    sameAs: profileLinks,
  };
  if (A.email) o.email = "mailto:" + A.email;
  if (PORTRAIT) o.image = abs(PORTRAIT.src);
  return o;
}
const website = { "@type": "WebSite", "@id": WEBSITE_ID, url: abs(), name: NAME, alternateName: ["FineTune"], inLanguage: ["en", "pt-BR"], publisher: { "@id": PERSON_ID } };

/* ───────────── fonts of the text pages: the files vite already put in dist/assets (no outside request) ───────────── */
const ASSET_FILES = fs.existsSync(path.join(DIST, "assets")) ? fs.readdirSync(path.join(DIST, "assets")) : [];
const fontFile = (re, what) => ASSET_FILES.find((f) => re.test(f)) || stop(`font file not found in dist/assets: ${what}`);
const FONT = {
  grotesk: fontFile(/^space-grotesk-latin-wght-normal-[\w-]+\.woff2$/, "space-grotesk-latin-wght-normal-*.woff2"),
  inter: fontFile(/^inter-latin-wght-normal-[\w-]+\.woff2$/, "inter-latin-wght-normal-*.woff2"),
  mono400: fontFile(/^ibm-plex-mono-latin-400-normal-[\w-]+\.woff2$/, "ibm-plex-mono-latin-400-normal-*.woff2"),
  mono500: fontFile(/^ibm-plex-mono-latin-500-normal-[\w-]+\.woff2$/, "ibm-plex-mono-latin-500-normal-*.woff2"),
};
const FONT_FACES = [
  ["Space Grotesk", FONT.grotesk, "300 700"], ["Inter", FONT.inter, "100 900"], ["IBM Plex Mono", FONT.mono400, "400"], ["IBM Plex Mono", FONT.mono500, "500"],
].map(([family, file, weight]) => `@font-face{font-family:"${family}";font-style:normal;font-weight:${weight};font-display:swap;src:url(../assets/${file}) format("woff2")}`).join("\n") + "\n";
const fontPreload = (up) => `<link rel="preload" href="${up}assets/${FONT.grotesk}" as="font" type="font/woff2" crossorigin>`;

/* ───────────── shared page chrome ───────────── */
const LOGO = `<svg class="logo__mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M22 28.87A14.2 14.2 0 1 1 28.87 22" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.8 20.8V11.2h5.76M8.8 16h4.48M16.4 11.2h6.8M19.76 11.2v9.6" fill="none" stroke="currentColor" stroke-width="2.1"/><path class="logo__sq" d="M26.04 22.4 29.68 26.04 26.04 29.68 22.4 26.04Z"/></svg>`;
// the icon as a file of its own (the same drawing as the data address of the source page), so that no page carries it inline
const ICON_SVG = decodeURIComponent(((TEMPLATE.match(/<link rel="icon"[^>]*href="([^"]*)"/) || [, ""])[1]).replace(/^[^,]*,/, ""));
if (!ICON_SVG.startsWith("<svg")) stop("favicon: no svg data address in public/v4/index.html");
write("favicon.svg", ICON_SVG);
const FAVICON = '<link rel="icon" href="/favicon.svg" type="image/svg+xml">';

/** the <head>. bare: a page out of search results (404): no canonical, no alternates, no share tags */
function head({ l, title, desc, canonical, alt, ogImg, ogAlt, type = "website", data, up, extra = "", fonts, bare = false, htmlAttrs = "" }) {
  const other = l === "en" ? "pt" : "en", d = clip(desc);
  const ogAbs = ogImg ? (isExt(ogImg) ? ogImg : abs(ogImg)) : "", sized = /^(og\/|assets\/brand\/share-)/.test(ogImg || ""); // (those are 1200 × 630)
  const share = bare ? '<meta name="robots" content="noindex">\n' : `<meta name="robots" content="max-image-preview:large">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="en" href="${l === "en" ? canonical : alt}">
<link rel="alternate" hreflang="pt-BR" href="${l === "pt" ? canonical : alt}">
<link rel="alternate" hreflang="x-default" href="${l === "en" ? canonical : alt}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(NAME)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(d)}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="${l === "pt" ? "pt_BR" : "en_US"}">
<meta property="og:locale:alternate" content="${other === "pt" ? "pt_BR" : "en_US"}">
${ogAbs ? `<meta property="og:image" content="${ogAbs}">\n${sized ? '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n' : ""}<meta property="og:image:alt" content="${esc(ogAlt || title)}">\n` : ""}<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(d)}">
${ogAbs ? `<meta name="twitter:image" content="${ogAbs}">\n` : ""}`;
  return `<!DOCTYPE html>
<html lang="${l === "pt" ? "pt-BR" : "en"}"${htmlAttrs}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(d)}">
<meta name="author" content="${esc(NAME)}">
${share}<meta name="theme-color" content="#05090E">
${FAVICON}
${fonts ?? fontPreload(up ?? "/")}
${up != null ? `<link rel="stylesheet" href="${up}static/page.css">\n` : ""}${extra}${data ? ld({ "@context": "https://schema.org", "@graph": data }) : ""}
</head>`;
}
function topbar(l, up, current, langHref, contactHref = "#contact") {
  const L = LBL[l], home = l === "pt" ? up + "pt/" : up;
  return `<header class="top">
  <a class="brand" href="${home}">${LOGO}<span>Fine<b>Tune</b></span></a>
  <nav aria-label="${L.main}">
    <a href="${home}#work">${L.work}</a>
    <a href="${home}about/"${current === "about" ? ' aria-current="page"' : ""}>${L.about}</a>
    <a href="${contactHref}">${L.contact}</a>
    <a href="${langHref}" data-alt hreflang="${l === "pt" ? "en" : "pt-BR"}" lang="${l === "pt" ? "en" : "pt-BR"}">${l === "pt" ? "EN" : "PT"}</a>
  </nav>
</header>`;
}
const linkedin = () => A.linkedin ? `<a href="${esc(A.linkedin)}" rel="me noopener">LinkedIn<i aria-hidden="true">↗</i></a>` : "";
const behance = () => A.behance ? `<a href="${esc(A.behance)}" rel="me noopener">Behance<i aria-hidden="true">↗</i></a>` : "";
/** the e-mail, big, with the two profiles under it (and on About, the button that prints the page as a CV) */
const reach = (more = "") => `${A.email ? `<a class="reach__mail" href="mailto:${esc(A.email)}">${esc(A.email)}</a>` : ""}<p class="reach__more">${linkedin()}${behance()}${more}</p>`;
function footer(l, up) {
  const L = LBL[l], home = l === "pt" ? up + "pt/" : up;
  const links = [A.email && `<a href="mailto:${esc(A.email)}">${esc(A.email)}</a>`, A.linkedin && `<a href="${esc(A.linkedin)}" rel="me noopener">LinkedIn</a>`,
    A.behance && `<a href="${esc(A.behance)}" rel="me noopener">Behance</a>`, ...extraLinks.map((u) => `<a href="${esc(u)}" rel="me noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0])}</a>`)].filter(Boolean);
  return `<footer class="foot">
  <span><a href="${home}about/">${esc(NAME)}</a> · ${esc(specialty(l))} · ${esc(fact("Based in", l).value || "Curitiba, Brazil")}</span>
  <nav aria-label="${L.contact}">${links.join("")}</nav>
</footer>`;
}

/* ───────────── every generated page, for the table and check() at the end ───────────── */
const GEN = []; // { rel, l, kind, html }
const emit = (rel, l, kind, html) => { write(rel, html); GEN.push({ rel, l, kind, html }); };

/* ───────────── titles and descriptions (from content.json and case-copy.js; no table of them here) ───────────── */
const BRAND = ` | ${NAME}`;
function caseTitle(v) {
  if (v.head) return v.head + BRAND;
  const long = `${v.title}: ${unperiod(v.line)}${BRAND}`;
  return v.line.includes(": ") || long.length > 75 ? v.title + BRAND : long;
}
function caseDesc(v, l) {
  const d = [v.line, confirmed(v) && period(confirmed(v)), `${LBL[l].roleShort}: ${period(v.role)}`].filter(Boolean).join(" ");
  // a short one also says who made it, when that still fits in 155 characters
  const city = fact("Based in", l).value.split(",")[0].trim();
  const by = city ? ` ${LBL[l].by} ${NAME}, ${specialty(l)} ${LBL[l].in} ${city}.` : ""; // (no city in content.json: no byline, rather than " in .")
  return by && d.length < 110 && (d + by).length <= 155 ? d + by : d;
}
const homeTitle = (l) => `${NAME} | ${specialty(l)} ${LBL[l].in} ${l === "pt" ? fact("Based in", l).value.split(",")[0].trim() : fact("Based in", l).value.split(",").slice(1).join(",").trim()}`;
// (the "Working" fact reads "Remote · International", which said as "Working: Remote, International." is a label, not a sentence)
const homeDesc = (l) => `${specialty(l)} ${LBL[l].in} ${fact("Based in", l).value}. ${bioHead(l)} ${LBL[l].remote}`;
const aboutTitle = (l) => `${LBL[l].cv} | ${NAME}, ${specialty(l)}`;
const aboutDesc = (l) => `${NAME}, ${roleOf(l).split(/\s+·\s+/).join(` ${LBL[l].and} `)} ${LBL[l].in} ${fact("Based in", l).value}. ${fact("Experience", l).value} ${LBL[l].experience}. ${LBL[l].aboutTail}`;

/* ───────────── /work/<id>/ ───────────── */
function mediaBlock(j, v, up, l) {
  const e = embed(j.video), title = esc(v.title);
  const poster = j.cover && !isVideo(j.cover) ? rel(up, sitePath(j.cover)) : "";
  if (e && e.kind === "iframe") return `<figure class="media"><iframe src="${esc(e.src)}" title="${title}, ${LBL[l].video}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></figure>`;
  if (e && e.kind === "video") return `<figure class="media"><video src="${rel(up, e.path)}"${poster ? ` poster="${poster}"` : ""} controls preload="metadata" playsinline aria-label="${title}"></video></figure>`;
  if (poster) return `<figure class="media"><img src="${poster}" alt="${esc(v.line ? `${v.title}, ${lc(unperiod(v.line))}` : v.title)}" loading="lazy"></figure>`;
  return "";
}
const FLAG = new Set(["hbo-bff", "bravecto", "craneleap", "yes"]); // (the cases with a room of their own on the home)
/** the facts the room shows under its picture (lab/v5/case-copy.js), but the role, which the page says already: { label, value, note } in a language */
const ROOM_FACTS = new Set(["hbo-bff", "bravecto", "craneleap"]); // (YES! waits for its facts from the owner)
const roomFacts = (j, l) => (ROOM_FACTS.has(j.id) ? (CASE_COPY[j.id]?.facts || []) : []).filter((f) => pick(f.label, "en") !== "Role")
  .map((f) => ({ label: pick(f.label, l), value: String(pick(f.value, l) || "").trim(), note: String(pick(f.note, l) || "").trim().replace(/\n/g, ", ") }));
function jobPage(j, idx, l) {
  const L = LBL[l], up = l === "pt" ? "../../../" : "../../", v = view(j, l);
  const base = (l === "pt" ? "pt/" : "") + `work/${j.id}/`, alt = abs((l === "pt" ? "" : "pt/") + `work/${j.id}/`);
  const sk = skillsOf(j).map((s) => tx(s.name, l)), tl = toolLabels(j.tools);
  const title = caseTitle(v), desc = caseDesc(v, l);
  const e = embed(j.video), og = OG_JOB.get(j.id);
  const work = {
    "@type": "CreativeWork", "@id": abs(base) + "#work", name: v.title, url: abs(base), description: v.line, inLanguage: l === "pt" ? "pt-BR" : "en",
    creator: { "@id": PERSON_ID }, isPartOf: { "@id": WEBSITE_ID },
    ...(v.yearOk && /^\d{4}$/.test(v.year) ? { dateCreated: v.year } : {}),
    ...(v.clientOk ? { sourceOrganization: { "@type": "Organization", name: v.client } } : {}),
    // (one spelling of each: "Art Direction" comes from the skills and from the disciplines)
    keywords: [...sk, ...tl, ...v.disciplines.split(/\s*,\s*/)].filter((k, n, all) => k && all.findIndex((x) => x.toLowerCase() === k.toLowerCase()) === n).join(", "),
    ...(og ? { image: isExt(og) ? og : abs(og) } : {}),
    ...(v.link ? { sameAs: v.link } : {}),
  };
  // VideoObject only when the job has a real publish date ("videoDate": "YYYY-MM-DD" in content.json):
  // Google rejects video markup without uploadDate, and a made-up date is worse than none.
  const vDate = String(j.videoDate || "").trim();
  if (e && /^\d{4}-\d{2}-\d{2}/.test(vDate)) work.video = { "@type": "VideoObject", name: v.title, description: v.line, uploadDate: vDate,
    ...(og ? { thumbnailUrl: isExt(og) ? og : abs(og) } : e.thumb ? { thumbnailUrl: e.thumb } : {}),
    ...(e.kind === "video" ? { contentUrl: abs(e.path) } : { embedUrl: e.src }) };
  const crumbs = { "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: NAME, item: abs(l === "pt" ? "pt/" : "") },
    { "@type": "ListItem", position: 2, name: v.title, item: abs(base) }] };
  const blocks = ["challenge", "idea", "execution", "outcome"].map((k) => [L[k], plain(tx(j[k], l))]).filter(([, s]) => s)
    .map(([h, s]) => `<section class="block"><h2>${h}</h2><p>${esc(s)}</p></section>`).join("\n    ");
  const facts = [[L.client, v.clientClash ? "" : v.client], [L.year, v.year], [L.role, v.role], [L.disc, v.disciplines]].filter(([, s]) => s)
    .map(([k, s]) => `<div><dt>${k}</dt><dd>${esc(s)}</dd></div>`).join("")
    + roomFacts(j, l).map((f) => `<div><dt>${esc(f.label)}</dt><dd>${f.value ? `${esc(f.value)}${f.note ? `<br><small>${esc(f.note)}</small>` : ""}` : esc(f.note)}</dd></div>`).join("");
  const pics = (j.gallery || []).filter((g) => g && !isExt(g) && !isVideo(g)).slice(0, 8);
  const picAlt = (k) => `${v.line ? `${v.title}, ${lc(unperiod(v.line))}` : v.title}: ${L.still} ${k + 1} ${L.of} ${pics.length}`;
  const gallery = pics.map((g, k) => `<img src="${rel(up, sitePath(g))}" alt="${esc(picAlt(k))}" loading="lazy">`).join("");
  const bd = embed(j.breakdown);
  // (its own poster: a small copy of a picture of the gallery that is not the cover, which the film above already shows; with none,
  //  its first frame)
  const bdPic = (j.gallery || []).find((g) => g && !isExt(g) && !isVideo(g) && g !== j.cover), bdPoster = bdPic && bd?.kind === "video" ? posterOf(`${j.id}-breakdown`, bdPic) : "";
  const breakdown = bd ? `<section class="block"><h2>${L.breakdown}</h2><div>${bd.kind === "video"
    ? `<figure class="media" style="margin:0"><video src="${rel(up, bd.path)}"${bdPoster ? ` poster="${up}${bdPoster}" preload="none"` : ' preload="metadata"'} controls playsinline aria-label="${esc(v.title)}, ${L.breakdown}"></video></figure>`
    : `<figure class="media" style="margin:0"><iframe src="${esc(bd.src)}" title="${esc(v.title)}, ${L.breakdown}" loading="lazy" allowfullscreen></iframe></figure>`}</div></section>` : "";
  const credits = [sk.length && `<section class="block"><h2>${L.skills}</h2><p>${esc(sk.join(" · "))}</p></section>`,
    tl.length && `<section class="block"><h2>${L.tools}</h2><p>${esc(tl.join(" · "))}</p></section>`].filter(Boolean).join("\n    ");
  const nxt = ordered[(idx + 1) % ordered.length];
  const portfolioLink = `${up}${l === "pt" ? "pt/" : ""}?work=${encodeURIComponent(j.id)}`;
  const openBtn = `<a class="btn" href="${portfolioLink}">${L.open}<i aria-hidden="true">→</i></a>`;
  const html = `${head({ l, title, desc, canonical: abs(base), alt, ogImg: og, ogAlt: `${v.title}: ${unperiod(v.line)}`, type: "article", up, data: [work, crumbs, person(l)] })}
<body>
${topbar(l, up, "work", `${up}${l === "pt" ? "" : "pt/"}work/${j.id}/`)}
<main>
  <article>
    <header>
      <h1>${esc(v.title)}</h1>
      ${v.lead ? `<p class="lead">${esc(v.lead)}</p>` : ""}
    </header>
    ${facts ? `<dl class="facts">${facts}</dl>` : ""}
    ${FLAG.has(j.id) ? `<p class="actions actions--top">${openBtn}</p>` : ""}
    ${mediaBlock(j, v, up, l)}
    ${blocks}
    ${breakdown}
    ${credits}
    ${gallery ? `<div class="gallery">${gallery}</div>` : ""}
    <p class="actions">${openBtn}${v.link ? ` <a class="link" href="${esc(v.link)}" rel="noopener">${esc(tx(j.link.label, l) || "View project")}<i aria-hidden="true">↗</i></a>` : ""}</p>
  </article>
  <section class="reach" id="contact" aria-labelledby="contact-label">
    <h2 id="contact-label"><span aria-hidden="true">// </span>${L.contact}</h2>
    ${reach()}
  </section>
</main>
${nxt && nxt !== j ? `<nav class="next" aria-label="${L.next}"><a class="link" href="../${nxt.id}/">${L.next}: ${esc(view(nxt, l).title)}<i aria-hidden="true">→</i></a></nav>` : ""}
${footer(l, up)}
</body>
</html>
`;
  return html;
}

/* ───────────── /about/ (CV in text) ───────────── */
function aboutPage(l) {
  const L = LBL[l], up = l === "pt" ? "../../" : "../", base = l === "pt" ? "pt/about/" : "about/", alt = abs(l === "pt" ? "about/" : "pt/about/");
  const role = roleOf(l) || specialty(l), bio = plain(tx(A.bio, l));
  const title = aboutTitle(l);
  const facts = [...(A.facts || []).map((f) => [tx(f.label, l), tx(f.value, l)]), [L.availability, tx(A.availability, l)], [L.languages, tx(A.languages, l)], [L.education, plain(edu(l))]]
    .filter(([k, s]) => k && s).map(([k, s]) => `<div${k === L.education ? ' class="wide"' : ""}><dt>${esc(k)}</dt><dd>${esc(s)}</dd></div>`).join(""); // (the education line is long: a row of its own)
  let ring = "";
  const skillList = skills.map((s) => {
    const head = s.ring !== ring ? `<li class="ring">${esc(L.rings[(ring = s.ring)])}</li>` : "";
    const tl = toolLabels(s.tools);
    return `${head}<li><h3>${esc(tx(s.name, l))}</h3>${tx(s.line, l) ? `<p>${esc(plain(tx(s.line, l)))}</p>` : ""}${tl.length ? `<small>${esc(tl.join(" · "))}</small>` : ""}</li>`;
  }).join("");
  // (the client when content.json confirms it; otherwise his role, in the quieter style of the year)
  const workList = (list) => list.map((j) => { const v = view(j, l); return `<li><a href="${up}${l === "pt" ? "pt/" : ""}work/${j.id}/"><b>${esc(v.title)}</b>${v.clientOk ? `<span>${esc(v.client)}</span>` : `<span class="role">${esc(v.role)}</span>`}<small>${esc(v.year)}</small></a></li>`; }).join("");
  const selected = [...FLAG].map((id) => ordered.find((j) => j.id === id)).filter(Boolean), more = ordered.filter((j) => !FLAG.has(j.id));
  const contacts = [A.email && `<li><a class="row" href="mailto:${esc(A.email)}"><b>E-mail</b><span>${esc(A.email)}</span><small>→</small></a></li>`,
    ...profileLinks.map((u) => `<li><a class="row" href="${esc(u)}" rel="me noopener"><b>${esc(u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0])}</b><span>${esc(u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</span><small>↗</small></a></li>`)].filter(Boolean).join("");
  const portrait = PORTRAIT ? `<figure class="portrait"><img src="${up}${PORTRAIT.src}" alt="${esc(portraitAlt(l))}" width="${PORTRAIT.w}" height="${PORTRAIT.h}"></figure>` : "";
  const page = { "@type": "ProfilePage", "@id": abs(base), url: abs(base), name: title, inLanguage: l === "pt" ? "pt-BR" : "en", dateModified: LATER, mainEntity: { "@id": PERSON_ID } };
  return `${head({ l, title, desc: aboutDesc(l), canonical: abs(base), alt, ogImg: OG_ABOUT[l], ogAlt: portraitAlt(l), type: "profile", up, data: [page, person(l), website] })}
<body>
${topbar(l, up, "about", l === "pt" ? up + "about/" : up + "pt/about/")}
<main>
  <header class="intro">
    <div><h1>${esc(NAME)}</h1>
    <p class="lead">${esc(role)}${bio ? `<br>${esc(bio)}` : ""}</p>
    <div class="reach reach--top">${reach(`<button type="button" class="print" onclick="print()">${L.print}</button>`)}</div></div>
    ${portrait}
  </header>
  ${facts ? `<dl class="facts">${facts}</dl>` : ""}
  ${skillList ? `<section class="block"><h2>${L.skills}</h2><ul class="skills">${skillList}</ul></section>` : ""}
  ${usedTools.length ? `<section class="block"><h2>${L.tools}</h2><p>${esc(usedTools.join(" · "))}</p></section>` : ""}
  <section class="block"><h2>${L.brands}</h2><p class="brands">${esc(BRAND_NAMES.join(" · "))}</p></section>
  <section class="block"><h2>${L.selected}</h2><ul class="list">${workList(selected)}</ul></section>
  ${more.length ? `<section class="block"><h2>${L.more}</h2><ul class="list">${workList(more)}</ul></section>` : ""}
  <section class="block" id="contact"><h2>${L.contact}</h2><ul class="list">${contacts}</ul></section>
  <p class="print-url">${abs(base)}</p>
</main>
${footer(l, up)}
</body>
</html>
`;
}

/* ───────────── home: the v5 page, with its text already in the HTML ───────────── */
const V5 = path.join(DIST, "lab", "v5", "index.html");
if (!fs.existsSync(V5)) stop("dist/lab/v5/index.html not found, run `npm run build`.");
const V5_PAGE = read(V5);
const unent = (s) => s.replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"');
const GLYPH = /^([→←↓▶↗] )?(.*?)( [→←↓▶↗])?$/;
/** the Portuguese of a text of the page: a leading or trailing arrow is kept apart for the lookup */
function say(raw) {
  const s = unent(raw).trim().replace(/\s+/g, " ");
  if (V5_PT[s]) return V5_PT[s];
  const [, lead = "", word, trail = ""] = s.match(GLYPH);
  return V5_PT[word] ? lead + V5_PT[word] + trail : "";
}
const [, V5_HEAD, V5_BODY] = V5_PAGE.match(/<head>([\s\S]*?)<\/head>([\s\S]*)$/);
const setInner = (h, open, inner, what) => {
  const re = new RegExp(`(${open}[^>]*>)([\\s\\S]*?)(</(?:p|ul|h2|ol)>)`);
  if (!re.test(h)) stop(`home: ${what} not found in lab/v5/index.html`);
  return h.replace(re, (_, a, __, b) => a + inner + b);
};
/** the home's body in a language, before the brands and the projects are put in */
function homeBody(l) {
  const pt = l === "pt";
  let h = V5_BODY;
  if (pt) {
    h = h.replace(/>([^<>]+)(?=<)/g, (m, s) => { const t = say(s); return t ? ">" + s.match(/^\s*/)[0] + esc(t) + s.match(/\s*$/)[0] : m; })
      .replace(/aria-label="([^"]+)"/g, (m, s) => { const t = say(s); return t ? `aria-label="${esc(t)}"` : m; });
    // the language controls lead to the English page; the links to About to the Portuguese one
    h = h.replace(/<a\b([^>]*\bdata-lang\b[^>]*)>([\s\S]*?)<\/a>/g, (_, attrs, inner) => {
      const a = attrs.replace(/href="\/pt\/"/, 'href="/"').replace(/hreflang="pt-BR"/, 'hreflang="en"').replace(/\blang="pt-BR"/, 'lang="en"').replace(/aria-label="[^"]*"/, 'aria-label="Switch to English"');
      return `<a${a}>${inner.trim() === "Português" ? "English" : inner}</a>`;
    }).replace(/href="\/about\/"/g, 'href="/pt/about/"').replace(/href="\/social-ads\/"/g, 'href="/social-ads/?lang=pt"');
  }
  // what the page writes when it starts, already there for who reads it without scripts
  h = setInner(h, '<h2 id="skillName"', esc(pick(SKILLS[0].title, l).join(" ")), "h2#skillName");
  h = setInner(h, '<p class="hero__facts[^"]*" data-fact="hero"', esc(tx(P.facts, l)), "the hero's facts line");
  h = setInner(h, '<ul class="skills__all"', skillWords(l).map((s) => `<li>${esc(s)}</li>`).join(""), "ul.skills__all");
  h = setInner(h, '<p class="card__text"', esc(cardText(l)), "p.card__text");
  return h;
}
/** the brands and the projects: the same words in both languages but the projects' */
function homeLists(h, l) {
  const pt = l === "pt";
  h = setInner(h, '<p class="all__names"', esc(BRAND_NAMES.join(", ") + "."), "p.all__names");
  const list = /(<aside class="index"[\s\S]*?<ol>)(<\/ol>)/;
  if (!list.test(h)) stop("home: the list of projects was not found in lab/v5/index.html");
  // (only the cases of the home's own list, in its order: the other jobs are on About)
  const home = [...FLAG].map((id) => ordered.find((j) => j.id === id)).filter(Boolean);
  return h.replace(list, (_, a, b) => a + home.map((j) => { const v = view(j, l); return `<li><a href="${pt ? "/pt" : ""}/work/${j.id}/">${esc([v.title, v.client, v.year].filter(Boolean).join(", "))}</a></li>`; }).join("") + b);
}
const textNodes = (h) => [...h.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/g, "").matchAll(/>([^<>]+)(?=<)|aria-label="([^"]+)"/g)].map((m) => unent(m[1] ?? m[2]).trim().replace(/\s+/g, " ")).filter(Boolean);
const SAME_IN_BOTH = new Set([NAME, "FineTune", "Fine", "Tune", "Skills", "EN", "PT", "LinkedIn", "Behance", "3D & VFX", "// Reel 2026", "// Reel", "Motion Reel", "// Skills", A.email, "HBO Max", "Menu", "Software"]);
function home(l) {
  const pt = l === "pt";
  const title = homeTitle(l), desc = homeDesc(l);
  // what the page itself loads (its scripts, styles and fonts); the rest of the head is written again
  const loads = [...V5_HEAD.matchAll(/<link\b[^>]*>|<script\b[^>]*>[\s\S]*?<\/script>/g)].map((m) => m[0]).filter((x) => !x.includes('rel="icon"'));
  const top = head({ l, title, desc, canonical: abs(pt ? "pt/" : ""), alt: abs(pt ? "" : "pt/"), ogImg: OG_HOME[l], ogAlt: portraitAlt(l), up: null, fonts: "", data: [website, person(l)],
    htmlAttrs: ` class="loading" data-title-en="${esc(homeTitle("en"))}" data-title-pt="${esc(homeTitle("pt"))}"` })
    .replace('initial-scale=1">', 'initial-scale=1, viewport-fit=cover">').replace("</head>", () => `${loads.join("\n")}\n</head>`);
  return top + homeLists(homeBody(l), l);
}
// the Portuguese home said in Portuguese: every text that is the same as in English, and is not a name, is printed
{
  const en = textNodes(homeBody("en")), pt = textNodes(homeBody("pt"));
  if (en.length !== pt.length) warn(`pt home: ${en.length} texts in English, ${pt.length} in Portuguese (compared as far as they go)`);
  const left = [...new Set(en.filter((s, k) => s === pt[k] && /\p{L}/u.test(s) && !SAME_IN_BOTH.has(s)))];
  for (const s of left) console.log(`  pt home: untranslated: ${s}`);
  console.log(`  pt home: ${left.length} untranslated`);
  const h1 = (homeBody("pt").match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/) || [, ""])[1].replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  if (h1 !== specialty("pt")) stop(`pt home: the h1 reads "${h1}", not "${specialty("pt")}" (lab/v5/lang.js, the words of the h1)`);
}

/* ───────────── write everything ───────────── */
const pages = []; // [enPath, ptPath, lastmod]

// previous root (v2 Vite app) → /v2/, out of search results
const v2 = path.join(DIST, "index.html");
if (fs.existsSync(v2) && !read(v2).includes('id="heroTitle"')) {
  let s = read(v2).replace(/<link rel="canonical"[^>]*>\s*/g, "");
  s = s.replace("<head>", '<head>\n<meta name="robots" content="noindex">');
  write("v2/index.html", s); fs.unlinkSync(v2);
}
// v3 prototype: online, noindex
const v3 = path.join(DIST, "v3", "index.html");
if (fs.existsSync(v3) && !read(v3).includes('name="robots"')) write("v3/index.html", read(v3).replace("<head>", '<head>\n<meta name="robots" content="noindex">'));

emit("index.html", "en", "home", home("en"));
emit("pt/index.html", "pt", "home", home("pt"));
pages.push(["", "pt/", BUILT]);

emit("about/index.html", "en", "about", aboutPage("en"));
emit("pt/about/index.html", "pt", "about", aboutPage("pt"));
pages.push(["about/", "pt/about/", LATER]);

ordered.forEach((j, i) => {
  emit(`work/${j.id}/index.html`, "en", "case", jobPage(j, i, "en"));
  emit(`pt/work/${j.id}/index.html`, "pt", "case", jobPage(j, i, "pt"));
  pages.push([`work/${j.id}/`, `pt/work/${j.id}/`, LATER]);
});

// the version before this one: online, out of search results (no canonical: it is not a copy of the home)
write("v4/index.html", TEMPLATE.replace("<head>", `<head>\n<meta name="robots" content="noindex">`));
// (that page is the home now; the references are working pictures, not for the site)
fs.rmSync(path.join(DIST, "lab"), { recursive: true });
fs.rmSync(path.join(DIST, "references"), { recursive: true, force: true });

// text page styles, with the fonts vite already copied (no request to another site)
write("static/page.css", FONT_FACES + read(path.join(ROOT, "scripts", "seo", "page.css")));

// 404 (GitHub Pages serves /404.html for any missing path; absolute links on purpose)
emit("404.html", "en", "404", `${head({ l: "en", title: `404 | ${NAME}`, desc: LBL.en.notFound, up: "/", bare: true })}
<body>
${topbar("en", "/", "", "/pt/", "/about/#contact").replace(/ hreflang="[^"]*"/, "")}
<main><h1>404</h1><p class="lead">${LBL.en.notFound} / ${LBL.pt.notFound}</p><p class="actions"><a class="btn" href="/">${LBL.en.home}<i aria-hidden="true">→</i></a></p></main>
${footer("en", "/")}
</body></html>
`);

// fuga-case: standalone case page (PT), listed as is
if (fs.existsSync(path.join(DIST, "fuga-case", "index.html"))) pages.push(["fuga-case/", null, UPDATED]);

// social-ads: standalone page for job applications (EN, PT via ?lang=pt)
if (fs.existsSync(path.join(DIST, "social-ads", "index.html"))) pages.push(["social-ads/", null, UPDATED]);

// robots.txt: everyone welcome, incl. AI crawlers (GPTBot, ClaudeBot, PerplexityBot…)
write("robots.txt", `# ${NAME}
User-agent: *
Allow: /

Sitemap: ${abs("sitemap.xml")}
`);

// sitemap.xml with EN/PT alternates
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${pages.flatMap(([en, pt, mod]) => [en, pt].filter((p) => p != null).map((p) => `  <url>
    <loc>${abs(p)}</loc>
    <lastmod>${mod}</lastmod>${pt ? `
    <xhtml:link rel="alternate" hreflang="en" href="${abs(en)}"/>
    <xhtml:link rel="alternate" hreflang="pt-BR" href="${abs(pt)}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${abs(en)}"/>` : ""}
  </url>`)).join("\n")}
</urlset>
`);

// llms.txt: a plain summary for language models (https://llmstxt.org), English, from the same facts as the pages
{
  const fl = ordered.filter((j) => FLAG.has(j.id)), rest = ordered.filter((j) => !FLAG.has(j.id));
  const caseLine = (j, full) => {
    const v = view(j, "en"), bits = full ? [v.clientOk && `Client: ${v.client}.`, v.yearOk && `Year: ${v.year}.`, v.role && `Role: ${period(v.role)}`].filter(Boolean) : [];
    const facts = full ? roomFacts(j, "en").map((f) => `  - ${f.label}: ${[f.value, f.note].filter(Boolean).map(unperiod).join(". ")}.`) : [];
    return [`- [${v.title}](${abs(`work/${j.id}/`)}): ${[v.line, ...bits].join(" ")}`, ...facts].join("\n");
  };
  const item = (label, value) => (value ? `- ${label}: ${plain(value)}` : null);
  const llms = [
    `# ${NAME}`, "",
    `> ${roleOf("en").split(/\s+·\s+/).join(" and ")} in ${fact("Based in", "en").value}. ${bioHead("en")} ${LBL.en.remote}`, "",
    `- Site: ${abs()}`, `- Portuguese version: ${abs("pt/")}`, `- Site name: ${NAME} (FineTune)`,
    item("E-mail", A.email), item("LinkedIn", A.linkedin), item("Behance", A.behance),
    item("Languages", tx(A.languages, "en")), item("Education", edu("en")), item("Availability", tx(A.availability, "en")), "",
    "## Selected work", "", ...fl.map((j) => caseLine(j, true)), "",
    "## Brands he has worked with", "", BRAND_NAMES.join(", "), "",
    "## Skills", "", ...skills.map((s) => `- ${tx(s.name, "en")}: ${toolLabels(s.tools).join(", ")}`), "",
    "## Pages", "", `- [${LBL.en.cv}](${abs("about/")})`, `- [${LBL.pt.cv} (Portuguese)](${abs("pt/about/")})`, "",
    "## Optional", "", ...rest.map((j) => caseLine(j, false)), "",
  ].filter((x) => x != null).join("\n");
  write("llms.txt", llms);
}

/* ───────────── the table, and check(): what was written is what was meant ───────────── */
const attr = (h, re) => (h.match(re) || [, ""])[1];
const pageInfo = (g) => ({
  ...g, url: "/" + g.rel.replace(/index\.html$/, ""),
  title: unent(attr(g.html, /<title>([^<]*)<\/title>/)), desc: unent(attr(g.html, /<meta name="description" content="([^"]*)"/)),
  canonical: attr(g.html, /<link rel="canonical" href="([^"]*)"/), ogImage: attr(g.html, /<meta property="og:image" content="([^"]*)"/),
  alts: [...g.html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => ({ lang: m[1], href: m[2] })),
});
const INFO = GEN.map(pageInfo);
console.log("  [seo] pages:");
for (const p of INFO) console.log(`  ${p.url.padEnd(52)} | ${p.title} (${p.title.length}) | ${p.desc} (${p.desc.length})`);

/** a site address or a path of a page → the file in dist that serves it, or "" */
function fileOf(url, fromRel = "") {
  let u;
  try { u = new URL(url, abs(fromRel.replace(/[^/]*$/, ""))); } catch { return ""; }
  if (u.origin !== new URL(SITE).origin) return null; // (another site)
  let p = decodeURIComponent(u.pathname).replace(/^\/+/, "");
  const f = path.join(DIST, p);
  if (p === "" || p.endsWith("/")) return fs.existsSync(path.join(f, "index.html")) ? path.join(f, "index.html") : "";
  if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  return fs.existsSync(path.join(f, "index.html")) ? path.join(f, "index.html") : "";
}
const FATAL = true; // (written first as a warning, made fatal once the pages it checks were in: round 1, batch 3)
const problems = [];
const bad = (where, why) => problems.push(`${where}: ${why}`);
for (const p of INFO) {
  const where = p.url, kind = p.kind;
  if (kind !== "404") {
    for (const [k, v] of [["title", p.title], ["meta description", p.desc], ["canonical", p.canonical], ["og:image", p.ogImage]]) if (!v) bad(where, `no ${k}`);
    if (p.ogImage && !(fileOf(p.ogImage.split("?")[0]))) { if (FFMPEG || !/\/og\//.test(p.ogImage)) bad(where, `og:image file not in dist: ${p.ogImage}`); }
    if (p.title.length > 75) bad(where, `title longer than 75 characters (${p.title.length})`);
    if (p.desc.length > 155) bad(where, `description longer than 155 characters (${p.desc.length})`);
    if (p.desc && !/\.$/.test(p.desc)) bad(where, "description does not end in a period");
    // its twin in the other language: there, and pointing back
    for (const a of p.alts) {
      const f = fileOf(a.href);
      if (!f) { bad(where, `hreflang ${a.lang} points to a page that does not exist: ${a.href}`); continue; }
      const twin = INFO.find((q) => path.join(DIST, q.rel) === f);
      if (twin && !twin.alts.some((b) => b.href === p.canonical)) bad(where, `hreflang twin ${twin.url} does not point back`);
      // (a title may be the same in both languages: a case whose title is its name alone; its description never is)
      if (twin && twin !== p && twin.kind === p.kind && twin.desc === p.desc) bad(where, `same description as its twin ${twin.url}`);
    }
  }
  for (const s of [p.title, p.desc]) if (/[…—]/.test(s)) bad(where, `ellipsis or em dash in "${s}"`);
  // every address of the page that is on this site is a file in dist
  for (const m of p.html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "").matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const url = unent(m[1]);
    if (/^(mailto:|tel:|data:|javascript:)/.test(url)) continue;
    if (url.startsWith("#")) { if (p.kind !== "home" && url.length > 1 && !new RegExp(`id="${url.slice(1)}"`).test(p.html)) bad(where, `link to ${url}, which is not on the page`); continue; }
    if (fileOf(url, p.rel) === "") bad(where, `link to ${url}: no file in dist`);
  }
  for (const m of p.html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) { try { JSON.parse(m[1]); } catch (e) { bad(where, `JSON-LD does not parse: ${e.message}`); } }
}
for (const l of ["en", "pt"]) for (const k of ["title", "desc"]) {
  const seen = new Map();
  for (const p of INFO.filter((q) => q.l === l && q.kind !== "404" && q[k])) { if (seen.has(p[k])) bad(p.url, `same ${k === "desc" ? "description" : "title"} as ${seen.get(p[k])}`); else seen.set(p[k], p.url); }
}
for (const [file, re] of [["sitemap.xml", /<loc>([^<]+)<\/loc>|href="([^"]+)"/g], ["llms.txt", /(https?:\/\/[^\s)]+)/g]]) {
  for (const m of read(path.join(DIST, file)).matchAll(re)) { const u = m[1] || m[2]; if (u.startsWith(SITE) && !fileOf(u)) bad(file, `address with no file: ${u}`); }
}
if (/—/.test(read(path.join(DIST, "llms.txt")))) bad("llms.txt", "em dash");
if (/\.\.$|: \.$/m.test(read(path.join(DIST, "llms.txt")))) bad("llms.txt", "a line ends in '..' or ': .'");
// the home's served words: brands, skills, the card, and no empty heading
for (const p of INFO.filter((q) => q.kind === "home")) {
  const names = attr(p.html, /<p class="all__names"[^>]*>([^<]*)<\/p>/).replace(/\.$/, "").split(", ").filter(Boolean).length;
  const items = (attr(p.html, /<ul class="skills__all"[^>]*>([\s\S]*?)<\/ul>/).match(/<li>/g) || []).length;
  const cardOk = !!attr(p.html, /<p class="card__text"[^>]*>([^<]+)<\/p>/).trim();
  const empty = [...p.html.matchAll(/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/g)].filter((m) => !m[2].replace(/<[^>]+>/g, "").trim()).map((m) => m[1]);
  if (names !== BRAND_NAMES.length || items !== SKILLS.length || !cardOk || empty.length) bad(p.url, `home: ${names} brands, ${items} skills, card text ${cardOk ? "ok" : "missing"}${empty.length ? `, empty ${empty.join(", ")}` : ""}`);
  else console.log(`  home: ${names} brands, ${items} skills, card text ok (${p.l})`);
}
// the home's served list: the cases of its own list, each a page that is there
for (const p of INFO.filter((q) => q.kind === "home")) {
  const links = [...attr(p.html, /<aside class="index"[^>]*>([\s\S]*?)<\/aside>/).matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  if (links.length !== FLAG.size || links.some((u) => !fileOf(u, p.rel))) bad(p.url, `home: the served list has ${links.length} links (${FLAG.size} meant), or one leads to no file`);
}
// a fact label said as a sentence ("Working: Remote, International.") is not a description
for (const p of INFO) for (const s of [p.desc, unent(attr(p.html, /<meta property="og:description" content="([^"]*)"/))]) if (/\b(Working|Atuação):/.test(s)) bad(p.url, `fact label in the description: "${s}"`);
if (/\b(Working|Atuação):/.test(read(path.join(DIST, "llms.txt")))) bad("llms.txt", "fact label 'Working:' in the text");
// the 2026 wording waits for the new main reel (content.json reels, kind "main", with a video)
if (!(C.reels || []).some((r) => r.kind === "main" && String(r.video || "").trim())) for (const p of INFO.filter((q) => q.kind === "home")) if (p.html.includes("Reel 2026")) bad(p.url, "Reel 2026 on the home while the main reel is empty");
// no empty heading on the other pages either, and the icon as a file, never inline
for (const p of INFO) {
  if (p.kind !== "home") for (const m of p.html.matchAll(/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/g)) if (!m[2].replace(/<[^>]+>/g, "").trim()) bad(p.url, `empty ${m[1]}`);
  if (p.html.includes('href="data:image/svg')) bad(p.url, "icon written inline (data:image/svg)");
}
if (!fs.existsSync(path.join(DIST, "favicon.svg"))) bad("favicon.svg", "not written");
// the pictures of the archive: every cover and gallery picture of a job the site shows is a file in dist
{
  let n = 0;
  const shown = (C.jobs || []).filter((j) => j.id && (!j.hidden || FLAG.has(j.id) || j.id === "ggcrafts-ecomerce"));
  for (const j of shown) for (const u of [j.cover, ...(j.gallery || [])]) {
    if (typeof u !== "string" || !u || isExt(u) || isVideo(u)) continue;
    n++; if (!fs.existsSync(path.join(DIST, sitePath(u)))) bad(`missing picture ${j.id}`, u);
  }
  console.log(`  [seo] pictures: ${n} checked`);
}
// a dash with no spaces in the database text is left as written, and said here
for (const p of INFO) for (const m of p.html.replace(/<script\b[\s\S]*?<\/script>/g, "").matchAll(/[^\s>]{0,20}—[^\s<]{0,20}/g)) warn(`em dash left in ${p.url}: ${m[0]}`);

for (const m of problems) console.error(`  [seo] CHECK: ${m}`);
if (problems.length && FATAL) stop(`${problems.length} problem(s) in the generated pages (listed above)`);

console.log(`  [seo] ${SITE}: home EN/PT, about EN/PT, ${ordered.length} cases × 2, sitemap (${pages.reduce((n, p) => n + (p[1] ? 2 : 1), 0)} URLs), robots, llms.txt${FFMPEG ? ", share images" : ""}`);
if (!FFMPEG) console.warn(NO_FFMPEG);
