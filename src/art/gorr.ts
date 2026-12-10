import { PixelCanvas } from './pixel';
import { C, mix } from './palette';
import { bayer, fbm2, rng } from './noise';
import { bakeMap, type BakedMap } from './tiles';

/**
 * The opening before Jonas's story, in pixel art: three views of Titan (green,
 * the dust rising, the grey years) and Doctor Gorr's workshop at night.
 * Flat tones lit from the top-left, outlined, like the rest of the game.
 */

type Ramp = readonly [string, string, string, string];
const WOOD: Ramp = ['#a06a44', '#80593c', '#5e4029', '#3a281b'];
const IRON: Ramp = ['#8a8680', '#64605b', '#46433f', '#2a2826'];
const BRASS: Ramp = ['#f2d890', '#c8a052', '#9a7a3e', '#5e4620'];
const STONE: Ramp = ['#8a8277', '#6e675e', '#58524b', '#3e3a36'];
const GLOW = '#ffd68c';
const TEAL = ['#e6fff6', '#8fe0c8', '#3e8f80'] as const;

/** Cached colour mix, quantised so the picture keeps a small palette. */
const mixCache = new Map<string, string>();
function mx(a: string, b: string, t: number): string {
  const q = Math.round(t * 20) / 20;
  const k = a + b + q;
  let v = mixCache.get(k);
  if (!v) { v = mix(a, b, q); mixCache.set(k, v); }
  return v;
}

/** Picks a step of a ramp for t in 0..1: flat bands, dithered only where one band meets the next. */
function band(ramp: readonly string[], t: number, x: number, y: number): string {
  const v = Math.max(0, Math.min(0.9999, t)) * (ramp.length - 1);
  let i = Math.floor(v);
  const f = v - i;
  if (f > 0.6 && bayer(x, y) < (f - 0.6) / 0.4) i++;
  return ramp[Math.min(ramp.length - 1, i)];
}

/** Steps 0..n for a smooth amount, flat, dithered only near each step (like the baked light). */
const step = (a: number, n: number, x: number, y: number) => Math.max(0, Math.min(n, Math.floor(a * n + (bayer(x, y) - 0.5) * 0.35 + 0.5)));

/** Ordered-dither coverage: true on a share `a` (0..1) of pixels. */
const dot = (x: number, y: number, a: number) => bayer(x, y) < a;

// ================================================================ Titan, three times

/** The vistas are VISTA_W x VISTA_H world units, drawn at one pixel per two units. */
export const VISTA_W = 704;
export const VISTA_H = 396;
const VS = 2;

interface Look {
  skyTop: string; skyLow: string; sun: string | null; far: string; mid: string; midDark: string;
  ground: string; groundDark: string; water: string | null; haze: number; leaf: number;
}

const LOOKS: Look[] = [
  // Long ago: blue sky, green hills, a full river.
  { skyTop: '#5f97c9', skyLow: '#cfe3e6', sun: '#fff6d8', far: '#8fb3c2', mid: '#5f9a4a', midDark: '#3f7438', ground: '#6aa34c', groundDark: '#3f7a36', water: '#7fbfd8', haze: 0.12, leaf: 1 },
  // The dust: a yellow sky, the green going brown, the river shrinking.
  { skyTop: '#a8976e', skyLow: '#e0cf9e', sun: '#f6e2a8', far: '#b0a07c', mid: '#8c8650', midDark: '#6a6038', ground: '#a8875a', groundDark: '#7a5d3c', water: '#8a9a8a', haze: 0.3, leaf: 0.4 },
  // The grey years: no sun, no green, the river gone.
  { skyTop: '#4a4d52', skyLow: '#8d8f8e', sun: null, far: '#6f706f', mid: '#6b675e', midDark: '#4d4a44', ground: '#7d776c', groundDark: '#55514a', water: null, haze: 0.4, leaf: 0 },
];

