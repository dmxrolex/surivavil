import { PixelCanvas } from './pixel';
import { mix } from './palette';
import { selout } from './sprite';

/**
 * Dialogue portraits: 100x100 busts, shown at 2x so their pixels match the
 * world sprites. Frames: 0 = neutral, 1 = talking, 2 = blink.
 *
 * Shading follows the usual pixel-art guides:
 * - one light, from the upper left, applied to the 3D form (not flat bands);
 * - 4 hue-shifted tones per material, no dithering noise;
 * - hair in clumps and curls (clusters), each with a lit edge and a dark parting;
 * - eyes, nose and mouth are small hand-placed pixel grids;
 * - a selective outline that takes a darker shade of whatever it touches.
 */
export const PORTRAIT = 100;

type Ramp = readonly [string, string, string, string]; // hi, base, shade, deep

interface Spec {
  W: number; // half width of the face at the cheeks
  chinW: number;
  skin: Ramp;
  hair: Ramp;
  /** Beard ramp; defaults to the hair. */
  beardRamp?: Ramp;
  eyes: string;
  hairStyle: 'short' | 'curly' | 'slick' | 'part' | 'fringe';
  /** Hair falls past the jaw to the shoulders. */
  long?: boolean;
  /** Hair pinned up in a bun on top. */
  bun?: boolean;
  /** A child: a shorter, rounder face. */
  child?: boolean;
  /** A ribbon tied in the hair at the side. */
  ribbon?: Ramp;
  beard: 'none' | 'short' | 'full';
  browRows: number;
  clothes: 'tunic' | 'vest' | 'apron' | 'dress';
  /** Jonas's scarf. */
  scarf?: Ramp;
  /** Ob's open vest. */
  vest?: Ramp;
  cloth: Ramp;
  goggles?: boolean;
  /** Round wire spectacles. */
  spectacles?: boolean;
}

