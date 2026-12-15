// FineTune V5 lab — the site in two languages. English, unless the visitor chooses Portuguese (any button with data-lang, or
// an address with ?lang=pt); the choice is kept for the next visit. On the site it has two addresses, / and /pt/, and the second
// is always in Portuguese (scripts/seo-build.mjs, which writes it, translates the words that are in the page).
//
// Where the words are: those of the page and of its buttons are here (PT: the English, as it is written there, and the
// Portuguese); those of the projects and the skills are { en, pt } in case-copy.js and in content.json.

const PT = {
  // the header, the menu
  "Skip to work": "Ir para os trabalhos", "Main": "Principal", "Work": "Trabalhos", "Brands": "Marcas", "About": "Sobre", "Social Ads": "Social Ads", "Social Ads portfolio": "Portfólio de Social Ads", "Let's talk": "Vamos conversar",
  "Sound on": "Ligar som", "Sound off": "Desligar som", "Close menu": "Fechar menu",
  // the hero
  "Senior 3D": "Motion Designer", "Motion Designer": "3D Sênior", "Scroll": "Rolar",
  "Cinematic CG, VFX and compositing for brands and entertainment.": "CG cinematográfico, VFX e composição para marcas e entretenimento.",
  // the list, the brands
  "Selected work": "Trabalhos selecionados", "Brands I've worked with": "Marcas com que já trabalhei", "brands": "marcas",
  "Open case": "Abrir case", "All skills": "Todas as skills", "Watch film": "Ver filme", "Watch reel": "Ver reel", "3D & VFX Reel 2026": "Reel 3D & VFX 2026", "3D, VFX, compositing, motion": "3D, VFX, composição, motion",
  // the LED wall, the contact
  "Click to": "Clique para", "interact": "interagir",
  "Contact": "Contato", "// Contact": "// Contato", "E-mail copied": "E-mail copiado", "About / CV": "Sobre / CV", "Find your": "Encontre seu", "motion.": "movimento.", "See": "Ver",
  "AVAILABLE · REMOTE": "DISPONÍVEL · REMOTO", "OBSERVE. CREATE. REFINE.": "OBSERVAR. CRIAR. REFINAR.",
  "Motion Design & Creative Technology": "Motion Design & Tecnologia Criativa", "Curitiba, Brazil · © 2026": "Curitiba, Brasil · © 2026",
  // a project
  "← Brands": "← Marcas", "← All work": "← Trabalhos", "Next": "Próximo", "Previous": "Anterior", "View project": "Ver projeto", "picture": "imagem",
  "Drag or scroll · click outside to close": "Arraste ou role · clique fora para fechar", "Click outside to close": "Clique fora para fechar",
  "Swipe · tap outside to close": "Deslize · toque fora para fechar", "Tap outside to close": "Toque fora para fechar", "Role": "Função",
  "Playmat and GGBOX": "Playmat e GGBOX", "Site and banner": "Site e banner", "Carousel and stories": "Carrossel e stories", "Videos": "Vídeos",
  // the film player
  "Close": "Fechar", "Loading": "Carregando", "This film could not be loaded.": "Não foi possível carregar o filme.", "Previous film": "Filme anterior", "Next film": "Próximo filme",
  "Position": "Posição", "Full screen": "Tela cheia", "Play": "Reproduzir", "Pause": "Pausar", "of": "de",
  // the live rig (live-rig.js): the words of the rig's own panel
  "Combalista, live rig": "Combalista, rig ao vivo", "Speak": "Fala",
  "Try it online": "Testar online", "Made in Rive": "Feito no Rive", "Expression": "Expressão", "Free": "Livre",
  "Head": "Cabeça", "Turn the head": "Girar a cabeça", "ahead": "de frente", "left": "esquerda", "right": "direita", "up": "cima", "down": "baixo", "Roll": "Roll", "Ping down": "Ping baixo", "Ping tilt": "Ping inclina", "Center": "Centralizar",
  "Settings": "Ajustes", "Posterize": "Posterizar", "Zoom": "Zoom", "Emphasis": "Ênfase", "Wind": "Vento", "Anticipation": "Antecipação", "FPS": "FPS",
  "Talking": "Falando", "Confident": "Confiante", "Sulking": "Emburrada", "Holding a laugh": "Riso contido", "Laughing": "Gargalhada", "Suspicious": "Desconfiada",
  "Shocked": "Chocada", "Excited": "Empolgada", "Thinking": "Pensativa", "Mocking": "Debochada", "Villain": "Vilã", "Secret": "Segredo", "Pointing": "Apontando",
  "Facepalm": "Facepalm", "Angry": "Brava", "Wink": "Piscadela", "Thrilled": "Muito animada", "Full rage": "Fúria total", "Full shock": "Choque total", "Full laugh": "Gargalhada total",
  // roles, as content.json has them
  "Edit": "Edição", "Animation": "Animação", "Direction": "Direção", "Art direction": "Direção de arte", "Project management": "Gestão de projeto", "2D animation": "Animação 2D",
  "Illustration": "Ilustração", "Character animation": "Animação de personagem",
};

