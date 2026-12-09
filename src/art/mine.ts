import { PixelCanvas } from './pixel';
import { bayer, fbm2, rng } from './noise';

type Ramp4 = readonly [string, string, string, string];
const ROCK: Ramp4 = ['#5f5a54', '#4c4844', '#3b3835', '#2b2927'];
const COAL: Ramp4 = ['#46464c', '#34343a', '#27272b', '#1d1d21'];
const ORE: Ramp4 = ['#8fb3aa', '#6f9a92', '#4f7a78', '#3a5a59'];
const FLOOR: Ramp4 = ['#6a5948', '#5a4b3d', '#4c3f33', '#3e332a'];
const WOOD = { hi: '#80593c', base: '#6b4a32', shade: '#4f3624', dark: '#3a281b' };

export interface MineLayout {
  canvas: PixelCanvas;
  posts: number[];
  wallBottom: (x: number) => number;
  glints: [number, number][];
}

/**
 * The underground workstation where the prologue opens.
 * 3/4 top-down: rock wall face at the top, packed-earth floor below.
 */
export function buildMine(W = 640, H = 360): MineLayout {
  const p = new PixelCanvas(W, H);
  const r = rng(1207);
  const top = (x: number) => 24 + Math.round(fbm2(x * 0.05, 0.5, 2, 3) * 8);
  const bottom = (x: number) => 120 + Math.round(fbm2(x * 0.04, 5.2, 2, 4) * 3);

  // Ceiling darkness.
  for (let x = 0; x < W; x++)
    for (let y = 0; y < top(x); y++) p.set(x, y, (x * 7 + y * 13) % 23 === 0 ? '#1b1d21' : '#121316');

  // Rock wall: Voronoi stones with flat light from the top-left.
  const seeds: { x: number; y: number; kind: 0 | 1 | 2; tone: number }[] = [];
  for (let gy = 0; gy < 5; gy++)
    for (let gx = 0; gx < 18; gx++)
      seeds.push({ x: gx * 37 + r() * 30, y: 18 + gy * 24 + r() * 18, kind: r() < 0.1 ? 1 : 0, tone: r() < 0.25 ? 1 : 0 });
  const forceOre = (x: number, y: number) => {
    let best = seeds[0], bd = Infinity;
    for (const s of seeds) { const d = (s.x - x) ** 2 + (s.y - y) ** 2; if (d < bd) { bd = d; best = s; } }
    best.kind = 2;
  };
  forceOre(404, 86); forceOre(396, 104); forceOre(206, 66);

  const glints: [number, number][] = [];
  for (let x = 0; x < W; x++) {
    const t = top(x), b = bottom(x);
    for (let y = t; y < b; y++) {
      let d1 = Infinity, d2 = Infinity, s1 = seeds[0];
      for (const s of seeds) {
        const d = Math.hypot(s.x - x, (s.y - y) * 1.3);
        if (d < d1) { d2 = d1; d1 = d; s1 = s; } else if (d < d2) d2 = d;
      }
      const ramp = s1.kind === 1 ? COAL : s1.kind === 2 ? ORE : ROCK;
      let tone: number;
      if (d2 - d1 < 1.6) tone = 3;
      else {
        const lit = (s1.x - x) + (s1.y - y) * 1.3;
        tone = lit > 7 + bayer(x, y) * 4 ? 0 : lit < -9 - bayer(x, y) * 4 ? 2 : 1;
        tone = Math.min(2, tone + s1.tone);
        if (y < t + 3) tone = 3;
      }
      p.set(x, y, ramp[tone]);
      if (s1.kind === 2 && tone === 0 && r() < 0.04) glints.push([x, y]);
    }
    // Where wall meets floor: a flat contact shadow.
    for (let y = b; y < b + 4; y++) p.set(x, y, '#2e2620');
  }

  // Floor.
  for (let x = 0; x < W; x++)
    for (let y = bottom(x) + 4; y < H; y++) {
      const n = fbm2(x * 0.03, y * 0.05, 3, 9) + (bayer(x, y) - 0.5) * 0.18;
      const tone = n > 0.28 ? 0 : n > -0.1 ? 1 : n > -0.38 ? 2 : 3;
      p.set(x, y, FLOOR[tone]);
    }
  for (let i = 0; i < 170; i++) {
    const x = Math.floor(r() * W), y = 130 + Math.floor(r() * (H - 135));
    const w = r() > 0.5 ? 2 : 3;
    p.rect(x, y, w, 1, '#7a6a58');
    p.rect(x, y + 1, w, 1, FLOOR[3]);
  }

  // Coal heap against the wall: a mound lit from the top-left.
  for (let dx = -20; dx <= 20; dx++) {
    const h = Math.round(Math.sqrt(1 - (dx / 21) ** 2) * 11);
    for (let dy = 0; dy <= h; dy++) {
      const x = 452 + dx, y = 140 - dy;
      const lit = dy > h - 2 ? (dx < 4 ? 0 : 1) : dx < -6 ? 1 : dx > 8 ? 3 : 2;
      p.set(x, y, COAL[lit]);
      if (r() < 0.12) p.set(x, y, COAL[Math.max(0, lit - 1)]);
    }
    p.set(452 + dx, 141, '#2e2620');
  }
  // Exit shaft with a ladder (the way up, for Phase 2).
  for (let x = 584; x < 630; x++) {
    const archTop = 34 + Math.round(Math.pow(Math.abs(x - 607) / 23, 2) * 14);
    for (let y = archTop; y < bottom(x) + 4; y++) p.set(x, y, '#0d0e10');
  }
  for (const lx of [596, 618]) p.rect(lx, 40, 2, bottom(607) - 36, WOOD.base);
  for (let y = 44; y < bottom(607) + 4; y += 8) p.rect(596, y, 24, 2, WOOD.shade);

  // Rails along the floor.
  for (let x = 0; x < W; x += 14) {
    p.rect(x, 292, 6, 1, '#6f5039');
    p.rect(x, 293, 6, 22, '#5e4330');
    p.rect(x, 315, 6, 1, '#45311f');
  }
  for (const ry of [297, 309]) {
    p.rect(0, ry, W, 2, '#8a857d');
    p.rect(0, ry + 2, W, 1, '#55524d');
  }

  // Support frame: one ceiling beam and three posts.
  const posts = [150, 330, 510];
  for (let x = 0; x < W; x++) {
    const t = top(x);
    p.rect(x, t - 6, 1, 2, WOOD.hi);
    p.rect(x, t - 4, 1, 5, WOOD.base);
    p.rect(x, t + 1, 1, 2, WOOD.dark);
    if (x % 41 === 0) p.set(x, t - 2, WOOD.shade);
  }
  for (const px of posts) {
    const b = bottom(px) + 6;
    for (let y = top(px) - 4; y < b; y++) {
      p.set(px, y, WOOD.hi);
      p.rect(px + 1, y, 5, 1, WOOD.base);
      p.rect(px + 6, y, 2, 1, WOOD.shade);
      if ((y * 7 + px) % 19 === 0) p.set(px + 3, y, WOOD.shade);
    }
    p.rect(px - 1, b, 10, 2, '#2e2620');
  }
  // A spare pickaxe leaning on the middle post.
  p.line(322, 128, 328, 104, '#8a6442');
  p.rect(323, 101, 8, 2, '#9a958c'); p.set(322, 103, '#6e6a64'); p.set(331, 103, '#6e6a64');

  return { canvas: p, posts, wallBottom: bottom, glints };
}
