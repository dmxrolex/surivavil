import { PixelCanvas } from './pixel';
import { bayer, fbm2, rng } from './noise';

/**
 * The story book: the chapter screen and the journal are drawn as this pixel
 * book, a worn leather cover with gold tooling and parchment pages, and small
 * ink drawings for each chapter. Shown as images in the HTML layer.
 */
export const PAGE_W = 96;
export const PAGE_H = 128;

const LEATHER = ['#86432f', '#6c3423', '#552818', '#3a1a10'] as const;
const GOLD = ['#fff1b0', '#e8c060', '#b8862e', '#6e4a16'] as const;
const PAPER = ['#f3e8cc', '#e9dbb7', '#dccaa0', '#c6b083', '#9c8558'] as const;
const INK = '#3e2b1a';
const INK_SOFT = '#7a5e3c';

const urls = new Map<string, string>();
/** A drawing as an image URL, made once. */
export function url(key: string, draw: () => PixelCanvas): string {
  let u = urls.get(key);
  if (!u) { u = draw().toCanvas().toDataURL(); urls.set(key, u); }
  return u;
}

/** The front cover: leather, a gold border with corner pieces, and the sapling seal. */
export function cover(): PixelCanvas {
  const p = new PixelCanvas(PAGE_W, PAGE_H);
  const W = PAGE_W, H = PAGE_H;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const n = fbm2(x * 0.09, y * 0.09, 3, 4) + (bayer(x, y) - 0.5) * 0.25;
      let c: string = n > 0.32 ? LEATHER[0] : n > -0.2 ? LEATHER[1] : LEATHER[2];
      // Rounded wear at the corners and the outer edge.
      if (x > W - 3 || y < 2 || y > H - 3) c = LEATHER[3];
      if (x < 6) c = x < 2 ? LEATHER[3] : x === 5 ? LEATHER[3] : LEATHER[2];
      p.set(x, y, c);
    }
  // Raised bands on the spine.
  for (const y of [14, 40, 88, 114]) { p.rect(0, y, 6, 2, LEATHER[0]); p.rect(0, y + 2, 6, 1, LEATHER[3]); }
  // The gold border.
  const frame = (x0: number, y0: number, x1: number, y1: number) => {
    for (let x = x0; x <= x1; x++) { p.set(x, y0, GOLD[1]); p.set(x, y1, GOLD[2]); }
    for (let y = y0; y <= y1; y++) { p.set(x0, y, GOLD[1]); p.set(x1, y, GOLD[2]); }
  };
  frame(11, 7, W - 8, H - 8);
  frame(14, 10, W - 11, H - 11);
  // Corner pieces: small gold leaves.
  for (const [cx, cy, sx, sy] of [[15, 11, 1, 1], [W - 12, 11, -1, 1], [15, H - 12, 1, -1], [W - 12, H - 12, -1, -1]] as const) {
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7 - i; j++) {
      const v = i + j;
      p.set(cx + i * sx, cy + j * sy, v < 2 ? GOLD[0] : v < 5 ? GOLD[1] : GOLD[2]);
    }
  }
  // The seal: a ring with a sprout, and a small star above.
  const cx = 53, cy = 58;
  for (let y = -16; y <= 16; y++)
    for (let x = -16; x <= 16; x++) {
      const d = Math.hypot(x, y);
      if (d > 13.5 && d < 16.2) p.set(cx + x, cy + y, x + y < 0 ? GOLD[1] : GOLD[2]);
      if (d > 11 && d < 12.2 && (x + y) % 3 === 0) p.set(cx + x, cy + y, GOLD[2]);
    }
  sproutGold(p, cx, cy + 8);
  for (const [dx, dy] of [[0, -24], [0, -25], [0, -23], [-1, -24], [1, -24]] as const) p.set(cx + dx, cy + dy, GOLD[0]);
  // A title band below the seal.
  p.rect(30, 88, 46, 1, GOLD[2]);
  p.rect(30, 96, 46, 1, GOLD[2]);
  for (let x = 34; x < 73; x += 3) p.rect(x, 91, 2, 2, GOLD[1]);
  return p;
}

function sproutGold(p: PixelCanvas, x: number, y: number): void {
  p.rect(x, y - 12, 1, 12, GOLD[1]); p.rect(x + 1, y - 12, 1, 12, GOLD[2]);
  // Two leaves.
  for (let i = 0; i < 7; i++) {
    const w = i < 3 ? i + 1 : 7 - i;
    p.rect(x - 1 - w, y - 10 - i * 0.5 - (i > 3 ? 1 : 0), w, 1, i < 3 ? GOLD[0] : GOLD[1]);
    p.rect(x + 2, y - 13 - i * 0.6, w, 1, i < 3 ? GOLD[1] : GOLD[2]);
  }
  p.rect(x - 5, y, 12, 1, GOLD[2]);
  p.rect(x - 3, y - 1, 8, 1, GOLD[1]);
}

