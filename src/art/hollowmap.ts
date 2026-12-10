import { PixelCanvas } from './pixel';
import { fbm2 } from './noise';
import { TILE, type BakedMap } from './tiles';

/**
 * Green Hollow is painted in its own, cleaner style: flat warm grass with
 * small tufts instead of noise, bright earth with a crisp dark rim, plank
 * stepping paths, a fenced field, and grassy cliffs. Every object reads as a
 * shape with a coloured outline, the way a good farm game reads at a glance.
 *
 * Map characters: m grass, . earth, = plank path, P plank floor, S cabin wall,
 * h hill (grass on top, a cliff face where it drops), f fence.
 */
export const GRASS = { base: '#5b9645', alt: '#56903f', dark: '#3f7535', deep: '#356630', light: '#7aae57', lit: '#93c06a' };
const EARTH = { base: '#c08a55', light: '#d29d65', dark: '#a3703f', rim: '#7a4e2c', pebble: '#e0b27a', pebbleDark: '#8e6038' };
const PLANK = { base: '#a85d3a', light: '#c4744a', dark: '#844428', line: '#4e2617' };
const FLOOR = { base: '#b5814f', light: '#c8935d', dark: '#9a6a3f', line: '#6e4628' };
const WALL = { top: '#5c3521', topLight: '#774630', face: '#a4532f', faceDark: '#8a4226', seam: '#5f2c1a', base: '#3e1e12' };
const CLIFF = { face: '#9a6438', light: '#b0773f', dark: '#7c4e2c', deep: '#5a361e', lip: '#4a8038' };
const FENCE = { post: '#9c5534', postLight: '#b96a42', rail: '#8a4a2c', line: '#4a2414' };
const FLOWERS = ['#f0e6c8', '#e8c95a', '#d98aa0'];