/** The same valley at three moments. Stage 2 adds Gorr's workshop on the near hill. */
export function vista(stage: 0 | 1 | 2): PixelCanvas {
  const W = VISTA_W / VS, H = VISTA_H / VS;
  const p = new PixelCanvas(W, H);
  const L = LOOKS[stage];
  const r = rng(7 + stage);
  // Geometry is written in world units; px/py are pixels.
  const X = (px: number) => px * VS + 1;
  const horizon = 140;
  const set = (px: number, py: number, c: string) => p.set(px, py, c);
  const get = (px: number, py: number) => p.data[py * W + px];

  // ---- Sky in flat bands.
  const skyRamp = [0, 1, 2, 3, 4].map((k) => mx(L.skyTop, L.skyLow, k / 4));
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) set(px, py, band(skyRamp, (py * VS) / (horizon + 20), px, py));
  if (L.sun) {
    const sx = 260, sy = 35, rad = stage ? 8 : 6;
    for (let py = 0; py < 80; py++)
      for (let px = 180; px < 340; px++) {
        const d = Math.hypot(px - sx, py - sy);
        const base = skyRamp[Math.min(4, Math.floor((py * VS) / (horizon + 20) * 4))];
        if (d <= rad) set(px, py, stage ? mx(L.sun, base, 0.3) : L.sun);
        else if (d <= rad + 3) set(px, py, mx(base, L.sun, stage ? 0.35 : 0.55));
        else if (d <= rad + 9 && dot(px, py, 0.5)) set(px, py, mx(base, L.sun, 0.25));
      }
  }
  // Clouds: white heaps long ago, long smears of dust later.
  const cloud = stage === 0 ? '#ffffff' : stage === 1 ? '#d9c08a' : '#6b6d70';
  for (let i = 0; i < 12; i++) {
    const cx = r() * W, cy = 10 + r() * 50, w = 25 + r() * 50;
    for (let k = 0; k < 6; k++) {
      const x0 = cx + (r() - 0.5) * w, y0 = cy + (r() - 0.5) * (stage ? 3 : 6);
      const rx = 8 + r() * 12, ry = stage ? 1.5 + r() * 2 : 3.5 + r() * 3.5;
      for (let y = Math.floor(-ry); y <= ry; y++)
        for (let x = Math.floor(-rx); x <= rx; x++) {
          const e = (x * x) / (rx * rx) + (y * y) / (ry * ry);
          if (e > 1) continue;
          const px = Math.round(x0 + x), py = Math.round(y0 + y);
          if (px < 0 || py < 0 || px >= W || py >= H) continue;
          const sky = band(skyRamp, (py * VS) / (horizon + 20), px, py);
          // Dense at the heart, dithered toward the edge; the underside is shaded.
          if (e > 0.6 && !dot(px, py, (1 - e) / 0.4)) continue;
          const under = y > ry * 0.35;
          set(px, py, mx(sky, cloud, stage === 0 ? (under ? 0.45 : 0.8) : under ? 0.3 : 0.5));
        }
    }
  }

  // ---- Far mountains, two ranges, pale with distance, lit along the ridge.
  const ridge = (base: number, amp: number, freq: number, seed: number) => (x: number) =>
    base - Math.abs(fbm2(x * freq, 0.5, 4, seed)) * amp - fbm2(x * freq * 3, 2.1, 2, seed + 9) * amp * 0.25;
  const range = (f: (x: number) => number, ramp: string[], depth: number, lit: string) => {
    for (let px = 0; px < W; px++) {
      const top = Math.round(f(X(px)) / VS);
      for (let py = Math.max(0, top); py < H; py++) set(px, py, py === top ? lit : band(ramp, (py - top) / depth, px, py));
    }
  };
  const far1 = mx(L.far, L.skyLow, 0.45), far2 = mx(L.far, L.skyLow, 0.65);
  range(ridge(120, 80, 0.006, 3), [far1, mx(far1, far2, 0.5), far2], 40, mx(far1, '#ffffff', 0.25));
  const near1 = mx(L.far, L.midDark, 0.3), near2 = mx(L.far, L.skyLow, 0.4);
  range(ridge(138, 50, 0.009, 11), [near1, mx(near1, near2, 0.5), near2], 30, mx(near1, '#ffffff', 0.2));

  // ---- The plain and the mid hills.
  const plain = [mx(L.mid, L.skyLow, 0.35), mx(L.mid, L.skyLow, 0.15), L.mid, mx(L.mid, L.ground, 0.5), L.ground];
  for (let py = horizon / VS; py < H; py++) for (let px = 0; px < W; px++) set(px, py, band(plain, (py * VS - horizon) / (VISTA_H - horizon), px, py));
  const hills = ridge(170, 28, 0.012, 21);
  range(hills, [mx(L.mid, L.skyLow, 0.15), L.mid, L.midDark], 30, mx(L.mid, '#ffffff', 0.15));

  // ---- The river, wide and bright long ago, then thin, then a dry scar.
  const river = (py: number) => {
    const y = py * VS, t = (y - 170) / ((VISTA_H - 170) * 1.02);
    return { t, x: (380 - t * 230 + Math.sin(t * 5.2) * 50 * t) / VS, w: (0.15 + Math.max(0, t) ** 1.3 * 1.6) / VS };
  };
  for (let py = Math.ceil(170 / VS); py < H; py++) {
    const { t, x, w } = river(py);
    if (t < 0) continue;
    for (let px = Math.floor(x - 40); px < x + 40; px++) {
      if (px < 0 || px >= W) continue;
      const d = Math.abs(px - x);
      if (L.water) {
        const half = (stage === 0 ? 26 : 12) * w;
        if (d < half) set(px, py, (px * 7 + py * 13) % 31 === 0 ? mx(L.water, '#ffffff', 0.5) : band([mx(L.water, L.skyLow, 0.5), L.water], t * 1.4, px, py));
        else if (d < half + 2) set(px, py, mx(L.groundDark, L.ground, 0.3));
      } else if (d < 16 * w) {
        set(px, py, (px * 5 + py * 11) % 13 === 0 ? '#35322d' : mx(L.ground, '#3d3a35', 0.35));
      }
    }
  }

  // ---- Woods on the hills: green crowns, then thinning brown ones, then bare sticks.
  const trees: [number, number, number][] = [];
  for (let i = 0; i < 170; i++) {
    const x = r() * VISTA_W, y = hills(x) + 4 + r() * 60, s = 3 + (y - horizon) * 0.05 + r() * 2;
    if (x > 560 && stage === 2) continue;
    trees.push([x / VS, y / VS, s / VS]);
  }
  trees.sort((a, b) => a[1] - b[1]);
  const leaf = stage === 0 ? ['#9bcb6c', '#4d8a40', '#2a5430'] : ['#a8a05a', '#7d7440', '#4e4626'];
  for (const [x, y, s] of trees) {
    const alive = r() < L.leaf;
    const bx = Math.round(x), by = Math.round(y);
    set(bx, by, mx(L.groundDark, '#000000', 0.2)); set(bx + 1, by, mx(L.groundDark, '#000000', 0.2));
    if (alive) {
      const rx = Math.max(1, Math.round(s)), ry = Math.max(1, Math.round(s * 1.15));
      const cy = by - ry;
      for (let j = -ry; j <= ry; j++)
        for (let i = -rx; i <= rx; i++) {
          const e = (i * i) / (rx * rx + 0.5) + (j * j) / (ry * ry + 0.5);
          if (e > 1) continue;
          const lit = -i - j;
          set(bx + i, cy + j, e > 0.7 && lit < 0 ? leaf[2] : lit > rx * 0.6 ? leaf[0] : leaf[1]);
        }
    } else {
      const col = stage === 2 ? '#3f3c37' : '#5a4632';
      const h = Math.max(2, Math.round(s * 2.2));
      for (let k = 0; k < h; k++) set(bx, by - k, col);
      set(bx - 1, by - h + 1, col); set(bx + 1, by - h + 2, col);
    }
  }

  // ---- A town across the river.
  const houses: [number, number, number][] = [];
  for (let i = 0; i < 16; i++) houses.push([(440 + r() * 110) / VS, (180 + r() * 22) / VS, Math.round((5 + r() * 3) / VS) + 1]);
  houses.sort((a, b) => a[1] - b[1]);
  for (const [hx, hy, s] of houses) {
    const x = Math.round(hx), y = Math.round(hy);
    const wall = stage === 2 ? '#8a857b' : '#e6d8bd', roof = stage === 0 ? '#b0583f' : stage === 1 ? '#946048' : '#5b5550';
    for (let j = 0; j < s; j++) for (let i = -s; i < s; i++) set(x + i, y - 1 - j, i >= Math.ceil(s / 3) ? mx(wall, '#000000', 0.25) : wall);
    for (let j = 0; j <= s; j++) for (let i = -s - 1 + j; i <= s - j; i++) set(x + i, y - 1 - s - j, j === 0 ? mx(roof, '#000000', 0.3) : roof);
    if (stage === 2 && r() < 0.3) set(x - 1, y - 2, '#ffd98a');
    set(x - s, y, mx(L.groundDark, '#000000', 0.2));
  }
  if (stage === 2) {
    // Chimneys of the works, smoking.
    for (const [x, h] of [[528, 52], [544, 64]] as const) {
      const cx = Math.round(x / VS), top = Math.round((198 - h) / VS);
      for (let py = top; py < 99; py++) { set(cx, py, '#5a5754'); set(cx + 1, py, '#3e3c3a'); set(cx + 2, py, '#3e3c3a'); }
      // Smoke that rises, spreads and leans away on the wind, pale against the sky.
      for (let k = 0; k < 10; k++) {
        const sx = (x + 2 + k * 5 + Math.sin(k * 1.3) * 3) / VS, sy = (198 - h - 4 - k * 9) / VS, rad = (4 + k * 2.2) / VS;
        for (let py = Math.floor(sy - rad); py <= sy + rad; py++)
          for (let px = Math.floor(sx - rad); px <= sx + rad; px++) {
            if (px < 0 || py < 0 || px >= W || py >= H) continue;
            const e = Math.hypot(px - sx, py - sy) / rad;
            const thick = (1 - k / 12) * (1 - e * e);
            if (e >= 1 || thick < 0.2 || (thick < 0.4 && !dot(px, py, (thick - 0.2) / 0.2))) continue;
            set(px, py, (px - sx) + (py - sy) < -rad * 0.3 ? '#5e5f62' : '#4a4b4e');
          }
      }
    }
  }

  // ---- The foreground bank.
  const near = (x: number) => 250 + fbm2(x * 0.01, 4.4, 3, 40) * 14;
  for (let px = 0; px < W; px++) {
    const top = Math.round(near(X(px)) / VS);
    for (let py = top; py < H; py++)
      set(px, py, py === top ? mx(L.ground, '#ffffff', 0.15) : band([L.ground, mx(L.ground, L.groundDark, 0.5), L.groundDark], (py - top) / (H - top), px, py));
  }
  const nearTop = (px: number) => Math.round(near(X(px)) / VS);
  if (stage === 0) {
    // Tufts of long grass and flowers.
    const blades = ['#9bcb6c', '#70a94f', '#3f7a36'];
    for (let i = 0; i < 700; i++) {
      const px = Math.floor(r() * W), top = nearTop(px), py = top + 1 + Math.floor(r() * (H - top));
      const h = 2 + Math.floor(r() * 3);
      const c = blades[Math.floor(r() * 3)];
      for (let k = 0; k < h; k++) set(px + (k === h - 1 && r() < 0.5 ? 1 : 0), py - k, c);
    }
    for (let i = 0; i < 90; i++) {
      const px = Math.floor(r() * W), top = nearTop(px), py = top + 2 + Math.floor(r() * (H - top));
      set(px, py, ['#f4e4a0', '#f2f0ea', '#e8a0b0', '#b0b8f0'][i % 4]);
    }
  } else {
    // Cracked ground and a few dead tufts.
    const crack = stage === 1 ? '#5a4028' : '#3e3b35';
    for (let i = 0; i < 45; i++) {
      let px = r() * W;
      let py = nearTop(Math.floor(px)) + 2 + r() * 20;
      for (let k = 0; k < 6; k++) {
        const nx = px + (r() - 0.5) * 10, ny = py + (r() - 0.3) * 4;
        p.line(Math.round(px), Math.round(py), Math.round(nx), Math.round(ny), crack);
        px = nx; py = ny;
      }
    }
    const tuft = stage === 1 ? '#8a7a48' : '#6a665e';
    for (let i = 0; i < 120; i++) {
      const px = Math.floor(r() * W), top = nearTop(px), py = top + 1 + Math.floor(r() * (H - top));
      set(px, py, tuft); set(px, py - 1, tuft);
    }
  }

  // ---- Dust coming up out of the ground.
  if (stage >= 1) {
    const vents: [number, number][] = stage === 1
      ? [[90, 272], [250, 200], [610, 206], [330, 282], [470, 238]]
      : [[60, 268], [200, 192], [300, 280], [420, 218], [660, 284], [120, 206]];
    const col = stage === 1 ? '#c8ad78' : '#8b8679';
    for (const [vx, vy] of vents) {
      const cx = Math.round(vx / VS), cy = Math.round(vy / VS);
      for (let i = -3; i <= 3; i++) set(cx + i, cy, '#2a2018');
      set(cx - 2, cy - 1, '#2a2018'); set(cx + 2, cy + 1, '#2a2018');
      // A stack of lumpy puffs, each bigger than the last, leaning on the wind and thinning as they rise.
      let px0 = cx, py0 = cy;
      for (let k = 0; k < 7; k++) {
        const rad = 2 + k * 1.7;
        px0 += 0.6 + k * 0.7;
        py0 -= k === 0 ? 1 : rad * 1.25;
        const cover = k < 4 ? 1 : k === 4 ? 0.6 : k === 5 ? 0.4 : 0.25;
        for (let py = Math.floor(py0 - rad - 2); py <= py0 + rad + 2; py++)
          for (let px = Math.floor(px0 - rad - 2); px <= px0 + rad + 2; px++) {
            if (px < 0 || py < 0 || px >= W || py >= H) continue;
            const e = Math.hypot(px - px0, (py - py0) * 1.1) / rad + fbm2(px * 0.35, py * 0.35, 2, vx) * 0.35;
            if (e >= 1 || (cover < 1 && !dot(px, py, cover))) continue;
            const lit = (px - px0) + (py - py0) < -rad * 0.5;
            set(px, py, lit ? mx(col, '#ffffff', 0.2) : py - py0 > rad * 0.45 ? mx(col, L.groundDark, 0.35) : col);
          }
      }
    }
  }

  // ---- Gorr's workshop on the near hill: the one lit window.
  if (stage === 2) {
    const hill = (x: number) => 232 - Math.sin(((x - 560) / 160) * Math.PI) * 24;
    for (let px = Math.floor(540 / VS); px < W; px++) {
      const top = Math.round(hill(X(px)) / VS), bank = Math.round(near(X(px)) / VS);
      if (top >= bank) continue;
      // The hill is the near bank rising: same ground, a lit crest, shade on its far slope.
      for (let py = top; py < bank; py++) set(px, py, py === top ? mx(L.ground, '#ffffff', 0.15) : band([L.ground, mx(L.ground, L.groundDark, 0.5)], (py - top) / 30, px, py));
    }
    const bx = 305, by = Math.round(hill(610) / VS) + 1;
    // The house: lit wall on the left, shaded on the right, a dark roof.
    for (let j = 1; j <= 18; j++) for (let i = -11; i < 11; i++) set(bx + i, by - j, i >= 3 ? '#4a4844' : i === -11 ? '#77736b' : '#5c5a55');
    for (let j = 0; j < 9; j++) for (let i = -13 + j; i <= 12 - j; i++) set(bx + i, by - 18 - j, j === 0 ? '#2a2725' : i < 0 ? '#45403c' : '#3a3634');
    // A round tower with a mast and its stays.
    for (let j = 0; j < 29; j++) for (let i = -17; i < -10; i++) set(bx + i, by - j, i === -17 ? '#7a776f' : i > -13 ? '#45433e' : '#5a5751');
    // Its rounded cap.
    for (let i = -18; i <= -10; i++) set(bx + i, by - 29, i < -14 ? '#8a877f' : '#6a675f');
    for (let i = -16; i <= -12; i++) set(bx + i, by - 30, '#8a877f');
    for (let j = 31; j < 48; j++) set(bx - 14, by - j, '#2e2c29');
    p.line(bx - 14, by - 45, bx - 20, by - 30, '#2e2c29');
    p.line(bx - 14, by - 45, bx - 7, by - 30, '#2e2c29');
    // The window and its warm light on the night around it.
    const wx = bx - 6, wy = by - 10;
    for (let py = wy - 18; py <= wy + 14; py++)
      for (let px = wx - 22; px <= wx + 20; px++) {
        const d = Math.hypot(px - wx, (py - wy) * 1.2);
        if (d < 20 && get(px, py) && dot(px, py, d < 9 ? 0.6 : 0.3 * (1 - d / 20))) set(px, py, mx('#4d4a44', GLOW, d < 9 ? 0.4 : 0.25));
      }
    for (let j = -3; j < 3; j++) for (let i = -3; i < 2; i++) set(wx + i, wy + j, '#ffd98a');
    for (let j = -3; j < 3; j++) set(wx - 1, wy + j, '#c8923e');
    for (let i = -3; i < 2; i++) set(wx + i, wy, '#c8923e');
    for (let i = -4; i < 3; i++) { set(wx + i, wy - 4, '#2e2c29'); set(wx + i, wy + 3, '#77736b'); }
  }

  // ---- Haze toward the horizon, thick in the dust years.
  for (let py = 0; py < H; py++) {
    const y = py * VS;
    const a = y < horizon - 60 ? 0 : y < horizon + 10 ? ((y - horizon + 60) / 70) * L.haze : L.haze * (1 - ((y - horizon - 10) / (VISTA_H - horizon)) * 0.7);
    if (a <= 0.02) continue;
    for (let px = 0; px < W; px++) {
      const q = step(a, 4, px, py) / 4;
      if (q <= 0) continue;
      const v = p.data[py * W + px];
      if (!v) continue;
      const hex = '#' + [v & 255, (v >> 8) & 255, (v >> 16) & 255].map((n) => n.toString(16).padStart(2, '0')).join('');
      set(px, py, mx(hex, L.skyLow, q * 0.8));
    }
  }
  return p;
}

