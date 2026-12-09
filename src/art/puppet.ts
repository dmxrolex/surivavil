import { PixelCanvas } from './pixel';
import { mix } from './palette';

/**
 * Pixel puppets: each character is a handful of rounded 3D shapes (spheres,
 * tapered capsules, ellipsoids, rounded boxes) hung on a small skeleton. A pose
 * bends the skeleton; the shapes are then ray-marched straight into a small
 * pixel grid seen from a 3/4 top-down camera, and finished like hand-made
 * pixel art:
 *  - one light from the upper left and above, so heads and shoulders catch it;
 *  - 4 hue-shifted tones per material, picked from the real surface angle
 *    (so no pillow shading and no flat bands);
 *  - stray single pixels cleaned up so the tones form clusters;
 *  - inner lines where one part overlaps another, and a selective outline.
 * Faces are hand-placed pixel stamps pinned to the head, so they stay crisp.
 */

export type V = [number, number, number];
export const v3 = (x: number, y: number, z: number): V => [x, y, z];
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V) => Math.sqrt(dot(a, a));
export const norm = (a: V): V => mul(a, 1 / (len(a) || 1));
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const rotY = (p: V, a: number): V => {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
};

/** A local frame: origin plus right / up / forward axes. */
export interface Frame { o: V; r: V; u: V; f: V }
export const at = (fr: Frame, x: number, y: number, z: number): V =>
  add(fr.o, add(mul(fr.r, x), add(mul(fr.u, y), mul(fr.f, z))));

export interface Mat {
  /** highlight, base, shade, deep */
  ramp: readonly [string, string, string, string];
  /** Shift the light test: positive = this material reads lighter. */
  bias?: number;
  /** Shiny materials get a single bright highlight pixel cluster. */
  shine?: string;
}

interface Prim {
  d: (p: V) => number;
  mat: number;
  group: number;
  c: V; // bounding sphere
  br: number;
}

/** Tapered capsule between a and b (Inigo Quilez's exact round cone). */
function roundCone(a: V, b: V, r1: number, r2: number) {
  const ba = sub(b, a);
  const l2 = dot(ba, ba) || 1e-6;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  return (p: V) => {
    const pa = sub(p, a);
    const y = dot(pa, ba);
    const z = y - l2;
    const q = sub(mul(pa, l2), mul(ba, y));
    const x2 = dot(q, q);
    const y2 = y * y * l2;
    const z2 = z * z * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
  };
}

/** A body under construction: shapes, their materials and groups. */
export class Model {
  prims: Prim[] = [];
  mats: Mat[] = [];
  private matIndex = new Map<string, number>();
  private groupIndex = new Map<string, number>();
  /** Close-up surface detail (hair strands, curls), used only when drawn large. */
  textures = new Map<number, (p: V, n: V) => number>();
  /** Face and detail stamps, placed after shading. */
  stamps: { at: V; rows: string[]; key: Record<string, string>; ax: number; ay: number; normal?: V }[] = [];

  constructor(private palette: Record<string, Mat>) {}

  private ids(mat: string, group: string) {
    let m = this.matIndex.get(mat);
    if (m === undefined) {
      const def = this.palette[mat];
      if (!def) throw new Error(`no material ${mat}`);
      m = this.mats.length;
      this.mats.push(def);
      this.matIndex.set(mat, m);
    }
    let g = this.groupIndex.get(group);
    if (g === undefined) { g = this.groupIndex.size; this.groupIndex.set(group, g); }
    return { m, g };
  }

  sphere(c: V, r: number, mat: string, group = mat): this {
    const { m, g } = this.ids(mat, group);
    this.prims.push({ d: (p) => len(sub(p, c)) - r, mat: m, group: g, c, br: r });
    return this;
  }

  cone(a: V, b: V, ra: number, rb: number, mat: string, group = mat): this {
    const { m, g } = this.ids(mat, group);
    const c = mul(add(a, b), 0.5);
    this.prims.push({ d: roundCone(a, b, ra, rb), mat: m, group: g, c, br: len(sub(b, a)) / 2 + Math.max(ra, rb) });
    return this;
  }

