// The whole game draws from flat, muted colours. No gradients, no neon.
// Shading is always done with a few flat tones, never with smooth blends.

export const C = {
  night: '#16181c',
  nightDeep: '#0f1114',
  outline: '#1a1614',
  cream: '#efe6d2',
  creamShade: '#b9ae94',
  starDim: '#5d636d',
  starBright: '#d9d3c4',
  moss: '#7a9a5a',
  mossDark: '#56703f',
  soil: '#5a4636',
  soilShade: '#45352a',
  soilDark: '#33271f',
} as const;

/** Four flat tones for a material: highlight, base, shade, deep shade. */
export type Ramp = readonly [string, string, string, string];

export const OCEAN: Ramp = ['#5a7482', '#4a6372', '#3b5160', '#2d3e4a'];

const cache = new Map<string, number>();

/** '#rrggbb' -> ABGR uint32 for ImageData on little-endian machines. */
export function toU32(hex: string, alpha = 255): number {
  const k = hex + alpha;
  let v = cache.get(k);
  if (v === undefined) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    v = ((alpha << 24) | (b << 16) | (g << 8) | r) >>> 0;
    cache.set(k, v);
  }
  return v;
}

export function toNum(hex: string): number {
  return parseInt(hex.slice(1), 16);
}

/** Flat mix of two colours (used to make fixed dimmed palette entries, not gradients). */
export function mix(a: string, b: string, t: number): string {
  const na = parseInt(a.slice(1), 16);
  const nb = parseInt(b.slice(1), 16);
  const ch = (s: number) => {
    const x = (na >> s) & 255;
    const y = (nb >> s) & 255;
    return Math.round(x + (y - x) * t);
  };
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}
