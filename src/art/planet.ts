import Phaser from 'phaser';
import { LANDS } from '../data/lands';
import { OCEAN, mix, toU32, type Ramp } from './palette';
import { bayer, fbm3 } from './noise';

const MAP_W = 360;
const MAP_H = 180;
const OCEAN_ID = 255;
const DIM_TO = '#1d2127';

/**
 * Titan, drawn as a pixel-art planet. The surface map is generated once;
 * every frame only shifts longitude, so rotating is cheap.
 * Lighting uses 4 flat bands with ordered dithering. No gradients.
 */
export class Planet {
  readonly size: number;
  private region = new Uint8Array(MAP_W * MAP_H);
  private detail = new Uint8Array(MAP_W * MAP_H);
  private border = new Uint8Array(MAP_W * MAP_H);
  private pxIndex: Int32Array; // screen pixel -> index into precomputed arrays, -1 outside
  private pxLon: Float32Array;
  private pxLat: Uint16Array;
  private pxBand: Uint8Array;
  private pxRim: Uint8Array;
  private colors: Uint32Array[] = []; // [region][band] normal
  private dimmed: Uint32Array[] = [];
  private tex: Phaser.Textures.CanvasTexture;
  private img: ImageData;
  private buf: Uint32Array;

  rotation = 0; // radians
  focus = -1; // land index to highlight, -1 = none

  constructor(scene: Phaser.Scene, key: string, readonly radius: number) {
    this.size = radius * 2 + 4;
    this.buildMap();
    this.buildPalettes();

    const n = this.size * this.size;
    this.pxIndex = new Int32Array(n).fill(-1);
    this.pxLon = new Float32Array(n);
    this.pxLat = new Uint16Array(n);
    this.pxBand = new Uint8Array(n);
    this.pxRim = new Uint8Array(n);
    this.buildScreen();

    if (scene.textures.exists(key)) scene.textures.remove(key);
    this.tex = scene.textures.createCanvas(key, this.size, this.size)!;
    this.tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    const ctx = this.tex.getContext();
    this.img = ctx.createImageData(this.size, this.size);
    this.buf = new Uint32Array(this.img.data.buffer);
    this.render();
  }

  private buildMap(): void {
    const seeds = LANDS.map((l) => vec(rad(l.lon), rad(l.lat)));
    for (let y = 0; y < MAP_H; y++) {
      const lat = Math.PI / 2 - ((y + 0.5) / MAP_H) * Math.PI;
      for (let x = 0; x < MAP_W; x++) {
        const lon = ((x + 0.5) / MAP_W) * Math.PI * 2 - Math.PI;
        const [vx, vy, vz] = vec(lon, lat);
        // Warp the lookup point so borders are ragged and natural.
        const wx = vx + 0.38 * fbm3(vx * 2.1, vy * 2.1, vz * 2.1, 3, 11);
        const wy = vy + 0.38 * fbm3(vx * 2.1, vy * 2.1, vz * 2.1, 3, 23);
        const wz = vz + 0.38 * fbm3(vx * 2.1, vy * 2.1, vz * 2.1, 3, 37);
        let best = 0, bestD = Infinity;
        for (let i = 0; i < seeds.length; i++) {
          const s = seeds[i];
          const d = (1 - (wx * s[0] + wy * s[1] + wz * s[2]) / Math.hypot(wx, wy, wz)) * LANDS[i].weight;
          if (d < bestD) { bestD = d; best = i; }
        }
        const idx = y * MAP_W + x;
        const sea = fbm3(vx * 1.3 + 9, vy * 1.3, vz * 1.3, 3, 5);
        this.region[idx] = sea < -0.26 && best !== 0 ? OCEAN_ID : best;
        this.detail[idx] = fbm3(vx * 7, vy * 7, vz * 7, 2, 77) > 0.12 ? 1 : 0;
      }
    }
    for (let y = 0; y < MAP_H; y++)
      for (let x = 0; x < MAP_W; x++) {
        const r = this.region[y * MAP_W + x];
        const right = this.region[y * MAP_W + ((x + 1) % MAP_W)];
        const down = this.region[Math.min(MAP_H - 1, y + 1) * MAP_W + x];
        if (r !== right || r !== down) this.border[y * MAP_W + x] = 1;
      }
  }

  private buildPalettes(): void {
    const ramps: Ramp[] = LANDS.map((l) => l.ramp);
    const make = (r: Ramp, dim: boolean) =>
      Uint32Array.from(r.map((c) => toU32(dim ? mix(c, DIM_TO, 0.72) : c)));
    ramps.forEach((r, i) => {
      this.colors[i] = make(r, false);
      this.dimmed[i] = make(r, true);
    });
    this.colors[OCEAN_ID] = make(OCEAN, false);
    this.dimmed[OCEAN_ID] = make(OCEAN, true);
  }

  private buildScreen(): void {
    const R = this.radius;
    const c = this.size / 2;
    const L = norm([-0.55, -0.55, 0.63]);
    for (let py = 0; py < this.size; py++)
      for (let px = 0; px < this.size; px++) {
        const i = py * this.size + px;
        const nx = (px + 0.5 - c) / R;
        const ny = (py + 0.5 - c) / R;
        const d2 = nx * nx + ny * ny;
        if (d2 > 1) {
          if (d2 <= Math.pow((R + 1.3) / R, 2)) this.pxRim[i] = 1;
          continue;
        }
        const nz = Math.sqrt(1 - d2);
        const lat = Math.asin(-ny);
        this.pxIndex[i] = i;
        this.pxLon[i] = Math.atan2(nx, nz);
        this.pxLat[i] = Math.min(MAP_H - 1, Math.floor(((Math.PI / 2 - lat) / Math.PI) * MAP_H));
        const light = nx * L[0] + ny * L[1] + nz * L[2] + (bayer(px, py) - 0.5) * 0.16;
        this.pxBand[i] = light > 0.62 ? 0 : light > 0.12 ? 1 : light > -0.32 ? 2 : 3;
      }
  }

  render(): void {
    const buf = this.buf;
    const rim = toU32('#3a424c');
    const edge = toU32('#efe6d2');
    const edgeDark = toU32('#b9ae94');
    const TAU = Math.PI * 2;
    for (let i = 0; i < buf.length; i++) {
      if (this.pxIndex[i] < 0) {
        buf[i] = this.pxRim[i] ? rim : 0;
        continue;
      }
      let u = (this.pxLon[i] + this.rotation + Math.PI) / TAU;
      u -= Math.floor(u);
      const mi = this.pxLat[i] * MAP_W + Math.min(MAP_W - 1, Math.floor(u * MAP_W));
      const r = this.region[mi];
      let band = this.pxBand[i];
      if (this.detail[mi] && band < 3) band++;
      if (this.focus >= 0 && r === this.focus && this.border[mi]) {
        buf[i] = this.pxBand[i] < 3 ? edge : edgeDark;
        continue;
      }
      const pal = this.focus >= 0 && r !== this.focus ? this.dimmed[r] : this.colors[r];
      buf[i] = pal[band];
    }
    this.tex.getContext().putImageData(this.img, 0, 0);
    this.tex.refresh();
  }
}

function rad(d: number) { return (d * Math.PI) / 180; }
function vec(lon: number, lat: number): [number, number, number] {
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
}
function norm(v: number[]) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
