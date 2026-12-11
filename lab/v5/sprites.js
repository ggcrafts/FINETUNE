// FineTune V5 lab — drawings for the loose LED modules behind the list (tower.js): 16 x 16 lights each.

const INKS = {
  ".": [0, 0, 0], R: [230, 30, 24], W: [250, 240, 220], S: [240, 176, 112], K: [40, 24, 16], Y: [250, 190, 10], G: [20, 180, 50], E: [40, 220, 80], U: [30, 110, 255], P: [110, 60, 160], T: [120, 140, 160], L: [60, 80, 100], N: [200, 40, 40],
};
const DRAWINGS = [
  // a mushroom (Super Mario)
  `................
.....RRRRRR.....
...RRRRWWRRRR...
..RRRRWWWWRRRR..
..RWWRWWWWRWWR..
.RWWWWRWWRWWWWR.
.RWWWWRRRRWWWWR.
.RRWWRRRRRRWWRR.
.RRRRRRRRRRRRRR.
..RRSSSSSSSSRR..
...SSKSSSSKSS...
...SSKSSSSKSS...
...SSSSSSSSSS...
....SSSSSSSS....
.....SSSSSS.....
................`,
  // Commander Keen
  `................
.....YYGGYY.....
...YYYYGGYYYY...
..YYYYYGGYYYYY..
..YYYYYGGYYYYY..
.YYYYYYGGYYYYYY.
.YYYYYYGGYYYYYY.
.YYYSSSSSSSSYYY.
.YYSSWWSSWWSSYY.
.YYSSWKSSWKSSYY.
.YYSSWKSSWKSSYY.
..YSSSSSSSSSSY..
...SSSSSSSSSS...
...SSSRRRRSSS...
....SSSSSSSS....
................`,
  // the five colours (Magic: The Gathering)
  `.......WW.......
......WWWW......
......WWWW......
.......WW.......
................
.EE..........UU.
EEEE........UUUU
EEEE........UUUU
.EE..........UU.
................
................
...RR......PP...
..RRRR....PPPP..
..RRRR....PPPP..
...RR......PP...
................`,
  // a TIE fighter (Star Wars)
  `................
.T............T.
.T............T.
.T............T.
.T....TTTT....T.
.T...TTLLTT...T.
.T..TTLLLLTT..T.
.TTTTTLNNLTTTTT.
.TTTTTLNNLTTTTT.
.T..TTLLLLTT..T.
.T...TTLLTT...T.
.T....TTTT....T.
.T............T.
.T............T.
.T............T.
................`,
];

export const SPRITE_N = DRAWINGS.length;
/** all of them in a row, RGBA, from the top */
export const SPRITES = new Uint8Array(SPRITE_N * 16 * 16 * 4);
DRAWINGS.forEach((d, n) => d.split("\n").forEach((line, y) => [...line].forEach((c, x) => {
  SPRITES.set([...INKS[c], 255], (y * SPRITE_N * 16 + n * 16 + x) * 4);
})));