function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function bakeHollow(rows: string[], seed: number): BakedMap {
  const R = rows.length, Cn = Math.max(...rows.map((r) => r.length));
  const W = Cn * TILE, H = R * TILE;
  const p = new PixelCanvas(W, H);
  const at = (c: number, r: number) => rows[Math.max(0, Math.min(R - 1, r))][Math.max(0, Math.min(Cn - 1, c))] ?? 'm';
  const solidCh = (ch: string) => ch === 'S' || ch === 'h' || ch === 'f';
  const solid = new Uint8Array(Cn * R);
  for (let r = 0; r < R; r++) for (let c = 0; c < Cn; c++) solid[r * Cn + c] = solidCh(at(c, r)) ? 1 : 0;

  // Which ground a pixel shows. Earth and grass meet along a jagged line in 3 px steps.
  const ground = (x: number, y: number): string => {
    const c = Math.floor(x / TILE), r = Math.floor(y / TILE);
    const ch = at(c, r);
    if (ch !== 'm' && ch !== '.') return ch;
    const jx = Math.round((hash(Math.floor(x / 3), Math.floor(y / 3), seed) - 0.5) * 4);
    const jy = Math.round((hash(Math.floor(x / 3), Math.floor(y / 3), seed + 5) - 0.5) * 4);
    const j = at(Math.floor((x + jx) / TILE), Math.floor((y + jy) / TILE));
    return j === '.' ? '.' : j === 'm' ? 'm' : ch;
  };
  const kind = new Array<string>(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) kind[y * W + x] = ground(x, y);
  const k = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 'm' : kind[y * W + x]);
  const grassy = (ch: string) => ch === 'm' || ch === '=' || ch === 'f';

  // ---- Ground.
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const ch = k(x, y);
      if (grassy(ch) || ch === 'h') p.set(x, y, fbm2(x * 0.02, y * 0.025, 2, seed) > 0.15 ? GRASS.alt : GRASS.base);
      else if (ch === '.') {
        const n = fbm2(x * 0.06, y * 0.06, 2, seed + 3);
        p.set(x, y, n > 0.35 ? EARTH.light : n < -0.4 ? EARTH.dark : EARTH.base);
      } else if (ch === 'P') {
        const row = Math.floor(y / 4), seam = (x + (row % 3) * 11) % 29 === 0;
        p.set(x, y, y % 4 === 3 || seam ? FLOOR.line : y % 4 === 0 ? FLOOR.light : hash(Math.floor(x / 29), row, seed) > 0.6 ? FLOOR.dark : FLOOR.base);
      }
    }
  // Earth rim: a dark line where grass begins, and a soft second row under grass to the north.
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (k(x, y) !== '.') continue;
      if (grassy(k(x - 1, y)) || grassy(k(x + 1, y)) || grassy(k(x, y - 1)) || grassy(k(x, y + 1)) || k(x, y - 1) === 'h') p.set(x, y, EARTH.rim);
      else if (grassy(k(x, y - 2)) || k(x, y - 2) === 'h') p.set(x, y, EARTH.dark);
    }

  // ---- Tufts, flowers and pebbles.
  for (let r = 0; r < R; r++)
    for (let c = 0; c < Cn; c++) {
      const ch = at(c, r);
      const n = 2 + Math.floor(hash(c, r, seed + 9) * 3);
      for (let i = 0; i < n; i++) {
        const x = c * TILE + Math.floor(hash(c, r * 7 + i, seed + 11) * 12);
        const y = r * TILE + 2 + Math.floor(hash(c * 3 + i, r, seed + 13) * 12);
        if (ch === '.') {
          if (hash(c, r + i, seed + 17) < 0.45 && k(x, y) === '.') {
            p.set(x, y, EARTH.pebble); p.set(x + 1, y, EARTH.pebble); p.set(x, y + 1, EARTH.pebbleDark); p.set(x + 1, y + 1, EARTH.pebbleDark);
          }
          continue;
        }
        if (ch !== 'm' && !(ch === 'h' && at(c, r + 1) === 'h')) continue;
        const pts: [number, number, string][] = [[1, 0, GRASS.light], [3, 0, GRASS.light], [0, 1, GRASS.dark], [2, 1, GRASS.dark], [4, 1, GRASS.dark], [1, 1, GRASS.deep], [3, 1, GRASS.deep]];
        if (!pts.every(([dx, dy]) => k(x + dx, y + dy) === 'm' || k(x + dx, y + dy) === 'h')) continue;
        for (const [dx, dy, col] of pts) p.set(x + dx, y + dy, col);
      }
      if ((ch === 'm') && hash(c, r, seed + 21) < 0.07) {
        const x = c * TILE + 3 + Math.floor(hash(c, r, seed + 22) * 9), y = r * TILE + 3 + Math.floor(hash(c, r, seed + 23) * 9);
        const col = FLOWERS[Math.floor(hash(c, r, seed + 24) * FLOWERS.length)];
        p.set(x, y - 1, col); p.set(x - 1, y, col); p.set(x + 1, y, col); p.set(x, y + 1, col); p.set(x, y, '#c98a3a');
        p.set(x, y + 2, GRASS.deep);
      }
    }

  // ---- Plank stepping path: two boards a tile, each a little off line.
  for (let r = 0; r < R; r++)
    for (let c = 0; c < Cn; c++) {
      if (at(c, r) !== '=') continue;
      for (const oy of [1, 9]) {
        const ox = c * TILE + Math.round((hash(c, r * 2 + oy, seed + 31) - 0.5) * 3);
        const w = 13 + Math.floor(hash(c, r + oy, seed + 33) * 3);
        const y0 = r * TILE + oy;
        for (let y = 0; y < 6; y++)
          for (let x = 0; x < w; x++) {
            const edge = x === 0 || y === 0 || x === w - 1 || y === 5;
            const col = edge ? PLANK.line : y === 1 ? PLANK.light : y === 4 ? PLANK.dark : (x + c * 5) % 9 === 0 ? PLANK.dark : PLANK.base;
            if (edge && (x === 0 || x === w - 1) && (y === 0 || y === 5)) continue; // rounded corners
            p.set(ox + x, y0 + y, col);
          }
        // A shadow on the grass under each board.
        for (let x = 1; x < w - 1; x++) if (k(ox + x, y0 + 6) === '=' || k(ox + x, y0 + 6) === 'm') p.set(ox + x, y0 + 6, GRASS.deep);
      }
    }

  // ---- Cabin walls (seen when the roof is lifted) and the hill.
  for (let r = 0; r < R; r++)
    for (let c = 0; c < Cn; c++) {
      const ch = at(c, r);
      const below = at(c, r + 1);
      if (ch === 'S') {
        const face = below !== 'S';
        for (let y = 0; y < TILE; y++)
          for (let x = 0; x < TILE; x++) {
            const X = c * TILE + x, Y = r * TILE + y;
            if (face) p.set(X, Y, y >= 14 ? WALL.base : y < 3 ? WALL.topLight : X % 6 === 0 ? WALL.seam : X % 6 === 5 ? WALL.faceDark : WALL.face);
            else p.set(X, Y, (Y % 8 === 0) ? WALL.topLight : (X % 16 === 0 || Y % 8 === 7) ? WALL.base : WALL.top);
          }
      } else if (ch === 'h' && below !== 'h') {
        for (let y = 0; y < TILE; y++)
          for (let x = 0; x < TILE; x++) {
            const X = c * TILE + x, Y = r * TILE + y;
            const lip = 3 + Math.round((hash(Math.floor(X / 3), r, seed + 41)) * 2);
            if (y < lip) { p.set(X, Y, y === lip - 1 ? CLIFF.lip : GRASS.base); continue; }
            const strata = (y + Math.floor(hash(Math.floor(X / 5), r, seed + 43) * 3)) % 5;
            p.set(X, Y, y >= 14 ? CLIFF.deep : x % 7 === 0 && strata < 3 ? CLIFF.dark : strata === 0 ? CLIFF.light : strata === 4 ? CLIFF.dark : CLIFF.face);
          }
        // Contact shadow on the ground below the cliff.
        for (let x = 0; x < TILE; x++) for (let y = 0; y < 2; y++) {
          const X = c * TILE + x, Y = (r + 1) * TILE + y;
          if (k(X, Y) === 'm' || k(X, Y) === '=') p.set(X, Y, GRASS.deep);
          else if (k(X, Y) === '.') p.set(X, Y, EARTH.rim);
        }
      }
    }

  // ---- Fence: posts on every tile, two rails between them.
  for (let r = 0; r < R; r++)
    for (let c = 0; c < Cn; c++) {
      if (at(c, r) !== 'f') continue;
      const X = c * TILE, Y = r * TILE;
      const hz = at(c - 1, r) === 'f' || at(c + 1, r) === 'f';
      const vt = at(c, r - 1) === 'f' || at(c, r + 1) === 'f';
      const rail = (x0: number, y0: number, w: number, h: number) => {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
          p.set(X + x0 + x, Y + y0 + y, y === 0 || y === h - 1 || x === 0 || x === w - 1 ? FENCE.line : FENCE.rail);
      };
      if (hz) {
        const l = at(c - 1, r) === 'f' ? 0 : 6, rr = at(c + 1, r) === 'f' ? 16 : 10;
        rail(l, 5, rr - l, 3); rail(l, 9, rr - l, 3);
      }
      if (vt) {
        const t = at(c, r - 1) === 'f' ? 0 : 4, b = at(c, r + 1) === 'f' ? 16 : 12;
        rail(6, t, 4, b - t);
      }
      // The post, lit on the left, with a shadow on the grass to its right.
      for (let y = 1; y < 14; y++)
        for (let x = 5; x < 11; x++) {
          const edge = x === 5 || x === 10 || y === 1 || y === 13;
          p.set(X + x, Y + y, edge ? FENCE.line : x === 6 || y === 2 ? FENCE.postLight : FENCE.post);
        }
      for (let y = 4; y < 15; y++) if (k(X + 11, Y + y) === 'f') p.set(X + 11, Y + y, GRASS.deep);
    }

  return { canvas: p, cols: Cn, rows: R, solid, shade: () => 0 };
}