/**
 * A parchment page. `side` is where the page sits in the open book: the
 * spine is at the right edge of a left page and the left edge of a right one.
 */
export function page(side: 'left' | 'right', seed = 1): PixelCanvas {
  const p = new PixelCanvas(PAGE_W, PAGE_H);
  const W = PAGE_W, H = PAGE_H;
  const r = rng(seed);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const fromSpine = side === 'right' ? x : W - 1 - x;
      const fromEdge = side === 'right' ? W - 1 - x : x;
      // Shade into the spine, a little toward the top and bottom, foxing here and there.
      let t = 0.32 + fbm2(x * 0.06, y * 0.06, 3, seed) * 0.22;
      if (fromSpine < 14) t += (14 - fromSpine) / 14 * 0.55;
      if (y < 5 || y > H - 6) t += 0.14;
      if (fromEdge < 4) t += 0.12;
      const k = Math.max(0, Math.min(3.99, t * 3 + (bayer(x, y) - 0.5) * 0.45));
      let c: string = PAPER[Math.floor(k)];
      // The edges of the pages under this one, stacked at the outer side.
      if (fromEdge < 3 && y > 2 && y < H - 3) c = (y + fromEdge) % 3 === 0 ? PAPER[3] : PAPER[1];
      if (fromEdge === 0 || y === 0 || y === H - 1) c = PAPER[4];
      p.set(x, y, c);
    }
  for (let i = 0; i < 14; i++) {
    const x = 8 + Math.floor(r() * (W - 16)), y = 6 + Math.floor(r() * (H - 12));
    p.set(x, y, PAPER[3]);
    if (r() < 0.4) p.set(x + 1, y, PAPER[2]);
  }
  return p;
}

/** The inside of the front cover: marbled endpaper inside a leather turn-in. */
export function endpaper(): PixelCanvas {
  const p = new PixelCanvas(PAGE_W, PAGE_H);
  const W = PAGE_W, H = PAGE_H;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (x < 5 || y < 5 || y > H - 6 || x > W - 4) { p.set(x, y, (x + y) % 7 === 0 ? LEATHER[1] : LEATHER[2]); continue; }
      const v = Math.sin(x * 0.18 + fbm2(x * 0.05, y * 0.05, 3, 9) * 6 + y * 0.05);
      p.set(x, y, v > 0.6 ? '#4f6a5e' : v > 0 ? '#2f4a44' : v > -0.6 ? '#253a36' : '#a88a4c');
    }
  for (let x = 5; x < W - 3; x++) { p.set(x, 5, GOLD[2]); p.set(x, H - 6, GOLD[3]); }
  return p;
}

/** A thin gold rule with a diamond in the middle, for under titles. */
export function rule(): PixelCanvas {
  const p = new PixelCanvas(48, 7);
  for (let x = 2; x < 46; x++) {
    if (x > 19 && x < 28) continue;
    const fade = Math.abs(x - 24) > 17;
    if (!fade || x % 2 === 0) p.set(x, 3, x < 24 ? GOLD[1] : GOLD[2]);
  }
  for (let i = 0; i <= 3; i++) { p.rect(24 - i, 3 - (3 - i), 1, 1, GOLD[0]); }
  for (let y = 0; y < 7; y++) {
    const w = 3 - Math.abs(y - 3);
    for (let x = -w; x <= w; x++) p.set(24 + x, y, x + y < 3 ? GOLD[0] : GOLD[1]);
  }
  p.set(18, 3, GOLD[2]); p.set(30, 3, GOLD[2]);
  return p;
}

