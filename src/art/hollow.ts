import { PixelCanvas } from './pixel';
import { C } from './palette';
import { rng } from './noise';

// Green Hollow: the one place that stayed green. Living trees, rocks to break,
// soil to work, crops, and the small icons for the hotbar. Flat tones lit from
// the top-left, outlined, in the same muted ramps as the rest of the game.

const BARK = ['#8a6446', '#6e4d36', '#533a29', '#3a281d'] as const;
const LEAF = ['#9bb36e', '#7f9a5c', '#64804a', '#4a6338', '#35482a'] as const;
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
  return p.outline(C.outline);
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
  return p.outline(C.outline);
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