// ================================================================ the workshop

export const LAB_W = 352;
export const LAB_H = 224;
/** The back wall's face runs from the top down to here; the floor starts below. */
export const LAB_WALL = 64;

/** The room's tiles: stone walls all round (the back wall four tiles deep), a plank floor, the door at the bottom. */
const LAB_ROWS = [
  ...Array(4).fill('S'.repeat(22)),
  ...Array(9).fill('S' + 'P'.repeat(20) + 'S'),
  'S'.repeat(10) + 'PP' + 'S'.repeat(10),
];

/** Lights in the room: the bench lamp, the stove, and the faint window. */
export const LAB_LIGHTS = [{ x: 92, y: 84, r: 200 }, { x: 322, y: 146, r: 96 }, { x: 176, y: 40, r: 60 }];

/**
 * The workshop: walls and floor baked like the prologue's houses (same stone,
 * planks and lamplight), then the tall back wall drawn over them by hand,
 * with the arched window, shelves of jars and books, and the chalkboard.
 */
export function labRoom(): BakedMap {
  const baked = bakeMap({
    rows: LAB_ROWS, legend: { S: 'ruin', P: 'plank' }, under: 'plank', seed: 91,
    lights: LAB_LIGHTS, dark: 2, burnt: false,
  });
  const p = baked.canvas;
  const dimCache = new Map<string, string>();
  const put = (x: number, y: number, hex: string) => {
    const lvl = baked.shade(x, y);
    const k = hex + lvl;
    let v = dimCache.get(k);
    if (!v) { v = lvl ? mix(hex, '#0c0d10', [0, 0.38, 0.62, 0.84][lvl]) : hex; dimCache.set(k, v); }
    p.set(x, y, v);
  };
  const rect = (x: number, y: number, w: number, h: number, c: string) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c); };
  const r = rng(91);

  // ---- A worn rug in the middle, and papers dropped on the floor.
  for (let y = 140; y < 190; y++)
    for (let x = 120; x < 232; x++) {
      const edge = x === 120 || x === 231 || y === 140 || y === 189;
      const border = x === 124 || x === 227 || y === 144 || y === 185;
      const zig = Math.abs(((x - 128) % 16) - 8) === Math.abs(y - 165) % 16 && y > 148 && y < 182 && x > 128 && x < 224;
      put(x, y, edge ? '#3e2630' : border || zig ? '#c9a76a' : (x + y) % 7 === 0 ? '#54333f' : '#5e3a48');
    }
  for (let i = 0; i < 9; i++) {
    const x = Math.round(70 + r() * 220), y = Math.round(120 + r() * 80);
    if (x > 112 && x < 240 && y > 134 && y < 196) continue;
    rect(x + 1, y + 1, 9, 6, '#3c2e23');
    rect(x, y, 9, 6, '#e6ddc8');
    for (let k = 0; k < 3; k++) rect(x + 1, y + 1 + k * 2, 5 + Math.floor(r() * 3), 1, '#8a8070');
  }

  // ---- The back wall: dressed stone in courses, darker toward the top.
  for (let y = 0; y < LAB_WALL; y++)
    for (let x = 16; x < LAB_W - 16; x++) {
      const course = Math.floor(y / 8), off = (course % 2) * 10;
      const bx = Math.floor((x + off) / 20), ex = (x + off) % 20, ey = y % 8;
      const tone = ((bx * 7 + course * 13) % 5) / 5;
      const c = ey === 7 || ex === 0 ? STONE[3] : ey === 0 || ex === 1 ? STONE[0] : tone > 0.55 ? STONE[2] : STONE[1];
      put(x, y, c);
    }
  // Skirting where wall meets floor.
  rect(16, LAB_WALL - 4, LAB_W - 32, 1, WOOD[1]);
  rect(16, LAB_WALL - 3, LAB_W - 32, 3, WOOD[3]);

  // ---- The big arched window: a grey night sky with dust, no stars, and the town below.
  const wx = 150, wy = 8, ww = 52, wh = 46, arch = 26;
  const inArch = (x: number, y: number, grow: number) => {
    if (x < wx - grow || x >= wx + ww + grow || y >= wy + wh + grow) return false;
    if (y >= wy + arch) return y >= wy - grow;
    return Math.hypot(x + 0.5 - (wx + ww / 2), y + 0.5 - (wy + arch)) <= arch + grow;
  };
  for (let y = 0; y < LAB_WALL; y++)
    for (let x = wx - 5; x < wx + ww + 5; x++) {
      if (inArch(x, y, 0)) {
        const t = (y - wy) / wh;
        let c = band(['#2c3036', '#363a3f', '#43474a', '#575a5c'], t, x, y);
        if (fbm2(x * 0.08, y * 0.1, 2, 5) > 0.2 && dot(x, y, 0.5)) c = mx(c, '#8c887c', 0.3);
        put(x, y, c);
      } else if (inArch(x, y, 3)) put(x, y, inArch(x - 1, y - 1, 3) && inArch(x, y, 2) ? WOOD[2] : WOOD[1]);
      else if (inArch(x - 2, y - 2, 3)) put(x, y, STONE[3]); // shadow on the wall
    }
  // Rooftops of the town far below, two windows still lit.
  for (let x = wx; x < wx + ww; x += 7) {
    const h = 3 + Math.floor(r() * 6);
    rect(x, wy + wh - h, 6, h, '#25272a');
    rect(x + 1, wy + wh - h - 1, 4, 1, '#25272a');
  }
  put(wx + 12, wy + wh - 2, '#e8c27a'); put(wx + 33, wy + wh - 4, '#e8c27a');
  // Mullions and the sill.
  for (let y = wy; y < wy + wh; y++) if (inArch(wx + ww / 2, y, 0)) { put(wx + ww / 2 - 1, y, WOOD[2]); put(wx + ww / 2, y, WOOD[3]); }
  for (let x = wx; x < wx + ww; x++) { put(x, wy + 26, WOOD[2]); put(x, wy + 27, WOOD[3]); }
  rect(wx - 5, wy + wh + 2, ww + 10, 1, WOOD[0]);
  rect(wx - 5, wy + wh + 3, ww + 10, 2, WOOD[1]);
  rect(wx - 4, wy + wh + 5, ww + 8, 1, STONE[3]);

  // ---- Shelves of jars and books on the left.
  for (const sy of [18, 36]) {
    rect(24, sy, 90, 1, WOOD[0]); rect(24, sy + 1, 90, 2, WOOD[2]); rect(25, sy + 3, 90, 1, STONE[3]);
    let x = 27;
    while (x < 108) {
      if (r() < 0.5) {
        const h = 6 + Math.floor(r() * 5), w = 2 + Math.floor(r() * 2);
        const col = ['#6a4a3a', '#3e5a4a', '#5a4a6a', '#7a6a3a', '#4a5a6e'][Math.floor(r() * 5)];
        rect(x, sy - h, w, h, col);
        rect(x, sy - h, 1, h, mx(col, '#ffffff', 0.25));
        rect(x, sy - h + 2, w, 1, mx(col, '#e8d8a0', 0.5));
        x += w + (r() < 0.3 ? 1 : 0);
      } else {
        const h = 5 + Math.floor(r() * 3), w = 4 + Math.floor(r() * 2);
        const glass = ['#7aa898', '#b0a06a', '#8890b0', '#98b888'][Math.floor(r() * 4)];
        rect(x, sy - h, w, h, glass);
        rect(x, sy - h + 2, w, h - 2, mx(glass, '#2a2a2a', 0.25));
        rect(x + 1, sy - h + 1, 1, h - 2, mx(glass, '#ffffff', 0.5));
        rect(x + 1, sy - h - 1, w - 2, 1, '#6a5040');
        x += w + 1;
      }
    }
  }

  // ---- The chalkboard: Titan as a circle with seven marks, and sums all round it.
  const cx = 236, cy = 6, cw = 92, ch = 46;
  rect(cx - 2, cy - 2, cw + 4, ch + 4, WOOD[1]);
  rect(cx - 2, cy + ch + 1, cw + 4, 1, WOOD[3]);
  rect(cx + cw + 1, cy - 2, 1, ch + 4, WOOD[3]);
  rect(cx - 2, cy - 2, cw + 4, 1, WOOD[0]);
  rect(cx + 1, cy + ch + 3, cw + 2, 1, STONE[3]);
  rect(cx, cy, cw, ch, '#2d3a34');
  for (let y = cy; y < cy + ch; y++) for (let x = cx; x < cx + cw; x++) if (fbm2(x * 0.1, y * 0.2, 2, 8) > 0.3 && dot(x, y, 0.35)) put(x, y, '#34433c');
  const chalk = '#d8d8cc', chalkDim = '#93a098';
  const ox = cx + 30, oy = cy + 23;
  for (let a = 0; a < Math.PI * 2; a += 0.03) put(Math.round(ox + Math.cos(a) * 16), Math.round(oy + Math.sin(a) * 16), chalk);
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i / 7) * Math.PI * 2;
    const x = Math.round(ox + Math.cos(a) * 16), y = Math.round(oy + Math.sin(a) * 16);
    // A spoke from the middle, and a small ring where each stone goes.
    for (let k = 0; k <= 16; k++) put(Math.round(ox + ((x - ox) * k) / 16), Math.round(oy + ((y - oy) * k) / 16), chalkDim);
    for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) put(x + dx, y + dy, chalk);
    put(x, y, '#2d3a34');
  }
  for (let i = 0; i < 9; i++) {
    const y = cy + 5 + i * 4;
    let x = cx + 54;
    const end = cx + cw - 4 - Math.floor(r() * 12);
    while (x < end) {
      const len = 2 + Math.floor(r() * 4);
      for (let k = 0; k < len && x + k < end; k++) put(x + k, y + (r() < 0.2 ? -1 : 0), chalk);
      x += len + 1 + Math.floor(r() * 2);
    }
  }
  rect(cx + 4, cy + ch - 2, 6, 1, chalk);
  return baked;
}

