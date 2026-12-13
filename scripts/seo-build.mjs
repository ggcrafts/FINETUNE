// FineTune — machine-readable layer, generated after `vite build` (npm "postbuild").
//
// Everything comes from public/v4/content.json (Portfolio Update) + deploy/site.json (domain).
// Nothing here changes the interactive site; it only adds what search engines, recruiting tools
// and AI crawlers need to read it:
//
//   /                 the home (lab/v5), with the real text already in the HTML (EN)
//   /pt/              the same home in Portuguese
//   /work/<id>/       one page per visible job (EN)  ·  /pt/work/<id>/ (PT)
//   /about/           About / CV in plain text (EN)  ·  /pt/about/ (PT)
//   /robots.txt  /sitemap.xml  /llms.txt  /404.html  /og/*.jpg (share images)
//   /v2/ /v3/ /v4/    previous versions, kept online but out of search results (noindex)
//
// It moves things around in dist/: run it through `npm run build`.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const read = (p) => fs.readFileSync(p, "utf8");
const write = (rel, body) => { const f = path.join(DIST, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
const warn = (m) => console.warn("  [seo] " + m);

if (!fs.existsSync(path.join(DIST, "v4", "content.json"))) { console.error("[seo] dist/v4/content.json not found — run `npm run build` first."); process.exit(1); }

const SITE_CFG = JSON.parse(read(path.join(ROOT, "deploy", "site.json")));
const SITE = (process.env.SITE_URL || SITE_CFG.url).replace(/\/+$/, "");
const abs = (rel = "") => SITE + "/" + rel.replace(/^\/+/, "");
const C = JSON.parse(read(path.join(DIST, "v4", "content.json")));
const TEMPLATE = read(path.join(ROOT, "public", "v4", "index.html")); // the source page (dist/v4/index.html becomes a redirect)
const MAIN_JS = read(path.join(DIST, "v4", "main.js"));

/* ───────────── text helpers ───────────── */
const tx = (v, l) => (v == null ? "" : typeof v === "string" ? v.trim() : ((v[l] || "").trim() || (v.en || "").trim() || (v.pt || "").trim()));
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clip = (s, n = 158) => { s = String(s || "").replace(/\s+/g, " ").trim(); if (s.length <= n) return s; const c = s.slice(0, n - 1); return c.slice(0, c.lastIndexOf(" ") > 60 ? c.lastIndexOf(" ") : c.length).replace(/[,;:·—-]\s*$/, "") + "…"; };
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;

/* UI labels: English from the v4 template, Portuguese from the PT dictionary in main.js */
const EN = {}; for (const m of TEMPLATE.matchAll(/data-i18n="(\w+)"[^>]*>([^<]*)</g)) EN[m[1]] ??= m[2];
let PT = {};
try { const m = MAIN_JS.match(/const PT = (\{[\s\S]*?\n\});/); PT = Function(`"use strict";return (${m[1]})`)(); } catch { warn("PT labels not found in main.js — Portuguese pages use English labels"); }
const LBL = {
  en: { work: "Work", about: "About", skills: "Skills", tools: "Tools", client: "Client", year: "Year", role: "My role", disc: "Disciplines",
    challenge: "Challenge", idea: "Idea", execution: "Execution", outcome: "Outcome", open: "Open in the interactive portfolio", next: "Next case",
    selected: "Selected work", contact: "Contact", languages: "Languages", education: "Education", availability: "Availability", breakdown: "Breakdown", video: "Video",
    rings: { core: "Core — what I'm hired for", adjacent: "Adjacent — delivered at senior level", edge: "Edge — speeds up the pipeline" },
    notFound: "This page does not exist.", home: "Back to the portfolio", profiles: "Profiles", cv: "About / CV" },
  pt: { work: "Trabalhos", about: "Sobre", skills: "Skills", tools: "Ferramentas", client: "Cliente", year: "Ano", role: "Meu papel", disc: "Disciplinas",
    challenge: "Desafio", idea: "Ideia", execution: "Execução", outcome: "Resultado", open: "Abrir no portfólio interativo", next: "Próximo case",
    selected: "Trabalhos selecionados", contact: "Contato", languages: "Idiomas", education: "Formação", availability: "Disponibilidade", breakdown: "Breakdown", video: "Vídeo",
    rings: { core: PT.ring_core || "Núcleo", adjacent: PT.ring_adjacent || "Adjacente", edge: PT.ring_edge || "Diferencial" },
    notFound: "Esta página não existe.", home: "Voltar ao portfólio", profiles: "Perfis", cv: "Sobre / CV" },
};

/* ───────────── content model (mirrors public/v4/model.js) ───────────── */
const A = C.about || {}, P = C.positioning || {};
const NAME = (A.name || "Luiz Gustavo Czaika").trim();
const TIERS = ["flagship", "featured", "lab", "archive"];
const tools = new Map((C.tools || []).map((t) => [t.id, t]));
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

/* ───────────── share images (1200×630 JPG via ffmpeg-static; falls back to the original) ───────────── */
let FFMPEG = null;
try { FFMPEG = (await import("ffmpeg-static")).default; if (!FFMPEG || !fs.existsSync(FFMPEG)) FFMPEG = null; } catch { FFMPEG = null; }
if (!FFMPEG) warn("ffmpeg-static not available — share images use the original files");
function ogImage(name, mediaPath, { top = 0.5 } = {}) {
  const src = sitePath(mediaPath); if (!src || isExt(src)) return src || "";
  const file = path.join(DIST, src);
  if (!fs.existsSync(file)) { warn(`image not found: ${src}`); return ""; }
  if (!FFMPEG) return src;
  const out = `og/${name}.jpg`;
  try {
    fs.mkdirSync(path.join(DIST, "og"), { recursive: true });
    const vf = `scale=1200:630:force_original_aspect_ratio=increase,crop=1200:630:(iw-1200)/2:(ih-630)*${top}`;
    const args = ["-y", "-loglevel", "error", ...(isVideo(src) ? ["-ss", "1"] : []), "-i", file, "-frames:v", "1", "-vf", vf, "-q:v", "3", path.join(DIST, out)];
    execFileSync(FFMPEG, args, { stdio: "pipe" });
    return out;
  } catch (e) { warn(`share image failed for ${name}: ${String(e.message).split("\n")[0]}`); return src; }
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

/* ───────────── structured data ───────────── */
const PERSON_ID = abs("#person");
function person(l) {
  const o = {
    "@type": "Person", "@id": PERSON_ID, name: NAME, url: abs(), jobTitle: specialty("en"),
    description: tx(A.bio, l), address: { "@type": "PostalAddress", addressLocality: "Curitiba", addressRegion: "PR", addressCountry: "BR" },
    knowsLanguage: [{ "@type": "Language", name: "Portuguese", alternateName: "pt" }, { "@type": "Language", name: "English", alternateName: "en" }],
    knowsAbout: [...skills.map((s) => tx(s.name, "en")), ...usedTools].filter(Boolean),
    sameAs: profileLinks,
  };
  if (A.email) o.email = "mailto:" + A.email;
  if (A.portrait) o.image = abs(sitePath(A.portrait));
  const edu = tx(A.education, "en"); if (edu) o.description = [o.description, edu].filter(Boolean).join(" ");
  return o;
}
const website = { "@type": "WebSite", "@id": abs("#website"), url: abs(), name: `${NAME} — FineTune`, inLanguage: ["en", "pt-BR"], publisher: { "@id": PERSON_ID } };

/* ───────────── shared page chrome ───────────── */
const LOGO = `<svg class="logo__mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M22 28.87A14.2 14.2 0 1 1 28.87 22" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.8 20.8V11.2h5.76M8.8 16h4.48M16.4 11.2h6.8M19.76 11.2v9.6" fill="none" stroke="currentColor" stroke-width="2.1"/><path class="logo__sq" d="M26.04 22.4 29.68 26.04 26.04 29.68 22.4 26.04Z"/></svg>`;
const FAVICON = (TEMPLATE.match(/<link rel="icon"[^>]*>/) || [""])[0];
const FONTS = (TEMPLATE.match(/<link rel="preconnect"[\s\S]*?display=swap" rel="stylesheet">/) || [""])[0];

function head({ l, title, desc, canonical, alt, ogImg, type = "website", data, up, extra = "", fonts = FONTS }) {
  const other = l === "en" ? "pt" : "en";
  const ogAbs = ogImg ? (isExt(ogImg) ? ogImg : abs(ogImg)) : "", sized = /^(og\/|assets\/brand\/share-)/.test(ogImg || ""); // (those are 1200 × 630)
  return `<!DOCTYPE html>
<html lang="${l === "pt" ? "pt-BR" : "en"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(clip(desc))}">
<meta name="author" content="${esc(NAME)}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="en" href="${l === "en" ? canonical : alt}">
<link rel="alternate" hreflang="pt-BR" href="${l === "pt" ? canonical : alt}">
<link rel="alternate" hreflang="x-default" href="${l === "en" ? canonical : alt}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(NAME)} — FineTune">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(clip(desc, 200))}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="${l === "pt" ? "pt_BR" : "en_US"}">
<meta property="og:locale:alternate" content="${other === "pt" ? "pt_BR" : "en_US"}">
${ogAbs ? `<meta property="og:image" content="${ogAbs}">\n${sized ? '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n' : ""}<meta property="og:image:alt" content="${esc(title)}">\n` : ""}<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(clip(desc, 200))}">
${ogAbs ? `<meta name="twitter:image" content="${ogAbs}">\n` : ""}<meta name="theme-color" content="#05090E">
${FAVICON}
${fonts}
${up != null ? `<link rel="stylesheet" href="${up}static/page.css">\n` : ""}${extra}${ld({ "@context": "https://schema.org", "@graph": data })}
</head>`;
}
function topbar(l, up, current) {
  const L = LBL[l], home = l === "pt" ? up + "pt/" : up;
  return `<header class="top">
  <a class="brand" href="${home}">${LOGO}<span>Fine<b>Tune</b></span></a>
  <nav aria-label="Main">
    <a href="${home}#work">${L.work}</a>
    <a href="${home}about/"${current === "about" ? ' aria-current="page"' : ""}>${L.about}</a>
    <a href="${current === "about" ? (l === "pt" ? up + "about/" : up + "pt/about/") : "#lang"}" data-alt hreflang="${l === "pt" ? "en" : "pt-BR"}">${l === "pt" ? "EN" : "PT"}</a>
  </nav>
</header>`;
}
function footer(l, up) {
  const L = LBL[l], home = l === "pt" ? up + "pt/" : up;
  const links = [A.email && `<a href="mailto:${esc(A.email)}">${esc(A.email)}</a>`, A.linkedin && `<a href="${esc(A.linkedin)}" rel="me noopener">LinkedIn</a>`,
    A.behance && `<a href="${esc(A.behance)}" rel="me noopener">Behance</a>`, ...extraLinks.map((u) => `<a href="${esc(u)}" rel="me noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0])}</a>`)].filter(Boolean);
  return `<footer class="foot">
  <span><a href="${home}about/">${esc(NAME)}</a> · ${esc(specialty(l))} · ${l === "pt" ? "Curitiba, Brasil" : "Curitiba, Brazil"}</span>
  <nav aria-label="${L.contact}">${links.join("")}</nav>
</footer>`;
}

/* ───────────── /work/<id>/ ───────────── */
function mediaBlock(j, up, l) {
  const e = embed(j.video), title = esc(j.title);
  const poster = j.cover && !isVideo(j.cover) ? rel(up, sitePath(j.cover)) : "";
  if (e && e.kind === "iframe") return `<figure class="media"><iframe src="${esc(e.src)}" title="${title} — ${LBL[l].video}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></figure>`;
  if (e && e.kind === "video") return `<figure class="media"><video src="${rel(up, e.path)}"${poster ? ` poster="${poster}"` : ""} controls preload="metadata" playsinline aria-label="${title}"></video></figure>`;
  if (poster) return `<figure class="media"><img src="${poster}" alt="${title}" loading="lazy"></figure>`;
  return "";
}
function jobPage(j, idx, l) {
  const L = LBL[l], up = l === "pt" ? "../../../" : "../../";
  const base = (l === "pt" ? "pt/" : "") + `work/${j.id}/`, alt = abs((l === "pt" ? "" : "pt/") + `work/${j.id}/`);
  const ctx = tx(j.context, l), sk = skillsOf(j).map((s) => tx(s.name, l)), tl = (j.tools || []).filter((id) => tools.has(id)).map((id) => tools.get(id).label);
  const metaBits = [j.client, j.year].filter(Boolean).join(", ");
  const title = `${j.title}${j.client && !j.title.includes(j.client) ? " — " + j.client : ""} | ${NAME}`;
  const desc = ctx || tx(j.challenge, l) || `${j.title} — ${specialty(l)}`;
  const e = embed(j.video), og = OG_JOB.get(j.id);
  const work = {
    "@type": "CreativeWork", "@id": abs(base) + "#work", name: j.title, url: abs(base), description: desc, inLanguage: l === "pt" ? "pt-BR" : "en",
    creator: { "@id": PERSON_ID }, ...(j.year && /^\d{4}$/.test(String(j.year)) ? { dateCreated: String(j.year) } : {}),
    ...(j.client ? { sourceOrganization: { "@type": "Organization", name: j.client } } : {}),
    keywords: [...sk, ...tl, j.disciplines].filter(Boolean).join(", "),
    ...(og ? { image: isExt(og) ? og : abs(og) } : {}),
    ...(j.link && j.link.url ? { sameAs: j.link.url } : {}),
  };
  // VideoObject only when the job has a real publish date ("videoDate": "YYYY-MM-DD" in content.json):
  // Google rejects video markup without uploadDate, and a made-up date is worse than none.
  const vDate = String(j.videoDate || "").trim();
  if (e && /^\d{4}-\d{2}-\d{2}/.test(vDate)) work.video = { "@type": "VideoObject", name: j.title, description: desc, uploadDate: vDate,
    ...(og ? { thumbnailUrl: isExt(og) ? og : abs(og) } : e.thumb ? { thumbnailUrl: e.thumb } : {}),
    ...(e.kind === "video" ? { contentUrl: abs(e.path) } : { embedUrl: e.src }) };
  const crumbs = { "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: NAME, item: abs(l === "pt" ? "pt/" : "") },
    { "@type": "ListItem", position: 2, name: j.title, item: abs(base) }] };
  const blocks = ["challenge", "idea", "execution", "outcome"].map((k) => [L[k], tx(j[k], l)]).filter(([, v]) => v)
    .map(([h, v]) => `<section class="block"><h2>${h}</h2><p>${esc(v)}</p></section>`).join("\n    ");
  const facts = [[L.client, j.client], [L.year, j.year], [L.role, j.role], [L.disc, j.disciplines]].filter(([, v]) => v)
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
  const gallery = (j.gallery || []).filter((g) => g && !isExt(g) && !isVideo(g)).slice(0, 8)
    .map((g, k) => `<img src="${rel(up, sitePath(g))}" alt="${esc(j.title)} — ${k + 1}" loading="lazy">`).join("");
  const bd = embed(j.breakdown);
  const breakdown = bd ? `<section class="block"><h2>${L.breakdown}</h2><div>${bd.kind === "video"
    ? `<figure class="media" style="margin:0"><video src="${rel(up, bd.path)}"${j.cover && !isVideo(j.cover) ? ` poster="${rel(up, sitePath(j.cover))}"` : ""} controls preload="none" playsinline aria-label="${esc(j.title)} — ${L.breakdown}"></video></figure>`
    : `<figure class="media" style="margin:0"><iframe src="${esc(bd.src)}" title="${esc(j.title)} — ${L.breakdown}" loading="lazy" allowfullscreen></iframe></figure>`}</div></section>` : "";
  const credits = [sk.length && `<section class="block"><h2>${L.skills}</h2><p>${esc(sk.join(" · "))}</p></section>`,
    tl.length && `<section class="block"><h2>${L.tools}</h2><p>${esc(tl.join(" · "))}</p></section>`].filter(Boolean).join("\n    ");
  const nxt = ordered[(idx + 1) % ordered.length];
  const portfolioLink = `${up}${l === "pt" ? "pt/" : ""}?work=${encodeURIComponent(j.id)}`;
  return `${head({ l, title, desc, canonical: abs(base), alt, ogImg: og, type: "article", up, data: [work, crumbs, person(l)] })}
<body>
${topbar(l, up, "work").replace('href="#lang"', `href="${up}${l === "pt" ? "" : "pt/"}work/${j.id}/"`)}
<main>
  <article>
    <header>
      <h1>${esc(j.title)}</h1>
      ${ctx ? `<p class="lead">${esc(ctx)}</p>` : metaBits ? `<p class="lead">${esc(metaBits)}</p>` : ""}
    </header>
    ${facts ? `<dl class="facts">${facts}</dl>` : ""}
    ${mediaBlock(j, up, l)}
    ${blocks}
    ${breakdown}
    ${credits}
    ${gallery ? `<div class="gallery">${gallery}</div>` : ""}
    <p class="actions"><a class="btn" href="${portfolioLink}">${L.open}<i aria-hidden="true">→</i></a>${j.link && j.link.url ? ` <a class="link" href="${esc(j.link.url)}" rel="noopener">${esc(tx(j.link.label, l) || "View project")}<i aria-hidden="true">↗</i></a>` : ""}</p>
  </article>
</main>
${nxt && nxt !== j ? `<nav class="next" aria-label="${L.next}"><a class="link" href="../${nxt.id}/">${L.next}: ${esc(nxt.title)}<i aria-hidden="true">→</i></a></nav>` : ""}
${footer(l, up)}
</body>
</html>
`;
}

/* ───────────── /about/ (CV in text) ───────────── */
function aboutPage(l) {
  const L = LBL[l], up = l === "pt" ? "../../" : "../", base = l === "pt" ? "pt/about/" : "about/", alt = abs(l === "pt" ? "about/" : "pt/about/");
  const role = tx(A.role, l) || specialty(l), bio = tx(A.bio, l);
  const title = `${NAME} — ${role} | ${L.cv}`;
  const facts = [...(A.facts || []).map((f) => [tx(f.label, l), tx(f.value, l)]), [L.languages, tx(A.languages, l)], [L.education, tx(A.education, l)]]
    .filter(([k, v]) => k && v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
  let ring = "";
  const skillList = skills.map((s) => {
    const head = s.ring !== ring ? `<li class="ring">${esc(L.rings[(ring = s.ring)])}</li>` : "";
    const tl = (s.tools || []).filter((id) => tools.has(id)).map((id) => tools.get(id).label);
    return `${head}<li><h3>${esc(tx(s.name, l))}</h3>${tx(s.line, l) ? `<p>${esc(tx(s.line, l))}</p>` : ""}${tl.length ? `<small>${esc(tl.join(" · "))}</small>` : ""}</li>`;
  }).join("");
  const workList = ordered.map((j) => `<li><a href="${up}${l === "pt" ? "pt/" : ""}work/${j.id}/"><b>${esc(j.title)}</b><span>${esc(j.client || j.role || "")}</span><small>${esc(j.year || "")}</small></a></li>`).join("");
  const contacts = [A.email && `<li><a class="row" href="mailto:${esc(A.email)}"><b>E-mail</b><span>${esc(A.email)}</span><small>→</small></a></li>`,
    ...profileLinks.map((u) => `<li><a class="row" href="${esc(u)}" rel="me noopener"><b>${esc(u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0])}</b><span>${esc(u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</span><small>↗</small></a></li>`)].filter(Boolean).join("");
  const portrait = A.portrait ? `<figure class="portrait"><img src="${rel(up, sitePath(A.portrait))}" alt="${esc(NAME)}" width="960" height="1200"></figure>` : "";
  const page = { "@type": "ProfilePage", "@id": abs(base), url: abs(base), name: title, inLanguage: l === "pt" ? "pt-BR" : "en", dateModified: UPDATED, mainEntity: { "@id": PERSON_ID } };
  return `${head({ l, title, desc: `${NAME}, ${role}. ${bio}`, canonical: abs(base), alt, ogImg: OG_ABOUT[l], type: "profile", up, data: [page, person(l), website] })}
<body>
${topbar(l, up, "about")}
<main>
  <header class="intro">
    <div><h1>${esc(NAME)}</h1>
    <p class="lead">${esc(role)}${bio ? `<br>${esc(bio)}` : ""}</p></div>
    ${portrait}
  </header>
  ${facts ? `<dl class="facts">${facts}</dl>` : ""}
  ${skillList ? `<section class="block"><h2>${L.skills}</h2><ul class="skills">${skillList}</ul></section>` : ""}
  ${usedTools.length ? `<section class="block"><h2>${L.tools}</h2><p>${esc(usedTools.join(" · "))}</p></section>` : ""}
  <section class="block"><h2>${L.selected}</h2><ul class="list">${workList}</ul></section>
  <section class="block"><h2>${L.contact}</h2><ul class="list">${contacts}</ul></section>
</main>
${footer(l, up)}
</body>
</html>
`;
}

/* ───────────── home: the v5 page, with its text already in the HTML ───────────── */
const V5 = path.join(DIST, "lab", "v5", "index.html");
if (!fs.existsSync(V5)) { console.error("[seo] dist/lab/v5/index.html not found — run `npm run build`."); process.exit(1); }
const V5_PAGE = read(V5);
let V5_PT = {}; // English → Portuguese, from the page's own dictionary
try { V5_PT = Function(`"use strict";return (${read(path.join(ROOT, "lab", "v5", "lang.js")).replace(/\r\n/g, "\n").match(/const PT = (\{[\s\S]*?\n\});/)[1]})`)(); } catch { warn("PT words not found in lab/v5/lang.js — the Portuguese home stays in English until it loads"); }

function home(l) {
  const pt = l === "pt";
  const desc = `${NAME} — ${specialty(l)}. ${tx(P.line, l)} ${tx(A.bio, l)}`;
  const title = `${NAME} — ${specialty(l)}`;
  const [, inHead, body] = V5_PAGE.match(/<head>([\s\S]*?)<\/head>([\s\S]*)$/);
  // what the page itself loads (its scripts, styles and fonts); the rest of the head is written again
  const loads = [...inHead.matchAll(/<link\b[^>]*>|<script\b[^>]*>[\s\S]*?<\/script>/g)].map((m) => m[0]).filter((x) => !x.includes('rel="icon"'));
  const top = head({ l, title, desc, canonical: abs(pt ? "pt/" : ""), alt: abs(pt ? "" : "pt/"), ogImg: OG_HOME[l], up: null, fonts: "", data: [website, person(l)] })
    .replace("<html ", '<html class="loading" ').replace('initial-scale=1">', 'initial-scale=1, viewport-fit=cover">').replace("</head>", () => `${loads.join("\n")}\n</head>`);
  let h = body;
  if (pt) {
    const say = (s) => V5_PT[s.replace(/&amp;/g, "&").trim().replace(/\s+/g, " ")];
    h = h.replace(/>([^<>]+)(?=<)/g, (m, s) => (say(s) ? ">" + s.match(/^\s*/)[0] + esc(say(s)) + s.match(/\s*$/)[0] : m))
      .replace(/aria-label="([^"]+)"/g, (m, s) => (say(s) ? `aria-label="${esc(say(s))}"` : m));
  }
  // links to the text pages, in the list that the page fills when it starts
  const list = /(<aside class="index"[\s\S]*?<ol>)(<\/ol>)/;
  if (!list.test(h)) warn("the list of projects was not found in lab/v5/index.html");
  h = h.replace(list, (_, a, b) => a + ordered.map((j) => `<li><a href="${pt ? "/pt" : ""}/work/${j.id}/">${esc([j.title, j.client, j.year].filter(Boolean).join(", "))}</a></li>`).join("") + b);
  return top + h;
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

write("index.html", home("en"));
write("pt/index.html", home("pt"));
pages.push(["", "pt/", UPDATED]);

write("about/index.html", aboutPage("en"));
write("pt/about/index.html", aboutPage("pt"));
pages.push(["about/", "pt/about/", UPDATED]);

ordered.forEach((j, i) => {
  write(`work/${j.id}/index.html`, jobPage(j, i, "en"));
  write(`pt/work/${j.id}/index.html`, jobPage(j, i, "pt"));
  pages.push([`work/${j.id}/`, `pt/work/${j.id}/`, UPDATED]);
});

// the version before this one: online, noindex
write("v4/index.html", TEMPLATE.replace("<head>", `<head>\n<meta name="robots" content="noindex">\n<link rel="canonical" href="${abs()}">`));
// (that page is the home now)
fs.rmSync(path.join(DIST, "lab"), { recursive: true });

// text page styles
write("static/page.css", read(path.join(ROOT, "scripts", "seo", "page.css")));

// 404 (GitHub Pages serves /404.html for any missing path; absolute links on purpose)
write("404.html", `${head({ l: "en", title: `404 — ${NAME}`, desc: LBL.en.notFound, canonical: abs("404.html"), alt: abs("404.html"), ogImg: OG_HOME.en, up: "/", data: [website] })
  .replace('<link rel="alternate" hreflang', '<meta name="robots" content="noindex">\n<link rel="alternate" hreflang')}
<body>
${topbar("en", "/", "").replace('href="#lang"', 'href="/pt/"')}
<main><h1>404</h1><p class="lead">${LBL.en.notFound} / ${LBL.pt.notFound}</p><p class="actions"><a class="btn" href="/">${LBL.en.home}<i aria-hidden="true">→</i></a></p></main>
${footer("en", "/")}
</body></html>
`);

// fuga-case: standalone case page (PT), listed as is
if (fs.existsSync(path.join(DIST, "fuga-case", "index.html"))) pages.push(["fuga-case/", null, UPDATED]);

// robots.txt — everyone welcome, incl. AI crawlers (GPTBot, ClaudeBot, PerplexityBot…)
write("robots.txt", `# ${NAME} — FineTune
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

// llms.txt — a plain summary for language models (https://llmstxt.org)
const llms = [
  `# ${NAME} — ${specialty("en")}`, "",
  `> ${[tx(P.line, "en"), tx(A.bio, "en")].filter(Boolean).join(" ")}`, "",
  [tx(A.role, "en"), ...(A.facts || []).map((f) => `${tx(f.label, "en")}: ${tx(f.value, "en")}`), tx(A.languages, "en") && `Languages: ${tx(A.languages, "en")}`,
    tx(A.education, "en") && `Education: ${tx(A.education, "en")}`, tx(A.availability, "en") && `Availability: ${tx(A.availability, "en")}`].filter(Boolean).map((x) => x.replace(/\.+$/, "")).join(". ") + ".", "",
  "## About", "", `- [About / CV](${abs("about/")}): who I am, skills, tools, selected work and contact`, `- [Portfolio](${abs()}): interactive portfolio with reel and cases`, "",
  "## Skills", "", ...skills.map((s) => `- ${tx(s.name, "en")}${tx(s.line, "en") ? ": " + tx(s.line, "en") : ""}${(s.tools || []).length ? ` (${s.tools.filter((id) => tools.has(id)).map((id) => tools.get(id).label).join(", ")})` : ""}`), "",
  "## Selected work", "", ...ordered.map((j) => `- [${j.title}](${abs(`work/${j.id}/`)}): ${[j.client, j.year].filter(Boolean).join(", ")}${j.role ? ` — role: ${j.role}` : ""}${tx(j.context, "en") ? `. ${tx(j.context, "en")}` : ""}`), "",
  "## Contact", "", A.email && `- Email: ${A.email}`, ...profileLinks.map((u) => `- ${u}`), "",
  "## Português", "", `- [Sobre / CV](${abs("pt/about/")})`, `- [Portfólio](${abs("pt/")})`, "",
].filter((x) => x !== false && x !== undefined && x !== null).join("\n");
write("llms.txt", llms);

console.log(`  [seo] ${SITE} — home EN/PT, about EN/PT, ${ordered.length} cases × 2, sitemap (${pages.reduce((n, p) => n + (p[1] ? 2 : 1), 0)} URLs), robots, llms.txt${FFMPEG ? ", share images" : ""}`);
