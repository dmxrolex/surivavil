import { PixelCanvas } from './pixel';
import { C } from './palette';
import { rng } from './noise';
import { stone } from './tiles';

// Objects for the prologue after the Collapse: the dark tunnel, the burnt
// village and Jonas's home. Flat tones lit from the top-left, outlined.

const WOOD = ['#80593c', '#6b4a32', '#4f3624', '#3a281b'] as const;
const CHAR = ['#4a3c33', '#3a2f28', '#2a221d', '#1d1815'] as const;
const IRON = ['#9a958c', '#7a756d', '#55524d', '#3a3734'] as const;
const STONE = ['#8a8378', '#746e64', '#5d5850', '#46423c'] as const;

/** A fallen support beam, lying across the floor. */
export function beam(v: number): PixelCanvas {
  const p = new PixelCanvas(52, 16);
  const r = rng(30 + v);
  const tilt = v === 0 ? 0.12 : -0.1;
  for (let x = 2; x < 50; x++) {
    const y0 = Math.round(5 + (x - 26) * tilt);
    p.set(x, y0, WOOD[0]);
    p.rect(x, y0 + 1, 1, 3, WOOD[1]);
    p.rect(x, y0 + 4, 1, 2, WOOD[2]);
    if (r() < 0.1) p.set(x, y0 + 2, WOOD[2]);
    if (x > 40 && v === 0) p.rect(x, y0, 1, 6, CHAR[(x + y0) % 2]);
  }
  // Splintered end.
  const ex = v === 0 ? 2 : 49, ey = Math.round(5 + (ex - 26) * tilt);
  p.set(ex, ey - 1, WOOD[0]); p.set(ex, ey + 6, WOOD[2]);
  return p.outline(C.outline);
}

/** A dead tree, burnt black on one side. */
export function deadTree(v: number): PixelCanvas {
  const p = new PixelCanvas(48, 60);
  const r = rng(50 + v);
  const branch = (x: number, y: number, ang: number, len: number, w: number) => {
    for (let i = 0; i < len; i++) {
      const bx = Math.round(x + Math.cos(ang) * i), by = Math.round(y - Math.sin(ang) * i);
      for (let k = 0; k < w; k++) p.set(bx + k, by, k === 0 ? CHAR[0] : CHAR[2]);
      if (w > 1 && i === Math.floor(len * 0.55) && len > 8) branch(bx, by, ang + (r() < 0.5 ? 0.6 : -0.6), Math.floor(len * 0.5), w - 1);
    }
  };
  // Trunk.
  for (let y = 22; y < 57; y++) {
    const w = y > 52 ? 7 : 5;
    const x0 = 22 - Math.floor(w / 2) + (y < 34 ? (v ? 1 : -1) : 0);
    p.set(x0, y, CHAR[0]);
    p.rect(x0 + 1, y, w - 2, 1, CHAR[1]);
    p.set(x0 + w - 1, y, CHAR[3]);
    if ((y * 7) % 11 === 0) p.set(x0 + 2, y, CHAR[2]);
  }
  branch(21, 30, 2.3, 18, 3);
  branch(24, 26, 0.8, 16, 3);
  branch(22, 22, 1.5 + (v ? 0.2 : -0.2), 18, 2);
  if (v) branch(22, 40, 0.3, 10, 2);
  return p.outline(C.outline);
}

