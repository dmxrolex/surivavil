import { PixelCanvas } from './pixel';
import { bayer, fbm2, rng } from './noise';
import { mix } from './palette';

/**
 * The tile map system. Maps are written as rows of characters, one per 16 px
 * tile, and baked into a single picture so each map is one texture.
 *
 * Walls follow 3/4 top-down rules: a wall whose southern neighbour is open
 * shows its face (one or two tiles tall), and deeper wall tiles show the top.
 * Floors blend into each other along noisy borders instead of hard tile edges.
 * Light is baked in as flat bands that step darker away from each lamp.
 */
export const TILE = 16;

type Ramp4 = readonly [string, string, string, string];

export type Floor = 'dirt' | 'ash' | 'grass' | 'path' | 'cobble' | 'plank' | 'stone' | 'meadow';
export type Wall = 'rock' | 'ruin' | 'bank' | 'hill';
export type Kind = Floor | Wall | 'void' | 'rubble' | 'shaft';

export interface Light { x: number; y: number; r: number }

export interface MapDef {
  rows: string[];
  legend: Record<string, Kind>;
  /** Floor shown under walls, rubble and objects when the legend does not say. */
  under: Floor;
  seed: number;
  lights?: Light[];
  /** 0 = lit everywhere; 3 = pitch black away from the lights. */
  dark?: number;
  /** Fire marks on floors and walls. Off for the village before the Collapse. */
  burnt?: boolean;
}

export interface BakedMap {
  canvas: PixelCanvas;
  cols: number;
  rows: number;
  solid: Uint8Array;
  /** Light level 0 (bright) .. 3 (black) at a world pixel. */
  shade: (x: number, y: number) => number;
}

const FLOORS: Record<Floor, Ramp4> = {
  dirt: ['#6a5948', '#5a4b3d', '#4c3f33', '#3e332a'],
  ash: ['#87827b', '#75706a', '#625e59', '#4d4a46'],
  grass: ['#7b7656', '#666245', '#525036', '#3f3e2b'],
  path: ['#7c6a55', '#6a5947', '#58493a', '#463a2f'],
  cobble: ['#837c72', '#6e6860', '#5a554e', '#45413c'],
  plank: ['#7a6048', '#664f3b', '#523f2f', '#3c2e23'],
  stone: ['#6e6962', '#5c5852', '#4b4843', '#3a3734'],
  // Green Hollow: the one place still green. Muted, not bright.
  meadow: ['#7d9358', '#68804b', '#55693f', '#425233'],
};
const WALLS: Record<Wall, { face: Ramp4; top: Ramp4; height: 1 | 2 }> = {
  rock: { face: ['#5f5a54', '#4c4844', '#3b3835', '#2b2927'], top: ['#2a2826', '#222120', '#1b1a19', '#141313'], height: 2 },
  ruin: { face: ['#8a8378', '#746e64', '#5d5850', '#46423c'], top: ['#9a9284', '#857e72', '#6d675d', '#4d4943'], height: 1 },
  bank: { face: ['#6e5c48', '#5c4c3b', '#4a3d30', '#382e25'], top: ['#6a6650', '#58553f', '#474431', '#36342a'], height: 2 },
  // The same earth bank where the grass is still alive.
  hill: { face: ['#6e5c48', '#5c4c3b', '#4a3d30', '#382e25'], top: ['#6f8650', '#5a6f42', '#475937', '#36442b'], height: 2 },
};
const RUBBLE: Ramp4 = ['#7a736a', '#615b54', '#4a4540', '#34312d'];
const VOID = '#0b0c0e';
const SOOT = '#2a2522';
/** Set per bake: whether the fire has been through this map. */
let BURNT = true;
const DARK = '#0c0d10';

const isWall = (k: Kind): k is Wall => k === 'rock' || k === 'ruin' || k === 'bank' || k === 'hill';
const isFloor = (k: Kind): k is Floor => k in FLOORS;