// ---- Props. Each is drawn, outlined, then given its light where it glows.

/** Soft light around a glowing point: dithered pixels of the glow colour, thinning outward. */
function halo(p: PixelCanvas, cx: number, cy: number, rad: number, col: string, strength: number): void {
  for (let y = Math.floor(cy - rad); y <= cy + rad; y++)
    for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
      const d = Math.hypot(x - cx, y - cy) / rad;
      if (d >= 1 || p.has(x, y)) continue;
      if (dot(x, y, strength * (1 - d))) p.set(x, y, col, 110);
    }
}

/** Gorr's bench: tools, the journal, a brass lamp (frames flicker). */
export function bench(frame: number): PixelCanvas {
  const p = new PixelCanvas(72, 40);
  // Legs and the shelf below with a stone and two boxes on it.
  for (const x of [5, 64]) { p.rect(x, 18, 3, 21, WOOD[2]); p.rect(x + 2, 18, 1, 21, WOOD[3]); }
  p.rect(6, 30, 60, 1, WOOD[1]); p.rect(6, 31, 60, 1, WOOD[3]);
  p.ellipse(18, 28, 4, 2, IRON[1]); p.rect(16, 27, 3, 1, IRON[0]); p.rect(18, 29, 4, 1, IRON[2]);
  p.rect(36, 25, 10, 5, '#6a5a40'); p.rect(36, 25, 10, 1, '#8a7a58'); p.rect(48, 26, 8, 4, '#5a4a34'); p.rect(48, 26, 8, 1, '#7a6a4c');
  // The top: a lit edge, the grain, a dark front.
  p.rect(1, 10, 70, 1, WOOD[0]);
  p.rect(1, 11, 70, 8, WOOD[1]);
  for (let x = 3; x < 70; x += 9) p.rect(x, 13 + (x % 3), 4, 1, WOOD[2]);
  p.rect(1, 19, 70, 2, WOOD[2]); p.rect(1, 21, 70, 1, WOOD[3]);
  // The open journal.
  p.rect(25, 11, 21, 6, '#3c2e23');
  p.rect(25, 9, 10, 7, '#efe6d0'); p.rect(36, 9, 10, 7, '#e2d8c0');
  p.rect(35, 9, 1, 7, '#7a4a2a');
  for (let k = 0; k < 3; k++) { p.rect(26, 10 + k * 2, 7 - (k % 2) * 2, 1, '#8a7e6e'); p.rect(37, 10 + k * 2, 6 - (k === 1 ? 2 : 0), 1, '#8a7e6e'); }
  // Tools: calipers, a lens, a little hammer.
  p.line(52, 16, 56, 10, '#b8b2a4'); p.line(56, 10, 60, 16, '#b8b2a4');
  p.ellipse(14, 13, 2, 1, '#9ab0b4'); p.set(13, 12, '#d8e8e8'); p.set(16, 14, '#5a6e72');
  p.rect(62, 14, 7, 1, WOOD[2]); p.rect(66, 12, 2, 4, IRON[1]); p.set(66, 12, IRON[0]);
  // The lamp: brass stand and a glass globe.
  p.rect(5, 6, 2, 8, BRASS[2]); p.set(5, 6, BRASS[1]);
  p.rect(3, 14, 6, 1, BRASS[1]); p.rect(3, 15, 6, 1, BRASS[3]);
  p.ellipse(6, 4, 3, 3, frame ? '#f6d27a' : '#f2c66a');
  p.rect(5, 2, 2, 3, frame ? '#ffffff' : '#fff4cc');
  p.set(8, 6, '#b88634'); p.set(7, 7, '#b88634');
  p.rect(4, 0, 5, 1, '#6a4a22');
  p.outline(C.outline);
  halo(p, 6, 4, frame ? 12 : 10, GLOW, 0.55);
  return p;
}

