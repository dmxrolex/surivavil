import { PixelCanvas } from './pixel';
import { C } from './palette';
import { rng } from './noise';

// Green Hollow: the one place that stayed green. Living trees, rocks to break,
// soil to work, crops, and the small icons for the hotbar. Flat tones lit from
// the top-left, outlined, in the same muted ramps as the rest of the game.

const BARK = ['#9a6440', '#7a4a2e', '#5a3420', '#3e2316'] as const;
const LEAF = ['#9ccb6a', '#74ad50', '#548d45', '#3a6d3e', '#285236'] as const;
const LEAF_LINE = '#17301f';
const ROCK = ['#a8a196', '#8a8378', '#6d675e', '#504b45'] as const;
const SOIL = ['#8a6a4e', '#71553f', '#5a4331', '#3e2d21'] as const;
const WET = ['#4e4038', '#3d322c', '#2f2622', '#211a17'] as const;
const IRON = ['#cfcac0', '#a39e94', '#77736b', '#4f4c47'] as const;
const WOOD = ['#b8895c', '#8a6240', '#5f412a', '#3d2a1c'] as const;
const ORE = ['#d9a06a', '#b47a48', '#865632', '#5a3922'] as const;

/** A leafy tree: a trunk and a round crown built from clumps, each lit on its upper left. */
export function tree(v: number): PixelCanvas {
  const p = new PixelCanvas(48, 64);
  const r = rng(300 + v);
  // Trunk and roots.
  for (let y = 36; y < 61; y++) {
    const w = y > 56 ? 9 : 6;
    const x0 = 24 - Math.floor(w / 2);
    for (let i = 0; i < w; i++) p.set(x0 + i, y, i === 0 ? BARK[0] : i >= w - 2 ? BARK[3] : (y * 3 + i) % 7 === 0 ? BARK[2] : BARK[1]);
  }
  // Crown: overlapping clumps, darker at the bottom and right.
  const clumps: [number, number, number][] = [];
  for (let i = 0; i < 11; i++) {
    const a = r() * Math.PI * 2, d = r() * 11;
    clumps.push([24 + Math.cos(a) * d * 1.2, 24 + Math.sin(a) * d * 0.9, 8 + r() * 4]);
  }
  clumps.sort((a, b) => a[1] - b[1]);
  for (const [cx, cy, cr] of clumps)
    for (let y = Math.floor(cy - cr); y <= cy + cr; y++)
      for (let x = Math.floor(cx - cr); x <= cx + cr; x++) {
        const dx = (x - cx) / cr, dy = (y - cy) / cr;
        const d = dx * dx + dy * dy;
        if (d > 1 || y < 1 || y > 46) continue;
        const lit = -dx * 0.7 - dy * 0.8 + (1 - d) * 0.3 - (y - 20) * 0.02;
        p.set(x, y, lit > 0.75 ? LEAF[0] : lit > 0.25 ? LEAF[1] : lit > -0.25 ? LEAF[2] : lit > -0.7 ? LEAF[3] : LEAF[4]);
      }
  // A few leaf highlights and holes.
  for (let i = 0; i < 18; i++) {
    const x = 8 + Math.floor(r() * 32), y = 4 + Math.floor(r() * 34);
    if (p.has(x, y)) p.set(x, y, r() < 0.6 ? LEAF[0] : LEAF[3]);
  }
  return p.outline(LEAF_LINE);
}

/** What is left after the axe: a stump with rings. */
export function stump(): PixelCanvas {
  const p = new PixelCanvas(20, 14);
  p.rect(4, 5, 12, 6, BARK[1]); p.rect(4, 5, 1, 6, BARK[0]); p.rect(14, 5, 2, 6, BARK[3]);
  p.ellipse(10, 5, 6, 2, '#c9a472'); p.ellipse(10, 5, 3, 1, '#a8845a'); p.set(10, 5, '#8a6a46');
  p.rect(2, 10, 16, 2, BARK[2]);
  return p.outline(C.outline);
}

/** A young tree growing back where a stump was. */
export function sapling(): PixelCanvas {
  const p = new PixelCanvas(16, 22);
  p.rect(7, 10, 2, 11, BARK[1]);
  p.ellipse(8, 8, 6, 6, LEAF[2]); p.ellipse(7, 6, 4, 4, LEAF[1]); p.ellipse(6, 5, 2, 2, LEAF[0]);
  return p.outline(LEAF_LINE);
}

