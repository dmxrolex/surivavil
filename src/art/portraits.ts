import { PixelCanvas } from './pixel';
import { C, mix } from './palette';
import { bayer } from './noise';

/**
 * Dialogue portraits: 100x100 busts, shown at 2x like the world sprites.
 * Frames: 0 = neutral, 1 = talking, 2 = blink.
 * Light comes from the upper left; every material uses 3-4 flat tones.
 */
export const PORTRAIT = 100;

type Ramp = readonly [string, string, string, string]; // hi, base, shade, deep

interface Spec {
  W: number; // half width of the face at the cheeks
  chinW: number;
  skin: Ramp;
  hair: Ramp;
  eyes: string;
  hairStyle: 'short' | 'curly' | 'slick';
  beard: 'none' | 'short' | 'full';
  browRows: number;
  clothes: 'tunic' | 'suspenders' | 'apron';
  cloth: Ramp;
  goggles?: boolean;
}

export const PORTRAITS: Record<'torin' | 'obren' | 'leoric', Spec> = {
  torin: {
    W: 20, chinW: 9, eyes: '#5a7388', hairStyle: 'short', beard: 'short', browRows: 2, clothes: 'tunic',
    skin: ['#e3b690', '#d2a27c', '#ad7f5f', '#8a6248'],
    hair: ['#5a4232', '#3d2b21', '#291c15', '#1a120d'],
    cloth: ['#6d8194', '#5a6e80', '#445462', '#333f4a'],
  },
  obren: {
    W: 22, chinW: 12, eyes: '#5e4128', hairStyle: 'curly', beard: 'full', browRows: 3, clothes: 'suspenders',
    skin: ['#cc9472', '#b98060', '#946348', '#734a35'],
    hair: ['#b46e40', '#94552f', '#6e3e22', '#4f2c18'],
    cloth: ['#bc9e55', '#a88b45', '#836c35', '#5f4e27'],
  },
  leoric: {
    W: 18, chinW: 7, eyes: '#4f7556', hairStyle: 'slick', beard: 'none', browRows: 2, clothes: 'apron',
    skin: ['#f0d0b0', '#e3bc9a', '#c49c7c', '#a07c5f'],
    hair: ['#48484f', '#2c2c31', '#1c1c20', '#121215'],
    cloth: ['#62735f', '#51604f', '#3e4a3c', '#2e372d'],
    goggles: true,
  },
};

const CX = 50;
const SKULL_TOP = 10;
const BROW_Y = 37;
const EYE_Y = 43;
const NOSE_Y = 53;
const MOUTH_Y = 61;
const CHIN_Y = 72;
const SCLERA = '#e6dccb';
const LASH = '#221c19';

const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffff) / 0xffff;
};

/** Scattered little curl marks: a lit top-left arc and a shaded underside. */
function curl(x: number, y: number, t: number): number {
  const lx = (x + (Math.floor(y / 4) % 2) * 3) % 6;
  const ly = y % 4;
  if ((ly === 0 && (lx === 1 || lx === 2)) || (ly === 1 && lx === 0)) return Math.max(0, t - 1);
  if ((ly === 1 && lx === 3) || (ly === 2 && (lx === 1 || lx === 2))) return Math.min(3, t + 1);
  return t;
}