/** Small ink drawings, one for each chapter, like sketches in a margin. */
export function emblem(kind: 'lamp' | 'lantern' | 'sprout' | 'seal'): PixelCanvas {
  const p = new PixelCanvas(56, 56);
  const ring = (cx: number, cy: number, rx: number, ry: number, c: string, step = 0.02) => {
    for (let a = 0; a < Math.PI * 2; a += step) p.set(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), c);
  };
  const hatch = (x0: number, y0: number, x1: number, y1: number, inside: (x: number, y: number) => boolean) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x + y) % 3 === 0 && inside(x, y)) p.set(x, y, INK_SOFT);
  };
  if (kind === 'lamp') {
    // An oil lamp with a glass chimney and a small flame.
    ring(28, 40, 13, 5, INK);
    hatch(16, 40, 40, 45, (x, y) => ((x - 28) / 13) ** 2 + ((y - 40) / 5) ** 2 < 1 && y > 40);
    p.line(16, 40, 20, 33, INK); p.line(40, 40, 36, 33, INK);
    ring(28, 33, 8, 2, INK);
    p.line(23, 31, 21, 20, INK); p.line(33, 31, 35, 20, INK);
    p.line(21, 20, 24, 12, INK); p.line(35, 20, 32, 12, INK);
    p.line(24, 12, 32, 12, INK);
    p.line(28, 27, 26, 23, INK); p.line(26, 23, 28, 18, INK); p.line(28, 18, 30, 23, INK); p.line(30, 23, 28, 27, INK);
    for (const [x, y] of [[18, 16], [38, 16], [14, 24], [42, 24], [28, 6]] as const) { p.set(x, y, INK_SOFT); }
    p.line(44, 44, 47, 47, INK); p.line(8, 47, 48, 47, INK_SOFT);
  } else if (kind === 'lantern') {
    // A miner's lantern on its hook, with a pick leaning behind.
    p.line(12, 50, 42, 8, INK_SOFT); p.line(36, 6, 46, 14, INK);
    p.line(28, 4, 28, 9, INK); ring(28, 11, 4, 2, INK);
    p.rect(20, 14, 17, 2, INK);
    p.line(21, 16, 21, 38, INK); p.line(35, 16, 35, 38, INK); p.line(28, 16, 28, 38, INK_SOFT);
    hatch(22, 17, 34, 37, (x) => x > 29);
    p.line(26, 32, 27, 26, INK); p.line(27, 26, 29, 23, INK); p.line(29, 23, 30, 28, INK); p.line(30, 28, 29, 32, INK);
    p.rect(19, 38, 19, 3, INK); p.rect(17, 41, 23, 2, INK);
    p.line(8, 47, 48, 47, INK_SOFT);
  } else if (kind === 'sprout') {
    // A sapling with two leaves in a mound of earth.
    p.line(28, 44, 28, 22, INK); p.line(29, 44, 29, 24, INK);
    const leaf = (sx: number, sy: number, dir: number) => {
      for (let i = 0; i <= 14; i++) {
        const t = i / 14, w = Math.sin(t * Math.PI) * 5;
        const x = sx + dir * i, y = sy - i * 0.55;
        p.set(Math.round(x), Math.round(y - w), INK); p.set(Math.round(x), Math.round(y + w * 0.6), INK);
        if (i % 3 === 1) for (let k = 0; k < w; k++) if (k % 2 === 0) p.set(Math.round(x), Math.round(y - k * 0.8), INK_SOFT);
      }
      p.line(sx, sy, sx + dir * 14, sy - 8, INK_SOFT);
    };
    leaf(29, 26, 1); leaf(28, 30, -1);
    ring(28, 46, 18, 4, INK);
    hatch(10, 46, 46, 50, (x, y) => ((x - 28) / 18) ** 2 + ((y - 46) / 4) ** 2 < 1 && y >= 46);
    for (const [x, y] of [[14, 14], [44, 10], [40, 20]] as const) { p.set(x, y, INK_SOFT); p.set(x + 1, y + 1, INK_SOFT); }
  } else {
    // A compass rose: the road ahead.
    ring(28, 28, 18, 18, INK);
    ring(28, 28, 15, 15, INK_SOFT, 0.08);
    p.line(28, 6, 24, 28, INK); p.line(28, 6, 32, 28, INK); p.line(28, 50, 24, 28, INK); p.line(28, 50, 32, 28, INK);
    p.line(6, 28, 28, 24, INK); p.line(6, 28, 28, 32, INK); p.line(50, 28, 28, 24, INK); p.line(50, 28, 28, 32, INK);
    hatch(24, 8, 28, 48, (x) => x < 28);
    p.rect(27, 27, 3, 3, INK);
  }
  return p;
}

/** The journal button in the HUD: a small closed book with a ribbon. */
export function bookIcon(): PixelCanvas {
  const p = new PixelCanvas(16, 16);
  p.rect(3, 2, 10, 12, LEATHER[1]);
  p.rect(3, 2, 10, 1, LEATHER[0]);
  p.rect(3, 2, 2, 12, LEATHER[2]);
  p.rect(12, 3, 2, 11, PAPER[1]); p.set(13, 5, PAPER[3]); p.set(13, 8, PAPER[3]); p.set(13, 11, PAPER[3]);
  p.rect(3, 13, 10, 1, LEATHER[3]);
  p.rect(7, 6, 4, 4, GOLD[1]); p.set(7, 6, GOLD[0]); p.rect(8, 7, 2, 2, LEATHER[1]);
  p.rect(9, 13, 2, 3, '#6fa04a'); p.set(9, 15, '#4d7a34');
  return p.outline('#1a1614');
}