/** A field rock. Variant 1 has copper ore showing in it. */
export function rock(v: number): PixelCanvas {
  const p = new PixelCanvas(22, 18);
  const r = rng(400 + v);
  for (let y = 2; y < 17; y++)
    for (let x = 1; x < 21; x++) {
      const dx = (x - 11) / 10, dy = (y - 10) / 7.5;
      if (dx * dx + dy * dy > 1) continue;
      const lit = -dx * 0.8 - dy;
      p.set(x, y, lit > 0.6 ? ROCK[0] : lit > -0.1 ? ROCK[1] : lit > -0.7 ? ROCK[2] : ROCK[3]);
    }
  p.line(8, 5, 11, 10, ROCK[3]);
  if (v === 1) for (let i = 0; i < 6; i++) {
    const x = 5 + Math.floor(r() * 12), y = 6 + Math.floor(r() * 8);
    if (p.has(x, y)) { p.set(x, y, ORE[1]); p.set(x + 1, y, ORE[2]); p.set(x, y - 1, ORE[0]); }
  }
  return p.outline(C.outline);
}

/** One 16 px tile of worked soil, dry (0) or watered (1). */
export function soil(wet: number): PixelCanvas {
  const p = new PixelCanvas(16, 16);
  const ramp = wet ? WET : SOIL;
  for (let y = 1; y < 15; y++)
    for (let x = 1; x < 15; x++) {
      const row = Math.floor((y - 1) / 3);
      let c: string = ramp[1];
      if ((y - 1) % 3 === 0) c = ramp[0];
      if ((y - 1) % 3 === 2) c = ramp[2];
      if (x === 1 || y === 14 || x === 14) c = ramp[3];
      if ((x * 7 + row * 5) % 11 === 0) c = ramp[2];
      p.set(x, y, c);
    }
  // Wet soil catches a little light along the ridges.
  if (wet) for (const [x, y] of [[3, 1], [9, 4], [5, 7], [11, 10], [4, 13]] as const) p.set(x, y, '#6a7480');
  return p;
}

export type CropId = 'turnip' | 'potato';

/** Crop growth frames: 0 seed, 1 sprout, 2 young, 3 ready to pick. */
export function crop(id: CropId, stage: number): PixelCanvas {
  const p = new PixelCanvas(16, 20);
  const g = LEAF;
  if (stage === 0) {
    p.set(6, 15, '#c9b48a'); p.set(9, 14, '#c9b48a'); p.set(8, 16, '#a8946c');
    return p;
  }
  if (stage === 1) {
    p.line(8, 16, 8, 12, g[2]); p.set(7, 12, g[1]); p.set(9, 11, g[1]); p.set(6, 13, g[2]);
    return p.outline(C.outline);
  }
  const big = stage === 3;
  const leaves: [number, number, number, number][] = id === 'turnip'
    ? [[8, 15, 3, big ? 9 : 7], [5, 15, 6, big ? 7 : 5], [11, 15, 10, big ? 7 : 5]]
    : [[8, 15, 4, big ? 8 : 6], [4, 15, 7, big ? 6 : 5], [12, 15, 7, big ? 6 : 5], [6, 15, 2, big ? 4 : 0]];
  for (const [x0, y0, x1, len] of leaves) {
    if (!len) continue;
    const y1 = y0 - len;
    p.line(x0, y0, x1, y1, g[3]);
    p.ellipse(x1, y1 + 1, 2, 2, g[1]); p.set(x1 - 1, y1, g[0]);
  }
  if (big) {
    if (id === 'turnip') { p.ellipse(8, 16, 3, 2, '#e8dccb'); p.rect(6, 15, 3, 1, '#b48aa8'); p.set(7, 15, '#c9a0bb'); }
    else { p.ellipse(6, 17, 2, 1, '#b48a5c'); p.ellipse(10, 17, 2, 1, '#a07a4c'); }
  }
  return p.outline(C.outline);
}

// ---------------------------------------------------------------- icons (16 x 16)

export type ItemId =
  | 'axe' | 'pickaxe' | 'hoe' | 'can'
  | 'wood' | 'stone' | 'ore'
  | 'turnip-seeds' | 'potato-seeds' | 'turnip' | 'potato';

function icon(draw: (p: PixelCanvas) => void): PixelCanvas {
  const p = new PixelCanvas(16, 16);
  draw(p);
  return p.outline(C.outline);
}

const handle = (p: PixelCanvas) => { for (let i = 0; i < 10; i++) { p.set(4 + i, 13 - i, WOOD[1]); p.set(5 + i, 13 - i, WOOD[2]); } };

