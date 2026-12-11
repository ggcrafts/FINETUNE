// FineTune V5 lab — the card the LED wall ends on (page side): the v4 ID card, without its buttons. It is drawn into one
// picture, which the renderer plays on the wall (led-wall.js): 14 × 6 cabinets, or the first few columns on a phone.
import { t } from "./lang.js";

const PEARL = "#E9F0F4", MIST = "#AEBBC5", GREEN = "#78D98A", LINE = "#33424f";
const HEAD = '"Space Grotesk", sans-serif', BODY = '"Inter", sans-serif', MONO = '"IBM Plex Mono", monospace';
const COLS = 14, ROWS = 6, PHONE = 6; // the wall, in cabinets, and how many columns of it a phone sees

const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });

/** who: { name, role, bio, photo }. Returns { bitmap, box, sheet }: the picture, the cabinets it covers (left, bottom, right, top),
 *  and on a phone the same picture, sharper, for the page to put over the wall's */
export async function drawCard(who, portrait) {
  await Promise.all([`600 24px ${HEAD}`, `500 24px ${HEAD}`, `700 24px ${HEAD}`, `400 14px ${BODY}`, `500 11px ${MONO}`].map((f) => document.fonts.load(f, "Aa·"))).catch(() => {});
  const photo = who.photo ? await load(who.photo).catch(() => null) : null;
  const U = portrait ? 216 : 144; // pixels per cabinet
  const cols = portrait ? PHONE : COLS, W = cols * U, H = ROWS * U;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  const font = (weight, size, family, spacing = 0) => { g.font = `${weight} ${size * U}px ${family}`; g.letterSpacing = `${spacing * size * U}px`; };
  const say = (text, x, y, color, align = "left") => { g.fillStyle = color; g.textAlign = align; g.fillText(text, x * U, y * U); };
  const line = (y, x0, x1) => { g.fillStyle = LINE; g.fillRect(x0 * U, y * U, (x1 - x0) * U, 0.018 * U); };
  const wrap = (text, width) => {
    const out = [];
    let row = "";
    for (const w of text.split(/\s+/)) { const next = row ? `${row} ${w}` : w; if (row && g.measureText(next).width > width * U) { out.push(row); row = w; } else row = next; }
    out.push(row);
    return out;
  };

  // the card
  g.fillStyle = "#02050a"; g.fillRect(0, 0, W, H);
  const m = 0.12 * U, bg = g.createLinearGradient(0, 0, W * 0.6, H);
  bg.addColorStop(0, "#12233a"); bg.addColorStop(1, "#070e19");
  g.beginPath(); g.roundRect(m, m, W - 2 * m, H - 2 * m, 0.26 * U);
  g.fillStyle = bg; g.fill();
  g.strokeStyle = "#3a5060"; g.lineWidth = 0.028 * U; g.stroke();

  // its top: the logo, and whether it can be hired
  const x0 = portrait ? 0.45 : 0.62, x1 = cols - x0, top = 0.98;
  const s = (0.52 * U) / 32;
  g.save();
  g.translate(x0 * U, (0.56 - 0.26) * U); g.scale(s, s);
  g.strokeStyle = PEARL; g.lineWidth = 1.8;
  g.stroke(new Path2D("M22 28.87A14.2 14.2 0 1 1 28.87 22"));
  g.lineWidth = 2.3;
  g.stroke(new Path2D("M8.8 20.8V11.2h5.76M8.8 16h4.48M16.4 11.2h6.8M19.76 11.2v9.6"));
  g.fillStyle = GREEN;
  g.fill(new Path2D("M26.04 22.4 29.68 26.04 26.04 29.68 22.4 26.04Z"));
  g.restore();
  g.textBaseline = "alphabetic";
  const mark = portrait ? 0.34 : 0.38;
  font(500, mark, HEAD, -0.03); say("Fine", x0 + 0.66, 0.68, PEARL);
  const fine = g.measureText("Fine").width / U;
  font(700, mark, HEAD, -0.03); say("Tune", x0 + 0.66 + fine, 0.68, PEARL);
  font(500, portrait ? 0.18 : 0.24, MONO, portrait ? 0.04 : 0.12);
  const free = t("AVAILABLE · REMOTE");
  say(free, x1, 0.65, PEARL, "right");
  const dotX = (x1 - 0.22) * U - g.measureText(free).width;
  g.fillStyle = GREEN; g.shadowColor = GREEN; g.shadowBlur = 0.17 * U;
  g.beginPath(); g.arc(dotX, 0.57 * U, 0.075 * U, 0, 7); g.fill();
  g.shadowBlur = 0;
  line(top, x0, x1);

  // the photo
  const foot = 5.38, py = top + (portrait ? 0.28 : 0.32), ph = portrait ? 2.3 : foot - 0.32 - py, pw = ph * 0.8, px = x0;
  if (photo) {
    const k = Math.max((pw * U) / photo.width, (ph * U) / photo.height), w = photo.width * k, h = photo.height * k;
    g.save();
    g.beginPath(); g.rect(px * U, py * U, pw * U, ph * U); g.clip();
    g.filter = "contrast(1.06) saturate(1.1)";
    g.drawImage(photo, px * U + (pw * U - w) / 2, py * U + (ph * U - h) * 0.2, w, h);
    g.restore();
  }
  g.strokeStyle = GREEN; g.lineWidth = 0.035 * U;
  const tick = 0.22 * U, o = 0.07 * U;
  for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + pw, py, -1, 1], [px, py + ph, 1, -1], [px + pw, py + ph, -1, -1]]) {
    const X = cx * U - dx * o, Y = cy * U - dy * o;
    g.beginPath(); g.moveTo(X + dx * tick, Y); g.lineTo(X, Y); g.lineTo(X, Y + dy * tick); g.stroke();
  }

  // the words
  const [first, last] = [who.name.split(" ").slice(0, -1).join(" "), who.name.split(" ").at(-1)];
  if (portrait) {
    const tx = px + pw + 0.35;
    font(600, 0.56, HEAD, -0.04);
    let y = py + 0.42;
    for (const w of [...first.split(" "), last]) { say(w, tx, y, PEARL); y += 0.54; }
    font(500, 0.235, HEAD); y -= 0.1;
    for (const r of who.role.split(" · ")) { say(r, tx, y, GREEN); y += 0.31; }
    font(400, 0.28, BODY);
    y = py + ph + 0.6;
    for (const r of wrap(who.bio, x1 - x0)) { say(r, x0, y, MIST); y += 0.4; }
  } else {
    const tx = px + pw + 0.6;
    font(600, 1.0, HEAD, -0.045);
    say(first, tx - 0.04, py + 0.8, PEARL); say(last, tx - 0.04, py + 1.74, PEARL);
    font(500, 0.36, HEAD, -0.01);
    say(who.role, tx, py + 2.4, GREEN);
    font(400, 0.31, BODY);
    let y = py + 3.0;
    for (const r of wrap(who.bio, x1 - tx)) { say(r, tx, y, MIST); y += 0.45; }
  }

  // its foot
  line(foot, x0, x1);
  font(500, portrait ? 0.19 : 0.23, MONO, 0.14);
  say(t("OBSERVE. CREATE. REFINE."), x1, foot + 0.33, GREEN, "right");
  const bitmap = await createImageBitmap(canvas, portrait ? { resizeWidth: W / 2, resizeHeight: H / 2, resizeQuality: "high" } : {});
  if (portrait) { // (that one, without what is round the card)
    g.globalCompositeOperation = "destination-in";
    g.beginPath(); g.roundRect(m - 1, m - 1, W - 2 * m + 2, H - 2 * m + 2, 0.27 * U); g.fill();
  }
  return { bitmap, box: [0, 0, cols, ROWS], sheet: portrait ? canvas : null };
}
