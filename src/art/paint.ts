import Phaser from 'phaser';

/**
 * Painted (not pixel) art, used only by the Gorr opening (art/gorrpaint.ts).
 * Everything else in the game is pixel art. Pictures are drawn with Canvas 2D
 * at PAINT_SCALE times the world's resolution and shown at 1 / PAINT_SCALE with
 * linear filtering. Drawing functions work in world units (one tile is 16).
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
  wood: { deep: '#4e2818', dark: '#7a4227', base: '#a25d37', light: '#c07849', pale: '#d8946a' },
  floor: { deep: '#5e3c22', dark: '#8a5f3a', base: '#a97a4c', light: '#c1925f' },
  leaf: { deep: '#21452c', dark: '#335f35', base: '#4d8a40', light: '#70a94f', tip: '#9bcb6c' },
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
