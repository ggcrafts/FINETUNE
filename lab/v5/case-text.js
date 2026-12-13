// FineTune V5 lab — the words of a project (page side): a title, one sentence, a few facts and the software (its names, in words).
// They are set here, drawn into one picture, and the renderer hangs that picture in the room (room-text.js),
// so the camera moves them like everything else in it.
//
//   landscape: a row under the picture, the title on the left and the facts on the right.
//   portrait: the title, and the facts under it in two columns.
import { frameHeight, roomPictureY } from "./framing.js";
import { t } from "./lang.js";

const PEARL = "#E9F0F4", MIST = "#9BAAB5", GREEN = "#78D98A";
const HEAD = '"Space Grotesk", sans-serif', BODY = '"Inter", sans-serif', MONO = '"IBM Plex Mono", monospace';
const ATLAS = 2048;  // width of the picture the words are drawn into
const SS = 2;        // its pixels per CSS pixel

export const fontsReady = () => Promise.all(
  [`600 24px ${HEAD}`, `400 14px ${BODY}`, `500 11px ${MONO}`].map((f) => document.fonts.load(f, "Aa·↗▶"))).catch(() => {});

const pen = document.createElement("canvas").getContext("2d");
function measure(font, spacing = 0) {
  pen.font = font;
  return (s) => pen.measureText(s).width + spacing * s.length;
}
function wrap(text, width, font, spacing) {
  const w = measure(font, spacing), lines = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.trim().split(/ +/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && w(next) > width) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Sets a case for a view of W × H CSS pixels: { panels, … } in those pixels.
 * seen: how much of that height is in sight (a phone's address bar may be over the rest).
 * A panel is { x, y, w, h, delay, marks, links }, marks being the bits of text to draw in it.
 */
export function layoutText(c, W, H, seen = H) {
  // the software as it is stored for the job, every name in words (readable without pointing at anything)
  const soft = c.tools.length ? [{ label: "Software", note: c.tools.map((x) => x.label).join(", "), soft: true }] : [];
  const cells = [...c.facts, ...soft];
  if (W >= H) return set(c, W, H, cells, Math.min(17, Math.max(13, H * 0.0178)));
  // a phone: as big as fits over the arrows; if it does not, the software goes first, then the role (the list shows it too)
  const without = (...drop) => cells.filter((f) => !(drop.includes("soft") && f.soft) && !(drop.includes("role") && f.label === t("Role")));
  let L;
  for (const [fs, cut] of [[14, []], [13, []], [12, []], [13, ["soft"]], [12, ["soft"]], [12, ["soft", "role"]]]) {
    L = set(c, W, H, without(...cut), fs);
    if (L.bottom < seen - 70) break;
  }
  return L;
}
function set(c, W, H, cells, fs) {
  const aspect = W / H, portrait = aspect < 1;
  const picBottom = H * (0.5 - roomPictureY(aspect) / 2 + 0.5 / frameHeight(aspect));
  const pad = portrait ? 18 : W * 0.065, gap = portrait ? 20 : fs * 2;
  const top = picBottom + (portrait ? 28 : H * 0.075), avail = W - 2 * pad;

  // ---- what goes in a panel, top to bottom ----
  const small = fs * 0.76, spacing = small * 0.14, mono = `500 ${small}px ${MONO}`;
  const column = (x, y, w, delay) => {
    const p = { x, y, w, h: 0, delay, marks: [], links: [] };
    const say = (text, size, family, weight, color, lead, tight = 0) => {
      const font = `${weight} ${size}px ${family}`;
      for (const t of wrap(text, w, font, tight * size)) {
        p.marks.push({ t, x: 0, y: p.h + size * 0.86, font, color, spacing: tight * size });
        p.h += size * lead;
      }
    };
    return Object.assign(p, {
      label: (t) => { p.marks.push({ t: t.toUpperCase(), x: 0, y: p.h + small, font: mono, color: MIST, spacing }); p.h += fs * 1.7; },
      title: (t) => { say(t, fs * (portrait ? 1.8 : 2.1), HEAD, 600, PEARL, 1.06, -0.03); p.h += fs * 0.6; },
      value: (t) => { say(t, fs * 1.3, HEAD, 600, PEARL, 1.15, -0.015); p.h += fs * 0.2; },
      line: (t) => say(t, fs, BODY, 400, PEARL, 1.42),
      note: (t, color = MIST) => say(t, fs * 0.9, BODY, 400, color, 1.45),
      link: (l) => {
        p.h += fs * 0.75;
        const t = `${l.label} ${l.film ? "▶" : "↗"}`.toUpperCase();
        p.marks.push({ t, x: 0, y: p.h + small, font: mono, color: GREEN, spacing });
        p.links.push({ x: -8, y: p.h - 8, w: measure(mono, spacing)(t) + 16, h: small + 18, href: l.url });
        p.h += small * 1.6;
      },
    });
  };

  // ---- the project ----
  const colW = portrait ? (avail - gap) / 2 : Math.min(fs * 11.5, (avail - cells.length * gap) / (cells.length + 1.9));
  // the software in three lines at most, any other fact in five: such a cell may grow by a fifth, taken from the title's column
  const rows = (f, w) => (f.value ? wrap(f.value, w, `600 ${fs * 1.3}px ${HEAD}`, -0.015 * fs * 1.3).length : 0) + (f.note ? wrap(f.note, w, `400 ${fs * 0.9}px ${BODY}`, 0).length : 0);
  const widths = cells.map((f) => {
    const most = f.soft ? 3 : 5;
    if (portrait || rows(f, colW) <= most) return colW;
    for (let w = colW; w <= colW * 1.2; w += 2) if (rows(f, w) <= most) return w;
    return colW * 1.2;
  });
  const lefts = widths.map((_, i) => widths.slice(0, i).reduce((a, w) => a + w + gap, 0));
  const rowW = widths.reduce((a, w) => a + w + gap, 0);
  const head = column(pad, top, portrait ? avail : Math.min(fs * 25, avail - rowW), 0);
  const meta = [c.client, c.year].filter(Boolean).join(", ");
  if (meta) head.label(meta);
  head.title(c.title);
  if (c.line) head.line(c.line);
  for (const l of c.links || (c.link ? [c.link] : [])) head.link(l);
  const panels = [head];

  // ---- its facts ----
  let y = portrait ? top + head.h + 22 : top, rowH = 0;
  cells.forEach((f, i) => {
    const k = portrait ? i % 2 : i;
    if (portrait && k === 0 && i) { y += rowH + fs * 1.15; rowH = 0; }
    const p = column(portrait ? pad + k * (colW + gap) : W - pad - rowW + gap + lefts[i], y, portrait && k === 0 && i === cells.length - 1 ? avail : widths[i], (i + 1) * 0.08);
    p.label(f.label);
    if (f.value) p.value(f.value);
    if (f.note) p.note(f.note, f.value ? MIST : PEARL);
    rowH = Math.max(rowH, p.h);
    panels.push(p);
  });
  return { W, H, panels, bottom: y + rowH, scrim: top - (portrait ? 40 : H * 0.075) };
}

/** draws the panels into one picture: resolves to { bitmap, quads } for the renderer */
export async function drawText(L) {
  await fontsReady();
  // shelves: the panels side by side, as many as fit, then the next row
  const M = 4, shelves = [];
  let x = 0, y = 0, row = 0;
  for (const p of L.panels) {
    const w = Math.ceil(p.w + 6) * SS, h = Math.ceil(p.h + 6) * SS;
    if (x + w > ATLAS) { x = 0; y += row + M; row = 0; }
    shelves.push({ x, y, w, h });
    x += w + M; row = Math.max(row, h);
  }
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS; canvas.height = Math.max(4, y + row);
  const g = canvas.getContext("2d", { alpha: false });   // light words on black: the renderer adds them to the room
  g.fillStyle = "#000";
  g.fillRect(0, 0, canvas.width, canvas.height);
  const quads = L.panels.map((p, i) => {
    const s = shelves[i];
    g.save();
    g.translate(s.x, s.y);
    g.scale(SS, SS);
    for (const m of p.marks) {
      if ("letterSpacing" in g) g.letterSpacing = `${(m.spacing || 0).toFixed(2)}px`;
      g.font = m.font; g.fillStyle = m.color;
      g.fillText(m.t, m.x, m.y);
    }
    g.restore();
    return { x: p.x, y: p.y, w: s.w / SS, h: s.h / SS, delay: p.delay, links: p.links,
      uv: [s.x / canvas.width, s.y / canvas.height, (s.x + s.w) / canvas.width, (s.y + s.h) / canvas.height] };
  });
  return { bitmap: await createImageBitmap(canvas), quads };
}