export function bakeMap(def: MapDef): BakedMap {
  BURNT = def.burnt ?? true;
  const rows = def.rows.length, cols = Math.max(...def.rows.map((r) => r.length));
  const W = cols * TILE, H = rows * TILE;
  const p = new PixelCanvas(W, H);
  const r = rng(def.seed);
  const kindAt = (c: number, rr: number): Kind => {
    if (rr < 0) return kindAt(c, 0);
    if (rr >= rows) return kindAt(c, rows - 1);
    if (c < 0) return kindAt(0, rr);
    if (c >= cols) return kindAt(cols - 1, rr);
    return def.legend[def.rows[rr][c] ?? ' '] ?? 'void';
  };
  const floorAt = (c: number, rr: number): Floor => {
    const k = kindAt(c, rr);
    return isFloor(k) ? k : def.under;
  };

  const solid = new Uint8Array(cols * rows);
  for (let rr = 0; rr < rows; rr++)
    for (let c = 0; c < cols; c++) {
      const k = kindAt(c, rr);
      solid[rr * cols + c] = isFloor(k) ? 0 : 1;
    }

  // Light: flat bands, dithered only where one band meets the next.
  const lights = def.lights ?? [];
  const dark = def.dark ?? 0;
  const lightRaw = (x: number, y: number) => {
    if (!dark) return 0;
    let best = dark;
    for (const l of lights) {
      const d = Math.hypot(x - l.x, (y - l.y) * 1.25) / l.r;
      best = Math.min(best, d * dark);
    }
    return best;
  };
  const shade = (x: number, y: number) => Math.max(0, Math.min(3, Math.floor(lightRaw(x, y) + (bayer(x, y) - 0.5) * 0.35)));
  const dimCache = new Map<string, string>();
  const dim = (hex: string, lvl: number) => {
    if (lvl <= 0) return hex;
    const k = hex + lvl;
    let v = dimCache.get(k);
    if (!v) { v = mix(hex, DARK, [0, 0.38, 0.62, 0.84][lvl]); dimCache.set(k, v); }
    return v;
  };
  const put = (x: number, y: number, hex: string) => p.set(x, y, dim(hex, shade(x, y)));

  // ---- Floors, with ragged borders between kinds.
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const jx = x + Math.round(fbm2(x * 0.11, y * 0.11, 2, def.seed) * 6);
      const jy = y + Math.round(fbm2(x * 0.11 + 40, y * 0.11, 2, def.seed) * 6);
      const f = floorAt(Math.floor(jx / TILE), Math.floor(jy / TILE));
      put(x, y, paintFloor(f, x, y, def.seed));
    }
  // Small details on top of floors.
  for (let i = 0; i < (W * H) / 180; i++) {
    const x = Math.floor(r() * W), y = Math.floor(r() * H);
    const f = floorAt(Math.floor(x / TILE), Math.floor(y / TILE));
    const ramp = FLOORS[f];
    if (f === 'grass') { put(x, y, ramp[0]); put(x, y - 1, ramp[1]); put(x + 1, y, ramp[2]); }
    else if (f === 'ash') { put(x, y, r() < 0.5 ? SOOT : ramp[0]); }
    else if (f === 'dirt' || f === 'path') { put(x, y, ramp[0]); put(x + 1, y, ramp[0]); put(x, y + 1, ramp[3]); put(x + 1, y + 1, ramp[3]); }
  }

  // ---- Walls.
  for (let rr = 0; rr < rows; rr++)
    for (let c = 0; c < cols; c++) {
      const k = kindAt(c, rr);
      if (k === 'void') { for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) p.set(c * TILE + x, rr * TILE + y, VOID); continue; }
      if (k === 'shaft') { paintShaft(p, c, rr, kindAt(c, rr + 1) !== 'shaft', kindAt(c - 1, rr) !== 'shaft'); continue; }
      if (!isWall(k)) continue;
      const w = WALLS[k];
      // How many wall tiles sit between this one and open floor below?
      let depth = 0;
      while (depth < 3 && isWall(kindAt(c, rr + depth + 1))) depth++;
      const isFace = depth < w.height;
      // Rock tops that border open floor get a ragged, rounded edge instead of a square tile step.
      const ragged = !isFace && k === 'rock';
      const openRects: [number, number][] = [];
      if (ragged)
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++)
            if ((i || j) && isFloor(kindAt(c + i, rr + j)) && c + i >= 0 && rr + j >= 0 && c + i < cols && rr + j < rows)
              openRects.push([(c + i) * TILE, (rr + j) * TILE]);
      for (let y = 0; y < TILE; y++)
        for (let x = 0; x < TILE; x++) {
          const X = c * TILE + x, Y = rr * TILE + y;
          if (isFace) {
            // Row on the face, counted from the top of the whole face.
            const fy = (w.height - 1 - depth) * TILE + y;
            put(X, Y, paintFace(k, w.face, X, Y, fy, w.height * TILE, def.seed));
            continue;
          }
          if (openRects.length) {
            // Distance from this pixel to the nearest open tile, pushed in and out by noise.
            let d = 99;
            for (const [ox, oy] of openRects) {
              const dx = Math.max(ox - X, 0, X - (ox + TILE - 1)), dy = Math.max(oy - Y, 0, Y - (oy + TILE - 1));
              d = Math.min(d, Math.hypot(dx, dy));
            }
            const e = d - (5 + fbm2(X * 0.12, Y * 0.12, 2, def.seed + 31) * 7);
            if (e < 0) continue; // the floor shows through
            if (e < 1) { put(X, Y, w.face[3]); continue; }
            if (e < 3.5) {
              // A lip of broken rock, lit from the top-left.
              const n = fbm2(X * 0.4, Y * 0.4, 1, def.seed + 17);
              put(X, Y, n > 0.25 ? w.face[0] : n > -0.2 ? w.face[1] : w.face[2]);
              continue;
            }
          }
          put(X, Y, paintTop(k, w.top, X, Y, def.seed));
        }
      if (!isFace && !ragged) {
        // A lit lip where the top meets open ground to the north, west or east.
        for (let i = 0; i < TILE; i++) {
          if (!isWall(kindAt(c, rr - 1)) && kindAt(c, rr - 1) !== 'void') put(c * TILE + i, rr * TILE, w.top[0]);
          if (!isWall(kindAt(c - 1, rr)) && kindAt(c - 1, rr) !== 'void') put(c * TILE, rr * TILE + i, w.top[0]);
          if (!isWall(kindAt(c + 1, rr)) && kindAt(c + 1, rr) !== 'void') put(c * TILE + TILE - 1, rr * TILE + i, w.top[3]);
        }
      }
    }

  // ---- Contact shadows on the floor below wall faces and east of walls.
  for (let rr = 0; rr < rows; rr++)
    for (let c = 0; c < cols; c++) {
      if (!isFloor(kindAt(c, rr))) continue;
      const above = kindAt(c, rr - 1), west = kindAt(c - 1, rr);
      const f = FLOORS[floorAt(c, rr)];
      if (isWall(above) || above === 'shaft' || above === 'void')
        for (let x = 0; x < TILE; x++) for (let y = 0; y < 3; y++) if (y < 2 || bayer(x, y) < 0.5) put(c * TILE + x, rr * TILE + y, f[3]);
      if (isWall(west) || west === 'void')
        for (let y = 0; y < TILE; y++) for (let x = 0; x < 3; x++) if (x < 1 || bayer(x, y) < 0.4) put(c * TILE + x, rr * TILE + y, f[3]);
    }

  // ---- Rubble: heaps of lit stones, drawn last so they spill over edges.
  for (let rr = 0; rr < rows; rr++)
    for (let c = 0; c < cols; c++) {
      if (kindAt(c, rr) !== 'rubble') continue;
      const stones = 7 + Math.floor(r() * 4);
      for (let i = 0; i < stones; i++) {
        const sx = c * TILE + 1 + r() * 14, sy = rr * TILE + 2 + r() * 13;
        const rad = 2 + r() * 3.4;
        stone(put, sx, sy, rad, RUBBLE);
      }
    }

  return { canvas: p, cols, rows, solid, shade };
}