/** The Engine, as a model on its stand: a brass ring with seven sockets, six of them lit. */
export function engineModel(frame: number): PixelCanvas {
  const p = new PixelCanvas(56, 52);
  // The base: a round wooden plinth seen from above, lit on top.
  p.ellipse(28, 45, 23, 5, '#4a3e2e');
  p.ellipse(28, 43, 23, 5, '#7a6a52');
  p.ellipse(26, 42, 16, 3, '#8a7a60');
  // Struts.
  for (const [x0, x1] of [[12, 20], [44, 36]] as const) { p.line(x0, 42, x1, 24, BRASS[2]); p.line(x0 + 1, 42, x1 + 1, 24, BRASS[3]); }
  p.rect(28, 30, 1, 13, BRASS[2]); p.rect(29, 30, 1, 13, BRASS[3]);
  // The ring, seen at an angle: dark inner edge, brass body, a highlight on the upper left.
  for (let y = 6; y < 40; y++)
    for (let x = 4; x < 52; x++) {
      const e = Math.hypot((x - 28) / 20, (y - 22) / 13);
      if (Math.abs(e - 1) > 0.085) continue;
      const upperLeft = x < 28 && y < 22 && (x - 28) / 20 + (y - 22) / 13 < -0.9;
      p.set(x, y, e < 0.95 ? BRASS[3] : upperLeft ? BRASS[0] : e > 1.05 ? BRASS[2] : BRASS[1]);
    }
  // The hub.
  p.ellipse(28, 22, 5, 4, BRASS[2]); p.ellipse(27, 21, 3, 2, BRASS[1]); p.set(26, 20, BRASS[0]); p.rect(28, 22, 2, 2, '#2a2016');
  // Seven sockets round the ring; the last one is empty.
  const sockets: [number, number][] = [];
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i / 7) * Math.PI * 2;
    const x = Math.round(28 + Math.cos(a) * 20), y = Math.round(22 + Math.sin(a) * 13);
    p.rect(x - 2, y - 1, 4, 3, BRASS[2]); p.rect(x - 2, y - 1, 4, 1, BRASS[1]);
    if (i < 6) {
      p.rect(x - 1, y - 1, 2, 2, TEAL[1]); p.set(x - 1, y - 1, frame ? '#ffffff' : TEAL[0]); p.set(x, y, TEAL[2]);
      sockets.push([x, y]);
    } else p.rect(x - 1, y - 1, 2, 2, '#1e1a14');
  }
  p.outline(C.outline);
  for (const [x, y] of sockets) halo(p, x - 0.5, y - 0.5, frame ? 6 : 5, '#96ecd6', 0.6);
  return p;
}

