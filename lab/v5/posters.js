// FineTune V5 lab — the skills on the LED wall (page side): four posters, each in its own colour, with the software it is
// done with. Like the card (card.js) they are drawn into pictures that the renderer plays on the wall (led-wall.js), here on
// its first 8 columns; the other 6 play a film. In a tall window, which sees 6 columns, the poster is under the film; on a phone
// the film has all of them, and the words are in the page, under the wall.
import { t } from "./lang.js";

const HEAD = '"Space Grotesk", sans-serif', MONO = '"IBM Plex Mono", monospace';
const U = 144; // pixels per cabinet

const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });

/** a drawing in one colour, `px` big */
async function glyph(src, px, color) {
  const img = await load(src), c = new OffscreenCanvas(px, px), g = c.getContext("2d");
  g.drawImage(img, 0, 0, px, px);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = color; g.fillRect(0, 0, px, px);
  return c;
}

// the pointer, in pixels
const ARROW = ["#", "##", "###", "####", "#####", "######", "#######", "########", "#########", "##########", "######", "###.###", "##..###", "#....###", ".....###", "......##"];

/** the words over the show: what to do. Returns { bitmap, box, spot (the cabinet the pointer is on) } */
export async function drawStart(portrait) {
  await document.fonts.load(`600 24px ${HEAD}`, "Aa").catch(() => {});
  const w = portrait ? 6 : 14, h = 6, canvas = new OffscreenCanvas(w * U, h * U), g = canvas.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, w * U, h * U);
  const lines = ["Click to", "interact"].map(t);
  const x0 = portrait ? 0.3 : 0.62, set = (s) => { g.font = `600 ${s * U}px ${HEAD}`; g.letterSpacing = `${-0.045 * s * U}px`; }, wide = (t) => g.measureText(t).width / U;
  set(1);
  const size = portrait ? Math.min(1.36, (w - 2 * x0) / Math.max(...lines.map(wide))) : Math.min(2.02, (w - 2 * x0) / wide(lines[0]), (w - x0 - 0.9 - 1.65 - 0.5) / wide(lines[1])); // (the second line has the pointer after it: a gap, 10 pixels of 0.165, a margin)
  const lead = size * 0.98, top = (h - lead * (lines.length - 1)) / 2 + size * 0.33;
  g.fillStyle = "#fff"; set(size);
  lines.forEach((t, i) => g.fillText(t, x0 * U, (top + i * lead) * U));
  const px = (portrait ? 0.1 : 0.165) * U, ax = (portrait ? Math.max(4.2, x0 + wide(lines[1]) + 0.12) : x0 + wide(lines[1]) + 0.9) * U, ay = (portrait ? 4.05 : 3.1) * U;
  g.fillStyle = "#78D98A";
  ARROW.forEach((row, j) => [...row].forEach((c, i) => { if (c === "#") g.fillRect(ax + i * px, ay + j * px, px + 0.5, px + 0.5); }));
  return { bitmap: canvas.transferToImageBitmap(), box: [0, 0, w, h], spot: [Math.floor(ax / U), h - 1 - Math.floor(ay / U)] };
}

/** no words: `n` pages with nothing but the film, on the columns that a phone sees */
export const bare = (n) => Array.from({ length: n }, () => {
  const c = new OffscreenCanvas(1, 1);
  c.getContext("2d");
  return { bitmap: c.transferToImageBitmap(), box: [14, 6, 15, 7], win: [0, 0, 6, 6], duo: 0.9 }; // (off the wall)
});

/** skills: [{ title: two lines, color, dark, tools: [{ label, mono, icon }] }]. Returns, for each, { bitmap, box, win }: the
 *  picture, the cabinets it covers, and those that play the film (left, bottom, right, top) */