/** One rounded stone, lit from the top-left, with a dark rim. */
export function stone(put: (x: number, y: number, c: string) => void, cx: number, cy: number, rad: number, ramp: Ramp4): void {
  const ry = rad * 0.8;
  for (let y = Math.floor(-ry - 1); y <= ry + 1; y++)
    for (let x = Math.floor(-rad - 1); x <= rad + 1; x++) {
      const d = (x * x) / (rad * rad) + (y * y) / (ry * ry);
      if (d > 1.25) continue;
      const X = Math.round(cx + x), Y = Math.round(cy + y);
      if (d > 1) { put(X, Y, ramp[3]); continue; }
      const lit = -x * 0.6 - y * 0.8;
      put(X, Y, lit > rad * 0.45 ? ramp[0] : lit > -rad * 0.2 ? ramp[1] : ramp[2]);
    }
}

/** Integer hash to [0, 1) for per-stone variation. */
function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function paintFloor(f: Floor, x: number, y: number, seed: number): string {
  const ramp = FLOORS[f];
  const d = (bayer(x, y) - 0.5) * 0.07;
  switch (f) {
    case 'cobble': {
      // Irregular setts: jittered cells, each stone its own size and tone,
      // dark joints, a few stones gone with the ash showing through.
      const CW = 7, CH = 6;
      const gy = Math.floor(y / CH);
      let d1 = 99, d2 = 99, sx = 0, sy = 0, id = 0;
      for (let j = -1; j <= 1; j++) {
        const ry = gy + j, off = (ry & 1) * 3.5;
        const gx = Math.floor((x - off) / CW);
        for (let i = -1; i <= 1; i++) {
          const cx = gx + i;
          const h1 = hash2(cx, ry, seed), h2 = hash2(cx, ry, seed + 7);
          const px = (cx + 0.25 + h1 * 0.5) * CW + off, py = (ry + 0.25 + h2 * 0.5) * CH;
          const d = Math.hypot((x - px) * 0.9, y - py);
          if (d < d1) { d2 = d1; d1 = d; sx = px; sy = py; id = cx * 131 + ry * 71; }
          else if (d < d2) d2 = d;
        }
      }
      const h = hash2(id, 3, seed + 11);
      if (h < 0.07) return FLOORS.ash[d1 > 2.5 ? 2 : 3]; // a missing stone, ash in the hole
      if (d2 - d1 < 1.3) return ramp[3];
      const lit = (sx - x) * 0.7 + (sy - y);
      // Soot from the fire darkens whole patches of the square.
      const soot = BURNT && fbm2(x * 0.035, y * 0.035, 2, seed + 23) > 0.3 ? 1 : 0;
      const base = Math.min(2, (h < 0.35 ? 2 : h < 0.8 ? 1 : 0) + soot);
      if (lit > 1.8) return ramp[Math.max(0, base - 1)];
      if (lit < -2.2 || d2 - d1 < 2.2) return ramp[Math.min(3, base + 1)];
      return ramp[base];
    }
    case 'plank': {
      const row = Math.floor(y / 5);
      const seam = (x + row * 23) % 37 === 0;
      if (y % 5 === 4 || seam) return ramp[3];
      const burn = fbm2(x * 0.06, y * 0.06, 3, seed + 9);
      if (BURNT && burn > 0.22) return burn > 0.38 ? '#1f1b19' : SOOT;
      const n = fbm2(x * 0.2, row * 3.1, 1, seed + 3) + d;
      return y % 5 === 0 ? ramp[0] : n > 0.2 ? ramp[1] : ramp[2];
    }
    case 'stone': {
      const n = fbm2(x * 0.08, y * 0.08, 3, seed + 2) + d;
      return n > 0.3 ? ramp[0] : n > -0.1 ? ramp[1] : n > -0.4 ? ramp[2] : ramp[3];
    }
    case 'meadow': {
      // Grass in tufts: two noise scales, short vertical blades, and a few pale flowers.
      const h = hash2(x, y, seed + 31);
      if (h < 0.0016) return '#d9d0b4';
      if (h < 0.0024) return '#c9a9b8';
      const n = fbm2(x * 0.04, y * 0.05, 3, seed + 9) * 0.75 + fbm2(x * 0.5, y * 0.18, 1, seed + 4) * 0.3 + d;
      return n > 0.32 ? ramp[0] : n > -0.02 ? ramp[1] : n > -0.34 ? ramp[2] : ramp[3];
    }
    case 'ash': case 'grass': {
      const n = fbm2(x * 0.05, y * 0.07, 3, seed + 9) * 0.8 + fbm2(x * 0.3, y * 0.4, 1, seed + 4) * 0.25 + d;
      return n > 0.3 ? ramp[0] : n > -0.05 ? ramp[1] : n > -0.35 ? ramp[2] : ramp[3];
    }
    default: {
      const n = fbm2(x * 0.03, y * 0.05, 3, seed + 9) + d;
      return n > 0.28 ? ramp[0] : n > -0.1 ? ramp[1] : n > -0.38 ? ramp[2] : ramp[3];
    }
  }
}