export function drawPortrait(spec: Spec, frame: 0 | 1 | 2): PixelCanvas {
  const p = new PixelCanvas(PORTRAIT, PORTRAIT);
  const { W, chinW, skin, hair } = spec;

  const faceHalf = (y: number): number => {
    if (y < SKULL_TOP || y > CHIN_Y) return -1;
    if (y < 30) return Math.round(W * Math.sqrt(Math.max(0, 1 - ((30 - y) / 20) ** 2)));
    if (y <= 50) return W;
    const t = (y - 50) / (CHIN_Y - 50);
    let w = W - (W - chinW) * Math.pow(t, 1.3);
    if (y >= CHIN_Y - 1) w -= 2;
    return Math.round(w);
  };

  // ---- Clothes and shoulders.
  const [cHi, cBase, cShade, cDeep] = spec.cloth;
  for (let y = 80; y < PORTRAIT; y++) {
    const half = Math.min(49, 18 + (y - 80) * 2.4);
    for (let x = Math.round(CX - half); x <= Math.round(CX + half); x++) {
      const f = (x - CX) / half;
      p.set(x, y, f > 0.45 ? cShade : f < -0.7 && y > 86 ? cHi : cBase);
    }
  }
  // Folds.
  for (let y = 90; y < PORTRAIT; y++) { p.set(CX - 26 + Math.floor((y - 90) / 3), y, cShade); p.set(CX + 30 - Math.floor((y - 90) / 4), y, cDeep); }

  // ---- Neck.
  const neckW = spec.W > 21 ? 11 : 9;
  for (let y = CHIN_Y - 6; y < 90; y++)
    for (let x = CX - neckW; x <= CX + neckW; x++) p.set(x, y, x > CX + 3 ? skin[2] : skin[1]);
  for (let y = CHIN_Y + 1; y < CHIN_Y + 5; y++)
    for (let x = CX - neckW; x <= CX + neckW; x++) p.set(x, y, skin[2]);

  // Collars.
  if (spec.clothes === 'tunic' || spec.clothes === 'suspenders') {
    for (let y = 80; y < 94; y++) {
      const v = Math.max(0, Math.round((94 - y) * 0.75));
      for (let x = CX - v; x <= CX + v; x++) p.set(x, y, x > CX + 2 ? skin[2] : skin[1]);
      p.set(CX - v - 1, y, cDeep); p.set(CX + v + 1, y, cDeep);
    }
  }
  if (spec.clothes === 'tunic') {
    // Leather satchel strap across the chest, with a buckle.
    for (let y = 82; y < PORTRAIT; y++) {
      const x0 = CX - 34 + Math.round((y - 82) * 2.2);
      for (let i = 0; i < 5; i++) p.set(x0 + i, y, i === 0 ? '#80593c' : i === 4 ? '#3a281b' : '#6b4a32');
    }
    p.rect(CX - 8, 93, 6, 5, '#b59a5e'); p.rect(CX - 7, 94, 4, 3, '#6b4a32');
  }
  if (spec.clothes === 'suspenders') {
    for (const sx of [CX - 17, CX + 14]) for (let y = 82; y < PORTRAIT; y++) {
      const x = sx + Math.round((y - 82) * (sx < CX ? -0.2 : 0.2));
      p.set(x, y, '#5e4430'); p.set(x + 1, y, '#5e4430'); p.set(x + 2, y, '#45311f');
    }
  }
  if (spec.clothes === 'apron') {
    for (let y = 78; y < 84; y++) for (let x = CX - 14; x <= CX + 14; x++) p.set(x, y, x > CX + 5 ? cDeep : cShade); // high collar
    for (let y = 90; y < PORTRAIT; y++) {
      const half = 15 + Math.floor((y - 90) / 4);
      for (let x = CX - half; x <= CX + half; x++) p.set(x, y, x > CX + half * 0.4 ? '#614630' : '#7d5c40');
    }
    for (let y = 80; y < 90; y++) { p.set(CX - 14 - Math.floor((y - 80) / 3), y, '#614630'); p.set(CX + 13 + Math.floor((y - 80) / 3), y, '#4d3826'); }
    p.rect(CX - 6, 95, 12, 1, '#4d3826'); p.set(CX - 3, 97, '#a39e95'); p.set(CX + 2, 97, '#a39e95');
  }

  // ---- Face.
  for (let y = SKULL_TOP; y <= CHIN_Y; y++) {
    const half = faceHalf(y);
    for (let x = CX - half; x <= CX + half; x++) {
      const f = (x - CX) / Math.max(1, half);
      let t = 1;
      if (f > 0.5) t = 2;
      if (f > 0.86 && y > 46) t = 3;
      if (f < -0.5 && y > 44 && y < 58) t = 0;
      if (y >= CHIN_Y - 1 && Math.abs(f) < 0.8) t = 2;
      p.set(x, y, skin[t]);
    }
  }
  // Ears.
  for (const side of [-1, 1]) {
    for (let y = 40; y <= 52; y++) {
      const span = y < 42 || y > 50 ? 2 : 4;
      for (let i = 1; i <= span; i++) p.set(CX + side * (W + i - 1), y, side < 0 ? skin[1] : skin[2]);
      if (y > 42 && y < 50) p.set(CX + side * (W + 1), y, side < 0 ? skin[2] : skin[3]);
    }
  }

  // ---- Hair.
  const hairTop = spec.hairStyle === 'curly' ? 4 : 6;
  const hairCY = spec.hairStyle === 'curly' ? 27 : 28;
  const hairRX = W + (spec.hairStyle === 'curly' ? 5 : spec.hairStyle === 'slick' ? 2 : 4);
  const hairRY = hairCY - hairTop;
  const hairline = (x: number): number => {
    const dx = x - CX;
    if (spec.hairStyle === 'slick') return 26 - (Math.abs(dx) < 3 ? -2 : 0) - (Math.abs(dx) > W - 4 ? 2 : 0);
    if (spec.hairStyle === 'curly') return 27 + Math.round(3 * Math.abs(Math.sin(x / 3.1)));
    // Short, swept to the left: deeper strands on the left side.
    const sweep = dx < 6 ? 1 : 0.35;
    return 27 + Math.round(Math.max(0, 6 * Math.sin((x + 3) / 4.2)) * sweep) + (dx < -4 ? 2 : 0);
  };
  const inHair = (x: number, y: number): boolean => {
    const dx = x - CX;
    let rx = hairRX;
    if (spec.hairStyle === 'curly') {
      const a = Math.atan2(y - hairCY, dx);
      rx = hairRX * (1 + 0.06 * Math.sin(a * 11));
    }
    const e = (dx * dx) / (rx * rx) + ((y - hairCY) ** 2) / (hairRY * hairRY);
    if (y <= hairCY && e > 1) return false;
    if (y > hairCY && Math.abs(dx) > rx) return false;
    const sideDepth = spec.hairStyle === 'slick' ? 40 : spec.hairStyle === 'curly' ? 42 : 45;
    if (y > hairCY && y > sideDepth) return false;
    if (Math.abs(dx) <= W - (spec.hairStyle === 'slick' ? 3 : 4)) return y < hairline(x);
    return y < sideDepth;
  };
  for (let y = 0; y < 60; y++)
    for (let x = 0; x < PORTRAIT; x++) {
      if (!inHair(x, y)) continue;
      const dx = x - CX;
      // Light from the top-left, banded into flat tones with ordered dithering at the edges.
      const light = -(dx / hairRX) * 0.75 - ((y - hairCY) / hairRY) * 0.45 + (bayer(x, y) - 0.5) * 0.18;
      let t = light > 0.42 ? 0 : light > -0.18 ? 1 : light > -0.62 ? 2 : 3;
      if (spec.hairStyle === 'curly') {
        // Curls: small clumps, each with a lit top and a shaded underside.
        t = curl(x, y, t);
      } else if (spec.hairStyle === 'slick') {
        if ((x - y * 2 + 300) % 6 === 0) t = Math.max(0, t - 1);
      } else {
        // Short hair: thin strand lines that sweep to the left.
        if ((x * 2 + y + 300) % 7 === 0) t = Math.min(3, t + 1);
        if ((x * 2 + y + 300) % 7 === 3 && t > 0) t = Math.max(0, t - 1);
      }
      p.set(x, y, hair[t]);
    }
  // The fringe casts a thin flat shadow on the forehead.
  for (let x = CX - W + 3; x <= CX + W - 3; x++) {
    const hy = hairline(x);
    if (!inHair(x, hy) && faceHalf(hy) >= Math.abs(x - CX)) p.set(x, hy, skin[2]);
  }

  if (spec.goggles) {
    for (let y = 22; y <= 25; y++) for (let x = CX - W - 2; x <= CX + W + 2; x++) {
      if (!p.has(x, y)) continue;
      p.set(x, y, y === 22 ? '#857058' : '#6e5a44');
    }
    for (const gx of [CX - 9, CX + 9]) {
      for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
        const d = x * x + y * y;
        if (d > 36) continue;
        let c = d > 22 ? '#8a857d' : '#5f7a80';
        if (d <= 22 && x + y > 3) c = '#4a6266';
        if (d <= 22 && x < -1 && y < -1 && x + y > -7) c = '#9cbcc0';
        if (d > 22 && x > 2 && y > 0) c = '#6e6a64';
        p.set(gx + x, 21 + y, c);
      }
    }
  }

  // ---- Brows.
  for (const side of [-1, 1]) {
    const ex = CX + side * 9;
    for (let i = -5; i <= 4; i++) {
      const x = ex + i * side * -1;
      const inner = side < 0 ? i >= 2 : i >= 2;
      const y0 = BROW_Y + (inner ? 1 : 0) - (Math.abs(i) > 3 ? 0 : 0);
      for (let k = 0; k < spec.browRows; k++) p.set(x, y0 + k, k === 0 ? hair[2] : hair[3]);
    }
  }

  // ---- Eyes.
  for (const side of [-1, 1]) {
    const ex = CX + side * 9;
    if (frame === 2) {
      for (let i = -4; i <= 4; i++) p.set(ex + i, EYE_Y + (Math.abs(i) === 4 ? -1 : 0), LASH);
      for (let i = -3; i <= 3; i++) p.set(ex + i, EYE_Y + 1, skin[2]);
      continue;
    }
    for (let i = -4; i <= 4; i++) p.set(ex + i, EYE_Y - 3, LASH);
    p.set(ex + side * 5, EYE_Y - 2, LASH);
    for (let y = EYE_Y - 2; y <= EYE_Y; y++)
      for (let i = -3; i <= 3; i++) p.set(ex + i, y, Math.abs(i) === 3 ? mix(SCLERA, skin[2], 0.45) : SCLERA);
    for (let y = EYE_Y - 2; y <= EYE_Y + 1; y++)
      for (let i = -1; i <= 1; i++) p.set(ex + i, y, y === EYE_Y + 1 ? mix(spec.eyes, LASH, 0.45) : spec.eyes);
    p.set(ex, EYE_Y - 1, LASH); p.set(ex, EYE_Y, LASH);
    p.set(ex - 1, EYE_Y - 2, C.cream);
    for (let i = -3; i <= 3; i++) if (Math.abs(i) > 1) p.set(ex + i, EYE_Y + 1, skin[2]);
  }

  // ---- Nose.
  for (let y = EYE_Y + 2; y < NOSE_Y - 1; y++) p.set(CX + 2, y, skin[2]);
  for (let i = -3; i <= 3; i++) p.set(CX + i, NOSE_Y, skin[2]);
  p.set(CX - 2, NOSE_Y, skin[3]); p.set(CX + 2, NOSE_Y, skin[3]);
  p.set(CX - 1, NOSE_Y - 2, skin[0]); p.set(CX + 3, NOSE_Y - 1, skin[2]);

  // ---- Beard (drawn before the mouth so the mouth stays visible).
  if (spec.beard !== 'none') {
    const full = spec.beard === 'full';
    const bottom = full ? 90 : CHIN_Y + 2;
    for (let y = full ? 49 : 48; y <= bottom; y++)
      for (let x = CX - W - 3; x <= CX + W + 3; x++) {
        const dx = x - CX;
        let half = faceHalf(Math.min(y, CHIN_Y));
        if (y > CHIN_Y) half = full ? Math.round((W + 2) * (1 - ((y - CHIN_Y) / (bottom - CHIN_Y + 1)) ** 1.6)) : chinW - 1;
        else if (full) half += 2;
        if (Math.abs(dx) > half) continue;
        const side = Math.abs(dx) >= faceHalf(Math.min(y, CHIN_Y)) - (full ? 4 : 3);
        const lower = y >= NOSE_Y + 3;
        const moustache = y >= NOSE_Y + 2 && y <= MOUTH_Y - 1 && Math.abs(dx) <= 9;
        if (!(side || lower || moustache)) continue;
        if (!full && y < NOSE_Y && !side) continue;
        const light = -(dx / W) * 0.8 + (bayer(x, y) - 0.5) * 0.2;
        let t = light > 0.45 ? 0 : light > -0.35 ? 1 : 2;
        if (full) {
          t = curl(x, y, t);
          if (y > CHIN_Y + 10 && t < 3) t++;
        } else {
          // Short beard: solid, with a soft stubble edge where it meets the cheeks.
          const edge = y < NOSE_Y + 3 || (y < MOUTH_Y && Math.abs(dx) > W - 6 && Math.abs(dx) < W - 3);
          if (edge && (x + y) % 2 === 0) { p.set(x, y, skin[2]); continue; }
          if ((x + (y >> 1)) % 5 === 0) t = Math.min(3, t + 1);
          if (hash(x, y) > 0.93) t = Math.max(0, t - 1);
        }
        p.set(x, y, hair[t]);
      }
  }

  // ---- Mouth.
  const lipDark = mix(skin[3], '#4a2420', 0.45);
  if (frame === 1) {
    for (let i = -5; i <= 5; i++) p.set(CX + i, MOUTH_Y - 1, lipDark);
    for (let y = MOUTH_Y; y <= MOUTH_Y + 1; y++) for (let i = -4; i <= 4; i++) p.set(CX + i, y, '#3b2420');
    for (let i = -2; i <= 2; i++) p.set(CX + i, MOUTH_Y, SCLERA);
    for (let i = -3; i <= 3; i++) p.set(CX + i, MOUTH_Y + 2, mix(skin[2], '#a35a4c', 0.3));
  } else {
    for (let i = -5; i <= 5; i++) p.set(CX + i, MOUTH_Y, lipDark);
    for (let i = -3; i <= 3; i++) p.set(CX + i, MOUTH_Y + 1, mix(skin[2], '#a35a4c', 0.3));
  }

  return p.outline(C.outline);
}
