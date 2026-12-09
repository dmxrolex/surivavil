import { PixelCanvas } from './pixel';
import { C } from './palette';

/**
 * Dialogue frame art, drawn at half size and shown at 2x so its pixels
 * match the world sprites. Flat tones only: stone frame, slate fill,
 * brass corner brackets, softly rounded corners.
 */
const OUT = '#141619';
const FRAME = { hi: '#d6ccb4', base: '#b8ad94', shade: '#8d8470' };
const FILL = '#28302f';
const FILL_LINE = '#222928';
const BRASS = { hi: '#cdb27a', base: '#b59a5e', shade: '#86703f' };

function frame(p: PixelCanvas, w: number, h: number, bricks: boolean): void {
  const round = (x: number, y: number) => {
    const cx = x < 2 ? 2 - x : x > w - 3 ? x - (w - 3) : 0;
    const cy = y < 2 ? 2 - y : y > h - 3 ? y - (h - 3) : 0;
    return cx + cy > 2;
  };
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && !round(x, y);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      const ring = Math.min(x, y, w - 1 - x, h - 1 - y);
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      let c: string;
      if (ring === 0 || edge) c = OUT;
      else if (ring <= 2) c = y <= 2 || x <= 2 ? (x >= w - 3 || y >= h - 3 ? FRAME.base : FRAME.hi) : FRAME.shade;
      else if (ring === 3) c = OUT;
      else {
        c = FILL;
        if (bricks) {
          const row = Math.floor((y - 4) / 6);
          if ((y - 4) % 6 === 5) c = FILL_LINE;
          else if ((x + (row % 2) * 8) % 16 === 0) c = FILL_LINE;
        }
      }
      p.set(x, y, c);
    }
}

function bracket(p: PixelCanvas, x0: number, y0: number, fx: 1 | -1, fy: 1 | -1): void {
  const s = (x: number, y: number, c: string) => p.set(x0 + x * fx, y0 + y * fy, c);
  for (let i = 0; i < 11; i++) { s(i, 0, OUT); s(i, 1, i < 2 ? BRASS.hi : BRASS.base); s(i, 2, BRASS.shade); s(i, 3, OUT); }
  for (let i = 0; i < 11; i++) { s(0, i, OUT); s(1, i, BRASS.hi); s(2, i, BRASS.shade); s(3, i, OUT); }
  s(11, 1, OUT); s(11, 2, OUT); s(1, 11, OUT); s(2, 11, OUT);
  // Little curl inside the corner.
  s(5, 5, BRASS.base); s(6, 5, BRASS.base); s(5, 6, BRASS.base); s(6, 6, BRASS.shade);
  s(4, 5, OUT); s(5, 4, OUT); s(6, 4, OUT); s(4, 6, OUT); s(7, 5, OUT); s(7, 6, OUT); s(5, 7, OUT); s(6, 7, OUT);
}

export function dialogueBox(w: number, h: number): PixelCanvas {
  const p = new PixelCanvas(w, h);
  frame(p, w, h, true);
  bracket(p, 1, 1, 1, 1);
  bracket(p, w - 2, 1, -1, 1);
  bracket(p, 1, h - 2, 1, -1);
  bracket(p, w - 2, h - 2, -1, -1);
  return p;
}

export function namePlate(w: number, h: number): PixelCanvas {
  const p = new PixelCanvas(w, h);
  frame(p, w, h, false);
  return p;
}

/** Small downward arrow that bobs when a line is finished. */
export function nextArrow(): PixelCanvas {
  const p = new PixelCanvas(9, 6);
  const rows = ['#######', '.#####.', '..###..', '...#...'];
  rows.forEach((row, y) => row.split('').forEach((c, x) => { if (c === '#') p.set(x + 1, y + 1, y === 3 ? C.creamShade : C.cream); }));
  return p.outline(OUT);
}