function paintFace(k: Wall, ramp: Ramp4, x: number, y: number, fy: number, fh: number, seed: number): string {
  if (fy >= fh - 1) return ramp[3];
  if (k === 'ruin') {
    // Dressed stone in courses, a cap on top, soot licking up from the base.
    if (fy < 3) return fy === 0 ? '#a69e8f' : ramp[0];
    const course = Math.floor((fy - 3) / 4);
    const off = (course * 5) % 9;
    if ((fy - 3) % 4 === 3 || (x + off) % 9 === 0) return ramp[3];
    const soot = fbm2(x * 0.09, y * 0.12, 3, seed + 21) + (fy / fh) * 0.5;
    if (BURNT && soot > 0.55) return SOOT;
    return (x + off) % 9 === 1 || (fy - 3) % 4 === 0 ? ramp[0] : soot > 0.32 ? ramp[2] : ramp[1];
  }
  if (k === 'bank' || k === 'hill') {
    // Earth bank: a grass lip that hangs over, packed soil with stones, darker toward the foot.
    const lip = 3 + Math.round((fbm2(x * 0.25, 1, 1, seed) + 1) * 1.5);
    const g = k === 'hill' ? ['#86995c', '#3e4d2e', '#63794a'] : ['#8a8660', '#4a4732', '#6f6b4c'];
    if (fy < lip) return fy === 0 ? g[0] : fy === lip - 1 ? g[1] : g[2];
    const sx = Math.floor(x / 7), sy = Math.floor((fy + (sx % 2) * 3) / 6);
    const h = fbm2(sx * 2.3, sy * 3.1, 1, seed + 3);
    if (h > 0.35) {
      const ex = x % 7, ey = (fy + (sx % 2) * 3) % 6;
      if (ex === 0 || ey === 5) return ramp[3];
      return ex < 3 && ey < 2 ? '#7a736a' : '#615b54';
    }
    const n = fbm2(x * 0.15, fy * 0.3, 2, seed + 7) - fy / fh * 0.6;
    if ((x * 5 + fy * 3) % 23 === 0) return ramp[3];
    return n > 0.1 ? ramp[0] : n > -0.25 ? ramp[1] : n > -0.5 ? ramp[2] : ramp[3];
  }
  // Rock: Voronoi-ish blocks from cell noise, lit from the top-left.
  const cx = Math.floor(x / 11), cy = Math.floor(fy / 9);
  let best = 1e9, second = 1e9, bx = 0, by = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j;
      const h = fbm2(gx * 3.7, gy * 5.1, 1, seed) * 0.5 + 0.5;
      const h2 = fbm2(gx * 4.3 + 9, gy * 2.9, 1, seed) * 0.5 + 0.5;
      const px = (gx + h) * 11, py = (gy + h2) * 9;
      const dd = Math.hypot(px - x, (py - fy) * 1.2);
      if (dd < best) { second = best; best = dd; bx = px; by = py; } else if (dd < second) second = dd;
    }
  if (second - best < 1.4) return ramp[3];
  const lit = (bx - x) + (by - fy) * 1.2;
  if (fy < 2) return ramp[2];
  return lit > 4 + bayer(x, y) * 3 ? ramp[0] : lit < -6 - bayer(x, y) * 3 ? ramp[2] : ramp[1];
}

