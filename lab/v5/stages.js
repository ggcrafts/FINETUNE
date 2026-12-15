// FineTune V5 lab — rooms with a layout of their own. A project opens the same way as every other (its picture, its
// words); from there each step of the arrows is a place further down its room, and each place is laid out in its own way.
// A project that is not here has its pictures in a ring. Page and renderer (stage.js) both read this.
//
//   stops   the first is the picture that opened. title, note: what the page says there. at: where it is, yaw: which way
//           it faces (rad), w, h: how much of the world the view holds there, eye: [how high the camera is, what it looks at]
//   pieces  stop: where. src (a picture) or loop (a film, without sound; src is its cover) + film (its name in media/films).
//           ar: width / height, h: height, pos, rot: in the stop's own space. bend: how curved. round: its corners.
//           from: { pos, rot, size } where it comes from. out: where it goes as the visitor moves on. order: over the others
const M = (f) => new URL(`./media/pieces/ggcrafts-ecomerce/${f}`, import.meta.url).href;
const S = (f) => new URL(`./media/stills/ggcrafts-ecomerce/${f}`, import.meta.url).href;
const C = (f) => new URL(`./media/pieces/combalista-making-of/${f}`, import.meta.url).href;
const F = (f) => new URL(`./media/pieces/fuga/${f}`, import.meta.url).href;
const H = (f) => new URL(`./media/pieces/hbo-bff/${f}`, import.meta.url).href;
const I = (f) => new URL(`./media/pieces/implanta-it-solution-explainer-video/${f}`, import.meta.url).href;
const Y = (f) => new URL(`./media/pieces/yes/${f}`, import.meta.url).href;