/** The pithead: the wooden tower over the shaft, broken and half fallen. */
export function headframe(): PixelCanvas {
  const p = new PixelCanvas(84, 92);
  const leg = (x0: number, y0: number, x1: number, y1: number) => {
    p.line(x0, y0, x1, y1, WOOD[1]);
    p.line(x0 + 1, y0, x1 + 1, y1, WOOD[1]);
    p.line(x0 + 2, y0, x1 + 2, y1, WOOD[2]);
  };
  leg(10, 88, 30, 18);
  leg(70, 88, 52, 22);
  for (let y = 40; y < 88; y += 16) p.line(16 + (y - 40) * 0.1, y, 66 - (y - 40) * 0.1, y - 4, WOOD[2]);
  p.line(20, 60, 60, 36, WOOD[1]);
  // The wheel at the top, cracked and hanging.
  const wx = 42, wy = 16;
  for (let a = 0; a < 6.2; a += 0.04) {
    if (a > 4.6 && a < 5.4) continue; // the broken part
    p.set(Math.round(wx + Math.cos(a) * 12), Math.round(wy + Math.sin(a) * 12), IRON[1]);
    p.set(Math.round(wx + Math.cos(a) * 11), Math.round(wy + Math.sin(a) * 11), IRON[2]);
  }
  for (let a = 0; a < 6.2; a += 1.05) p.line(wx, wy, Math.round(wx + Math.cos(a) * 11), Math.round(wy + Math.sin(a) * 11), IRON[2]);
  p.rect(wx - 1, wy - 1, 3, 3, IRON[0]);
  // A snapped cable hanging down.
  for (let y = 28; y < 70; y++) p.set(53 + Math.round(Math.sin(y * 0.15) * 1.5), y, '#3a3734');
  // Char marks.
  for (let i = 0; i < 40; i++) {
    const t = i / 40;
    p.set(Math.round(10 + 20 * t), Math.round(88 - 70 * t), t > 0.5 ? CHAR[1] : WOOD[2]);
  }
  return p.outline(C.outline);
}

/** The village well. */
export function well(): PixelCanvas {
  const p = new PixelCanvas(30, 34);
  for (let x = 2; x < 28; x++) {
    p.set(x, 14, STONE[0]);
    p.rect(x, 15, 1, 12, (x + Math.floor(x / 5)) % 5 === 0 ? STONE[3] : x < 8 ? STONE[1] : x > 22 ? STONE[3] : STONE[2]);
  }
  for (let y = 18; y < 27; y += 4) p.rect(2, y, 26, 1, STONE[3]);
  p.ellipse(15, 14, 11, 3, '#111214');
  p.rect(4, 13, 22, 1, STONE[0]);
  // Burnt posts and the empty crossbar.
  p.rect(4, 0, 2, 14, CHAR[0]); p.rect(6, 0, 1, 14, CHAR[2]);
  p.rect(24, 3, 2, 11, CHAR[0]); p.rect(26, 3, 1, 11, CHAR[2]);
  p.line(5, 2, 25, 4, CHAR[1]);
  return p.outline(C.outline);
}

/** The council notice board. */
export function notice(): PixelCanvas {
  const p = new PixelCanvas(26, 30);
  p.rect(3, 10, 2, 19, WOOD[2]); p.rect(21, 10, 2, 19, WOOD[2]);
  p.rect(1, 2, 24, 14, WOOD[1]);
  p.rect(1, 2, 24, 1, WOOD[0]);
  p.rect(1, 15, 24, 1, WOOD[3]);
  p.rect(4, 4, 9, 9, '#cfc4a8'); p.rect(4, 12, 9, 1, '#a59a80');
  for (let y = 6; y < 11; y += 2) p.rect(5, y, 7, 1, '#7d745f');
  p.rect(15, 5, 7, 6, '#bfb398');
  // Scorched corner.
  p.rect(18, 2, 7, 5, CHAR[1]); p.set(17, 3, CHAR[2]); p.set(24, 7, CHAR[2]);
  return p.outline(C.outline);
}

/** A broken fence section. */
export function fence(v: number): PixelCanvas {
  const p = new PixelCanvas(34, 18);
  const posts = v ? [2, 14, 27] : [3, 17, 29];
  posts.forEach((x, i) => {
    const h = i === 1 && v ? 7 : 14;
    p.rect(x, 17 - h, 2, h, i === 2 ? CHAR[0] : WOOD[1]);
    p.set(x + 2, 17 - h + 1, WOOD[3]);
  });
  p.line(posts[0], 6, posts[1] + 1, v ? 12 : 7, WOOD[0]);
  p.line(posts[0], 11, posts[1] + 1, 11, WOOD[1]);
  if (!v) p.line(posts[1], 11, posts[2], 15, CHAR[1]);
  return p.outline(C.outline);
}