export async function drawPosters(skills, portrait) {
  await Promise.all([`600 24px ${HEAD}`, `700 24px ${HEAD}`, `500 24px ${HEAD}`, `500 11px ${MONO}`].map((f) => document.fonts.load(f, "Aa·"))).catch(() => {});
  const box = portrait ? [0, 0, 6, 4] : [0, 0, 8, 6], win = portrait ? [0, 4, 6, 6] : [8, 0, 14, 6];
  return Promise.all(skills.map(async (s, k) => ({ bitmap: await draw(s, k, skills.length, box, portrait), box, win })));
}

async function draw(s, k, n, box, portrait) {
  const w = box[2] - box[0], h = box[3] - box[1];
  const canvas = new OffscreenCanvas(w * U, h * U), g = canvas.getContext("2d");
  const font = (weight, size, family, spacing = 0) => { g.font = `${weight} ${size * U}px ${family}`; g.letterSpacing = `${spacing * size * U}px`; };
  const say = (text, x, y, color, align = "left") => { g.fillStyle = color; g.textAlign = align; g.fillText(text, x * U, y * U); };
  const x0 = portrait ? 0.4 : 0.6, x1 = w - x0;

  // the colour, and its number, big, running off the edge
  g.fillStyle = s.color; g.fillRect(0, 0, w * U, h * U);
  const fade = g.createLinearGradient(0, 0, w * U * 0.3, h * U);
  fade.addColorStop(0.35, s.color); fade.addColorStop(1, s.dark);
  g.fillStyle = fade; g.fillRect(0, 0, w * U, h * U);
  font(700, portrait ? 3.4 : 5.4, HEAD, -0.05);
  g.globalAlpha = 0.16; say(String(k + 1), w - (portrait ? 0.15 : 0.2), portrait ? 2.5 : 3.7, "#000", "right"); g.globalAlpha = 1;

  // its title
  const size = portrait ? 0.86 : 1.32, lead = size * 0.94, top = portrait ? 0.98 : 1.62;
  font(600, size, HEAD, -0.045);
  const fits = Math.min(1, ((x1 - x0) * U) / Math.max(...s.title.map((t) => g.measureText(t).width)));
  font(600, size * fits, HEAD, -0.045);
  s.title.forEach((t, i) => say(t, x0 - 0.05, top + i * lead, "#fff"));

  // the software: two to a row
  const rows = Math.ceil(s.tools.length / 2), from = portrait ? 2.18 : 3.42, to = h - (portrait ? 0.3 : 0.52), step = (to - from) / rows;
  const tile = Math.min(portrait ? 0.5 : 0.66, step * 0.84), half = (x1 - x0) / 2, text = Math.min(portrait ? 0.3 : 0.4, tile * 0.66);
  await Promise.all(s.tools.map(async (t, i) => {
    const x = x0 + (i % 2) * half, y = from + Math.floor(i / 2) * step + (step - tile) / 2;
    const icon = t.icon ? await glyph(t.icon, Math.round(tile * U * 0.62), "#fff").catch(() => null) : null;
    g.fillStyle = "#06090f";
    g.beginPath(); g.roundRect(x * U, y * U, tile * U, tile * U, 0.13 * U); g.fill();
    if (icon) g.drawImage(icon, (x + tile / 2) * U - icon.width / 2, (y + tile / 2) * U - icon.height / 2);
    else { font(600, tile * 0.46, HEAD, -0.02); say(t.mono, x + tile / 2, y + tile * 0.655, "#fff", "center"); }
    font(500, text, HEAD, -0.02);
    const wide = g.measureText(t.label).width / U, room = half - tile - 0.5;
    if (wide > room) font(500, (text * room) / wide, HEAD, -0.02);
    say(t.label, x + tile + 0.2, y + tile / 2 + text * 0.35, "#fff");
  }));
  g.fillStyle = "rgba(255,255,255,.55)";
  for (let r = 0; r <= rows; r++) g.fillRect(x0 * U, (from + r * step) * U - 1.5, (x1 - x0) * U, 3);
  return canvas.transferToImageBitmap();
}
