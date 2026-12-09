import { PixelCanvas } from './pixel';
import { C } from './palette';
import { bayer, fbm2, rng } from './noise';

const LEAF = ['#8fae68', '#6f9150', '#557540'] as const;

/** The loading-screen sapling: 5 growth stages x 2 sway frames. */
export function sapling(stage: number, sway: number): PixelCanvas {
  const p = new PixelCanvas(40, 40);
  const cx = 20, ground = 32;
  // Soil mound.
  p.ellipse(cx, ground + 2, 13, 3, C.soil);
  for (let x = -12; x <= 12; x++) p.set(cx + x, ground + 4, C.soilShade);
  for (let x = -9; x <= 9; x++) p.set(cx + x, ground, '#6b5442');
  p.set(cx - 6, ground + 2, C.soilDark); p.set(cx + 4, ground + 3, C.soilDark); p.set(cx + 8, ground + 1, '#6b5442');

  if (stage === 0) {
    p.rect(cx - 1, ground - 1, 3, 2, '#a08250');
    p.set(cx + 1, ground, '#7c643e');
    return p.outline(C.outline);
  }
  const heights = [0, 3, 7, 11, 15];
  const h = heights[Math.min(stage, 4)];
  const top = ground - h;
  for (let y = ground; y >= top; y--) {
    const lean = y < ground - 8 ? sway : 0;
    p.set(cx + lean, y, '#557540');
    if (y > ground - 6) p.set(cx + 1, y, '#3e5833');
  }
  const leaf = (x: number, y: number, dir: -1 | 1, size: number) => {
    for (let i = 0; i < size; i++) {
      p.set(x + dir * i, y - Math.floor(i / 2), LEAF[i === 0 ? 2 : 1]);
      if (i > 0 && i < size - 1) p.set(x + dir * i, y - Math.floor(i / 2) + 1, LEAF[2]);
      if (i > 0 && i < size - 1) p.set(x + dir * i, y - Math.floor(i / 2) - 1, LEAF[0]);
    }
  };
  if (stage >= 1) { leaf(cx - 1, ground - 2, -1, 3); leaf(cx + 1, ground - 2, 1, 3); }
  if (stage >= 2) { leaf(cx - 1, ground - 6, -1, 4 + (sway < 0 ? 1 : 0)); leaf(cx + 1, ground - 5, 1, 4); }
  if (stage >= 3) { leaf(cx - 1 + sway, ground - 10, -1, 5); leaf(cx + 1 + sway, ground - 9, 1, 5 + (sway > 0 ? 1 : 0)); }
  if (stage >= 4) {
    leaf(cx - 1 + sway, ground - 14, -1, 4);
    leaf(cx + 1 + sway, ground - 13, 1, 4);
    p.rect(cx + sway, top - 2, 2, 2, '#a8c07e');
  }
  return p.outline(C.outline);
}

/** Hanging lantern: frames 0-1 flicker, 2-3 swing left/right (used in the quake). */
export function lantern(frame: number): PixelCanvas {
  const p = new PixelCanvas(11, 17);
  const sx = frame === 2 ? -1 : frame === 3 ? 1 : 0;
  p.set(5, 0, '#55524d'); p.set(5, 1, '#55524d');
  p.rect(3 + sx, 2, 5, 2, '#3e3a36');
  p.rect(2 + sx, 4, 7, 8, '#4a4540');
  p.rect(3 + sx, 5, 5, 6, '#d8b07a');
  p.rect(4 + sx, 6, 3, 4, frame === 1 ? '#e6c48e' : '#c99558');
  const flameTop = frame === 1 ? 7 : 6;
  p.rect(5 + sx, flameTop, 1, 10 - flameTop, '#efe0b8');
  p.rect(2 + sx, 12, 7, 2, '#3e3a36');
  p.set(5 + sx, 4, '#4a4540'); p.set(5 + sx, 11, '#4a4540');
  return p.outline(C.outline);
}

/** A flat warm light pool (single tone, dithered rim). */
export function lightPool(rx: number, ry: number): PixelCanvas {
  const p = new PixelCanvas(rx * 2 + 1, ry * 2 + 1);
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++) {
      const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
      if (d > 1) continue;
      if (d > 0.7 && bayer(x + rx, y + ry) < 0.5) continue;
      p.set(x + rx, y + ry, '#e8c890', 26);
    }
  return p;
}

