import { PixelCanvas } from './pixel';
import { mix } from './palette';

/**
 * Hand-placed pixel grids. Each character is a string grid where every letter
 * names a colour slot ('.' is empty). Grids are stacked as layers, then a
 * selective outline (selout) is added: the outline takes a darker shade of the
 * material it touches, lighter on the lit top-left, darkest on the shadow side
 * and under the feet. This follows the usual pixel-art guides instead of a flat
 * black line around everything.
 */

export type Grid = string[];

/** Parses a template literal into rows, padding short rows with empty pixels. */
export function grid(src: string): Grid {
  const rows = src.replace(/^\n/, '').replace(/\n\s*$/, '').split('\n').map((r) => r.trim());
  const w = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => r.padEnd(w, '.'));
}

export interface Layer {
  g: Grid;
  x?: number;
  y?: number;
}

/** A colour for every slot letter, and the material a letter belongs to (for selout). */
export interface Paint {
  color: Record<string, string>;
  /** Deep tone used to derive the outline next to this letter. Missing = no outline (eyes etc.). */
  edge: Record<string, string>;
}

const INK = '#17120f';

export function compose(w: number, h: number, ox: number, oy: number, layers: Layer[]): string[][] {
  const cells: string[][] = Array.from({ length: h }, () => Array<string>(w).fill('.'));
  for (const { g, x = 0, y = 0 } of layers)
    g.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = row[i];
        if (c === '.') continue;
        const tx = ox + x + i, ty = oy + y + j;
        if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
        cells[ty][tx] = c === '_' ? '.' : c; // '_' cuts a hole
      }
    });
  return cells;
}

export function render(cells: string[][], paint: Paint, groundY = -1): PixelCanvas {
  const h = cells.length, w = cells[0].length;
  const p = new PixelCanvas(w, h);
  const filled = (x: number, y: number) => y >= 0 && x >= 0 && y < h && x < w && cells[y][x] !== '.';
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = cells[y][x];
      if (c === '.') continue;
      const col = paint.color[c];
      if (!col) throw new Error(`no colour for '${c}'`);
      p.set(x, y, col);
    }
  // Selective outline.
  const litCache = new Map<string, string>(), darkCache = new Map<string, string>();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (filled(x, y)) continue;
      // Neighbour to the right/below means this pixel sits on the shape's lit top-left edge.
      const lit = [[x + 1, y], [x, y + 1]].filter(([a, b]) => filled(a, b));
      const dark = [[x - 1, y], [x, y - 1]].filter(([a, b]) => filled(a, b));
      if (!lit.length && !dark.length) continue;
      const [nx, ny] = (dark[0] ?? lit[0]);
      const edge = paint.edge[cells[ny][nx]];
      if (!edge) { p.set(x, y, INK); continue; }
      let col: string;
      if (groundY >= 0 && y >= groundY) col = INK;
      else if (dark.length) {
        col = darkCache.get(edge) ?? mix(edge, INK, 0.62);
        darkCache.set(edge, col);
      } else {
        col = litCache.get(edge) ?? mix(edge, INK, 0.38);
        litCache.set(edge, col);
      }
      p.set(x, y, col);
    }
  return p;
}

/** Overwrites slot letters in a grid region (used for blinks and small swaps). */
export function patch(cells: string[][], x: number, y: number, rows: string[]): void {
  rows.forEach((r, j) => {
    for (let i = 0; i < r.length; i++) if (r[i] !== ' ') cells[y + j][x + i] = r[i];
  });
}

/**
 * Selective outline for buffers drawn in colour (portraits): every edge pixel
 * takes a darker version of the colour it touches, so the line follows the
 * material. Edges facing the light (top-left) stay a little lighter.
 */
export function selout(p: PixelCanvas, strength = 0.6): PixelCanvas {
  const hex = (v: number) =>
    '#' + [v & 255, (v >>> 8) & 255, (v >>> 16) & 255].map((n) => n.toString(16).padStart(2, '0')).join('');
  const add: { x: number; y: number; c: string }[] = [];
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      if (p.has(x, y)) continue;
      const lit = p.has(x + 1, y) || p.has(x, y + 1);
      const shade = p.has(x - 1, y) || p.has(x, y - 1);
      if (!lit && !shade) continue;
      const [nx, ny] = p.has(x - 1, y) ? [x - 1, y] : p.has(x, y - 1) ? [x, y - 1] : p.has(x + 1, y) ? [x + 1, y] : [x, y + 1];
      const t = shade ? strength + 0.12 : strength - 0.18;
      add.push({ x, y, c: mix(hex(p.data[ny * p.w + nx]), INK, t) });
    }
  for (const a of add) p.set(a.x, a.y, a.c);
  return p;
}