export const ICONS: Record<ItemId, () => PixelCanvas> = {
  axe: () => icon((p) => { handle(p); p.rect(9, 1, 5, 5, IRON[1]); p.rect(9, 1, 5, 1, IRON[0]); p.rect(13, 2, 1, 4, IRON[2]); }),
  pickaxe: () => icon((p) => { handle(p); for (let i = 0; i < 6; i++) { p.set(8 + i, 1 + Math.floor(i / 2), IRON[1]); p.set(14 - Math.floor(i / 2), 3 + i, IRON[2]); } p.set(13, 3, IRON[0]); }),
  hoe: () => icon((p) => { handle(p); p.rect(11, 2, 4, 2, IRON[1]); p.rect(14, 2, 1, 4, IRON[2]); }),
  can: () => icon((p) => {
    p.rect(3, 6, 8, 7, IRON[1]); p.rect(3, 6, 8, 1, IRON[0]); p.rect(9, 7, 2, 6, IRON[2]);
    p.line(11, 8, 14, 5, IRON[1]); p.set(14, 4, IRON[0]); p.rect(5, 3, 4, 1, IRON[2]); p.set(4, 4, IRON[2]); p.set(9, 4, IRON[2]);
  }),
  wood: () => icon((p) => { for (const y of [5, 9]) { p.rect(2, y, 12, 3, WOOD[1]); p.rect(2, y, 12, 1, WOOD[0]); p.ellipse(13, y + 1, 1, 1, '#d8b88a'); } }),
  stone: () => icon((p) => { p.ellipse(8, 9, 5, 4, ROCK[1]); p.ellipse(7, 8, 3, 2, ROCK[0]); p.rect(10, 10, 2, 2, ROCK[2]); }),
  ore: () => icon((p) => { p.ellipse(8, 9, 5, 4, ROCK[2]); p.rect(5, 7, 2, 2, ORE[0]); p.rect(9, 9, 3, 2, ORE[1]); p.set(8, 11, ORE[2]); }),
  'turnip-seeds': () => icon((p) => { p.rect(4, 3, 8, 10, '#d9cdb0'); p.rect(4, 3, 8, 2, '#b9ad90'); p.ellipse(8, 9, 2, 2, '#b48aa8'); p.set(8, 6, LEAF[1]); }),
  'potato-seeds': () => icon((p) => { p.rect(4, 3, 8, 10, '#d9cdb0'); p.rect(4, 3, 8, 2, '#b9ad90'); p.ellipse(8, 9, 2, 2, '#a07a4c'); p.set(8, 6, LEAF[1]); }),
  turnip: () => icon((p) => { p.ellipse(8, 10, 4, 4, '#e8dccb'); p.rect(5, 7, 6, 2, '#b48aa8'); p.set(8, 14, '#c9b9a6'); p.line(8, 6, 6, 2, LEAF[2]); p.line(8, 6, 10, 2, LEAF[1]); }),
  potato: () => icon((p) => { p.ellipse(8, 9, 5, 4, '#b48a5c'); p.ellipse(7, 8, 3, 2, '#c9a070'); p.set(10, 10, '#7a5a36'); p.set(6, 11, '#7a5a36'); }),
};

/** Where the tool will land: a rounded corner frame around one tile. */
export function cursor(): PixelCanvas {
  const p = new PixelCanvas(16, 16);
  const c = '#efe6d2';
  for (const [x, y] of [[0, 1], [1, 0], [0, 2], [2, 0], [15, 1], [14, 0], [15, 2], [13, 0], [0, 14], [1, 15], [0, 13], [2, 15], [15, 14], [14, 15], [15, 13], [13, 15]] as const) p.set(x, y, c, 220);
  return p;
}

/** A round bush of clumped leaves. */
export function bush(v: number): PixelCanvas {
  const p = new PixelCanvas(22, 17);
  const r = rng(700 + v);
  const clumps: [number, number, number][] = [[11, 10, 6], [6, 11, 4.5], [16, 11, 4.5], [9, 7, 4], [14, 7, 4]];
  for (const [cx, cy, cr] of clumps.map(([a, b, c]) => [a + (r() - 0.5) * 2, b, c] as [number, number, number]))
    for (let y = Math.floor(cy - cr); y <= cy + cr; y++)
      for (let x = Math.floor(cx - cr); x <= cx + cr; x++) {
        const dx = (x - cx) / cr, dy = (y - cy) / cr, d = dx * dx + dy * dy;
        if (d > 1 || y > 15) continue;
        const lit = -dx * 0.6 - dy * 0.9 + (1 - d) * 0.2;
        p.set(x, y, lit > 0.7 ? LEAF[0] : lit > 0.1 ? LEAF[1] : lit > -0.5 ? LEAF[2] : LEAF[3]);
      }
  for (let i = 0; i < 5; i++) { const x = 4 + Math.floor(r() * 14), y = 4 + Math.floor(r() * 7); if (p.has(x, y)) p.set(x, y, LEAF[0]); }
  if (v === 1) for (const [x, y] of [[7, 8], [13, 6], [15, 11]]) { p.set(x, y, '#d9566a'); p.set(x + 1, y, '#a83a4e'); }
  return p.outline(LEAF_LINE);
}