  /** Ellipsoid with radii along a frame's axes (approximate distance, fine for rendering). */
  ellipsoid(fr: Frame, rad: V, mat: string, group = mat): this {
    const { m, g } = this.ids(mat, group);
    const d = (p: V) => {
      const q = sub(p, fr.o);
      const l: V = [dot(q, fr.r) / rad[0], dot(q, fr.u) / rad[1], dot(q, fr.f) / rad[2]];
      const k0 = len(l);
      const l2: V = [l[0] / rad[0], l[1] / rad[1], l[2] / rad[2]];
      const k1 = len(l2);
      return k1 === 0 ? -Math.min(...rad) : (k0 * (k0 - 1)) / k1;
    };
    this.prims.push({ d, mat: m, group: g, c: fr.o, br: Math.max(...rad) });
    return this;
  }

  /** Rounded box with half sizes along a frame's axes. */
  box(fr: Frame, half: V, round: number, mat: string, group = mat): this {
    const { m, g } = this.ids(mat, group);
    const d = (p: V) => {
      const q0 = sub(p, fr.o);
      const q: V = [Math.abs(dot(q0, fr.r)) - half[0] + round, Math.abs(dot(q0, fr.u)) - half[1] + round, Math.abs(dot(q0, fr.f)) - half[2] + round];
      const o: V = [Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)];
      return len(o) + Math.min(Math.max(q[0], q[1], q[2]), 0) - round;
    };
    this.prims.push({ d, mat: m, group: g, c: fr.o, br: len(half) });
    return this;
  }

  /** Adds close-up surface detail to a material: returns a light offset for a surface point. */
  texture(mat: string, fn: (p: V, n: V) => number): this {
    const m = this.matIndex.get(mat);
    if (m !== undefined) this.textures.set(m, fn);
    return this;
  }

  /** A small hand-made pixel grid pinned to a 3D point (eyes, mouths, buckles). */
  stamp(point: V, rows: string[], key: Record<string, string>, normal?: V): this {
    const ax = Math.floor(rows[0].length / 2), ay = Math.floor(rows.length / 2);
    this.stamps.push({ at: point, rows, key, ax, ay, normal });
    return this;
  }
}

export interface View {
  w: number;
  h: number;
  /** Screen position of the model's origin (between the feet). */
  ox: number;
  oy: number;
  /** Facing: 0 = towards the camera, PI = away, +PI/2 = to screen right. */
  yaw: number;
  /** Camera tilt down, radians. */
  pitch?: number;
  /** Pixels per model unit (1 for world sprites, larger for portraits). */
  scale?: number;
}

const INK = '#16110f';
const LIGHT = norm([-0.55, 0.85, 0.5]);

