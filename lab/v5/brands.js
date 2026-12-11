// FineTune V5 lab — the brands on the TVs among the cables (main.js, tvs.js), and the picture of each one.
//
// To give one its logo, put it in media/brands/ with the brand's id for a name (komatsu.svg, or .png, .webp): it takes
// the place of the name. `plate` then is the colour under it, if not the brand's own, and `named` keeps the name (or what it says) below.
//   bg, ink: the colours. name: "\n" breaks the line. job: the project of it that the portfolio has (id in content.json).
//   mark: a symbol, on a square of 24 units (from simple-icons). alone: with no name under it, as it has it written.

import { fontsReady } from "./case-text.js";
import { CARD } from "./framing.js";

const HEAD = '"Space Grotesk", sans-serif', MONO = '"IBM Plex Mono", monospace';

/** from the top down */
export const BRANDS = [
  { id: "hbo-max", name: "HBO Max", bg: "#4316B8", ink: "#FFFFFF", job: "hbo-bff" },
  { id: "volvo", name: "Volvo", bg: "#182430", ink: "#FFFFFF", alone: true, mark: "M10.873 12.584h.49l-.001-1.452h-.489v-.322h1.94v.322h-.483v1.451h.449c.415 0 .687-.274.687-.646h.32v.972h-2.913v-.325zm4.313.327h1.134l.962-1.779h.482v-.322h-1.45v.322h.419l-.701 1.295-.71-1.295h.51l-.002-.322h-2.104v.322h.482l.978 1.779zM5.073 10.81H2.968v.322h.481l.98 1.779h1.133l.962-1.779h.482v-.322h-1.45v.322h.418l-.7 1.295-.71-1.295h.509v-.322zm3.707-.044c.975 0 1.498.486 1.498 1.096 0 .618-.494 1.111-1.493 1.111-.999 0-1.497-.493-1.497-1.111 0-.61.517-1.096 1.492-1.096zm.017.33c-.333-.005-.527.348-.534.753-.006.39.15.784.506.79.366.007.524-.39.53-.772.008-.405-.168-.764-.502-.77zm10.738-.33c.974 0 1.497.486 1.497 1.096 0 .618-.493 1.111-1.492 1.111-1 0-1.498-.493-1.498-1.111 0-.61.518-1.096 1.493-1.096zm-.517 1.083c-.007.39.15.784.506.79.366.007.524-.39.53-.772.008-.405-.168-.764-.502-.77-.333-.006-.527.347-.534.752zm2.857-6.667L20.656 6.4A10.26 10.26 0 0 1 22.308 12c0 5.693-4.615 10.308-10.308 10.308S1.692 17.693 1.692 12 6.307 1.692 12 1.692c2.07 0 3.996.61 5.611 1.66l1.219-1.219A11.944 11.944 0 0 0 12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12c0-2.533-.785-4.882-2.125-6.818zM18.036.472v.337c.728.394 1.413.859 2.047 1.382l-1.71 1.71a10.29 10.29 0 0 1 1.735 1.732l1.708-1.708c.524.636.989 1.322 1.384 2.038h.328V.473h-5.492z" },
  { id: "itau", name: "Itaú", bg: "#FF6200", ink: "#FFFFFF" },
  { id: "boticario", name: "O Boticário", bg: "#0B4A38", ink: "#F2E6D0" },
  { id: "john-deere", name: "John Deere", bg: "#2F7A26", ink: "#FFDE00" },
  { id: "meta", name: "Meta", bg: "#0560D6", ink: "#FFFFFF" },
  { id: "claro", name: "Claro", bg: "#DA1F26", ink: "#FFFFFF", plate: "#F4F1EC" },
  { id: "msd", name: "MSD\nAnimal Health", bg: "#00827A", ink: "#FFFFFF", job: "bravecto", named: "Animal Health" },
  { id: "caixa", name: "CAIXA", bg: "#0066B3", ink: "#FFFFFF" },
  { id: "sicredi", name: "Sicredi", bg: "#F3F6EC", ink: "#146E37" },
  { id: "komatsu", name: "Komatsu", bg: "#FFC20E", ink: "#16107F" },
  { id: "qualcomm", name: "Qualcomm", bg: "#3253DC", ink: "#FFFFFF" },
  { id: "magic-leap", name: "Magic Leap", bg: "#14112E", ink: "#FFFFFF", job: "craneleap" },
  { id: "yes", name: "YES!\nIdiomas", bg: "#F0142F", ink: "#FFFFFF", job: "yes" },
  { id: "tim", name: "TIM", bg: "#004691", ink: "#FFFFFF" },
  { id: "sebrae", name: "Sebrae", bg: "#0D4FAE", ink: "#FFFFFF" },
  { id: "coty", name: "COTY", bg: "#E9E5DC", ink: "#0B0B0B" },
  { id: "toddy", name: "Toddy", bg: "#4A210E", ink: "#FFC52B", plate: "#FFC400" },
  { id: "beenoculus", name: "Beenoculus", bg: "#050706", ink: "#FFFFFF", job: "craneleap" },
  { id: "merck", name: "Merck", bg: "#43227F", ink: "#EB3C96" },
  { id: "band-parana", name: "Band Paraná", bg: "#0A7A43", ink: "#FFFFFF", named: true },
  { id: "moove-house", name: "Moove\nHouse", bg: "#F0522A", ink: "#15100D", job: "do-re-mundo-animacao-infantil" },
  { id: "fanatee", name: "Fanatee", bg: "#6D00AF", ink: "#FFFFFF" },
  { id: "semaforo", name: "Semáforo\nStudio", bg: "#F6F5F2", ink: "#41454B" },
  { id: "floresta", name: "Floresta", bg: "#04140B", ink: "#9BE58C" },
  { id: "ggcrafts", name: "GGCRAFTS", bg: "#6B3CA5", ink: "#FFFFFF", job: "ggcrafts-ecomerce" },
  { id: "chroma-garden", name: "Chroma\nGarden", bg: "#A6F50A", ink: "#0B0D0A", named: true },
  { id: "sae-digital", name: "SAE\nDigital", bg: "#0E1B45", ink: "#FFFFFF", job: "conectivo" },
  { id: "acic", name: "ACIC\nCampinas", bg: "#005BB5", ink: "#FFFFFF" },
  { id: "implanta-it", name: "Implanta IT", bg: "#F1F3F7", ink: "#1450D2", job: "implanta-it-solution-explainer-video" },
  { id: "milky-way", name: "Milky Way", bg: "#0B0E0F", ink: "#35D13B", job: "milky-way-motion-graphics" },
];