/** Yara's cot against the wall, with a blanket and a rag doll. */
export function cot(): PixelCanvas {
  const p = new PixelCanvas(30, 46);
  p.rect(1, 1, 28, 44, WOOD[2]);
  p.rect(1, 1, 28, 4, WOOD[1]); p.rect(1, 1, 28, 1, WOOD[0]);
  p.rect(28, 1, 1, 44, WOOD[3]);
  // Pillow.
  p.ellipse(15, 10, 9, 3, '#e2dac8'); p.rect(9, 8, 10, 2, '#f6f1e4'); p.rect(8, 12, 15, 1, '#b5ab98');
  // Blanket, folded at the top, with stripes.
  p.rect(3, 16, 24, 27, '#7a92a6');
  p.rect(3, 16, 24, 3, '#8fa6b8'); p.rect(3, 19, 24, 1, '#5a6f82');
  for (let y = 23; y < 42; y += 5) p.rect(4, y, 22, 1, '#a8b8c4');
  p.rect(3, 38, 24, 5, '#5a6f82');
  p.rect(26, 16, 1, 27, '#4a5d6e');
  // The rag doll.
  p.ellipse(21, 11, 2, 2, '#d8b090'); p.set(20, 10, '#f2d8b8'); p.set(20, 11, '#3a2a22'); p.set(22, 11, '#3a2a22');
  p.rect(19, 13, 5, 5, '#a8604f'); p.rect(19, 13, 1, 5, '#c47a66');
  return p.outline(C.outline);
}