export function render(model: Model, view: View): PixelCanvas {
  const { w, h, ox, oy, yaw } = view;
  const scale = view.scale ?? 1;
  const pitch = view.pitch ?? 0.52;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  // Camera in model space (we rotate the camera instead of the model).
  const D = rotY([0, -sp, -cp], -yaw);
  const U = rotY([0, cp, -sp], -yaw);
  const R = rotY([1, 0, 0], -yaw);
  const toCam = mul(D, -1);
  const L = rotY(LIGHT, -yaw);
  const prims = model.prims;
  const nG = prims.reduce((a, p) => Math.max(a, p.group + 1), 0);
  const gd = new Float64Array(nG);
  const K = 1.6; // smooth blend inside a group

  // Scene bounds.
  let bc: V = [0, 0, 0];
  for (const p of prims) bc = add(bc, p.c);
  bc = mul(bc, 1 / Math.max(1, prims.length));
  let br = 0;
  for (const p of prims) br = Math.max(br, len(sub(p.c, bc)) + p.br);

  let hitMat = 0, hitGroup = 0;
  const scene = (p: V): number => {
    gd.fill(1e9);
    let best = 1e9;
    for (let i = 0; i < prims.length; i++) {
      const pr = prims[i];
      // Cheap reject using the bounding sphere.
      const dc = len(sub(p, pr.c)) - pr.br;
      if (dc > 4 && dc > best + 2) continue;
      const d = pr.d(p);
      const a = gd[pr.group];
      if (a > 1e8) gd[pr.group] = d;
      else {
        const hh = Math.max(K - Math.abs(a - d), 0) / K;
        gd[pr.group] = Math.min(a, d) - hh * hh * K * 0.25;
      }
      if (d < best) { best = d; hitMat = pr.mat; hitGroup = pr.group; }
    }
    let m = 1e9;
    for (let g = 0; g < nG; g++) if (gd[g] < m) m = gd[g];
    return m;
  };

  const N = w * h;
  const tone = new Int8Array(N).fill(-1);
  const matOf = new Int16Array(N).fill(-1);
  const groupOf = new Int16Array(N).fill(-1);
  const depth = new Float32Array(N).fill(1e9);
  const FAR = 160;

  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const sx = (px + 0.5 - ox) / scale, sy = (oy - (py + 0.5)) / scale;
      const origin = add(add(mul(R, sx), mul(U, sy)), mul(toCam, FAR));
      // Intersect the bounding sphere first.
      const oc = sub(origin, bc);
      const b = dot(oc, D);
      const c = dot(oc, oc) - br * br;
      const disc = b * b - c;
      if (disc < 0) continue;
      let t = Math.max(0, -b - Math.sqrt(disc));
      const tEnd = -b + Math.sqrt(disc);
      let hit = false;
      for (let i = 0; i < 96 && t < tEnd; i++) {
        const d = scene(add(origin, mul(D, t)));
        if (d < 0.04) { hit = true; break; }
        t += Math.max(d, 0.05);
      }
      if (!hit) continue;
      const p = add(origin, mul(D, t));
      scene(p);
      const m = hitMat, g = hitGroup;
      const e = 0.25;
      const n = norm([
        scene([p[0] + e, p[1], p[2]]) - scene([p[0] - e, p[1], p[2]]),
        scene([p[0], p[1] + e, p[2]]) - scene([p[0], p[1] - e, p[2]]),
        scene([p[0], p[1], p[2] + e]) - scene([p[0], p[1], p[2] - e]),
      ]);
      const lam = dot(n, L);
      const facing = dot(n, toCam);
      let v = lam * 0.72 + 0.28 + (model.mats[m].bias ?? 0);
      const tex = scale >= 2 ? model.textures.get(m) : undefined;
      if (tex) v += tex(p, n);
      // Edges turning away from the camera darken a little: gives volume without pillow shading.
      if (facing < 0.25) v -= 0.12;
      const k = py * w + px;
      tone[k] = v > 0.86 ? 0 : v > 0.56 ? 1 : v > 0.3 ? 2 : 3;
      matOf[k] = m;
      groupOf[k] = g;
      depth[k] = t;
    }

  // Clean-up: a lone pixel whose tone differs from all four neighbours of the same material joins them.
  const fixed = Int8Array.from(tone);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const k = y * w + x;
      if (tone[k] < 0) continue;
      const ns = [k - 1, k + 1, k - w, k + w].filter((j) => matOf[j] === matOf[k]);
      if (ns.length < 3) continue;
      if (ns.every((j) => tone[j] !== tone[k])) {
        const counts = [0, 0, 0, 0];
        ns.forEach((j) => counts[tone[j]]++);
        fixed[k] = counts.indexOf(Math.max(...counts)) as number;
      }
    }

  const p = new PixelCanvas(w, h);
  for (let k = 0; k < N; k++) if (fixed[k] >= 0) p.set(k % w, (k / w) | 0, model.mats[matOf[k]].ramp[fixed[k]]);

  // Inner lines: where a nearer part overlaps a farther one, the farther side gets a dark line.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (fixed[k] < 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (fixed[j] < 0 || groupOf[j] === groupOf[k]) continue;
        if (depth[k] - depth[j] > 1.6 && (scale < 2 || depth[k] - depth[j] > 2.4)) {
          const ramp = model.mats[matOf[k]].ramp;
          p.set(x, y, mix(ramp[3], INK, 0.35));
          break;
        }
      }
    }

  // Stamps (faces, buckles), only when their surface faces the camera.
  const project = (q: V): [number, number] => [ox + dot(q, R) * scale, oy - dot(q, U) * scale];
  for (const s of model.stamps) {
    if (s.normal && dot(s.normal, toCam) < 0.15) continue;
    const [sx, sy] = project(s.at);
    const x0 = Math.round(sx) - s.ax, y0 = Math.round(sy) - s.ay;
    s.rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = row[i];
        if (c === '.') continue;
        const x = x0 + i, y = y0 + j;
        if (x < 0 || y < 0 || x >= w || y >= h || fixed[y * w + x] < 0) continue;
        p.set(x, y, s.key[c]);
      }
    });
  }

  // Selective outline: a darker shade of the material it touches; darkest below and to the right.
  const out: [number, number, string][] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (fixed[k] >= 0) continue;
      const at4 = (xx: number, yy: number) => (xx >= 0 && yy >= 0 && xx < w && yy < h && fixed[yy * w + xx] >= 0 ? yy * w + xx : -1);
      const dark = [at4(x - 1, y), at4(x, y - 1)].filter((j) => j >= 0);
      const lit = [at4(x + 1, y), at4(x, y + 1)].filter((j) => j >= 0);
      if (!dark.length && !lit.length) continue;
      const j = dark[0] ?? lit[0];
      const deep = model.mats[matOf[j]].ramp[3];
      out.push([x, y, mix(deep, INK, dark.length ? 0.62 : 0.4)]);
    }
  for (const [x, y, c] of out) p.set(x, y, c);
  return p;
}

