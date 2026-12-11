// FineTune V5 lab — the site in two languages. English, unless the visitor chooses Portuguese (any button with data-lang, or
// an address with ?lang=pt); the choice is kept for the next visit. On the site it has two addresses, / and /pt/, and the second
// is always in Portuguese (scripts/seo-build.mjs, which writes it, translates the words that are in the page).
//
// Where the words are: those of the page and of its buttons are here (PT: the English, as it is written there, and the
// Portuguese); those of the projects and the skills are { en, pt } in case-copy.js and in content.json.

const PT = {
  // the header, the menu
  "Skip to work": "Ir para os trabalhos", "Main": "Principal", "Work": "Trabalhos", "Brands": "Marcas", "About": "Sobre", "Let's talk": "Vamos conversar",
  "Sound on": "Ligar som", "Sound off": "Desligar som", "Close menu": "Fechar menu",
  // the hero
  "Senior 3D": "Motion Designer", "Motion Designer": "3D Sênior", "Scroll": "Role",
  "Cinematic CG, VFX and compositing for brands and entertainment.": "CG cinematográfico, VFX e composição para marcas e entretenimento.",
  // the list, the brands
  "Selected work": "Trabalhos selecionados", "Brands I've worked with": "Marcas com que já trabalhei", "brands": "marcas",
  "Open case": "Abrir case", "Watch film": "Ver filme", "Watch reel": "Ver reel", "3D & VFX Reel 2026": "Reel 3D & VFX 2026", "3D, VFX, compositing, motion": "3D, VFX, composição, motion",
  // the LED wall, the contact
  "Click to see": "Clique e veja", "Tap to see": "Toque e veja", "what I do": "o que eu faço",
  "Click to": "Clique e", "Tap to": "Toque e", "see what": "veja o que", "I do": "eu faço",
  "Contact": "Contato", "// Contact": "// Contato", "Find your": "Encontre seu", "motion.": "movimento.", "See": "Ver",
  "AVAILABLE · REMOTE": "DISPONÍVEL · REMOTO", "OBSERVE. CREATE. REFINE.": "OBSERVAR. CRIAR. REFINAR.",
  "Motion Design & Creative Technology": "Motion Design & Tecnologia Criativa", "Curitiba, Brazil · © 2026": "Curitiba, Brasil · © 2026",
  // a project
  "← Brands": "← Marcas", "← All work": "← Trabalhos", "Next": "Próximo", "Previous": "Anterior", "View project": "Ver projeto", "picture": "imagem",
  "Drag or scroll · click outside to close": "Arraste ou role · clique fora para fechar", "Role": "Função",
  "Playmat and GGBOX": "Playmat e GGBOX", "Site and banner": "Site e banner", "Carousel and stories": "Carrossel e stories", "Videos": "Vídeos",
  // the film player
  "Close": "Fechar", "Loading": "Carregando", "This film could not be loaded.": "Não foi possível carregar o filme.", "Previous film": "Filme anterior", "Next film": "Próximo filme",
  "Position": "Posição", "Full screen": "Tela cheia", "Play": "Reproduzir", "Pause": "Pausar", "of": "de",
  // roles, as content.json has them
  "Edit": "Edição", "Animation": "Animação", "Direction": "Direção", "Art direction": "Direção de arte", "Project management": "Gestão de projeto", "2D animation": "Animação 2D",
  "Illustration": "Ilustração", "Character animation": "Animação de personagem",
};

const KEY = "ft5-lang";
const HOME = /^\/(pt\/)?(index\.html)?$/;
const served = document.documentElement.lang.startsWith("pt"); // (its words are in Portuguese already)
let now = new URLSearchParams(location.search).get("lang") || (served ? "pt" : "");
try { if (now && !served) localStorage.setItem(KEY, now); else now ||= localStorage.getItem(KEY); } catch { /* (it is not kept, then) */ }
if (now !== "pt") now = "en";
const BACK = served ? Object.fromEntries(Object.entries(PT).map(([en, pt]) => [pt, en])) : {};
/** the English of some words of the page, if they are here */
const english = (s) => BACK[s] ?? (PT[s] ? s : "");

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
      const en = english(n.nodeValue.trim().replace(/\s+/g, " "));
      if (en) marks.push({ set: (s) => (n.nodeValue = s), en, pre: n.nodeValue.match(/^\s*/)[0], post: n.nodeValue.match(/\s*$/)[0] });
    } else {
      const en = english(n.getAttribute("aria-label"));
      if (en) marks.push({ set: (s) => n.setAttribute("aria-label", s), en, pre: "", post: "" });
    }
  }
}
function write() {
  document.documentElement.lang = now === "pt" ? "pt-BR" : "en";
  for (const { set, en, pre, post } of marks) set(pre + t(en) + post);
  for (const b of document.querySelectorAll("[data-lang]")) {
    const other = now === "pt" ? "English" : "Português";
    b.lang = now === "pt" ? "en" : "pt-BR";
    if (b.matches(".lang")) { b.dataset.lang = now; b.setAttribute("aria-label", other); } else b.textContent = other;
  }
}
/** onChange(): the rest of the page has to be written again. Call it once everything in index.html is there */
export function startLang(onChange) {
  collect();
  write();
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-lang]")) return;
    now = now === "pt" ? "en" : "pt";
    try { localStorage.setItem(KEY, now); } catch { /* (it is not kept, then) */ }
    if (HOME.test(location.pathname)) history.replaceState(history.state, "", (now === "pt" ? "/pt/" : "/") + location.search.replace(/([?&])lang=\w+&?/, "$1").replace(/[?&]$/, "") + location.hash);
    write();
    onChange();
  });
}