export function workbench(): PixelCanvas {
  const p = new PixelCanvas(66, 30);
  p.rect(1, 2, 64, 3, '#8c6a4a');
  p.rect(1, 5, 64, 7, '#7a5a3e');
  for (let x = 6; x < 64; x += 13) p.set(x, 7, '#614630');
  p.rect(1, 12, 64, 10, '#5e4430');
  p.rect(1, 16, 64, 1, '#4a3424');
  p.rect(3, 22, 4, 7, '#4a3424');
  p.rect(59, 22, 4, 7, '#4a3424');
  // Items on top: gears, a vise, scrap.
  p.ellipse(12, 5, 3, 2, '#8a857d'); p.set(12, 5, '#55524d');
  p.ellipse(19, 6, 2, 1, '#6e6a64');
  p.rect(44, 1, 8, 4, '#55524d'); p.rect(46, 0, 4, 1, '#6e6a64'); p.rect(43, 2, 1, 2, '#3e3a36');
  p.rect(28, 4, 6, 2, '#9a958c'); p.rect(34, 5, 3, 1, '#8a6442');
  p.set(56, 4, '#7fa79f'); p.set(57, 4, '#4f7a78');
  return p.outline(C.outline);
}

export function minecart(): PixelCanvas {
  const p = new PixelCanvas(44, 30);
  // Coal heap.
  p.ellipse(22, 9, 16, 5, '#2e2e33');
  const r = rng(4);
  for (let i = 0; i < 26; i++) p.set(8 + Math.floor(r() * 28), 5 + Math.floor(r() * 7), r() > 0.5 ? '#45454b' : '#232327');
  // Body.
  p.rect(4, 10, 36, 3, '#7a746d');
  p.rect(5, 13, 34, 9, '#5f5a55');
  p.rect(34, 13, 5, 9, '#4d4945');
  p.rect(5, 17, 34, 1, '#4d4945');
  p.set(8, 15, '#8a857d'); p.set(35, 15, '#8a857d');
  // Wheels.
  p.rect(8, 22, 6, 5, '#2b2927'); p.rect(30, 22, 6, 5, '#2b2927');
  p.set(10, 24, '#55524d'); p.set(32, 24, '#55524d');
  return p.outline(C.outline);
}

export function crate(): PixelCanvas {
  const p = new PixelCanvas(20, 20);
  p.rect(1, 1, 18, 4, '#8c6a4a');
  p.rect(1, 5, 18, 13, '#6b4a32');
  p.rect(1, 9, 18, 1, '#4f3624'); p.rect(1, 13, 18, 1, '#4f3624');
  p.rect(1, 5, 2, 13, '#80593c'); p.rect(17, 5, 2, 13, '#4f3624');
  return p.outline(C.outline);
}

export function sack(): PixelCanvas {
  const p = new PixelCanvas(16, 16);
  p.ellipse(8, 10, 6, 5, '#9a8a6a');
  p.rect(10, 7, 4, 7, '#7d6e52');
  p.rect(6, 3, 4, 3, '#9a8a6a'); p.rect(6, 5, 4, 1, '#5e5240');
  return p.outline(C.outline);
}

export function rockBit(v: number): PixelCanvas {
  const p = new PixelCanvas(5, 5);
  if (v === 0) { p.rect(1, 1, 3, 2, '#6a655e'); p.rect(1, 3, 3, 1, '#45413d'); }
  else { p.rect(1, 1, 2, 2, '#5e5953'); p.set(2, 3, '#3a3734'); }
  return p.outline(C.outline);
}

export function dot(hex: string, size = 1): PixelCanvas {
  const p = new PixelCanvas(size, size);
  p.rect(0, 0, size, size, hex);
  return p;
}

/** A 4-point star twinkle: frame 0 small, frame 1 cross. */
export function star(frame: number): PixelCanvas {
  const p = new PixelCanvas(3, 3);
  p.set(1, 1, C.starBright);
  if (frame === 1) { p.set(0, 1, C.starDim); p.set(2, 1, C.starDim); p.set(1, 0, C.starDim); p.set(1, 2, C.starDim); }
  return p;
}

export function starfield(w: number, h: number, seed: number): PixelCanvas {
  const p = new PixelCanvas(w, h);
  const r = rng(seed);
  for (let i = 0; i < 240; i++) {
    const x = Math.floor(r() * w), y = Math.floor(r() * h);
    p.set(x, y, r() > 0.85 ? '#8a8f99' : r() > 0.5 ? '#3c414a' : '#2c3038');
  }
  return p;
}

/** Wide flat band of far hills for the loading screen ground. */
export function horizon(w: number): PixelCanvas {
  const p = new PixelCanvas(w, 70);
  for (let x = 0; x < w; x++) {
    const far = 18 + Math.round(fbm2(x * 0.012, 3, 3, 8) * 14);
    const near = 40 + Math.round(fbm2(x * 0.02, 9, 3, 2) * 8);
    for (let y = far; y < 70; y++) p.set(x, y, '#1f2328');
    for (let y = near; y < 70; y++) p.set(x, y, '#252a24');
    p.set(x, near, '#2f3a2c');
  }
  return p;
}