// ---------------------------------------------------------------- skeleton

export interface Limb { pitch: number; spread: number; bend: number }

export interface Pose {
  /** Whole body up/down (breathing, walk bob). */
  bob?: number;
  /** Chest rises a little when breathing in (0..1). */
  breath?: number;
  /** Spine lean forward (radians). */
  lean?: number;
  /** Contrapposto: hips slide sideways, shoulders tilt the other way. */
  sway?: number;
  head?: { pitch?: number; turn?: number; tilt?: number };
  armL?: Partial<Limb>;
  armR?: Partial<Limb>;
  legL?: Partial<Limb>;
  legR?: Partial<Limb>;
}

export interface Build {
  /** Height of the hips above the ground. */
  hipY: number;
  hipW: number;
  shoulderW: number;
  torso: number; // hips to shoulders
  neck: number;
  headR: number;
  upperArm: number;
  foreArm: number;
  thigh: number;
  shin: number;
}

export interface Rig {
  hips: Frame;
  chest: Frame;
  head: Frame;
  shoulder: [V, V];
  elbow: [V, V];
  hand: [V, V];
  hip: [V, V];
  knee: [V, V];
  ankle: [V, V];
  /** Direction of each forearm, for holding tools. */
  foreDir: [V, V];
}

/** Direction of a limb: pitch swings it forward (+) or back (-) from hanging down; spread moves it outward. */
function limbDir(side: number, pitch: number, spread: number): V {
  const cs = Math.cos(spread);
  return norm([side * Math.sin(spread), -Math.cos(pitch) * cs, Math.sin(pitch) * cs]);
}

const frameFrom = (o: V, u: V, f: V): Frame => {
  const r = norm(cross(u, f));
  const f2 = norm(cross(r, u));
  return { o, r, u: norm(u), f: f2 };
};