/** A cart that burnt where it stood. */
export function wagon(): PixelCanvas {
  const p = new PixelCanvas(46, 28);
  p.rect(4, 8, 38, 3, CHAR[0]);
  p.rect(4, 11, 38, 8, CHAR[1]);
  for (let x = 6; x < 42; x += 6) p.rect(x, 11, 1, 8, CHAR[3]);
  p.rect(30, 6, 12, 2, WOOD[2]); // last unburnt plank
  // Wheels: one whole, one collapsed.
  for (let a = 0; a < 6.3; a += 0.1) p.set(Math.round(11 + Math.cos(a) * 6), Math.round(20 + Math.sin(a) * 6), IRON[2]);
  p.line(11, 14, 11, 26, IRON[3]); p.line(5, 20, 17, 20, IRON[3]);
  p.ellipse(36, 24, 6, 2, IRON[3]);
  p.line(42, 12, 46, 17, CHAR[0]);
  return p.outline(C.outline);
}

/** The hearth in Jonas's house, with the stew pot still hanging. */
export function hearth(): PixelCanvas {
  const p = new PixelCanvas(40, 44);
  // Chimney stub.
  for (let y = 0; y < 30; y++)
    for (let x = 4; x < 36; x++) {
      const course = Math.floor(y / 5), off = (course % 2) * 4;
      let c: string = (x + off) % 8 === 0 || y % 5 === 4 ? STONE[3] : x < 10 ? STONE[1] : x > 30 ? STONE[3] : STONE[2];
      if (y < 2) c = STONE[0];
      if (y > 8 && x > 10 && x < 30) c = y % 5 === 4 ? '#141210' : '#1a1715'; // fire opening
      p.set(x, y, c);
    }
  p.rect(2, 28, 36, 4, STONE[1]); p.rect(2, 28, 36, 1, STONE[0]); p.rect(2, 31, 36, 1, STONE[3]);
  // Pot on its chain.
  p.line(20, 9, 20, 15, IRON[2]);
  p.ellipse(20, 21, 7, 5, IRON[3]);
  p.rect(14, 16, 13, 2, IRON[1]); p.rect(15, 16, 4, 1, IRON[0]);
  p.ellipse(20, 17, 5, 1, '#55514c'); // ash inside
  p.set(16, 20, IRON[2]); p.set(17, 22, IRON[2]);
  // Cold ash on the hearthstone.
  for (let x = 12; x < 29; x++) p.set(x, 27, x % 3 ? '#77726c' : '#5e5a55');
  return p.outline(C.outline);
}

/** A table knocked on its side. */
export function table(): PixelCanvas {
  const p = new PixelCanvas(34, 22);
  p.rect(2, 4, 30, 12, WOOD[1]);
  p.rect(2, 4, 30, 1, WOOD[0]);
  p.rect(2, 15, 30, 1, WOOD[3]);
  for (let x = 9; x < 32; x += 8) p.rect(x, 5, 1, 10, WOOD[2]);
  p.rect(20, 4, 12, 12, CHAR[1]); p.rect(22, 6, 8, 2, CHAR[2]);
  p.rect(4, 16, 3, 5, WOOD[2]); p.rect(27, 16, 3, 3, CHAR[0]);
  return p.outline(C.outline);
}

/** What is left of the children's bed. */
export function bed(): PixelCanvas {
  const p = new PixelCanvas(30, 38);
  p.rect(3, 2, 24, 4, WOOD[1]); p.rect(3, 2, 24, 1, WOOD[0]);
  p.rect(3, 6, 2, 28, WOOD[2]); p.rect(25, 6, 2, 22, CHAR[1]);
  p.rect(5, 8, 20, 22, '#4f4a44');
  for (let y = 9; y < 30; y += 3) p.rect(6, y, 18, 1, '#3e3a36');
  p.rect(14, 18, 11, 12, CHAR[2]);
  p.rect(6, 9, 8, 5, '#6e675e');
  return p.outline(C.outline);
}

