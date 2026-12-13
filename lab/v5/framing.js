// FineTune V5 lab — how the camera frames a picture, in the list and in the project rooms. No three.js here:
// the renderer places the camera with these numbers and the page lays out the room's text with them.
const PICTURE = 16 / 9;

export const LIST_FOV = 32;                                   // vertical, degrees
export const roomFov = (aspect) => (aspect < 1 ? 44 : 52);    // rooms end on a wider lens: the dolly zoom
/** where the picture's centre sits in a room, from the middle of the view up (1 = the top edge) */
export const roomPictureY = (aspect) => (aspect < 1 ? 0.4 : 0.25);

/** how much of the world the view is tall when it frames one screen: the same in the list and in the rooms,
 *  so a thumbnail keeps its size when its project opens */
export function frameHeight(aspect) {
  const portrait = aspect < 1;
  return Math.max(1 / (portrait ? 0.34 : 0.56), PICTURE / (aspect * (portrait ? 0.9 : 0.6)));
}

/** where the centre of the picture in focus of the list sits on a tall view, from the top (0 to 1). On a phone (up to 820 px
 *  wide: main.js, setSmall) the picture and the block under it (style.css .small, about BLOCK px with the gap) sit together
 *  round the middle, the block's action ending near 0.8 of the height; never higher than 0.3. Both sides use it: the renderer
 *  places the camera with it and the page lays the block under the picture (roll.js, layPicture). width, height: CSS px */
const BLOCK = 205;
export function listPictureY(width, height) {
  if (width >= height) return 0.5;
  if (width > 820) return 0.3;
  const h = height / frameHeight(width / height);
  return Math.min(0.44, Math.max(0.3, (0.8 * height - BLOCK - h / 2) / height));
}

/** the brands' cards, in the picture that has them all (brands.js draws it): pixels, and how many to a row */
export const CARD = { w: 384, h: 288, across: 6 };

/** the lens that the cables behind the list are seen through (tower.js): vertical, degrees */
export const towerFov = (aspect) => (aspect < 1 ? 54 : 30);

// The brands, on TVs that hang in the cables, on the way down from the list to the computer (tvs.js draws them, and main.js
// lays its buttons over them). Each TV shows this many, one after another as it goes up the view; an old set is about this
// big, in the units that the sets are modelled in:
export const TURNS = 3;
export const TV = { w: 1.4, h: 1.16 };
const LANES = [1, 2, 0]; // which of three lanes each one hangs in, over and over
const LATE = [0.55, 0, 0.25]; // and how much lower than the row it is in (which is what `n` of them make, three by three), in rows
/**
 * `n` of them: [{ x, y, z, s (how big), v (the place of the scroll that it is in the middle of the view at), w (that far before
 * and after it, it changes to another brand) }], from the top, in the space of the cables. down(v): how far down the view is there; from, to: where the first one and the last one are;
 * end: by then, each has shown all of its brands.
 */
export function brandDrop(n, aspect, { from, to, end, down }) {
  let seed = 23;
  const rr = (a, b) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tall = aspect < 1, two = aspect < 0.62, tan = Math.tan((towerFov(aspect) * Math.PI) / 360);
  const lanes = two ? [0.27, 0.73] : tall ? [0.2, 0.5, 0.8] : [0.37, 0.62, 0.872], size = tall ? 0.58 * Math.min(1.1, aspect / 0.5) : 0.8 * Math.min(1, aspect / 1.7);
  const rows = (k) => Math.floor(k / 3) + LATE[LANES[k % 3]], most = Math.max(...Array.from({ length: n }, (_, k) => rows(k)));
  const list = Array.from({ length: n }, (_, k) => {
    const t = tall ? k / Math.max(1, n - 1) : rows(k) / Math.max(1, most), v = from + (to - from) * t;
    const z = tall ? -rr(3.3, 4.2) : -rr(4.4, 5.9), lane = lanes[two ? k % 2 : LANES[k % LANES.length]];
    return { z, s: size * rr(0.86, 1.14) * (-z / (tall ? 3.7 : 5)) ** 0.5, v, u: (lane + rr(-0.025, 0.025)) * 2 - 1, y: -down(v) + rr(-0.12, 0.12) };
  });
  for (const c of list) c.x = c.u * aspect * tan * -c.z;
  // none in front of another, where the view is in between the two
  for (let i = 0; i < 30; i++) for (let a = 0; a < n; a++) for (let b = a + 1; b < Math.min(n, a + 8); b++) {
    const p = list[a], q = list[b], near = (1 / -p.z + 1 / -q.z) / 2;
    const wide = ((p.s * TV.w) / -p.z + (q.s * TV.w) / -q.z) * 0.5 - Math.abs(p.x / p.z - q.x / q.z), high = ((p.s * TV.h) / -p.z + (q.s * TV.h) / -q.z) * 0.72 - Math.abs(p.y - q.y) * near; // (with room for what each hangs by)
    if (wide <= 0 || high <= 0) continue;
    const way = Math.sign(p.y - q.y) || 1;
    p.y += (way * high * 0.3) / near; q.y -= (way * high * 0.3) / near;
  }
  const high = Math.max(...list.map((c) => c.y)) + down(from); // (some may have been pushed up past the first one's place)
  if (high > 0) for (const c of list) c.y -= high;
  const pace = (down(to) - down(from)) / (to - from);
  return list.map(({ x, y, z, s }) => {
    let a = from - 2, b = to + 2;
    for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (down(m) < -y) a = m; else b = m; }
    const w = ((-z * tan) / pace) * 0.34;
    return { x, y, z, s, v: Math.min(a, end - w), w };
  });
}