/** Yara's low table, covered in green drawings. */
export function drawTable(): PixelCanvas {
  const p = new PixelCanvas(28, 18);
  for (const x of [3, 23]) { p.rect(x, 9, 2, 8, WOOD[2]); p.set(x + 1, 16, WOOD[3]); }
  p.rect(1, 3, 26, 1, WOOD[0]); p.rect(1, 4, 26, 5, WOOD[1]); p.rect(1, 9, 26, 2, WOOD[2]);
  for (const [x, y] of [[4, 3], [11, 4], [18, 3]] as const) {
    p.rect(x, y, 7, 5, '#efe8d6');
    p.rect(x, y + 3, 7, 1, '#6fae4a'); p.rect(x, y + 4, 7, 1, '#4d8a3a');
    p.rect(x + 1, y + 1, 2, 2, '#4d8a3a'); p.set(x + 1, y + 1, '#6fae4a');
    p.set(x + 5, y + 1, '#e8c860');
  }
  return p.outline(C.outline);
}

/** A tray of seven stones on a stand: six glow, one is dull and cold. */
export function stoneTray(frame: number): PixelCanvas {
  const p = new PixelCanvas(30, 26);
  p.rect(13, 11, 4, 13, WOOD[2]); p.rect(13, 11, 1, 13, WOOD[1]); p.rect(16, 11, 1, 13, WOOD[3]);
  p.ellipse(15, 24, 6, 1, WOOD[3]);
  p.rect(1, 4, 28, 8, '#3a2e26'); p.rect(1, 4, 28, 1, '#5a4a3e');
  p.rect(3, 6, 24, 4, '#5a2e2e'); p.rect(3, 6, 24, 1, '#3e1e1e');
  const lit: [number, number][] = [];
  for (let i = 0; i < 7; i++) {
    const x = 4 + Math.round(i * 3.5), y = 7;
    if (i < 6) {
      p.rect(x, y, 2, 2, TEAL[1]); p.set(x, y, frame ? '#ffffff' : TEAL[0]); p.set(x + 1, y + 1, TEAL[2]);
      lit.push([x, y]);
    } else { p.rect(x, y, 2, 2, '#6a6a66'); p.set(x, y, '#9a9a96'); p.set(x + 1, y + 1, '#3a3a38'); }
  }
  p.outline(C.outline);
  for (const [x, y] of lit) halo(p, x + 0.5, y + 0.5, frame ? 5 : 4, '#96ecd6', 0.5);
  return p;
}