/** Sam's wooden horse. One leg is his own carving, crooked. */
export function toyHorse(): PixelCanvas {
  const p = new PixelCanvas(13, 12);
  p.rect(3, 4, 7, 3, WOOD[0]); p.rect(3, 6, 7, 1, WOOD[1]);
  p.rect(9, 1, 2, 4, WOOD[0]); p.rect(10, 1, 2, 2, WOOD[0]); p.set(11, 1, WOOD[2]);
  p.set(3, 7, WOOD[1]); p.set(3, 8, WOOD[1]);
  p.set(8, 7, WOOD[1]); p.set(9, 8, WOOD[1]); // the crooked leg
  p.set(2, 4, CHAR[0]); p.set(1, 5, CHAR[0]);
  p.rect(4, 4, 3, 1, CHAR[1]);
  return p.outline(C.outline);
}

/** Lily's green ribbon, the only green thing left. */
export function ribbon(): PixelCanvas {
  const p = new PixelCanvas(13, 9);
  p.set(2, 4, '#6f9150'); p.set(3, 3, '#8fae68'); p.set(4, 3, '#8fae68'); p.set(5, 4, '#6f9150');
  p.set(6, 4, '#557540'); p.set(7, 5, '#6f9150'); p.set(8, 5, '#8fae68'); p.set(9, 4, '#8fae68'); p.set(10, 5, '#557540');
  p.set(6, 5, '#557540'); p.set(5, 6, '#6f9150'); p.set(7, 6, '#557540');
  return p.outline(C.outline);
}

/** Jonas's lunch tin with Martha's folded note. */
export function tin(): PixelCanvas {
  const p = new PixelCanvas(13, 10);
  p.rect(2, 3, 9, 5, IRON[1]); p.rect(2, 3, 9, 1, IRON[0]); p.rect(2, 7, 9, 1, IRON[3]);
  p.rect(5, 1, 3, 2, IRON[2]);
  p.rect(7, 4, 4, 3, '#cfc4a8'); p.set(10, 6, '#a59a80');
  return p.outline(C.outline);
}

/** Jonas's pick, the haft split in two. */
export function brokenPick(): PixelCanvas {
  const p = new PixelCanvas(20, 11);
  p.line(2, 7, 9, 5, WOOD[1]); p.line(2, 8, 9, 6, WOOD[2]);
  p.line(11, 6, 15, 5, WOOD[1]);
  p.rect(14, 1, 2, 8, IRON[1]); p.set(14, 1, IRON[0]); p.set(16, 2, IRON[3]); p.set(13, 8, IRON[2]);
  return p.outline(C.outline);
}

/** A loose heap of rubble big enough to be its own object. */
export function rubbleHeap(v: number): PixelCanvas {
  const p = new PixelCanvas(40, 24);
  const r = rng(70 + v);
  const put = (x: number, y: number, c: string) => p.set(x, y, c);
  const ramp = ['#7a736a', '#615b54', '#4a4540', '#34312d'] as const;
  for (let i = 0; i < 18; i++) {
    const t = i / 18;
    stone(put, 6 + r() * 28, 20 - t * 10 + r() * 3, 2.2 + r() * 3.5 * (1 - t * 0.5), ramp);
  }
  if (v === 1) for (let x = 8; x < 34; x++) p.set(x, Math.round(9 + (x - 8) * 0.25), CHAR[0]);
  return p.outline(C.outline);
}

/** One puff of smoke, a few sizes for a rising column. */
export function smoke(size: number): PixelCanvas {
  const p = new PixelCanvas(size * 2 + 3, size * 2 + 3);
  p.ellipse(size + 1, size + 1, size, size, '#5d5a57', 150);
  p.ellipse(size, size, Math.max(1, size - 2), Math.max(1, size - 2), '#6e6a66', 150);
  return p;
}