export const PORTRAITS: Record<'jonas' | 'ob' | 'lauren' | 'martha' | 'lily' | 'sam' | 'gorr' | 'yara' | 'edwin', Spec> = {
  jonas: {
    W: 20, chinW: 9, eyes: '#6f9bb5', hairStyle: 'short', beard: 'none', browRows: 2, clothes: 'tunic',
    skin: ['#f3cda6', '#dca47c', '#b5715a', '#7f4841'],
    hair: ['#93623f', '#62402b', '#422821', '#2a181a'],
    beardRamp: ['#7a5236', '#583a28', '#3d2620', '#28181a'],
    cloth: ['#7fa8b2', '#567f8f', '#3c5d70', '#283f52'],
    scarf: ['#d8744f', '#ae473b', '#7d3034', '#511f29'],
  },
  ob: {
    W: 22, chinW: 12, eyes: '#9a7a46', hairStyle: 'curly', beard: 'full', browRows: 3, clothes: 'vest',
    skin: ['#e6b08a', '#c88c69', '#9e6650', '#6e4139'],
    hair: ['#e0915a', '#b5643a', '#86412a', '#56281e'],
    beardRamp: ['#c97a48', '#9c5131', '#723624', '#4a211a'],
    cloth: ['#ece0c6', '#cdbb98', '#a08f70', '#6f604c'],
    vest: ['#8c9a5e', '#69774a', '#4c5838', '#323b28'],
  },
  lauren: {
    W: 17, chinW: 6, eyes: '#86ad7c', hairStyle: 'part', beard: 'none', browRows: 1, clothes: 'apron',
    skin: ['#f6dcbf', '#e2b896', '#bb8b6e', '#8a5c4e'],
    hair: ['#5e5b6a', '#3d3b47', '#292833', '#1a1921'],
    cloth: ['#8ea283', '#6a7f63', '#4f604b', '#384436'],
    goggles: true,
  },
  martha: {
    W: 18, chinW: 7, eyes: '#7d8f5e', hairStyle: 'part', bun: true, beard: 'none', browRows: 1, clothes: 'dress',
    skin: ['#f4d2b0', '#deac86', '#b87b62', '#83514a'],
    hair: ['#9a5537', '#743b27', '#52281e', '#341917'],
    cloth: ['#a7757a', '#83545c', '#613c45', '#422831'],
  },
  lily: {
    child: true, W: 18, chinW: 8, eyes: '#6f9bb5', hairStyle: 'fringe', long: true, beard: 'none', browRows: 1, clothes: 'dress',
    skin: ['#f6d8b8', '#e2b08c', '#bd8266', '#87554b'],
    hair: ['#c08a52', '#966339', '#6c4429', '#452a1c'],
    cloth: ['#cdb173', '#a88c50', '#7f6639', '#564427'],
    ribbon: ['#a8c07e', '#8fae68', '#6f9150', '#4f6b3a'],
  },
  sam: {
    child: true, W: 19, chinW: 9, eyes: '#6f9bb5', hairStyle: 'short', beard: 'none', browRows: 1, clothes: 'dress',
    skin: ['#f3cda6', '#dca47c', '#b5715a', '#7f4841'],
    hair: ['#93623f', '#62402b', '#422821', '#2a181a'],
    cloth: ['#b9806a', '#955b49', '#6c3f35', '#472824'],
  },
  gorr: {
    W: 18, chinW: 7, eyes: '#8a9aa6', hairStyle: 'slick', beard: 'short', browRows: 2, clothes: 'tunic', spectacles: true,
    skin: ['#eccbb0', '#d1a586', '#a87563', '#74494a'],
    hair: ['#e4e1da', '#b9b5ad', '#8b877f', '#5c5953'],
    cloth: ['#a89a7c', '#7f735b', '#5b5241', '#3b352b'],
  },
  yara: {
    child: true, W: 17, chinW: 7, eyes: '#8a9aa6', hairStyle: 'part', long: true, beard: 'none', browRows: 1, clothes: 'dress',
    skin: ['#f0d6c2', '#d9b39c', '#b08472', '#7c5551'],
    hair: ['#4a3a3a', '#322626', '#221a1b', '#150f11'],
    cloth: ['#e6dcc6', '#c6b99c', '#9c8f74', '#6c624f'],
  },
  edwin: {
    W: 20, chinW: 9, eyes: '#6a5a44', hairStyle: 'slick', beard: 'none', browRows: 2, clothes: 'vest',
    skin: ['#ecc4a2', '#d09d7a', '#a86e58', '#76463e'],
    hair: ['#5a4d48', '#3c322f', '#292221', '#1a1515'],
    cloth: ['#f0ebe0', '#d2cabb', '#a69e90', '#736c62'],
    vest: ['#5d5f72', '#414356', '#2e2f3f', '#1e1f2b'],
  },
};

const CX = 50;
const SKULL_TOP = 10;
const BROW_Y = 37;
const EYE_Y = 43;
const NOSE_AT = 53;
const MOUTH_AT = 61;
const CHIN = 72;
const SCLERA = '#ece3d3';
const CREAM = '#f7f0e2';
const LASH = '#251a18';

/** Light from the upper left and a little in front. */
const L = (() => {
  const v = [-0.45, -0.42, 0.79];
  const n = Math.hypot(...v);
  return v.map((c) => c / n);
})();
const lightOf = (nx: number, ny: number, nz: number) => nx * L[0] + ny * L[1] + nz * L[2];

const hash = (x: number, y: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffff) / 0xffff;
};

/** Paints a small hand-made grid. '.' leaves the pixel alone. */
function stamp(p: PixelCanvas, x0: number, y0: number, rows: string[], key: Record<string, string>): void {
  rows.forEach((r, j) => {
    for (let i = 0; i < r.length; i++) if (r[i] !== '.') p.set(x0 + i, y0 + j, key[r[i]]);
  });
}

// Left eye; the right eye is mirrored with the shine kept on the upper left.
const EYE = [
  '..sssssss..',
  '.PPPPPPPPP.',
  'PPwwJJJJww.',
  '.pWWHKKIWW.',
  '..sWLLLLWs.',
  '...sssss...',
];
const EYE_SHUT = [
  '...........',
  '...........',
  '..sssssss..',
  'PPPPPPPPPP.',
  '..sPPPPPs..',
  '...........',
];
const mirror = (rows: string[]) => rows.map((r) => [...r].reverse().join(''));
const EYE_R = mirror(EYE).map((r, j) => (j === 3 ? r.replace('IKKH', 'HKKI') : r));