const ROOF = { ridge: '#7aa88e', light: '#5f8f78', base: '#457562', dark: '#2f5747', line: '#1f3a30' };
const TIMBER = { light: '#bd6a40', base: '#a4532f', dark: '#86422a', seam: '#5e2b19', shadow: '#4a2214' };
const GLASS = { frame: '#dcb47c', frameDark: '#a8804e', glass: '#3f5f78', shine: '#8fb0c8' };

/**
 * The cabin from outside: a shingled roof over timber walls, a chimney, two
 * windows and an open door. 200 x 156, drawn over the cabin's footprint; it
 * fades away when Jonas is inside. `door` is the door's left edge in local x.
 */
export function house(door: number): PixelCanvas {
  const W = 200, H = 156, ROOF_BOTTOM = 112;
  const p = new PixelCanvas(W, H);
  // Roof: rows of shingles, staggered, darker toward the eaves and at the ends.
  for (let y = 8; y < ROOF_BOTTOM; y++) {
    const row = Math.floor((y - 8) / 6), ry = (y - 8) % 6;
    for (let x = 0; x < W; x++) {
      const sx = (x + (row % 2) * 5) % 10;
      let c = ry === 0 ? ROOF.light : ry === 5 ? ROOF.line : sx === 0 ? ROOF.dark : ROOF.base;
      if (y < 13) c = y === 8 ? ROOF.line : ROOF.ridge;
      if ((x < 4 || x > W - 5) && c !== ROOF.line) c = ROOF.dark;
      if (y > ROOF_BOTTOM - 10 && c === ROOF.base && (x + y) % 3 === 0) c = ROOF.dark;
      p.set(x, y, c);
    }
  }
  for (let x = 0; x < W; x++) { p.set(x, ROOF_BOTTOM - 2, ROOF.line); p.set(x, ROOF_BOTTOM - 1, TIMBER.seam); }
  // Chimney over the hearth.
  for (let y = 0; y < 26; y++)
    for (let x = 44; x < 60; x++) {
      const edge = x === 44 || x === 59 || y === 0;
      const brick = (y % 4 === 3) || ((x + (Math.floor(y / 4) % 2) * 3) % 6 === 0);
      p.set(x, y, edge ? '#2a2420' : y < 3 ? '#9a9286' : brick ? '#5a524a' : x < 48 ? '#8a8276' : '#756d63');
    }
  // Timber wall: vertical boards under a band of shadow from the eaves.
  for (let y = ROOF_BOTTOM; y < H; y++)
    for (let x = 0; x < W; x++) {
      const bx = x % 8;
      let c = y < ROOF_BOTTOM + 4 ? TIMBER.shadow : bx === 0 ? TIMBER.seam : bx === 1 ? TIMBER.light : bx === 7 ? TIMBER.dark : TIMBER.base;
      if (y >= H - 5) c = y === H - 5 ? '#2e2a26' : (x + (y % 2) * 4) % 8 === 0 ? '#4e4842' : y === H - 4 ? '#8a8276' : '#6d665d';
      p.set(x, y, c);
    }
  // Windows with a cross bar and a glint.
  for (const wx of [26, 150])
    for (let y = 120; y < 142; y++)
      for (let x = wx; x < wx + 24; x++) {
        const fx = x - wx, fy = y - 120;
        const frame = fx < 2 || fx > 21 || fy < 2 || fy > 19 || fx === 11 || fx === 12 || fy === 10;
        let c = frame ? (fy > 19 || fx > 21 ? GLASS.frameDark : GLASS.frame) : GLASS.glass;
        if (!frame && (fx + fy) % 9 === 0 && fx < 11 && fy < 10) c = GLASS.shine;
        p.set(x, y, c);
      }
  // The open door.
  for (let y = 116; y < H - 4; y++)
    for (let x = door - 2; x < door + 18; x++) {
      const fx = x - door;
      const frame = fx < 0 || fx > 15 || y < 119;
      p.set(x, y, frame ? (fx < 0 ? GLASS.frame : TIMBER.seam) : y < 124 ? '#160d08' : '#24160f');
    }
  return p.outline('#1f140e');
}