const files = import.meta.glob("./media/brands/*.{svg,png,webp}", { eager: true, query: "?url", import: "default" });
async function logoOf(id) {
  const url = Object.entries(files).find(([f]) => f.split("/").pop().replace(/\.\w+$/, "") === id)?.[1];
  if (!url) return null;
  const img = Object.assign(new Image(), { src: url });
  return img.decode().then(() => img, () => null);
}

/** all of them in one picture, CARD.across to a row (framing.js): each a card, as wide as an old TV's glass */
export async function drawBrands(list) {
  await fontsReady();
  const { w, h, across } = CARD, logos = await Promise.all(list.map((b) => logoOf(b.id)));
  const el = new OffscreenCanvas(w * across, h * Math.ceil(list.length / across)), g = el.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  list.forEach((b, k) => {
    const img = logos[k], mid = w / 2;
    g.save();
    g.translate((k % across) * w, Math.floor(k / across) * h);
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.fillStyle = b.bg;
    if (b.to) { const fade = g.createLinearGradient(0, 0, w, h); fade.addColorStop(0, b.bg); fade.addColorStop(1, b.to); g.fillStyle = fade; }
    if (img && b.plate) g.fillStyle = b.plate;
    g.fillRect(0, 0, w, h);
    if (img) {
      const s = Math.min(304 / img.naturalWidth, (b.named ? 124 : 196) / img.naturalHeight), y = h / 2 - (img.naturalHeight * s) / 2 - (b.named ? 28 : 0);
      g.drawImage(img, mid - (img.naturalWidth * s) / 2, y, img.naturalWidth * s, img.naturalHeight * s);
      if (b.named) {
        g.fillStyle = b.ink; g.font = `600 38px ${HEAD}`; g.letterSpacing = "-1px";
        g.fillText(b.named === true ? b.name.replace("\n", " ") : b.named, mid, y + img.naturalHeight * s + 48);
      }
      return g.restore();
    }
    g.fillStyle = b.ink;
    const side = b.mark ? (b.alone ? 196 : 124) : 0, lines = b.alone ? [] : b.name.split("\n");
    // the name, as big as fits
    const big = b.mark ? 46 : 92, room = b.mark ? 250 : 292;
    g.font = `600 ${big}px ${HEAD}`;
    g.letterSpacing = `${-0.03 * big}px`;
    const size = Math.min(big, (big * room) / Math.max(1, ...lines.map((l) => g.measureText(l).width)), lines.length > 1 && !b.mark ? 78 : big);
    g.font = `600 ${size}px ${HEAD}`;
    g.letterSpacing = `${-0.03 * size}px`;
    const lead = size * 0.98, sub = b.sub ? 34 : 0, gap = side && lines.length ? 20 : 0;
    const tall = side + gap + (lines.length ? size * 0.72 + lead * (lines.length - 1) : 0) + sub;
    let y = (h - tall) / 2;
    if (side) {
      g.save(); g.translate(mid - side / 2, y); g.scale(side / 24, side / 24); g.fill(new Path2D(b.mark)); g.restore();
      y += side + gap;
    }
    lines.forEach((l, n) => g.fillText(l, mid - 0.015 * size, y + size * 0.72 + lead * n));
    if (b.sub) {
      g.font = `500 20px ${MONO}`; g.letterSpacing = "2px"; g.globalAlpha = 0.85;
      g.fillText(b.sub.toUpperCase(), mid, y + tall - side - gap);
    }
    g.restore();
  });
  return el.transferToImageBitmap();
}