const NOSE = [
  '..h.s..',
  '..h.s..',
  '..h..s.',
  '.h...s.',
  '.h...ss',
  'h.ss..d',
  '.sdsds.',
  '..sss..',
];

const MOUTH = ['.nmmmmmmmn.', '..lllllll..', '....sss....'];
const MOUTH_TALK = ['.nmmmmmmmn.', '..MTTTTTM..', '...MMMMM...', '...lllll...'];

export function drawPortrait(spec: Spec, frame: 0 | 1 | 2): PixelCanvas {
  // Children have a shorter, rounder face: the chin and mouth sit higher.
  const CHIN_Y = spec.child ? 66 : CHIN;
  const MOUTH_Y = spec.child ? 58 : MOUTH_AT;
  const NOSE_Y = spec.child ? 52 : NOSE_AT;
  const p = new PixelCanvas(PORTRAIT, PORTRAIT);
  const { W, chinW, skin, hair } = spec;
  const beard = spec.beardRamp ?? hair;

  const faceHalf = (y: number): number => {
    if (y < SKULL_TOP || y > CHIN_Y) return -1;
    if (y < 30) return Math.round(W * Math.sqrt(Math.max(0, 1 - ((30 - y) / 20) ** 2)));
    if (y <= 50) return W;
    const t = (y - 50) / (CHIN_Y - 50);
    let w = W - (W - chinW) * Math.pow(t, spec.child ? 2.2 : 1.3);
    if (y >= CHIN_Y - 1) w -= 2;
    return Math.round(w);
  };

  // ---- Clothes and shoulders: a wide cylinder, lit on the left shoulder.
  const [cHi, cBase, cShade, cDeep] = spec.cloth;
  const shoulderHalf = (y: number) => Math.min(49, 18 + (y - 80) * 2.4);
  for (let y = 80; y < PORTRAIT; y++) {
    const half = shoulderHalf(y);
    for (let x = Math.round(CX - half); x <= Math.round(CX + half); x++) {
      const dx = x - CX;
      const top = 80 + Math.max(0, (Math.abs(dx) - 18) / 2.4); // shoulder line above this pixel
      const nx = dx / 50;
      const d = -nx * 0.9 + (y - top < 3 ? 0.45 : 0) - (y > 94 ? 0.15 : 0);
      p.set(x, y, d > 0.55 ? cHi : d > -0.12 ? cBase : d > -0.5 ? cShade : cDeep);
    }
  }
  // Two soft folds, drawn as short clusters rather than lines.
  for (let y = 90; y < PORTRAIT; y++) {
    const a = CX - 27 + Math.floor((y - 90) / 3);
    p.set(a, y, cShade); if (y > 94) p.set(a + 1, y, cShade);
    const b = CX + 29 - Math.floor((y - 90) / 4);
    p.set(b, y, cDeep); p.set(b - 1, y, cShade);
  }

  // ---- Neck: in the jaw's shadow at the top.
  const neckW = spec.child ? 7 : spec.W > 21 ? 11 : 9;
  for (let y = CHIN_Y - 6; y < 90; y++)
    for (let x = CX - neckW; x <= CX + neckW; x++) {
      const f = (x - CX) / neckW;
      let t = f > 0.35 ? 2 : 1;
      if (y <= CHIN_Y + 4) t = f > 0.6 ? 3 : 2;
      p.set(x, y, skin[t]);
    }

  // Collars.
  if (spec.clothes === 'tunic' || spec.clothes === 'vest') {
    for (let y = 80; y < 94; y++) {
      const v = Math.max(0, Math.round((94 - y) * 0.75));
      for (let x = CX - v; x <= CX + v; x++) p.set(x, y, x > CX + 2 ? skin[2] : skin[1]);
      p.set(CX - v - 1, y, cShade); p.set(CX - v - 2, y, cHi);
      p.set(CX + v + 1, y, cDeep);
    }
  }
  if (spec.clothes === 'dress') {
    // A plain round neckline.
    for (let y = 80; y < 86; y++) {
      const v = Math.round(Math.sqrt(Math.max(0, 36 - (y - 80) ** 2)) * 1.6);
      for (let x = CX - v; x <= CX + v; x++) p.set(x, y, x > CX + 2 ? skin[2] : skin[1]);
      p.set(CX - v - 1, y, cHi); p.set(CX + v + 1, y, cDeep);
    }
  }
  if (spec.clothes === 'tunic') {
    // Leather satchel strap across the chest, with a buckle.
    for (let y = 82; y < PORTRAIT; y++) {
      const x0 = CX - 34 + Math.round((y - 82) * 2.2);
      for (let i = 0; i < 5; i++) p.set(x0 + i, y, i === 0 ? '#94704c' : i >= 4 ? '#4a3323' : '#7a5639');
    }
    p.rect(CX - 8, 93, 6, 5, '#c4a86c'); p.rect(CX - 7, 94, 4, 3, '#7a5639'); p.set(CX - 8, 93, '#e2cf9c');
  }
  if (spec.scarf) {
    // A thick knitted scarf round the neck, knotted on his left with the tail hanging down.
    const [sHi, sBase, sShade, sDeep] = spec.scarf;
    for (let y = 74; y <= 86; y++) {
      const half = 15 + Math.round(Math.sin(((y - 74) / 12) * Math.PI) * 3);
      for (let x = CX - half; x <= CX + half; x++) {
        const f = (x - CX) / half;
        const top = y < 77, bottom = y > 83;
        let c = f < -0.45 ? sHi : f > 0.5 ? sShade : sBase;
        if (top && f < 0.3) c = sHi;
        if (bottom) c = f > -0.2 ? sDeep : sShade;
        if ((x + y * 2) % 9 === 0 && !top) c = f > 0.3 ? sDeep : sShade; // knit ridges
        p.set(x, y, c);
      }
    }
    for (let y = 84; y < PORTRAIT; y++) {
      const x0 = CX + 6 + Math.floor((y - 84) / 5);
      for (let i = 0; i < 7; i++) p.set(x0 + i, y, i < 2 ? sBase : i > 4 ? sDeep : sShade);
    }
    for (let y = 82; y <= 89; y++) for (let x = CX + 5; x <= CX + 13; x++) {
      if ((x - CX - 9) ** 2 / 20 + (y - 85.5) ** 2 / 12 > 1) continue;
      p.set(x, y, x < CX + 8 && y < 86 ? sHi : y > 87 ? sShade : sBase);
    }
  }
  if (spec.vest) {
    // Open vest over the shirt: two panels with a lit edge on the left one.
    const [vHi, vBase, vShade, vDeep] = spec.vest;
    for (let y = 82; y < PORTRAIT; y++) {
      const half = Math.min(49, 18 + (y - 80) * 2.4);
      const edge = 12 + Math.floor((y - 82) / 3);
      for (let x = Math.round(CX - half); x <= Math.round(CX + half); x++) {
        const dx = x - CX;
        if (Math.abs(dx) < edge) continue;
        let c = dx < 0 ? (dx > -edge - 2 ? vHi : vBase) : dx < edge + 2 ? vShade : vDeep;
        if (dx < -half + 4) c = vShade;
        p.set(x, y, c);
      }
    }
  }
  if (spec.clothes === 'apron') {
    for (let y = 78; y < 84; y++) for (let x = CX - 14; x <= CX + 14; x++) p.set(x, y, x > CX + 5 ? cDeep : y === 78 ? cBase : cShade);
    for (let y = 90; y < PORTRAIT; y++) {
      const half = 15 + Math.floor((y - 90) / 4);
      for (let x = CX - half; x <= CX + half; x++) {
        const f = (x - CX) / half;
        p.set(x, y, f < -0.75 ? '#a07b56' : f > 0.4 ? '#614630' : '#7d5c40');
      }
    }
    for (let y = 80; y < 90; y++) { p.set(CX - 14 - Math.floor((y - 80) / 3), y, '#7d5c40'); p.set(CX + 13 + Math.floor((y - 80) / 3), y, '#4d3826'); }
    p.rect(CX - 6, 95, 12, 1, '#4d3826'); p.set(CX - 3, 97, '#b8b3a8'); p.set(CX + 2, 97, '#8f8b84');
  }

  // ---- Face: shaded as a rounded form.
  for (let y = SKULL_TOP; y <= CHIN_Y; y++) {
    const half = faceHalf(y);
    for (let x = CX - half; x <= CX + half; x++) {
      const nx = (x - CX) / (half + 3);
      const ny = (y - 46) / 42;
      const nz = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny * 0.7));
      let d = lightOf(nx, ny, nz);
      // Cheekbone catches the light; the jaw turns away from it.
      const cheek = ((x - (CX - 11)) / 6) ** 2 + ((y - 51) / 4) ** 2;
      if (cheek < 1) d += 0.08;
      if (y > CHIN_Y - 6) d -= (0.12 * (y - (CHIN_Y - 6))) / 6;
      const t = d > 0.93 ? 0 : d > 0.66 ? 1 : d > 0.36 ? 2 : 3;
      p.set(x, y, skin[t]);
    }
  }
  // Under the chin.
  for (let x = CX - chinW + 2; x <= CX + chinW - 2; x++) p.set(x, CHIN_Y + 1, skin[3]);
  // Ears.
  for (const side of [-1, 1]) {
    for (let y = 40; y <= 52; y++) {
      const span = y < 42 || y > 50 ? 2 : 4;
      for (let i = 1; i <= span; i++) p.set(CX + side * (W + i - 1), y, side < 0 ? skin[1] : skin[2]);
      if (y > 42 && y < 50) p.set(CX + side * (W + 1), y, side < 0 ? skin[2] : skin[3]);
    }
    p.set(CX + side * (W + 2), 41, side < 0 ? skin[0] : skin[1]);
  }

  // ---- Hair.
  const curly = spec.hairStyle === 'curly';
  const slick = spec.hairStyle === 'slick' || spec.hairStyle === 'part';
  const part = spec.hairStyle === 'part';
  const fringe = spec.hairStyle === 'fringe';
  const hairTop = curly ? 4 : 6;
  const hairCY = curly ? 27 : 28;
  const hairRX = W + (curly ? 5 : slick ? 2 : 4);
  const hairRY = hairCY - hairTop;
  const hairline = (x: number): number => {
    const dx = x - CX;
    // Parted in the middle: the hair sweeps down and out from the part.
    if (part) return 25 + Math.round(Math.max(0, 7 - Math.abs(dx) * 0.9) * -0.6) + (Math.abs(dx) > W - 6 ? 6 : 0);
    if (fringe) return 32 + (Math.abs(dx) > W - 5 ? 6 : 0) - ((x % 4 === 0) ? 1 : 0);
    if (slick) return 26 - (Math.abs(dx) < 3 ? -2 : 0) - (Math.abs(dx) > W - 4 ? 2 : 0);
    if (curly) return 27 + Math.round(3 * Math.abs(Math.sin(x / 3.1)));
    // Short, swept to the left: pointed locks, longer on the left side.
    const sweep = dx < 6 ? 1 : 0.35;
    return 27 + Math.round(Math.max(0, 6 * Math.sin((x + 3) / 4.2)) * sweep) + (dx < -4 ? 2 : 0);
  };
  const inHair = (x: number, y: number): boolean => {
    const dx = x - CX;
    let rx = hairRX;
    if (curly) rx = hairRX * (1 + 0.06 * Math.sin(Math.atan2(y - hairCY, dx) * 11));
    const e = (dx * dx) / (rx * rx) + ((y - hairCY) ** 2) / (hairRY * hairRY);
    if (y <= hairCY && e > 1) return false;
    if (y > hairCY && Math.abs(dx) > rx) return false;
    const sideDepth = spec.long ? 84 : part ? 50 : slick ? 40 : curly ? 42 : 45;
    if (y > hairCY && y > sideDepth) return false;
    if (Math.abs(dx) <= W - (slick ? 3 : 4)) return y < hairline(x);
    return y < sideDepth;
  };

  /** Curls: a jittered grid of little spheres, each lit on its upper left. */
  const curlTone = (x: number, y: number, t: number, cell: number): number => {
    let best = 1e9, second = 1e9, bx = 0, by = 0;
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = (gx + i) * cell + hash(gx + i, gy + j) * cell;
        const cy = (gy + j) * cell + hash(gy + j + 71, gx + i) * cell;
        const d = (x - cx) ** 2 + (y - cy) ** 2;
        if (d < best) { second = best; best = d; bx = cx; by = cy; } else if (d < second) second = d;
      }
    const s = (-(x - bx) - (y - by)) / cell;
    // Dark parting only on the shadow side of each curl, so they read as overlapping clumps.
    if (Math.sqrt(second) - Math.sqrt(best) < 1.2 && s < 0.1) return Math.min(3, t + 1);
    if (s > 0.28) return Math.max(0, t - 1);
    if (s < -0.42) return Math.min(3, t + 1);
    return t;
  };

  /** Strand clumps fanning out from the crown: lit edge on one side, dark parting on the other. */
  const crownX = part ? CX : slick ? CX + 2 : CX + 9;
  const crownY = part ? 4 : slick ? -10 : 10;
  const clumpW = slick ? 0.11 : 0.19;
  const strandTone = (x: number, y: number, t: number): number => {
    const a = Math.atan2(y - crownY, x - crownX);
    const k = a / clumpW;
    const i = Math.floor(k);
    const u = k - i + (hash(i, 7) - 0.5) * 0.2;
    if (u < 0.2 && t <= 2) return Math.max(0, t - 1);
    if (u > 0.84) return Math.min(3, t + 1);
    return t;
  };

  if (spec.bun) {
    // The bun sits on the crown, behind the hair line.
    for (let y = -2; y <= 14; y++) for (let x = CX - 10; x <= CX + 10; x++) {
      const d = ((x - CX) / 10) ** 2 + ((y - 6) / 8) ** 2;
      if (d > 1 || y < 0) continue;
      const lit = lightOf((x - CX) / 11, (y - 6) / 9, Math.sqrt(Math.max(0.02, 1 - d)));
      p.set(x, y, hair[lit > 0.75 ? 0 : lit > 0.4 ? 1 : lit > 0.1 ? 2 : 3]);
    }
  }
  for (let y = 0; y < (spec.long ? 86 : 60); y++)
    for (let x = 0; x < PORTRAIT; x++) {
      if (!inHair(x, y)) continue;
      const nx = (x - CX) / (hairRX + 2);
      const ny = (y - hairCY) / (hairRY + 6);
      const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny));
      let d = lightOf(nx, ny, nz);
      // Hair hanging past the face is further from the light.
      if (y > 34) d -= spec.long ? 0.08 + (y - 34) * 0.004 : 0.25;
      let t = d > 0.82 ? 0 : d > 0.5 ? 1 : d > 0.15 ? 2 : 3;
      t = curly ? curlTone(x, y, t, 7) : strandTone(x, y, t);
      // Slicked hair: a clean shine band across the crown.
      if (slick && d > 0.5 && d < 0.62) t = 0;
      p.set(x, y, hair[t]);
    }
  // The fringe casts a short shadow on the forehead.
  for (let x = CX - W + 3; x <= CX + W - 3; x++) {
    const hy = hairline(x);
    for (let k = 0; k < 2; k++)
      if (!inHair(x, hy + k) && faceHalf(hy + k) >= Math.abs(x - CX)) p.set(x, hy + k, skin[k === 0 ? 3 : 2]);
  }

  if (spec.ribbon) {
    // A small bow on her right side, where the braid starts.
    const [rHi, rBase, rShade, rDeep] = spec.ribbon;
    const bx = CX + W + 1, by = 52;
    const bow = ['.hh...hh.', 'hbbs.hbbs', 'hbbbkbbbs', '.sbs.sbs.', '..d...d..'];
    stamp(p, bx - 4, by - 2, bow, { h: rHi, b: rBase, s: rShade, d: rDeep, k: rDeep });
  }
  if (spec.goggles) {
    for (let y = 22; y <= 25; y++) for (let x = CX - W - 2; x <= CX + W + 2; x++) {
      if (!p.has(x, y)) continue;
      p.set(x, y, y === 22 ? '#957d60' : y === 25 ? '#5c4a37' : '#7a644b');
    }
    for (const gx of [CX - 9, CX + 9]) {
      for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
        const d = x * x + y * y;
        if (d > 36) continue;
        let c = d > 22 ? '#a29c92' : '#5f7f86';
        if (d <= 22 && x + y > 3) c = '#486469';
        if (d <= 22 && x < -1 && y < -1 && x + y > -7) c = '#a7c8c6';
        if (d > 22 && x > 2 && y > 0) c = '#6e6a64';
        if (d > 22 && x < -2 && y < -2) c = '#c8c3b8';
        p.set(gx + x, 21 + y, c);
      }
    }
  }

  // ---- Brows: tapered, thicker at the inner end.
  for (const side of [-1, 1]) {
    const ex = CX + side * 9;
    for (let i = -5; i <= 4; i++) {
      const x = ex - i * side;
      const y0 = BROW_Y + (i >= 2 ? 1 : 0) + (i <= -4 ? 1 : 0);
      const rows = i <= -4 ? 1 : spec.browRows;
      for (let k = 0; k < rows; k++) p.set(x, y0 + k, k === 0 ? hair[2] : hair[3]);
      if (i >= 3) p.set(x, y0 + rows, hair[3]);
    }
  }

  // ---- Eyes.
  const iris = spec.eyes;
  const eyeKey = {
    s: skin[2], P: LASH, p: mix(LASH, skin[2], 0.45),
    W: SCLERA, w: mix(SCLERA, skin[2], 0.55),
    J: mix(iris, LASH, 0.5), I: iris, L: mix(iris, CREAM, 0.32), K: '#1a1314', H: CREAM,
  };
  for (const side of [-1, 1]) {
    const ex = CX + side * 9;
    const rows = frame === 2 ? (side < 0 ? EYE_SHUT : mirror(EYE_SHUT)) : side < 0 ? EYE : EYE_R;
    stamp(p, ex - 5, EYE_Y - 4, rows, eyeKey);
  }

  if (spec.spectacles) {
    // Thin round rims with a bridge, and a glint on each lens.
    for (const side of [-1, 1]) {
      const ex = CX + side * 9, ey = EYE_Y - 1;
      for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) {
        const d = x * x + y * y;
        if (d < 42 || d > 56) continue;
        p.set(ex + x, ey + y, y < 0 && x < 0 ? '#e6dcc0' : y > 2 ? '#7d7464' : '#b5a98e');
      }
      p.set(ex - 3, ey - 4, CREAM); p.set(ex - 4, ey - 3, CREAM);
    }
    for (let x = CX - 2; x <= CX + 2; x++) p.set(x, EYE_Y - 3, '#b5a98e');
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) p.set(CX + side * (17 + i), EYE_Y - 2, '#8f8572');
  }

  // ---- Nose.
  stamp(p, CX - 2, NOSE_Y - 6, NOSE, { h: skin[0], s: skin[2], d: skin[3] });

  // ---- Beard (before the mouth so the mouth stays visible).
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
        const nx = dx / (W + 3);
        const ny = (y - 70) / 30;
        const d = lightOf(nx, ny, Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny)));
        let t = d > 0.88 ? 0 : d > 0.58 ? 1 : d > 0.25 ? 2 : 3;
        if (full) {
          t = curlTone(x, y, t, 6);
          if (y > CHIN_Y + 10 && t < 3) t++;
        } else {
          // Short beard: a soft edge of skin shade where it meets the cheeks, then downward clumps.
          const edgeTop = y === 48 || y === NOSE_Y + 3;
          if (edgeTop && !moustache) { p.set(x, y, skin[2]); continue; }
          // Clumps of uneven width and length, so the beard never reads as stripes.
          const col = Math.floor((x + 40) / 4);
          const u = (x + 40) / 4 - col;
          const tip = MOUTH_Y + 3 + Math.floor(hash(col, 5) * 8);
          if (u > 0.82 && y > tip && y < CHIN_Y - 1) t = Math.min(3, t + 1);
          else if (u < 0.26 && t > 0 && y > MOUTH_Y + 2 && hash(col, 9) > 0.4) t -= 1;
        }
        p.set(x, y, beard[t]);
      }
  }

  // ---- Mouth.
  const lip = mix(skin[3], '#6e2a26', 0.4);
  const mouthKey = {
    m: lip, n: mix(lip, skin[2], 0.5), l: mix(skin[1], '#b8604f', 0.28), s: skin[2],
    M: '#3b2220', T: SCLERA,
  };
  stamp(p, CX - 5, MOUTH_Y, frame === 1 ? MOUTH_TALK : MOUTH, mouthKey);

  return selout(p, 0.62);
}