/** A small cabinet with Yara's medicine bottles on top. */
export function cabinet(): PixelCanvas {
  const p = new PixelCanvas(26, 34);
  p.rect(1, 10, 24, 23, WOOD[1]);
  p.rect(1, 10, 24, 1, WOOD[0]); p.rect(1, 10, 1, 23, WOOD[0]); p.rect(24, 10, 1, 23, WOOD[2]); p.rect(1, 32, 24, 1, WOOD[3]);
  for (const x of [3, 14]) {
    p.rect(x, 13, 9, 1, WOOD[3]); p.rect(x, 13, 1, 17, WOOD[3]);
    p.rect(x, 29, 9, 1, WOOD[0]); p.rect(x + 8, 13, 1, 17, WOOD[0]);
  }
  p.rect(10, 20, 1, 2, BRASS[1]); p.rect(15, 20, 1, 2, BRASS[1]);
  for (const [x, h, col] of [[4, 7, '#8a5a3a'], [9, 5, '#a8c0b8'], [13, 8, '#6a4a3a'], [18, 6, '#8a5a3a']] as const) {
    p.rect(x, 10 - h, 4, h, col);
    p.rect(x, 10 - Math.ceil(h * 0.6), 4, 2, '#e6dcc6');
    p.rect(x + 1, 10 - h, 1, h - 1, mx(col, '#ffffff', 0.35));
    p.rect(x + 1, 9 - h, 2, 1, '#3a2a22');
  }
  return p.outline(C.outline);
}

/** The iron stove in the corner, glowing (two frames). */
export function stove(frame: number): PixelCanvas {
  const p = new PixelCanvas(26, 40);
  p.rect(10, 0, 5, 16, IRON[2]); p.rect(10, 0, 1, 16, IRON[1]); p.rect(14, 0, 1, 16, IRON[3]);
  p.ellipse(13, 26, 11, 11, IRON[2]);
  p.ellipse(11, 23, 7, 7, IRON[1]); p.rect(7, 18, 3, 2, IRON[0]);
  for (let y = 15; y < 38; y++) for (let x = 2; x < 25; x++) if (p.has(x, y) && (x - 13) + (y - 26) > 9) p.set(x, y, IRON[3]);
  p.rect(7, 24, 12, 8, '#1a1210');
  const flame = frame ? ['.o..o.o.o..', 'oyo.oyoyo.o', 'yyyoyyyyyoy', 'ywwyywwwyyy'] : ['..o.o..o.o.', '.oyoyo.oyo.', 'oyyyyyoyyyo', 'yywwwyywwyy'];
  flame.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') p.set(8 + i, 27 + j, c === 'o' ? '#c0603c' : c === 'y' ? '#dd9a4c' : '#efd08a'); }));
  p.rect(7, 23, 12, 1, IRON[0]);
  p.rect(4, 36, 3, 4, IRON[3]); p.rect(19, 36, 3, 4, IRON[3]);
  p.outline(C.outline);
  halo(p, 13, 31, frame ? 10 : 9, '#ffaa50', 0.5);
  return p;
}

/** Edwin's box: closed, then open with a stone far too bright. */
export function haleBox(open: number): PixelCanvas {
  const p = new PixelCanvas(20, 16);
  p.rect(2, 8, 16, 7, '#3a2428'); p.rect(2, 14, 16, 1, '#24161a'); p.rect(17, 8, 1, 7, '#24161a');
  p.rect(9, 10, 2, 2, BRASS[1]); p.set(9, 10, BRASS[0]);
  if (open) {
    p.rect(3, 3, 14, 4, '#4a2e34'); p.rect(3, 3, 14, 1, '#6a4048');
    p.rect(3, 7, 14, 3, '#5a2e3a');
    p.ellipse(10, 8, 3, 2, '#d8c8ff'); p.rect(9, 7, 2, 1, '#ffffff'); p.rect(9, 10, 3, 1, '#8a6ad8');
  } else {
    p.rect(1, 6, 18, 3, '#4a2e34'); p.rect(1, 6, 18, 1, '#6a4048');
  }
  p.outline(C.outline);
  if (open) halo(p, 10, 7, 9, '#dcc8ff', 0.7);
  return p;
}