const KEY = "ft5-lang";
const HOME = /^\/(pt\/)?(index\.html)?$/;
const served = document.documentElement.lang.startsWith("pt"); // (its words are in Portuguese already)
// the address decides first: /pt/ is Portuguese, ?lang= is a choice (kept); on / the kept choice, or English
const said = new URLSearchParams(location.search).get("lang");
let now = said || (served ? "pt" : "");
try { if (said) localStorage.setItem(KEY, said); else now ||= localStorage.getItem(KEY); } catch { /* (it is not kept, then) */ }
if (now !== "pt") now = "en";
/** the home's address for the language on show: /pt/ or /, with the rest of the address as it was (and no ?lang) */
function readdress() {
  if (!HOME.test(location.pathname)) return; // (the dev address /lab/v5/ stays as it is)
  const q = new URLSearchParams(location.search);
  q.delete("lang");
  const rest = q.toString(), there = (now === "pt" ? "/pt/" : "/") + (rest ? "?" + rest : "") + location.hash;
  if (there !== location.pathname + location.search + location.hash) history.replaceState(history.state, "", there);
}
readdress();
const BACK = served ? Object.fromEntries(Object.entries(PT).map(([en, pt]) => [pt, en])) : {};
/** the English of some words of the page, if they are here */
const english = (s) => BACK[s] ?? (PT[s] ? s : "");
/** a word with an arrow or a play sign stuck to it: the sign apart, so that the word is found (new markup has it in an <i>) */
const GLYPH = /^([→←↓▶↗] )?(.*?)( [→←↓▶↗])?$/;

export const lang = () => now;
/** these English words of the page, in the language it is in */
export const t = (en) => (now === "pt" && PT[en]) || en;
/** { en, pt } in that language, wherever there is one in there */
export function told(x) {
  if (Array.isArray(x)) return x.map(told);
  if (!x || typeof x !== "object") return x;
  if ("en" in x) return (now === "pt" && x.pt) || x.en || x.pt || "";
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, told(v)]));
}

// ---------- the words that are in the page itself ----------
const marks = []; // { el, at: a text node, or an attribute of el's, en, pre, post: what is round it }
function collect() {
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = walk.currentNode; n; n = walk.nextNode()) {
    if (n.nodeType === 3) {
      if (n.parentNode.closest("[data-fact]")) continue; // (the owner's own words, from content.json, in both languages)
      const s = n.nodeValue.trim().replace(/\s+/g, " "), [, lead = "", word, trail = ""] = s.match(GLYPH);
      const whole = english(s), en = whole || english(word);
      if (en) marks.push({ set: (x) => (n.nodeValue = x), en, pre: n.nodeValue.match(/^\s*/)[0] + (whole ? "" : lead), post: (whole ? "" : trail) + n.nodeValue.match(/\s*$/)[0] });
    } else {
      const en = english(n.getAttribute("aria-label"));
      if (en) marks.push({ set: (s) => n.setAttribute("aria-label", s), en, pre: "", post: "" });
    }
  }
}
function write() {
  const html = document.documentElement;
  html.lang = now === "pt" ? "pt-BR" : "en";
  // the tab's title and the page's own address follow the language (the served home carries both titles)
  const title = html.dataset[now === "pt" ? "titlePt" : "titleEn"];
  if (title) document.title = title;
  if (HOME.test(location.pathname)) {
    const page = (now === "pt" ? "/pt/" : "/");
    const canonical = document.querySelector("link[rel=canonical]"), og = document.querySelector("meta[property='og:url']");
    if (canonical) canonical.href = new URL(page, canonical.href).href;
    if (og) og.content = new URL(page, og.content).href;
  }
  for (const { set, en, pre, post } of marks) set(pre + t(en) + post);
  // the links to the text pages go to those in the language on show
  for (const a of document.querySelectorAll("a[href]")) {
    const m = a.getAttribute("href").match(/^\/(?:pt\/)?((?:about|work)\/.*)$/);
    if (m) a.setAttribute("href", (now === "pt" ? "/pt/" : "/") + m[1]);
    else if (/^\/social-ads\//.test(a.getAttribute("href"))) a.setAttribute("href", now === "pt" ? "/social-ads/?lang=pt" : "/social-ads/");
  }
  // the controls are links to the page in the other language (a new tab follows them); a plain click switches in place
  const toPt = now !== "pt";
  for (const b of document.querySelectorAll("[data-lang]")) {
    b.lang = toPt ? "pt-BR" : "en";
    if (b.tagName === "A") { b.setAttribute("href", toPt ? "/pt/" : "/"); b.hreflang = toPt ? "pt-BR" : "en"; }
    if (b.matches(".lang")) { b.dataset.lang = now; b.setAttribute("aria-label", toPt ? "PT, mudar para português" : "EN, switch to English"); } else b.textContent = toPt ? "Português" : "English";
  }
}
/** onChange(): the rest of the page has to be written again. Call it once everything in index.html is there */
export function startLang(onChange) {
  collect();
  write();
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-lang]")) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // (a new tab or window: the link takes it there)
    e.preventDefault();
    now = now === "pt" ? "en" : "pt";
    try { localStorage.setItem(KEY, now); } catch { /* (it is not kept, then) */ }
    readdress();
    write();
    onChange();
  });
}