/** A small cream diamond that bobs over things worth a look. */
export function spark(): PixelCanvas {
  const p = new PixelCanvas(7, 7);
  p.set(3, 1, C.cream); p.rect(2, 2, 3, 3, C.cream); p.set(3, 5, C.creamShade);
  p.set(3, 3, '#f7f1e3');
  return p.outline(C.outline);
}

/** The marker over the player: a small downward chevron in leaf green. */
export function youArrow(): PixelCanvas {
  const p = new PixelCanvas(11, 9);
  const rows = ['#########', '.#######.', '..#####..', '...###...', '....#....'];
  rows.forEach((row, y) => row.split('').forEach((c, x) => { if (c === '#') p.set(x + 1, y + 1, y === 0 ? '#a8c07e' : y < 3 ? '#8fae68' : '#6f9150'); }));
  return p.outline(C.outline);
}

/** A pin over the current goal: a cream diamond on a short stalk. */
export function goalPin(): PixelCanvas {
  const p = new PixelCanvas(11, 15);
  const rows = ['....#....', '...###...', '..#####..', '.#######.', '..#####..', '...###...', '....#....'];
  rows.forEach((row, y) => row.split('').forEach((c, x) => { if (c === '#') p.set(x + 1, y + 1, x < 4 && y < 4 ? '#f7f1e3' : '#d9cdb0'); }));
  p.set(5, 8, '#b9ae94'); p.set(5, 9, '#b9ae94'); p.set(5, 10, '#8d8470');
  p.rect(4, 12, 3, 1, '#0d0b0a', 90);
  return p.outline(C.outline);
}

/** The arrow at the screen edge that points toward an off-screen goal (points right; rotated in game). */
export function goalArrow(): PixelCanvas {
  const p = new PixelCanvas(12, 11);
  const rows = ['##.......', '####.....', '######...', '########.', '######...', '####.....', '##.......'];
  rows.forEach((row, y) => row.split('').forEach((c, x) => { if (c === '#') p.set(x + 1, y + 2, y < 3 ? '#a8c07e' : '#8fae68'); }));
  return p.outline(C.outline);
}

/** A flat ring on the ground, used for the pulse under the player. */
export function ring(): PixelCanvas {
  const p = new PixelCanvas(29, 11);
  for (let a = 0; a < Math.PI * 2; a += 0.02) p.set(Math.round(14 + Math.cos(a) * 13), Math.round(5 + Math.sin(a) * 4.5), '#cfe0a8');
  return p;
}

// ---------------------------------------------------------------- the house before

/** The hearth on the last morning: a fire under the pot. Two frames of flicker. */
export function hearthLit(f: number): PixelCanvas {
  const p = new PixelCanvas(40, 44);
  for (let y = 0; y < 30; y++)
    for (let x = 4; x < 36; x++) {
      const course = Math.floor(y / 5), off = (course % 2) * 4;
      let c: string = (x + off) % 8 === 0 || y % 5 === 4 ? STONE[3] : x < 10 ? STONE[1] : x > 30 ? STONE[3] : STONE[2];
      if (y < 2) c = STONE[0];
      if (y > 8 && x > 10 && x < 30) c = y % 5 === 4 ? '#2a1d16' : '#33231a';
      p.set(x, y, c);
    }
  // The fire: logs, then flames in flat tones, warmest at the base.
  p.rect(13, 25, 14, 2, WOOD[2]); p.rect(14, 24, 12, 1, WOOD[1]);
  const flame = f ? ['..o...o.', '.oyo.oyo', 'oyyyoyyo', 'oywwwwyo', 'yywwwwyy'] : ['...o..o.', '..oyooyo', '.oyyyyyo', 'oyywwwyo', 'yywwwwyy'];
  flame.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    p.set(16 + i, 19 + j, ch === 'o' ? '#c0603c' : ch === 'y' ? '#dd9a4c' : '#efd08a');
  }));
  // The pot on its chain, with stew.
  p.line(20, 9, 20, 13, IRON[2]);
  p.ellipse(20, 17, 6, 4, IRON[3]);
  p.rect(14, 13, 13, 2, IRON[1]); p.rect(15, 13, 4, 1, IRON[0]);
  p.ellipse(20, 14, 5, 1, '#8a5a36');
  p.set(18, 14, '#a8744a');
  p.rect(2, 28, 36, 4, STONE[1]); p.rect(2, 28, 36, 1, STONE[0]); p.rect(2, 31, 36, 1, STONE[3]);
  return p.outline(C.outline);
}