/** three side by side at a stop: a left and a right card turned in, the middle one larger and forward */
const trio = (stop, [l, m, r], y = 0.1) => [
  { stop, ...l, ar: 16 / 9, h: 0.74, pos: [-1.44, y + 0.02, 0.1], rot: [0, 0.32, 0], from: { pos: [-2.4, 1.8, -0.6], rot: [-0.6, 1, 0] }, out: { pos: [-2.6, 0, 0.6], rot: [0, 0.8, 0] } },
  { stop, ...m, ar: 16 / 9, h: 1.04, pos: [0, y, 0.12], rot: [0, 0, 0], bend: -0.04, order: 1, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
  { stop, ...r, ar: 16 / 9, h: 0.74, pos: [1.44, y + 0.02, 0.1], rot: [0, -0.32, 0], from: { pos: [2.4, 1.8, -0.6], rot: [-0.6, -1, 0] }, out: { pos: [2.6, 0, 0.6], rot: [0, -0.8, 0] } },
];
/** two at a stop: a card turned in at the left, the larger one at the right */
const pair = (stop, [l, r], y = 0.1) => [
  { stop, ...l, ar: 16 / 9, h: 0.74, pos: [-1.08, y + 0.02, 0.1], rot: [0, 0.24, 0], from: { pos: [-2.4, 1.8, -0.6], rot: [-0.6, 1, 0] }, out: { pos: [-2.6, 0, 0.6], rot: [0, 0.8, 0] } },
  { stop, ...r, ar: 16 / 9, h: 1.04, pos: [0.6, y, 0.12], rot: [0, -0.08, 0], bend: -0.04, order: 1, from: { pos: [0.6, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [2.4, 0.2, 0.5], rot: [0, -0.8, 0] } },
];
/** a picture, or a loop out of the After Effects breakdown (its film) */
const yp = (f) => ({ src: Y(`${f}.webp`) });
const yl = (f) => ({ loop: Y(`${f}.webm`), src: Y(`${f}.webp`), film: "breakdown" });

/** a hand of cards: `n` of them round a point under the view */
const hand = (n, { radius, step, y, h }) => Array.from({ length: n }, (_, i) => {
  const a = (i - (n - 1) / 2) * step, side = a < 0 ? -1 : 1;
  return { h, pos: [Math.sin(a) * radius, y + (Math.cos(a) - 1) * radius, i * 0.03], rot: [0, 0, -a],
    from: { pos: [(i - n / 2) * 0.004, -0.3 + i * 0.004, i * 0.012], rot: [0.1, Math.PI, 0], size: 0.72 },
    out: { pos: [side * (1.6 + Math.abs(a) * 2), 0.7, 0.4], rot: [0, side * -1.1, side * -0.5] } };
});

const POSTS = hand(8, { radius: 2.2, step: 0.15, y: -0.2, h: 0.88 });

export const STAGES = {
  // two YES! Idiomas films: the skate vignette (Diga Sim ao Mundo), then the 2018 enrollment film with Maisa (Open Doors).
  // The loops are out of his After Effects breakdown (cropped to the comp); the pictures are the frames on Behance
  yes: {
    stops: [
      {},
      { title: "Skate: the YES! in 3D", note: "The logo among the skaters, in After Effects", at: [0, 0, -10.7], yaw: 0, w: 5.2, h: 3.2, eye: [0.06, 0.02] },
      { title: "Skate: Keep On", note: "Graffiti over live action", at: [0, 0, -17.7], yaw: 0, w: 5.2, h: 3.2, eye: [0.06, 0.02] },
      { title: "Open Doors: the door", note: "From a green studio to a 3D classroom", at: [0, 0, -24.7], yaw: 0, w: 5.2, h: 3.2, eye: [0.06, 0.02] },
      { title: "Open Doors: on stage", note: "Before and after the grade", at: [0, 0, -31.7], yaw: 0.04, w: 5.7, h: 3.2, eye: [0.06, 0.02] },
      { title: "Open Doors: by bike", note: "The plate and the comp", at: [0, 0, -38.7], yaw: 0, w: 5.7, h: 3.2, eye: [0.06, 0.02] },
    ],
    pieces: [
      ...pair(1, [yp("b06"), yl("yes3d")]),
      ...pair(2, [yp("b07"), yl("keepon")]),
      ...pair(3, [yp("b17"), yl("classroom")]),
      ...trio(4, [yp("b12"), yp("b13"), yp("b16")]),
      ...trio(5, [yp("b01"), yp("b04"), yp("b02")]),
    ],
  },
  // an explainer for an IT company, in flat 2D: each place shows the styleframes beside the animation made from them
  "implanta-it-solution-explainer-video": {
    stops: [
      {},
      { title: "Industry to retail", note: "Styleframes and the opening shot", at: [0, 0, -6], yaw: 0.04, w: 5.7, h: 3.2, eye: [0.06, 0.02] },
      { title: "Stockroom and checkout", note: "Styleframes and animation", at: [0, 0, -12.5], yaw: -0.04, w: 5.7, h: 3.2, eye: [0.06, 0.02] },
      { title: "The manager", note: "Character and props", at: [0, 0, -19], yaw: 0.04, w: 5.7, h: 3.2, eye: [0.06, 0.02] },
      { title: "Implanta", note: "The logo, the services, the circuits", at: [0, 0, -25.5], yaw: -0.04, w: 5.7, h: 3.2, eye: [0.06, 0.02] },
      { title: "Support and data", note: "The last scenes", at: [0, 0, -32], yaw: 0, w: 5.7, h: 3.2, eye: [0.06, 0.02] },
    ],
    pieces: [
      // the chain, from the factory to the store
      { stop: 1, src: I("sf-1.webp"), ar: 16 / 9, h: 0.74, pos: [-1.44, 0.26, 0.1], rot: [0, 0.32, 0], from: { pos: [-2.4, 1.8, -0.6], rot: [-0.6, 1, 0] }, out: { pos: [-2.6, 0, 0.6], rot: [0, 0.8, 0] } },
      { stop: 1, loop: I("chain.webm"), src: I("chain.webp"), film: "explainer", ar: 16 / 9, h: 1.04, pos: [0, 0.24, 0.12], rot: [0, 0, 0], bend: -0.04, order: 1, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
      { stop: 1, src: I("sf-3.webp"), ar: 16 / 9, h: 0.74, pos: [1.44, 0.26, 0.1], rot: [0, -0.32, 0], from: { pos: [2.4, 1.8, -0.6], rot: [-0.6, -1, 0] }, out: { pos: [2.6, 0, 0.6], rot: [0, -0.8, 0] } },
      // the stockroom and the cash register
      { stop: 2, src: I("sf-4.webp"), ar: 16 / 9, h: 0.74, pos: [-1.44, 0.26, 0.1], rot: [0, 0.32, 0], from: { pos: [-2.4, 1.8, -0.6], rot: [-0.6, 1, 0] }, out: { pos: [-2.6, 0, 0.6], rot: [0, 0.8, 0] } },
      { stop: 2, loop: I("stock.webm"), src: I("stock.webp"), film: "explainer", ar: 16 / 9, h: 1.04, pos: [0, 0.24, 0.12], rot: [0, 0, 0], bend: -0.04, order: 1, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
      { stop: 2, src: I("sf-5.webp"), ar: 16 / 9, h: 0.74, pos: [1.44, 0.26, 0.1], rot: [0, -0.32, 0], from: { pos: [2.4, 1.8, -0.6], rot: [-0.6, -1, 0] }, out: { pos: [2.6, 0, 0.6], rot: [0, -0.8, 0] } },
      // the manager at his desk, and the report in his hands
      { stop: 3, src: I("sf-6.webp"), ar: 16 / 9, h: 0.74, pos: [-1.44, 0.26, 0.1], rot: [0, 0.32, 0], from: { pos: [-2.4, 1.8, -0.6], rot: [-0.6, 1, 0] }, out: { pos: [-2.6, 0, 0.6], rot: [0, 0.8, 0] } },
      { stop: 3, loop: I("manager.webm"), src: I("manager.webp"), film: "explainer", ar: 16 / 9, h: 1.04, pos: [0, 0.24, 0.12], rot: [0, 0, 0], bend: -0.04, order: 1, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
      { stop: 3, src: I("sf-7.webp"), ar: 16 / 9, h: 0.74, pos: [1.44, 0.26, 0.1], rot: [0, -0.32, 0], from: { pos: [2.4, 1.8, -0.6], rot: [-0.6, -1, 0] }, out: { pos: [2.6, 0, 0.6], rot: [0, -0.8, 0] } },
      // the logo and its services, then the circuits
      { stop: 4, src: I("sf-9.webp"), ar: 16 / 9, h: 0.74, pos: [-1.44, 0.26, 0.1], rot: [0, 0.32, 0], from: { pos: [-2.4, 1.8, -0.6], rot: [-0.6, 1, 0] }, out: { pos: [-2.6, 0, 0.6], rot: [0, 0.8, 0] } },
      { stop: 4, loop: I("logo.webm"), src: I("logo.webp"), film: "explainer", ar: 16 / 9, h: 1.04, pos: [0, 0.24, 0.12], rot: [0, 0, 0], bend: -0.04, order: 1, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
      { stop: 4, loop: I("circuits.webm"), src: I("circuits.webp"), film: "explainer", ar: 16 / 9, h: 0.74, pos: [1.44, 0.26, 0.1], rot: [0, -0.32, 0], from: { pos: [2.4, 1.8, -0.6], rot: [-0.6, -1, 0] }, out: { pos: [2.6, 0, 0.6], rot: [0, -0.8, 0] } },
      // support on the phone, the data, the closing laptop
      { stop: 5, src: I("sf-8.webp"), ar: 16 / 9, h: 0.74, pos: [-1.44, 0.26, 0.1], rot: [0, 0.32, 0], from: { pos: [-2.4, 1.8, -0.6], rot: [-0.6, 1, 0] }, out: { pos: [-2.6, 0, 0.6], rot: [0, 0.8, 0] } },
      { stop: 5, loop: I("data.webm"), src: I("data.webp"), film: "explainer", ar: 16 / 9, h: 1.04, pos: [0, 0.24, 0.12], rot: [0, 0, 0], bend: -0.04, order: 1, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
      { stop: 5, src: I("sf-10.webp"), ar: 16 / 9, h: 0.74, pos: [1.44, 0.26, 0.1], rot: [0, -0.32, 0], from: { pos: [2.4, 1.8, -0.6], rot: [-0.6, -1, 0] }, out: { pos: [2.6, 0, 0.6], rot: [0, -0.8, 0] } },
    ],
  },
  // three productions for HBO Max: the BFF neon logo and its comp, its transition and titles,
  // the Use Sua Voz opening and its show graphics, and the Melhor Verão opening
  "hbo-bff": {
    stops: [
      {},
      { title: "BFF Nossa Voz", note: "The neon logo in Blender, the comp", at: [0, 0, -6], yaw: 0, w: 4.4, h: 2.5, eye: [0.06, 0.02] },
      { title: "BFF Nossa Voz", note: "Transition, name titles, logo versions", at: [0, 0, -12.5], yaw: 0, w: 5.1, h: 2.8, eye: [0.06, 0.02] },
      { title: "Use Sua Voz", note: "Opening titles, cut-out collage", at: [0, 0, -19], yaw: 0.04, w: 5.1, h: 2.9, eye: [0.06, 0.02] },
      { title: "Use Sua Voz", note: "A screen in the scene, the show's graphics", at: [0, 0, -25.5], yaw: -0.04, w: 4.8, h: 2.7, eye: [0.06, 0.02] },
      { title: "O Melhor Verão das Nossas Vidas", note: "Opening titles", at: [0, 0, -32], yaw: 0, w: 3, h: 2.1, eye: [0, 0.02] },
    ],
    pieces: [
      // the logo on its own, at the left; the comp, large, at the right
      { stop: 1, loop: H("neon.webm"), src: H("neon.webp"), film: "bff-neon-logo", ar: 16 / 9, h: 0.74, pos: [-1.14, 0, 0.12], rot: [0, 0.22, 0], from: { pos: [-2.4, 1.8, -0.6], rot: [-0.6, 1, 0] }, out: { pos: [-2.6, 0, 0.6], rot: [0, 0.8, 0] } },
      { stop: 1, src: H("stage-final.webp"), film: "bff-stage", ar: 16 / 9, h: 1.16, pos: [0.76, 0, 0], rot: [0, -0.1, 0], bend: -0.04, from: { pos: [0.6, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [2.4, 0.2, 0.5], rot: [0, -0.8, 0] } },
      // the logo's versions, the transition into the stage, and a name title
      { stop: 2, src: H("logo-sheet.webp"), ar: 1200 / 1697, h: 1.36, pos: [-1.62, 0, 0.12], rot: [0, 0.3, 0.02], from: { pos: [-2.6, 1.8, -0.6], rot: [-0.6, 1.2, 0.3] }, out: { pos: [-2.6, 0, 0.6], rot: [0, 1, 0] } },
      { stop: 2, loop: H("transition.webm"), src: H("transition.webp"), film: "bff-transition", ar: 16 / 9, h: 1.0, pos: [-0.12, 0.14, 0], rot: [0, 0, 0], bend: -0.04, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
      { stop: 2, loop: H("titles.webm"), src: H("titles.webp"), film: "bff-name-titles", ar: 16 / 9, h: 0.56, pos: [1.36, -0.36, 0.2], rot: [0, -0.28, 0], order: 1, from: { pos: [2.4, -1.8, -0.4], rot: [0.6, -1, 0] }, out: { pos: [2.6, -0.4, 0.6], rot: [0, -0.8, 0] } },
      // three cards of the opening, the middle one forward
      { stop: 3, loop: H("usv-nicolas.webm"), src: H("usv-nicolas.webp"), film: "use-sua-voz-opening", ar: 16 / 9, h: 0.8, pos: [-1.56, 0, -0.1], rot: [0, 0.3, 0], from: { pos: [-2.4, 1.8, -0.6], rot: [-0.6, 1, 0] }, out: { pos: [-2.8, 0, 0.5], rot: [0, 0.8, 0] } },
      { stop: 3, loop: H("usv-group.webm"), src: H("usv-group.webp"), film: "use-sua-voz-opening", ar: 16 / 9, h: 1.04, pos: [0, 0, 0.12], rot: [0, 0, 0], order: 1, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
      { stop: 3, loop: H("usv-mica.webm"), src: H("usv-mica.webp"), film: "use-sua-voz-opening", ar: 16 / 9, h: 0.8, pos: [1.56, 0, -0.1], rot: [0, -0.3, 0], from: { pos: [2.4, 1.8, -0.6], rot: [-0.6, -1, 0] }, out: { pos: [2.8, 0, 0.5], rot: [0, -0.8, 0] } },
      // the screen on the set, between two of the show's backgrounds
      { stop: 4, loop: H("diva.webm"), src: H("diva.webp"), ar: 16 / 9, h: 0.7, pos: [-1.5, 0.04, 0.1], rot: [0, 0.32, 0], from: { pos: [-2.4, 1.8, -0.6], rot: [-0.6, 1, 0] }, out: { pos: [-2.6, 0, 0.6], rot: [0, 0.8, 0] } },
      { stop: 4, loop: H("screen.webm"), src: H("screen.webp"), ar: 854 / 720, h: 1.22, pos: [0, 0, 0], rot: [0, 0, 0], round: 0.03, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
      { stop: 4, loop: H("musical.webm"), src: H("musical.webp"), ar: 16 / 9, h: 0.7, pos: [1.5, 0.04, 0.1], rot: [0, -0.32, 0], from: { pos: [2.4, 1.8, -0.6], rot: [-0.6, -1, 0] }, out: { pos: [2.6, 0, 0.6], rot: [0, -0.8, 0] } },
      // the cast of the summer, whose opening plays from here
      { stop: 5, src: H("mv-cast.webp"), film: "melhor-verao-opening", ar: 1240 / 1813, h: 1.62, pos: [0, 0, 0], rot: [0, 0, 0], round: 0.02, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
    ],
  },
  // the store sells what card players carry their decks in: the campaigns are played like cards, down the avenue of boxes
  "ggcrafts-ecomerce": {
    back: M("back.webp"), // of the cards
    stops: [
      {},
      { title: "Art Signature", note: "Playmat and GGBOX", at: [0, 0, -6], yaw: 0.1, w: 4, h: 2.3, eye: [0.28, 0] },
      { title: "Black Friday", note: "Site and banner", at: [0, 0, -12.5], yaw: -0.12, w: 4, h: 2.22, eye: [0.02, 0.06] },
      { title: "Black Friday", note: "Carousel and stories", at: [0, 0, -19], yaw: 0.06, w: 3.9, h: 2.24, eye: [0.16, 0.06] },
      { title: "Videos", note: "Black Friday, GGBOX, Mochila Viajante", at: [0, 0, -25.5], yaw: 0, w: 3.6, h: 2.34, eye: [-0.1, -0.01] },
    ],
    pieces: [
      // an open book, and the mat on the table
      { stop: 1, src: S("01-duo.webp"), ar: 16 / 9, h: 0.9, pos: [-0.8, 0.27, 0], rot: [0, 0.3, 0.02], from: { pos: [-2.6, 0.5, 0.6], rot: [0, 1.5, 0.1] }, out: { pos: [-2.2, 0.3, 0.6], rot: [0, 0.9, 0] } },
      { stop: 1, src: S("02-day.webp"), ar: 16 / 9, h: 0.9, pos: [0.82, 0.27, 0.02], rot: [0, -0.3, -0.02], from: { pos: [2.6, 0.5, 0.6], rot: [0, -1.5, -0.1] }, out: { pos: [2.2, 0.3, 0.6], rot: [0, -0.9, 0] } },
      { stop: 1, src: S("09-playmat.webp"), ar: 1080 / 608, h: 0.78, pos: [0, -0.46, 0.34], rot: [-0.86, 0, -0.03], from: { pos: [0.3, -0.7, -3.2], rot: [-1.5, 0, 0.5] }, out: { pos: [0, -0.9, 1.1], rot: [-0.7, 0, 0.3] } },
      // the store, on a computer and on a phone; the banner over the street
      { stop: 2, src: M("banner.webp"), ar: 16 / 9, h: 0.92, pos: [1.6, 0.5, -0.7], rot: [0, -0.3, 0.01], from: { pos: [2.4, 2.4, -1.6], rot: [0.5, -1, 0] }, out: { pos: [2.2, 0.6, 0], rot: [0, -0.8, 0] } },
      { stop: 2, src: M("site.webp"), ar: 1824 / 1146, h: 1.22, pos: [-0.58, 0.1, 0], rot: [0, 0.15, 0], bend: -0.05, from: { pos: [-0.6, 2.2, -0.6], rot: [-0.9, 0.3, 0] }, out: { pos: [-2.6, 0.2, 0.4], rot: [0, 0.9, 0] } },
      { stop: 2, src: M("phone.webp"), ar: 636 / 1308, h: 1.1, pos: [0.76, -0.1, 0.34], rot: [0, -0.24, -0.02], round: 0.075, from: { pos: [1.9, -0.2, 1], rot: [0, -2.2, -0.4] }, out: { pos: [2.1, 0, 0.3], rot: [0, -1, 0] } },
      // three stories on the table, and the hand
      ...[2, 3, 1].map((n, i) => ({ stop: 3, src: M(`story-${n}.webp`), ar: 9 / 16, h: 1.1, pos: [(i - 1) * 0.92, 0.52 + (i === 1 ? 0.05 : 0), -0.5 - (i === 1 ? 0.12 : 0)], rot: [0, (1 - i) * 0.3, (1 - i) * 0.02],
        from: { pos: [(i - 1) * 1.6, 1.9, -1.6], rot: [-0.9, (1 - i) * 1.2, 0] }, out: { pos: [(i - 1) * 2.4, 0.4, 0.4], rot: [0, (i - 1) * -0.6, 0] } })),
      ...POSTS.map((p, i) => ({ stop: 3, src: M(`post-${i + 1}.webp`), ar: 4 / 5, round: 0.04, card: true, ...p })),
      // three screens standing on the street
      { stop: 4, loop: M("bf.webm"), src: M("bf.webp"), film: "black-friday", ar: 9 / 16, h: 1.48, pos: [-1.04, -0.03, 0.2], rot: [0, 0.3, 0], from: { pos: [-1.4, 2.3, -0.6], rot: [-0.5, 1, 0] }, out: { pos: [-1.6, 0, 0.4], rot: [0, 0.6, 0] } },
      { stop: 4, loop: M("ggbox.webm"), src: M("ggbox.webp"), film: "ggbox-launch", ar: 9 / 16, h: 1.48, pos: [0, -0.03, 0], rot: [0, 0, 0], from: { pos: [0, 2.5, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.6, 0], rot: [0.5, 0, 0] } },
      { stop: 4, loop: M("mochila.webm"), src: M("mochila.webp"), film: "mochila-viajante", ar: 9 / 16, h: 1.48, pos: [1.04, -0.03, 0.2], rot: [0, -0.3, 0], from: { pos: [1.4, 2.3, -0.6], rot: [-0.5, -1, 0] }, out: { pos: [1.6, 0, 0.4], rot: [0, -0.6, 0] } },
    ],
  },
  // a channel run as a system, and the mascot who performs in it: from the live rig to her drawings, her holofoil card, the panel that runs her and the films
  "combalista-making-of": {
    back: C("back.webp"), // of the cards
    stops: [
      {},
      { title: "Live rig", note: "No Live2D, no plugins", at: [0, 0, -6], yaw: 0.08, w: 6.5, h: 3.5, eye: [0.08, 0.04] },
      { title: "Drawn by hand", note: "Poses, mouths and a head reference", at: [0, 0, -12.5], yaw: -0.1, w: 4.4, h: 2.5, eye: [0.3, -0.02] },
      { title: "Holofoil", note: "Pattern, mask and foil, in the browser", at: [0, 0, -19], yaw: 0.06, w: 5.1, h: 2.92, eye: [0.04, 0.04] },
      { title: "Production panel", note: "Pipeline, rig tuner, lip sync", at: [0, 0, -25.5], yaw: -0.06, w: 4.8, h: 2.76, eye: [0.04, 0.06] },
      { title: "Films", note: "Making of, parts 1 and 2", at: [0, 0, -32], yaw: 0, w: 4.3, h: 2.46, eye: [0, 0.04] },
    ],
    pieces: [
      // two takes of her, either side of the rig itself
      { stop: 1, loop: C("rig-expressoes.webm"), src: C("rig-expressoes.webp"), film: "rig-expressions", ar: 672 / 900, h: 1.36, play: "mid", pos: [-2.2, -0.02, 0.16], rot: [0, 0.32, 0], round: 0.04, from: { pos: [-2.4, -1.8, 0.4], rot: [0.6, 1.2, 0] }, out: { pos: [-2.2, 0, 0.6], rot: [0, 0.8, 0] } },
      // in the middle, the rig itself with its panel: it opens live where there is a mouse (live-rig.js), the turn film on a phone
      { stop: 1, loop: C("rig-live.webm"), src: C("rig-live.webp"), film: "rig-turn", live: { riv: C("rig.riv") }, ar: 1120 / 676, h: 1.7, pos: [0, 0.04, 0], rot: [0, 0, 0], round: 0.03, from: { pos: [0, -2.4, -0.6], rot: [0.9, 0, 0] }, out: { pos: [0, 1.8, 0], rot: [0.5, 0, 0] } },
      { stop: 1, loop: C("lr-fala.webm"), src: C("lr-fala.webp"), film: "rig-talking", ar: 672 / 900, h: 1.36, play: "mid", pos: [2.2, -0.02, 0.16], rot: [0, -0.32, 0], round: 0.04, from: { pos: [2.4, -1.8, 0.4], rot: [0.6, -1.2, 0] }, out: { pos: [2.2, 0, 0.6], rot: [0, -0.8, 0] } },
      // sheets on a drawing table, one over the other
      { stop: 2, src: C("poses.webp"), ar: 1200 / 1205, h: 1.2, pos: [-0.95, 0.02, 0.06], rot: [-0.62, 0.12, 0.08], from: { pos: [-2.2, 1.6, -0.8], rot: [-1.4, 0.8, 0.6] }, out: { pos: [-2.4, -0.4, 0.8], rot: [-0.8, 0.6, 0.3] } },
      { stop: 2, src: C("atlas.webp"), ar: 1100 / 1210, h: 1.24, pos: [0.12, 0.08, -0.12], rot: [-0.62, -0.02, -0.05], order: 1, from: { pos: [0.2, 2.2, -1.4], rot: [-1.5, 0, -0.4] }, out: { pos: [0, -1.2, 0.9], rot: [-0.9, 0, 0.2] } },
      { stop: 2, src: C("reference.webp"), ar: 900 / 1193, h: 1.24, pos: [1.16, -0.02, 0.14], rot: [-0.62, -0.14, -0.1], order: 2, from: { pos: [2.4, 1.4, -0.6], rot: [-1.4, -0.8, -0.6] }, out: { pos: [2.4, -0.4, 0.8], rot: [-0.8, -0.6, -0.3] } },
      // the holofoil: the pattern and the mask it makes, her card under the lights, and the studio that tunes it
      { stop: 3, src: C("holo-pattern.webp"), ar: 672 / 836, h: 0.88, pos: [-1.46, 0.08, -0.08], rot: [0, 0.46, 0.04], from: { pos: [-2.6, 1.8, -0.8], rot: [-0.8, 1.2, 0.3] }, out: { pos: [-2.6, 0.2, 0.6], rot: [0, 1, 0] } },
      { stop: 3, src: C("holo-mask.webp"), ar: 672 / 836, h: 0.96, pos: [-0.86, -0.02, 0.06], rot: [0, 0.34, -0.03], order: 1, from: { pos: [-1.8, -1.9, 0.2], rot: [0.8, 1, -0.3] }, out: { pos: [-2.2, -0.2, 0.8], rot: [0, 0.8, 0] } },
      { stop: 3, loop: C("holo-card.webm"), src: C("holo-card.webp"), film: "holofoil", ar: 672 / 836, h: 1.3, pos: [0.1, 0, 0.12], rot: [0, -0.04, 0], round: 0.03, order: 2, from: { pos: [0, -2.4, -0.6], rot: [0.9, 0, 0] }, out: { pos: [0, 1.8, 0.2], rot: [0.5, 0, 0] } },
      { stop: 3, loop: C("holo-studio.webm"), src: C("holo-studio.webp"), film: "holofoil", ar: 16 / 9, h: 0.76, pos: [1.36, 0.06, -0.02], rot: [0, -0.48, 0], bend: -0.04, from: { pos: [2.6, 1.8, -0.6], rot: [-0.6, -1.2, 0] }, out: { pos: [2.6, 0.1, 0.8], rot: [0, -1, 0] } },
      // the panel that runs her, on a curved desk of screens
      { stop: 4, src: C("inicio.webp"), ar: 16 / 10, h: 0.8, pos: [-1.3, 0.1, 0.36], rot: [0, 0.5, 0], bend: -0.04, from: { pos: [-2.6, 1.8, -0.4], rot: [-0.6, 1.2, 0] }, out: { pos: [-2.6, 0.1, 0.8], rot: [0, 1, 0] } },
      { stop: 4, src: C("rig-calibrador.webp"), ar: 16 / 10, h: 1.08, pos: [0, 0.1, 0], rot: [0, 0, 0], bend: -0.05, order: 1, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
      { stop: 4, src: C("rig-afinador.webp"), ar: 16 / 10, h: 0.8, pos: [1.3, 0.1, 0.36], rot: [0, -0.5, 0], bend: -0.04, from: { pos: [2.6, 1.8, -0.4], rot: [-0.6, -1.2, 0] }, out: { pos: [2.6, 0.1, 0.8], rot: [0, -1, 0] } },
      // the two films, side by side
      { stop: 5, loop: C("part-1.webm"), src: C("part-1.webp"), film: "part-1", ar: 16 / 9, h: 0.96, pos: [-0.9, 0.02, 0.12], rot: [0, 0.2, 0], from: { pos: [-1.8, 2.2, -0.8], rot: [-0.6, 0.9, 0] }, out: { pos: [-2.2, 0, 0.5], rot: [0, 0.7, 0] } },
      { stop: 5, loop: C("part-2.webm"), src: C("part-2.webp"), film: "part-2", ar: 16 / 9, h: 0.96, pos: [0.9, 0.02, 0.12], rot: [0, -0.2, 0], from: { pos: [1.8, 2.2, -0.8], rot: [-0.6, -0.9, 0] }, out: { pos: [2.2, 0, 0.5], rot: [0, -0.7, 0] } },
    ],
  },
  // a launch Reels for a beer made for game night: its five beats, the bottle's turn,
  // the 3D closeups, the edit, and the two films
  fuga: {
    // a Miami sunset in the brand's four colours, far behind, as in the film's own references
    scenery: { src: F("vice.webp"), ar: 2400 / 1000, h: 6.8, y: 1.35, back: 7, op: 0.5 },
    stops: [
      {},
      { title: "Script", note: "Five beats in 15 seconds", at: [0, 0, -6], yaw: 0.06, w: 4.6, h: 2.64, eye: [0.06, 0.02] },
      { title: "The bottle's turn", note: "Blender, the film", at: [0, 0, -12.5], yaw: 0.06, w: 4.4, h: 2.54, eye: [0.06, 0.02] },
      { title: "3D closeups", note: "Frost and a drop, keyframed in Blender", at: [0, 0, -19], yaw: -0.06, w: 5.2, h: 2.98, eye: [0.06, 0.02] },
      { title: "Edit and color", note: "AI studies, the cut on the beat, one look", at: [0, 0, -25.5], yaw: 0.04, w: 5.8, h: 3.3, eye: [0.08, 0.02] },
      { title: "Films", note: "Reels and Stories, 9:16", at: [0, 0, -32], yaw: 0, w: 4.2, h: 2.42, eye: [0, 0.02] },
    ],
    pieces: [
      // the five beats of the script, in a row
      ...[1, 2, 3, 4, 5].map((n, i) => ({ stop: 1, src: F(`beat-${n}.webp`), ar: 9 / 16, h: 1.2, pos: [(i - 2) * 0.82, 0, -Math.abs(i - 2) * 0.12], rot: [0, (2 - i) * 0.14, 0], round: 0.04,
        from: { pos: [(i - 2) * 1.2, 2.2, -1.4], rot: [-0.9, (2 - i) * 0.8, 0] }, out: { pos: [(i - 2) * 1.6, 0.3, 0.6], rot: [0, (i - 2) * -0.5, 0] } })),
      // the turn: the Blender animation, the shot in the film
      { stop: 2, loop: F("giro_blender.webm"), src: F("giro_blender.webp"), film: "bottle-turn", ar: 9 / 16, h: 1.4, pos: [-0.52, 0, 0.1], rot: [0, 0.14, 0], round: 0.04, from: { pos: [0, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0, 1.7, 0], rot: [0.5, 0, 0] } },
      { stop: 2, loop: F("seg_c.webm"), src: F("seg_c.webp"), film: "bottle-turn", ar: 9 / 16, h: 1.4, pos: [0.52, 0, 0.1], rot: [0, -0.14, 0], round: 0.04, from: { pos: [2.2, 1.8, -0.6], rot: [-0.6, -1.1, 0] }, out: { pos: [2.4, 0, 0.5], rot: [0, -0.8, 0] } },
      // the closeups, and the scene they were made in
      { stop: 3, loop: F("geada_gota.webm"), src: F("geada_gota.webp"), film: "blender", ar: 1280 / 704, h: 1.15, pos: [-0.78, 0.04, 0.1], rot: [0, 0.2, 0], bend: -0.04, from: { pos: [-2.4, 1.6, -0.6], rot: [-0.6, 1, 0] }, out: { pos: [-2.6, 0, 0.6], rot: [0, 0.8, 0] } },
      { stop: 3, loop: F("vid_blender.webm"), src: F("vid_blender.webp"), film: "blender", ar: 1280 / 804, h: 0.86, pos: [1.12, 0.36, -0.04], rot: [0, -0.32, 0], from: { pos: [2.4, 2, -0.6], rot: [-0.6, -1, 0] }, out: { pos: [2.6, 0.4, 0.6], rot: [0, -0.8, 0] } },
      { stop: 3, src: F("bl_B.webp"), ar: 1300 / 731, h: 0.66, pos: [1.1, -0.52, 0.16], rot: [0, -0.32, 0], from: { pos: [2.2, -2, -0.4], rot: [0.6, -1, 0] }, out: { pos: [2.6, -0.6, 0.6], rot: [0, -0.8, 0] } },
      // the studies, the comp with its scopes, and the timeline on the desk
      { stop: 4, src: F("higgs.webp"), ar: 1500 / 633, h: 0.62, pos: [-1.6, 0.42, 0.2], rot: [0, 0.46, 0], from: { pos: [-2.8, 1.8, -0.6], rot: [-0.6, 1.2, 0] }, out: { pos: [-2.8, 0.4, 0.8], rot: [0, 1, 0] } },
      { stop: 4, src: F("ae_main.webp"), ar: 2000 / 1064, h: 1.3, pos: [0.36, 0.18, 0], rot: [0, -0.06, 0], bend: -0.04, from: { pos: [0.4, 2.4, -1], rot: [-0.8, 0, 0] }, out: { pos: [0.4, 1.7, 0], rot: [0.5, 0, 0] } },
      { stop: 4, src: F("ae_timeline.webp"), ar: 2000 / 403, h: 0.42, pos: [0.3, -0.84, 0.36], rot: [-0.6, -0.04, 0], order: 1, from: { pos: [0.3, -2.2, -0.4], rot: [-1.4, 0, 0] }, out: { pos: [0.3, -1.4, 0.9], rot: [-0.9, 0, 0] } },
      // the two films, standing side by side
      { stop: 5, loop: F("reels_loop.webm"), src: F("reels_loop.webp"), film: "reels", ar: 9 / 16, h: 1.5, pos: [-0.6, 0, 0.1], rot: [0, 0.2, 0], round: 0.04, from: { pos: [-1.6, 2.2, -0.8], rot: [-0.6, 0.9, 0] }, out: { pos: [-2.2, 0, 0.5], rot: [0, 0.7, 0] } },
      { stop: 5, loop: F("stories_loop.webm"), src: F("stories_loop.webp"), film: "stories", ar: 9 / 16, h: 1.5, pos: [0.6, 0, 0.1], rot: [0, -0.2, 0], round: 0.04, from: { pos: [1.6, 2.2, -0.8], rot: [-0.6, -0.9, 0] }, out: { pos: [2.2, 0, 0.5], rot: [0, -0.7, 0] } },
    ],
  },
};
