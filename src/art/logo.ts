import { PixelCanvas } from './pixel';
import { C } from './palette';

const GLYPHS: Record<string, string[]> = {
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#.#.#', '#..##', '#...#', '#...#'],
};

/** "TITAN" built from chunky blocks: flat 2-tone bevel and a hard drop shadow. */
export function logo(scale = 5): { canvas: PixelCanvas; sproutX: number } {
  const word = 'TITAN';
  const gap = 1;
  let cols = 0;
  for (const ch of word) cols += GLYPHS[ch][0].length + gap;
  cols -= gap;
  const p = new PixelCanvas(cols * scale + 4, 7 * scale + 6);
  const shadow = 3;
  let ox = 0;
  let sproutX = 0;
  const blocks: [number, number][] = [];
  word.split('').forEach((ch, idx) => {
    const g = GLYPHS[ch];
    if (idx === 1) sproutX = ox * scale + Math.floor((g[0].length * scale) / 2);
    g.forEach((row, y) => row.split('').forEach((c, x) => { if (c === '#') blocks.push([ox + x, y]); }));
    ox += g[0].length + gap;
  });
  for (const [bx, by] of blocks) p.rect(bx * scale + 1, by * scale + 1 + shadow, scale, scale, C.nightDeep);
  const filled = new Set(blocks.map(([x, y]) => `${x},${y}`));
  for (const [bx, by] of blocks) {
    const x = bx * scale + 1, y = by * scale + 1;
    p.rect(x, y, scale, scale, C.cream);
    // Bevel only on the outer bottom and right edges of each stroke.
    if (!filled.has(`${bx},${by + 1}`)) p.rect(x, y + scale - 2, scale, 2, C.creamShade);
    if (!filled.has(`${bx + 1},${by}`)) p.rect(x + scale - 1, y, 1, scale, C.creamShade);
  }
  return { canvas: p, sproutX: sproutX + 1 };
}

/** Tiny sprout that grows out of the "I" of TITAN. Two sway frames. */
export function logoSprout(frame: number): PixelCanvas {
  const p = new PixelCanvas(13, 10);
  const s = frame === 0 ? 0 : 1;
  p.rect(6, 4, 1, 6, '#557540');
  p.rect(2 + s, 3, 4, 2, '#7a9a5a'); p.set(2 + s, 4, '#557540'); p.set(5 + s, 2, '#8fae68');
  p.rect(7 + s, 1, 4, 2, '#8fae68'); p.set(10 + s, 2, '#6f9150'); p.set(7, 3, '#6f9150');
  return p.outline(C.outline);
}