function paintTop(k: Wall, ramp: Ramp4, x: number, y: number, seed: number): string {
  const n = fbm2(x * 0.07, y * 0.07, 2, seed + 13) + (bayer(x, y) - 0.5) * 0.15;
  if (k === 'ruin') {
    // Broken top of a wall: rough-cut stones with ash in the joints.
    const row = Math.floor(y / 5), sx = x + (row % 2) * 3;
    const ex = sx % 6, ey = y % 5;
    if (ex === 0 || ey === 4) return n > 0.3 ? SOOT : ramp[3];
    if (ex === 1 || ey === 0) return ramp[0];
    return n > 0.2 ? ramp[2] : ramp[1];
  }
  return n > 0.25 ? ramp[1] : n > -0.25 ? ramp[2] : ramp[3];
}

/** The old vent shaft: a dark hole in the wall face with an iron ladder and a fall of grey daylight. */
function paintShaft(p: PixelCanvas, c: number, rr: number, bottom: boolean, left: boolean): void {
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const X = c * TILE + x, Y = rr * TILE + y;
      const lx = left ? x : x + TILE; // position across a two-tile shaft
      let col = '#15171a';
      if (lx < 2 || lx > 29) col = '#2b2927';
      else if ((Y + lx) % 9 === 0 || lx > 22) col = '#1b1d20';
      // Daylight from far above: a flat grey band on the shaft's back wall.
      if (lx > 6 && lx < 20 && bayer(X, Y) < 0.5 + (lx > 9 && lx < 17 ? 0.5 : 0)) col = '#3d4044';
      // Ladder rails and rungs.
      if (lx === 9 || lx === 21) col = '#6e6a64';
      if (lx === 10 || lx === 22) col = '#45413d';
      if (lx > 9 && lx < 21 && Y % 7 === 0) col = '#8a857d';
      if (lx > 9 && lx < 21 && Y % 7 === 1) col = '#45413d';
      if (bottom && y > 13) col = lx === 9 || lx === 21 ? '#55524d' : '#2b2927';
      p.set(X, Y, col);
    }
}
