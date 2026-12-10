import Phaser from 'phaser';
import { rng } from './noise';

/**
 * Painted (not pixel) art. Environments are drawn with Canvas 2D at PAINT_SCALE
 * times the world's resolution, with smooth shapes, soft light from the top
 * left and soft shadows, then shown at 1 / PAINT_SCALE with linear filtering.
 * Characters stay pixel sprites on top. Every drawing function works in world
 * units (one tile is 16) and the canvas is pre-scaled.
 */
export const PAINT_SCALE = 4;
const S = PAINT_SCALE;

export interface Paint { c: HTMLCanvasElement; g: CanvasRenderingContext2D; w: number; h: number }

/** A canvas for `w` x `h` world units. Wide backdrops seen from further away can use a lower `scale`. */
export function paint(w: number, h: number, scale = S): Paint {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h * scale);
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  return { c, g, w, h };
}

/** Registers painted frames (all the same size) as one smooth texture. */
export function registerPainted(scene: Phaser.Scene, key: string, frames: Paint[]): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const fw = frames[0].c.width, fh = frames[0].c.height;
  const strip = document.createElement('canvas');
  strip.width = fw * frames.length;
  strip.height = fh;
  const sg = strip.getContext('2d')!;
  frames.forEach((f, i) => sg.drawImage(f.c, i * fw, 0));
  const tex = scene.textures.addCanvas(key, strip);
  if (!tex) return;
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  frames.forEach((_, i) => tex.add(String(i), 0, i * fw, 0, fw, fh));
}

// ---------------------------------------------------------------- palette

export const P = {
  grass: { deep: '#2f5c2b', dark: '#437636', base: '#5a9244', light: '#77ab55', tip: '#98c76c' },
  earth: { deep: '#6a4226', dark: '#8f5e36', base: '#b07d4c', light: '#c6935e', pale: '#d8ab78' },
  stone: { deep: '#504b44', dark: '#746d63', base: '#9b9487', light: '#c2bbae', pale: '#ddd7cb' },
  wood: { deep: '#4e2818', dark: '#7a4227', base: '#a25d37', light: '#c07849', pale: '#d8946a' },
  floor: { deep: '#5e3c22', dark: '#8a5f3a', base: '#a97a4c', light: '#c1925f' },
  roof: { deep: '#203b31', dark: '#325646', base: '#4a7663', light: '#6b9883', pale: '#8db6a0' },
  leaf: { deep: '#21452c', dark: '#335f35', base: '#4d8a40', light: '#70a94f', tip: '#9bcb6c' },
  bark: { deep: '#3c2316', dark: '#5c3522', base: '#7c4a2e', light: '#9b6440' },
};

export const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// ---------------------------------------------------------------- helpers

/** Fills a shape with a soft drop shadow under it (light comes from the top left). */
export function withShadow(g: CanvasRenderingContext2D, blur: number, dy: number, alpha: number, draw: () => void): void {
  g.save();
  g.shadowColor = `rgba(20,14,8,${alpha})`;
  g.shadowBlur = blur * S;
  g.shadowOffsetX = dy * 0.4 * S;
  g.shadowOffsetY = dy * S;
  draw();
  g.restore();
}

/** A lit blob: a radial gradient from the top-left highlight to the dark rim. */
export function blob(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, light: string, base: string, dark: string): void {
  const gr = g.createRadialGradient(x - rx * 0.35, y - ry * 0.45, 0, x, y, Math.max(rx, ry) * 1.1);
  gr.addColorStop(0, light);
  gr.addColorStop(0.55, base);
  gr.addColorStop(1, dark);
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

/** A soft round shadow on the ground, for under people, trees and rocks. */
export function groundShadow(w = 32, h = 12): Paint {
  const p = paint(w, h);
  const gr = p.g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(18,24,12,0.42)');
  gr.addColorStop(0.6, 'rgba(18,24,12,0.22)');
  gr.addColorStop(1, 'rgba(18,24,12,0)');
  p.g.fillStyle = gr;
  p.g.save();
  p.g.translate(w / 2, h / 2);
  p.g.scale(1, h / w);
  p.g.beginPath();
  p.g.arc(0, 0, w / 2, 0, Math.PI * 2);
  p.g.fill();
  p.g.restore();
  return p;
}

/** A crown of leaves: overlapping lit clumps with leaf strokes over them. */
export function foliage(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, seed: number, clumps = 12, leaves = 220): void {
  const r = rng(seed);
  const list: [number, number, number][] = [];
  for (let i = 0; i < clumps; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.62;
    list.push([cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, (0.36 + r() * 0.16) * Math.min(rx, ry) * 1.25]);
  }
  list.sort((a, b) => a[1] - b[1]);
  // A dark silhouette a little larger than the clumps gives the crown a soft edge.
  g.fillStyle = P.leaf.deep;
  for (const [x, y, rad] of list) { g.beginPath(); g.arc(x, y + 0.6, rad + 0.8, 0, Math.PI * 2); g.fill(); }
  for (const [x, y, rad] of list) {
    // Clumps toward the light are brighter.
    const lit = ((cx - x) / rx + (cy - y) / ry) * 0.5;
    const light = lit > 0.15 ? P.leaf.tip : P.leaf.light;
    blob(g, x, y, rad, rad * 0.92, light, P.leaf.base, P.leaf.dark);
  }
  // Leaves: small strokes, light on the upper left of each clump, dark below.
  for (let i = 0; i < leaves; i++) {
    const [x0, y0, rad] = list[Math.floor(r() * list.length)];
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad * 0.9;
    const x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d;
    const up = (y - y0) / rad + (x - x0) / rad * 0.5;
    g.fillStyle = up < -0.3 ? P.leaf.tip : up < 0.25 ? P.leaf.light : up < 0.6 ? P.leaf.base : P.leaf.dark;
    g.beginPath();
    g.ellipse(x, y, 1.3, 0.75, r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
}
