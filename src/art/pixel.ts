import Phaser from 'phaser';
import { toU32 } from './palette';

/** A tiny pixel buffer. Everything in the game is drawn into these, then turned into textures. */
export class PixelCanvas {
  readonly data: Uint32Array;
  constructor(readonly w: number, readonly h: number) {
    this.data = new Uint32Array(w * h);
  }

  set(x: number, y: number, hex: string, alpha = 255): void {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = toU32(hex, alpha);
  }

  has(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return this.data[y * this.w + x] !== 0;
  }

  clear(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = 0;
  }

  rect(x: number, y: number, w: number, h: number, hex: string, alpha = 255): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, hex, alpha);
  }

  line(x0: number, y0: number, x1: number, y1: number, hex: string): void {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, hex);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** Filled ellipse with an optional dithered rim, so edges stay crisp and flat. */
  ellipse(cx: number, cy: number, rx: number, ry: number, hex: string, alpha = 255): void {
    for (let y = -ry; y <= ry; y++)
      for (let x = -rx; x <= rx; x++)
        if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) this.set(cx + x, cy + y, hex, alpha);
  }

  /** Adds a 1px outline around everything that is drawn. */
  outline(hex: string): this {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.has(x, y)) continue;
        if (this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1)) add.push(x, y);
      }
    for (let i = 0; i < add.length; i += 2) this.set(add[i], add[i + 1], hex);
    return this;
  }

  /** Draws another buffer on top of this one. */
  blit(src: PixelCanvas, ox: number, oy: number): void {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const v = src.data[y * src.w + x];
        if (!v) continue;
        const tx = ox + x, ty = oy + y;
        if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
        this.data[ty * this.w + tx] = v;
      }
  }

  toCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(this.w, this.h);
    new Uint32Array(img.data.buffer).set(this.data);
    ctx.putImageData(img, 0, 0);
    return c;
  }
}

/** Registers one or more equally sized frames as a texture with frames '0', '1', ... */
export function registerFrames(scene: Phaser.Scene, key: string, frames: PixelCanvas[]): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const w = frames[0].w, h = frames[0].h;
  const strip = new PixelCanvas(w * frames.length, h);
  frames.forEach((f, i) => strip.blit(f, i * w, 0));
  const tex = scene.textures.addCanvas(key, strip.toCanvas());
  if (!tex) return;
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  frames.forEach((_, i) => tex.add(String(i), 0, i * w, 0, w, h));
}

export function registerAnim(scene: Phaser.Scene, key: string, texture: string, frames: number[], fps: number, repeat = -1): void {
  if (scene.anims.exists(key)) scene.anims.remove(key);
  scene.anims.create({
    key,
    frames: frames.map((f) => ({ key: texture, frame: String(f) })),
    frameRate: fps,
    repeat,
  });
}