/** The kitchen table, laid for breakfast: four bowls and a loaf. */
export function tableSet(): PixelCanvas {
  const p = new PixelCanvas(40, 30);
  p.rect(2, 4, 36, 16, WOOD[1]);
  p.rect(2, 4, 36, 1, WOOD[0]);
  for (let y = 8; y < 20; y += 4) p.rect(2, y, 36, 1, WOOD[2]);
  p.rect(2, 20, 36, 3, WOOD[3]);
  p.rect(4, 23, 3, 6, WOOD[2]); p.rect(33, 23, 3, 6, WOOD[2]);
  for (const [x, y] of [[8, 9], [30, 9], [8, 15], [30, 15]] as const) {
    p.ellipse(x, y, 3, 2, '#d9cdb0'); p.ellipse(x, y, 2, 1, '#a08560');
  }
  p.ellipse(19, 12, 6, 3, '#b07a44'); p.rect(15, 10, 8, 1, '#cf9a5c'); p.rect(17, 12, 1, 1, '#8a5a32'); p.rect(21, 12, 1, 1, '#8a5a32');
  return p.outline(C.outline);
}

/** The children's bed, made, with a patched blanket. */
export function bedMade(): PixelCanvas {
  const p = new PixelCanvas(30, 38);
  p.rect(3, 2, 24, 4, WOOD[1]); p.rect(3, 2, 24, 1, WOOD[0]);
  p.rect(3, 6, 2, 28, WOOD[2]); p.rect(25, 6, 2, 28, WOOD[2]);
  p.rect(5, 7, 20, 6, '#e6dcc6'); p.rect(5, 12, 20, 1, '#c2b69c');
  p.rect(6, 8, 8, 4, '#efe6d2'); p.rect(16, 8, 8, 4, '#efe6d2');
  for (let y = 13; y < 32; y++) for (let x = 5; x < 25; x++) {
    const patch = (Math.floor(x / 5) + Math.floor((y - 13) / 5)) % 3;
    p.set(x, y, patch === 0 ? '#8a6a5c' : patch === 1 ? '#7a8a7a' : '#9a8460');
  }
  p.rect(5, 31, 20, 1, '#4f3f36');
  p.rect(3, 33, 24, 2, WOOD[2]);
  return p.outline(C.outline);
}

/** A woven rug in front of the hearth. */
export function rug(): PixelCanvas {
  const p = new PixelCanvas(44, 20);
  p.ellipse(22, 10, 20, 8, '#7c5a4a');
  p.ellipse(22, 10, 16, 6, '#94705a');
  p.ellipse(22, 10, 11, 4, '#7c5a4a');
  p.ellipse(22, 10, 7, 2, '#a8856a');
  return p;
}

/** A stool. */
export function stool(): PixelCanvas {
  const p = new PixelCanvas(12, 12);
  p.ellipse(6, 4, 5, 2, WOOD[0]); p.rect(1, 4, 10, 2, WOOD[1]);
  p.rect(2, 6, 2, 5, WOOD[2]); p.rect(8, 6, 2, 5, WOOD[2]);
  return p.outline(C.outline);
}

/** A small blue stone with a shine: the one Jonas finds for Lily. */
export function blueStone(): PixelCanvas {
  const p = new PixelCanvas(9, 8);
  p.ellipse(4, 4, 3, 2, '#5f8aa0'); p.rect(2, 3, 3, 1, '#8fb4c4'); p.set(3, 2, '#d8eaee'); p.rect(4, 5, 3, 1, '#3e5f78');
  return p.outline(C.outline);
}