/** Bends the skeleton into a pose. The model faces +z; side -1 is the character's right (screen left). */
export function pose(b: Build, ps: Pose): Rig {
  const bob = ps.bob ?? 0;
  const sway = ps.sway ?? 0;
  const lean = ps.lean ?? 0;
  const hipsO: V = [sway, b.hipY + bob, 0];
  const hips = frameFrom(hipsO, [Math.sin(-sway * 0.04), 1, 0], [0, 0, 1]);
  const spineUp = norm([-sway * 0.05, Math.cos(lean), Math.sin(lean)]);
  const chestO = add(hipsO, mul(spineUp, b.torso * 0.62 + (ps.breath ?? 0) * 0.5));
  const chest = frameFrom(chestO, spineUp, [0, -Math.sin(lean), Math.cos(lean)]);
  const neckTop = add(chestO, mul(spineUp, b.torso * 0.38 + b.neck));
  const hd = ps.head ?? {};
  const hu = norm([Math.sin(hd.tilt ?? 0), Math.cos(hd.pitch ?? 0), Math.sin(hd.pitch ?? 0)]);
  const hf = norm(rotY([0, -Math.sin(hd.pitch ?? 0), Math.cos(hd.pitch ?? 0)], hd.turn ?? 0));
  const head = frameFrom(add(neckTop, mul(hu, b.headR * 0.86)), hu, hf);

  const arm = (side: number, l: Partial<Limb> = {}) => {
    const sh = at(chest, side * b.shoulderW, b.torso * 0.3, 0);
    const d1 = limbDir(side, l.pitch ?? 0.08, l.spread ?? 0.12);
    const el = add(sh, mul(d1, b.upperArm));
    const d2 = limbDir(side, (l.pitch ?? 0.08) + (l.bend ?? 0.2), (l.spread ?? 0.12) * 0.6);
    const hand = add(el, mul(d2, b.foreArm));
    return { sh, el, hand, d2 };
  };
  const leg = (side: number, l: Partial<Limb> = {}) => {
    const hp = at(hips, side * b.hipW, -1, 0);
    const d1 = limbDir(side, l.pitch ?? 0, l.spread ?? 0.06);
    const kn = add(hp, mul(d1, b.thigh));
    const d2 = limbDir(side, (l.pitch ?? 0) - (l.bend ?? 0), (l.spread ?? 0.06) * 0.3);
    const an = add(kn, mul(d2, b.shin));
    return { hp, kn, an };
  };
  const aR = arm(-1, ps.armR), aL = arm(1, ps.armL);
  const lR = leg(-1, ps.legR), lL = leg(1, ps.legL);
  return {
    hips, chest, head,
    shoulder: [aR.sh, aL.sh], elbow: [aR.el, aL.el], hand: [aR.hand, aL.hand], foreDir: [aR.d2, aL.d2],
    hip: [lR.hp, lL.hp], knee: [lR.kn, lL.kn], ankle: [lR.an, lL.an],
  };
}

/** Where a model-space point lands on screen for a view (to frame portraits). */
export function screenOf(q: V, view: Omit<View, 'w' | 'h'>): [number, number] {
  const pitch = view.pitch ?? 0.52;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const U = rotY([0, cp, -sp], -view.yaw);
  const R = rotY([1, 0, 0], -view.yaw);
  const sc = view.scale ?? 1;
  return [view.ox + dot(q, R) * sc, view.oy - dot(q, U) * sc];
}

/** Hash for close-up textures. */
export function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffff) / 0xffff;
}

/** Hair clumps fanning out around an axis: a lit edge and a dark parting per clump. */
export function strands(head: Frame, crown: V, width: number): (p: V) => number {
  return (p) => {
    const q = sub(p, crown);
    const a = Math.atan2(dot(q, head.r), dot(q, head.f)) + dot(q, head.u) * 0.04;
    const k = a / width;
    const i = Math.floor(k);
    const u = k - i + (hash3(i, 7, 1) - 0.5) * 0.25;
    if (u < 0.22) return 0.13;
    if (u > 0.86) return -0.2;
    return 0;
  };
}

/** Curls: a jittered 3D grid of little balls, lit on the upper left, dark between them. */
export function curls(cell: number): (p: V, n: V) => number {
  return (p) => {
    const gx = Math.floor(p[0] / cell), gy = Math.floor(p[1] / cell), gz = Math.floor(p[2] / cell);
    let best = 1e9, second = 1e9, bc: V = [0, 0, 0];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const c: V = [(gx + i + hash3(gx + i, gy + j, gz + k)) * cell, (gy + j + hash3(gy + j, gz + k, gx + i)) * cell, (gz + k + hash3(gz + k, gx + i, gy + j)) * cell];
      const d = len(sub(p, c));
      if (d < best) { second = best; best = d; bc = c; } else if (d < second) second = d;
    }
    const s = dot(norm(sub(p, bc)), LIGHT);
    if (second - best < cell * 0.14 && s < 0.2) return -0.26;
    return s > 0.35 ? 0.14 : s < -0.3 ? -0.14 : 0;
  };
}
