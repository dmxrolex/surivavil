import { fbm2, rng } from './noise';
import { mix } from './palette';
import { P, blob, paint, rgba, withShadow, type Paint } from './paint';

/**
 * The opening before Jonas's story: three painted views of Titan (green, the
 * dust rising, the grey years) and Doctor Gorr's workshop at night.
 */

// ================================================================ Titan, three times

export const VISTA_W = 704;
export const VISTA_H = 396;

interface Look {
  skyTop: string; skyLow: string; sun: string | null; far: string; mid: string; midDark: string;
  ground: string; groundDark: string; water: string | null; haze: number; leaf: number;
}

const LOOKS: Look[] = [
  // Long ago: blue sky, green hills, a full river.
  { skyTop: '#5f97c9', skyLow: '#cfe3e6', sun: '#fff6d8', far: '#8fb3c2', mid: '#5f9a4a', midDark: '#3f7438', ground: '#6aa34c', groundDark: '#3f7a36', water: '#7fbfd8', haze: 0.12, leaf: 1 },
  // The dust: a yellow sky, the green going brown, the river shrinking.
  { skyTop: '#a8976e', skyLow: '#e0cf9e', sun: '#f6e2a8', far: '#b0a07c', mid: '#8c8650', midDark: '#6a6038', ground: '#a8875a', groundDark: '#7a5d3c', water: '#8a9a8a', haze: 0.32, leaf: 0.4 },
  // The grey years: no sun, no green, the river gone.
  { skyTop: '#4a4d52', skyLow: '#8d8f8e', sun: null, far: '#6f706f', mid: '#6b675e', midDark: '#4d4a44', ground: '#7d776c', groundDark: '#55514a', water: null, haze: 0.42, leaf: 0 },
];

/** The same valley at three moments. Stage 2 adds Gorr's workshop on the near hill. */
export function vista(stage: 0 | 1 | 2): Paint {
  const W = VISTA_W, H = VISTA_H;
  const p = paint(W, H, 2);
  const g = p.g;
  const L = LOOKS[stage];
  const r = rng(7 + stage);
  const horizon = 140;

  // ---- Sky.
  const sky = g.createLinearGradient(0, 0, 0, horizon + 20);
  sky.addColorStop(0, L.skyTop);
  sky.addColorStop(1, L.skyLow);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  if (L.sun) {
    const sx = 520, sy = 70;
    const glow = g.createRadialGradient(sx, sy, 0, sx, sy, stage ? 120 : 90);
    glow.addColorStop(0, rgba(L.sun, stage ? 0.55 : 0.9));
    glow.addColorStop(0.15, rgba(L.sun, stage ? 0.3 : 0.5));
    glow.addColorStop(1, rgba(L.sun, 0));
    g.fillStyle = glow;
    g.fillRect(0, 0, W, horizon + 40);
    g.fillStyle = rgba(L.sun, stage ? 0.55 : 1);
    g.beginPath(); g.arc(sx, sy, stage ? 16 : 13, 0, Math.PI * 2); g.fill();
  }
  // Clouds: soft white puffs long ago, long brown smears of dust later.
  for (let i = 0; i < 14; i++) {
    const cx = r() * W, cy = 20 + r() * 110, w = 50 + r() * 110;
    const col = stage === 0 ? '#ffffff' : stage === 1 ? '#d9c08a' : '#6b6d70';
    for (let k = 0; k < 6; k++) {
      const x = cx + (r() - 0.5) * w, y = cy + (r() - 0.5) * (stage ? 8 : 14);
      const rx = 18 + r() * 26, ry = stage ? 4 + r() * 5 : 8 + r() * 8;
      const gr = g.createRadialGradient(x, y, 0, x, y, rx);
      gr.addColorStop(0, rgba(col, stage === 0 ? 0.5 : 0.35));
      gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr;
      g.save(); g.translate(x, y); g.scale(1, ry / rx); g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.restore(); g.fill();
    }
  }

  // ---- Far mountains, two ranges, faded into the sky.
  const ridge = (base: number, amp: number, freq: number, seed: number) => (x: number) =>
    base - Math.abs(fbm2(x * freq, 0.5, 4, seed)) * amp - fbm2(x * freq * 3, 2.1, 2, seed + 9) * amp * 0.25;
  const range = (f: (x: number) => number, top: string, bottom: string, to: number) => {
    const gr = g.createLinearGradient(0, to - 80, 0, to);
    gr.addColorStop(0, top); gr.addColorStop(1, bottom);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) g.lineTo(x, f(x));
    g.lineTo(W, H); g.closePath(); g.fill();
  };
  range(ridge(120, 80, 0.006, 3), mix(L.far, L.skyLow, 0.45), mix(L.far, L.skyLow, 0.7), horizon);
  range(ridge(138, 50, 0.009, 11), mix(L.far, L.midDark, 0.3), mix(L.far, L.skyLow, 0.4), horizon + 10);

  // ---- The plain and the mid hills.
  const plain = g.createLinearGradient(0, horizon, 0, H);
  plain.addColorStop(0, mix(L.mid, L.skyLow, 0.35));
  plain.addColorStop(0.5, L.mid);
  plain.addColorStop(1, L.ground);
  g.fillStyle = plain;
  g.fillRect(0, horizon, W, H - horizon);
  const hills = ridge(170, 28, 0.012, 21);
  range(hills, mix(L.mid, L.skyLow, 0.15), L.midDark, horizon + 60);
  // Soft light and shade across the land.
  for (let i = 0; i < 40; i++) {
    const x = r() * W, y = horizon + 20 + r() * (H - horizon), rad = 30 + r() * 60;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, rgba(r() < 0.5 ? L.groundDark : mix(L.ground, '#ffffff', 0.2), 0.22));
    gr.addColorStop(1, rgba(L.ground, 0));
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // ---- The river, wide and bright long ago, then thin, then a dry scar.
  const riverPath = (half: number) => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const y = 170 + t * (H - 170) * 1.02;
      const x = 380 - t * 230 + Math.sin(t * 5.2) * 50 * t;
      pts.push([x, y]);
    }
    const path = new Path2D();
    pts.forEach(([x, y], i) => { const w = half * (0.15 + (i / 40) ** 1.3 * 1.6); if (i === 0) path.moveTo(x - w, y); else path.lineTo(x - w, y); });
    for (let i = pts.length - 1; i >= 0; i--) { const [x, y] = pts[i]; const w = half * (0.15 + (i / 40) ** 1.3 * 1.6); path.lineTo(x + w, y); }
    path.closePath();
    return path;
  };
  if (L.water) {
    const half = stage === 0 ? 26 : 12;
    g.fillStyle = rgba(L.groundDark, 0.5);
    g.fill(riverPath(half + 4));
    const wg = g.createLinearGradient(0, 170, 0, H);
    wg.addColorStop(0, mix(L.water, L.skyLow, 0.5)); wg.addColorStop(1, L.water);
    g.fillStyle = wg;
    g.fill(riverPath(half));
    g.save(); g.clip(riverPath(half));
    for (let i = 0; i < 60; i++) {
      const y = 174 + r() * (H - 174), x = 80 + r() * 320;
      g.strokeStyle = rgba('#ffffff', 0.25 + r() * 0.2); g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6 + r() * 10, y); g.stroke();
    }
    g.restore();
  } else {
    g.fillStyle = rgba('#3d3a35', 0.35);
    g.fill(riverPath(16));
    g.strokeStyle = rgba('#2c2a26', 0.4); g.lineWidth = 0.6;
    for (let i = 0; i < 50; i++) {
      const t = r(), y = 170 + t * (H - 170), x = 380 - t * 230 + Math.sin(t * 5.2) * 50 * t + (r() - 0.5) * 20 * t;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 10, y + r() * 4); g.stroke();
    }
  }

  // ---- Woods on the hills: green crowns, then thinning brown ones, then bare sticks.
  const trees: [number, number, number][] = [];
  for (let i = 0; i < 170; i++) {
    const x = r() * W, y = hills(x) + 4 + r() * 60, s = 3 + (y - horizon) * 0.05 + r() * 2;
    if (x > 560 && stage === 2) continue;
    trees.push([x, y, s]);
  }
  trees.sort((a, b) => a[1] - b[1]);
  for (const [x, y, s] of trees) {
    const alive = r() < L.leaf;
    g.fillStyle = rgba('#1a1a12', 0.25);
    g.beginPath(); g.ellipse(x + s * 0.4, y + 1, s * 0.9, s * 0.3, 0, 0, Math.PI * 2); g.fill();
    if (alive) {
      const leaf = stage === 0 ? [P.leaf.tip, P.leaf.base, P.leaf.deep] : ['#a8a05a', '#7d7440', '#4e4626'];
      blob(g, x, y - s, s, s * 1.15, leaf[0], leaf[1], leaf[2]);
    } else {
      g.strokeStyle = stage === 2 ? '#3f3c37' : '#5a4632'; g.lineWidth = Math.max(0.6, s * 0.18);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - s * 2.2);
      g.moveTo(x, y - s * 1.2); g.lineTo(x - s * 0.7, y - s * 1.9);
      g.moveTo(x, y - s * 1.5); g.lineTo(x + s * 0.6, y - s * 2.1); g.stroke();
    }
  }

  // ---- A town across the river.
  const houses: [number, number, number][] = [];
  for (let i = 0; i < 16; i++) houses.push([440 + r() * 110, 180 + r() * 22, 5 + r() * 3]);
  houses.sort((a, b) => a[1] - b[1]);
  for (const [x, y, s] of houses) {
    const wall = stage === 2 ? '#8a857b' : '#e6d8bd', roof = stage === 0 ? '#b0583f' : stage === 1 ? '#946048' : '#5b5550';
    g.fillStyle = rgba('#1a1a12', 0.25); g.fillRect(x - s + 1, y, s * 2, 1.4);
    g.fillStyle = wall; g.fillRect(x - s, y - s * 1.1, s * 2, s * 1.1);
    g.fillStyle = mix(wall, '#000000', 0.25); g.fillRect(x + s * 0.3, y - s * 1.1, s * 0.7, s * 1.1);
    g.fillStyle = roof; g.beginPath(); g.moveTo(x - s * 1.2, y - s * 1.05); g.lineTo(x, y - s * 2); g.lineTo(x + s * 1.2, y - s * 1.05); g.fill();
    if (stage === 2 && r() < 0.3) { g.fillStyle = '#ffd98a'; g.fillRect(x - s * 0.5, y - s * 0.7, 1.4, 1.4); }
  }
  if (stage === 2) {
    // Chimneys of the works, smoking.
    for (const [x, h] of [[528, 52], [544, 64]] as const) {
      g.fillStyle = '#4a4744'; g.fillRect(x, 198 - h, 5, h);
      for (let k = 0; k < 9; k++) {
        const sx = x + 2 + k * 9, sy = 198 - h - 6 - k * 5, rad = 6 + k * 2.4;
        const gr = g.createRadialGradient(sx, sy, 0, sx, sy, rad);
        gr.addColorStop(0, rgba('#3a3a3c', 0.45 - k * 0.04)); gr.addColorStop(1, rgba('#3a3a3c', 0));
        g.fillStyle = gr; g.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
      }
    }
  }

  // ---- The foreground.
  const near = (x: number) => 250 + fbm2(x * 0.01, 4.4, 3, 40) * 14;
  g.fillStyle = L.groundDark;
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 4) g.lineTo(x, near(x));
  g.lineTo(W, H); g.closePath(); g.fill();
  const fg = g.createLinearGradient(0, 244, 0, H);
  fg.addColorStop(0, L.ground); fg.addColorStop(1, L.groundDark);
  g.save();
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 4) g.lineTo(x, near(x) + 2);
  g.lineTo(W, H); g.closePath(); g.clip();
  g.fillStyle = fg; g.fillRect(0, 230, W, H);
  if (stage === 0) {
    // Long grass and flowers.
    for (let i = 0; i < 2600; i++) {
      const x = r() * W, y = near(x) + r() * (H - near(x) + 6), h = 4 + r() * 8;
      g.strokeStyle = r() < 0.5 ? P.grass.tip : r() < 0.5 ? P.grass.light : P.grass.dark; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 1, y - h * 0.6, x + (r() - 0.3) * 4, y - h); g.stroke();
    }
    for (let i = 0; i < 140; i++) {
      const x = r() * W, y = near(x) + 4 + r() * (H - near(x));
      g.fillStyle = ['#f4e4a0', '#f2f0ea', '#e8a0b0', '#b0b8f0'][i % 4];
      g.beginPath(); g.arc(x, y, 1.2, 0, Math.PI * 2); g.fill();
    }
  } else {
    // Cracked ground.
    g.strokeStyle = rgba(stage === 1 ? '#4a3420' : '#35322d', 0.6); g.lineWidth = 0.8;
    for (let i = 0; i < 90; i++) {
      let x = r() * W, y = near(x) + r() * (H - near(x));
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 22; y += (r() - 0.3) * 8; g.lineTo(x, y); }
      g.stroke();
    }
    // A few dead tufts.
    for (let i = 0; i < 260; i++) {
      const x = r() * W, y = near(x) + r() * (H - near(x)), h = 2 + r() * 5;
      g.strokeStyle = stage === 1 ? '#8a7a48' : '#6a665e'; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - h); g.stroke();
    }
  }
  g.restore();

  // ---- Dust coming up out of the ground.
  if (stage >= 1) {
    const vents: [number, number][] = stage === 1
      ? [[90, 272], [250, 200], [610, 206], [330, 282], [470, 238]]
      : [[60, 268], [200, 192], [300, 280], [420, 218], [660, 284], [120, 206]];
    for (const [vx, vy] of vents) {
      g.fillStyle = rgba('#2a2018', 0.55);
      g.beginPath(); g.ellipse(vx, vy, 7, 2.2, 0, 0, Math.PI * 2); g.fill();
      for (let k = 0; k < 16; k++) {
        const t = k / 16;
        const x = vx + Math.sin(t * 4 + vx) * 8 * t + t * 30, y = vy - t * (vy - 40) * 0.8, rad = 6 + t * 40;
        const col = stage === 1 ? '#c8ad78' : '#8b8679';
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, rgba(col, 0.42 * (1 - t * 0.6)));
        gr.addColorStop(1, rgba(col, 0));
        g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }
  }

  // ---- Gorr's workshop on the near hill: the one lit window.
  if (stage === 2) {
    const hill = (x: number) => 232 - Math.sin(((x - 560) / 160) * Math.PI) * 24;
    g.fillStyle = '#4d4a44';
    g.beginPath(); g.moveTo(540, H);
    for (let x = 540; x <= W; x += 4) g.lineTo(x, hill(x));
    g.lineTo(W, H); g.closePath(); g.fill();
    const bx = 610, by = hill(610) + 2;
    withShadow(g, 3, 2, 0.4, () => { g.fillStyle = '#5c5a55'; g.fillRect(bx - 22, by - 36, 44, 36); });
    g.fillStyle = '#4a4844'; g.fillRect(bx + 6, by - 36, 16, 36);
    g.fillStyle = '#3a3634'; g.beginPath(); g.moveTo(bx - 26, by - 34); g.lineTo(bx, by - 52); g.lineTo(bx + 26, by - 34); g.fill();
    // A round tower with a mast.
    g.fillStyle = '#5a5751'; g.fillRect(bx - 34, by - 58, 14, 58);
    blob(g, bx - 27, by - 58, 8, 6, '#8a877f', '#5a5751', '#3a3834');
    g.strokeStyle = '#2e2c29'; g.lineWidth = 1; g.beginPath(); g.moveTo(bx - 27, by - 64); g.lineTo(bx - 27, by - 96); g.stroke();
    g.lineWidth = 0.5; g.beginPath(); g.moveTo(bx - 27, by - 90); g.lineTo(bx - 40, by - 60); g.moveTo(bx - 27, by - 90); g.lineTo(bx - 14, by - 60); g.stroke();
    // The lit window.
    const glow = g.createRadialGradient(bx - 6, by - 20, 0, bx - 6, by - 20, 40);
    glow.addColorStop(0, 'rgba(255,214,140,0.55)'); glow.addColorStop(1, 'rgba(255,190,110,0)');
    g.fillStyle = glow; g.fillRect(bx - 50, by - 60, 90, 80);
    g.fillStyle = '#ffd98a'; g.fillRect(bx - 12, by - 26, 10, 12);
    g.fillStyle = '#c8923e'; g.fillRect(bx - 7.5, by - 26, 1, 12); g.fillRect(bx - 12, by - 20.5, 10, 1);
  }

  // ---- Haze toward the horizon, thick in the dust years.
  const hz = g.createLinearGradient(0, horizon - 60, 0, H);
  hz.addColorStop(0, rgba(L.skyLow, 0));
  hz.addColorStop(0.3, rgba(L.skyLow, L.haze));
  hz.addColorStop(1, rgba(L.skyLow, L.haze * 0.3));
  g.fillStyle = hz; g.fillRect(0, 0, W, H);
  // A soft dark edge, like an old photograph.
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.7);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  return p;
}

// ================================================================ the workshop

export const LAB_W = 352;
export const LAB_H = 224;
/** The back wall's face runs from the top down to here; the floor starts below. */
export const LAB_WALL = 64;

const STONE_W = { deep: '#3e3a36', dark: '#58524b', base: '#6e675e', light: '#8a8277' };

/** The room: back wall with window, shelves and chalkboard, a plank floor, side walls, lamplight. */
export function labRoom(): Paint {
  const W = LAB_W, H = LAB_H;
  const p = paint(W, H);
  const g = p.g;
  const r = rng(91);

  // ---- Floor: wide boards.
  g.fillStyle = P.floor.dark;
  g.fillRect(0, 0, W, H);
  for (let y = LAB_WALL; y < H; y += 9) {
    let x = -r() * 40;
    while (x < W) {
      const len = 40 + r() * 50;
      const tone = r();
      const gr = g.createLinearGradient(0, y, 0, y + 9);
      gr.addColorStop(0, tone > 0.5 ? P.floor.light : P.floor.base);
      gr.addColorStop(1, P.floor.dark);
      g.fillStyle = gr;
      g.beginPath(); g.roundRect(x + 0.4, y + 0.4, len - 0.8, 8.2, 1); g.fill();
      g.fillStyle = rgba(P.floor.deep, 0.5);
      g.beginPath(); g.arc(x + 3, y + 4.5, 0.5, 0, 7); g.arc(x + len - 3, y + 4.5, 0.5, 0, 7); g.fill();
      x += len;
    }
  }
  // A worn rug in the middle.
  g.fillStyle = '#5e3a48'; g.beginPath(); g.roundRect(120, 140, 112, 50, 4); g.fill();
  g.strokeStyle = '#c9a76a'; g.lineWidth = 1; g.beginPath(); g.roundRect(124, 144, 104, 42, 3); g.stroke();
  g.strokeStyle = rgba('#c9a76a', 0.5); g.lineWidth = 0.6;
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(136 + i * 16, 150); g.lineTo(144 + i * 16, 165); g.lineTo(136 + i * 16, 180); g.stroke(); }
  // Papers dropped on the floor.
  for (let i = 0; i < 9; i++) {
    const x = 70 + r() * 220, y = 120 + r() * 80;
    g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 1.2);
    g.fillStyle = rgba('#000000', 0.2); g.fillRect(-4.5, -2.5, 10, 7);
    g.fillStyle = '#e6ddc8'; g.fillRect(-5, -3.5, 10, 7);
    g.strokeStyle = rgba('#5a5048', 0.5); g.lineWidth = 0.3;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(-4, -2 + k * 1.5); g.lineTo(3 - r() * 2, -2 + k * 1.5); g.stroke(); }
    g.restore();
  }

  // ---- The back wall.
  const wall = g.createLinearGradient(0, 0, 0, LAB_WALL);
  wall.addColorStop(0, STONE_W.dark); wall.addColorStop(1, STONE_W.base);
  g.fillStyle = wall; g.fillRect(0, 0, W, LAB_WALL);
  for (let row = 0; row * 8 < LAB_WALL; row++) {
    for (let x = (row % 2) * -10; x < W; x += 20) {
      g.fillStyle = rgba(r() < 0.5 ? STONE_W.light : STONE_W.deep, 0.18);
      g.beginPath(); g.roundRect(x + 0.6, row * 8 + 0.6, 18.8, 6.8, 1.6); g.fill();
    }
  }
  g.strokeStyle = rgba(STONE_W.deep, 0.6); g.lineWidth = 0.5;
  for (let row = 0; row * 8 < LAB_WALL; row++) { g.beginPath(); g.moveTo(0, row * 8); g.lineTo(W, row * 8); g.stroke(); }
  // Skirting where wall meets floor.
  g.fillStyle = P.wood.deep; g.fillRect(0, LAB_WALL - 3, W, 3);

  // The big arched window: a grey night sky with dust, and no stars.
  const wx = 150, wy = 8, ww = 52, wh = 46;
  withShadow(g, 2, 1.5, 0.5, () => { g.fillStyle = P.wood.dark; g.beginPath(); g.roundRect(wx - 3, wy - 3, ww + 6, wh + 6, [26, 26, 2, 2]); g.fill(); });
  const sky = g.createLinearGradient(0, wy, 0, wy + wh);
  sky.addColorStop(0, '#2c3036'); sky.addColorStop(1, '#575a5c');
  g.fillStyle = sky; g.beginPath(); g.roundRect(wx, wy, ww, wh, [24, 24, 0, 0]); g.fill();
  g.save(); g.beginPath(); g.roundRect(wx, wy, ww, wh, [24, 24, 0, 0]); g.clip();
  for (let i = 0; i < 14; i++) {
    const x = wx + r() * ww, y = wy + 10 + r() * wh, rad = 6 + r() * 12;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(140,136,124,0.25)'); gr.addColorStop(1, 'rgba(140,136,124,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // Rooftops of the town far below.
  g.fillStyle = '#25272a';
  for (let x = wx; x < wx + ww; x += 7) { const h = 3 + r() * 6; g.fillRect(x, wy + wh - h, 6, h); }
  g.fillStyle = '#e8c27a'; g.fillRect(wx + 12, wy + wh - 3, 1, 1); g.fillRect(wx + 33, wy + wh - 5, 1, 1);
  g.restore();
  g.strokeStyle = P.wood.dark; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + 26); g.lineTo(wx + ww, wy + 26); g.stroke();
  g.fillStyle = P.wood.base; g.fillRect(wx - 4, wy + wh + 1, ww + 8, 3);

  // Shelves of jars and books on the left.
  for (const sy of [18, 36]) {
    withShadow(g, 1.5, 1.5, 0.5, () => { g.fillStyle = P.wood.base; g.fillRect(24, sy, 90, 2.6); });
    let x = 27;
    while (x < 110) {
      const kind = r();
      if (kind < 0.5) {
        const h = 6 + r() * 5, w = 2 + r() * 2.5;
        g.fillStyle = ['#6a4a3a', '#3e5a4a', '#5a4a6a', '#7a6a3a', '#4a5a6e'][Math.floor(r() * 5)];
        g.fillRect(x, sy - h, w, h);
        g.fillStyle = rgba('#ffffff', 0.15); g.fillRect(x, sy - h, 0.6, h);
        x += w + 0.4;
      } else {
        const h = 5 + r() * 3, w = 4 + r() * 2;
        const glass = ['#9ac0b0', '#c0b07a', '#a0a8c8', '#b0d0a0'][Math.floor(r() * 4)];
        g.fillStyle = rgba(glass, 0.7); g.beginPath(); g.roundRect(x, sy - h, w, h, 1.2); g.fill();
        g.fillStyle = rgba('#ffffff', 0.4); g.fillRect(x + 0.6, sy - h + 1, 0.6, h - 2);
        g.fillStyle = '#6a5040'; g.fillRect(x + 0.8, sy - h - 1.2, w - 1.6, 1.4);
        x += w + 1.5;
      }
    }
  }

  // The chalkboard: Titan as a circle with seven marks, and sums all round it.
  const cx = 236, cy = 6, cw = 92, ch = 46;
  withShadow(g, 2, 1.5, 0.5, () => { g.fillStyle = P.wood.dark; g.beginPath(); g.roundRect(cx - 3, cy - 3, cw + 6, ch + 6, 2); g.fill(); });
  g.fillStyle = '#2d3a34'; g.fillRect(cx, cy, cw, ch);
  g.strokeStyle = 'rgba(230,230,220,0.8)'; g.lineWidth = 0.7;
  g.beginPath(); g.arc(cx + 30, cy + 23, 16, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i / 7) * Math.PI * 2;
    const x = cx + 30 + Math.cos(a) * 16, y = cy + 23 + Math.sin(a) * 16;
    g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(cx + 30, cy + 23); g.lineTo(x, y); g.stroke();
  }
  g.lineWidth = 0.45;
  for (let i = 0; i < 9; i++) {
    const y = cy + 6 + i * 4.4;
    g.beginPath(); g.moveTo(cx + 54, y);
    for (let x = cx + 54; x < cx + cw - 4 - r() * 12; x += 2) g.lineTo(x, y + (r() - 0.5) * 1.2);
    g.stroke();
  }
  g.fillStyle = '#d8d4c8'; g.fillRect(cx + 4, cy + ch - 1, 6, 1.4);

  // ---- Side walls and the front wall with the door.
  const side = (x: number, w: number) => {
    const gr = g.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, STONE_W.deep); gr.addColorStop(1, STONE_W.dark);
    g.fillStyle = gr; g.fillRect(x, 0, w, H);
    g.fillStyle = STONE_W.light; g.fillRect(x, 0, w, 1.2);
  };
  side(0, 10);
  side(W - 10, 10);
  g.fillStyle = STONE_W.dark; g.fillRect(0, H - 8, 160, 8); g.fillRect(192, H - 8, W - 192, 8);
  g.fillStyle = STONE_W.light; g.fillRect(0, H - 8, 160, 1); g.fillRect(192, H - 8, W - 192, 1);
  g.fillStyle = '#16120e'; g.fillRect(160, H - 8, 32, 8);

  // ---- Shade under the walls.
  const shade = (x0: number, y0: number, x1: number, y1: number, a: number) => {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, `rgba(12,8,6,${a})`); gr.addColorStop(1, 'rgba(12,8,6,0)');
    g.fillStyle = gr;
    g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || W, Math.abs(y1 - y0) || H);
  };
  shade(0, LAB_WALL, 0, LAB_WALL + 14, 0.5);
  shade(10, 0, 26, 0, 0.45);
  shade(W - 10, 0, W - 26, 0, 0.45);
  shade(0, H - 8, 0, H - 20, 0.4);

  // ---- Night, and two warm pools of light: the bench lamp and the stove.
  g.fillStyle = 'rgba(18,20,34,0.42)';
  g.fillRect(0, 0, W, H);
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const [x, y, rad, a] of [[96, 96, 110, 0.32], [318, 150, 70, 0.22], [176, 30, 40, 0.04]] as const) {
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(255,178,92,${a})`); gr.addColorStop(1, 'rgba(255,160,80,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.restore();
  return p;
}

/** Gorr's bench: tools, the journal, a brass lamp (frames flicker). */
export function bench(frame: number): Paint {
  const p = paint(72, 40), g = p.g;
  // Legs and the shelf below.
  for (const x of [5, 64]) { g.fillStyle = P.wood.deep; g.fillRect(x, 18, 3, 21); }
  g.fillStyle = P.wood.dark; g.fillRect(6, 30, 60, 2.4);
  blob(g, 18, 28, 5, 2.5, '#8a8f8c', '#5c605e', '#3a3d3c');
  g.fillStyle = '#6a5a40'; g.fillRect(36, 25, 10, 5); g.fillRect(48, 26, 8, 4);
  withShadow(g, 2, 2, 0.5, () => {
    const gr = g.createLinearGradient(0, 10, 0, 20);
    gr.addColorStop(0, P.wood.light); gr.addColorStop(1, P.wood.base);
    g.fillStyle = gr; g.beginPath(); g.roundRect(1, 10, 70, 10, 1.5); g.fill();
  });
  g.fillStyle = P.wood.dark; g.fillRect(1, 19, 70, 2.5);
  // The open journal.
  g.fillStyle = rgba('#000000', 0.25); g.fillRect(26, 10.5, 20, 7);
  g.fillStyle = '#efe6d0'; g.fillRect(25, 9, 9.6, 7); g.fillRect(35.4, 9, 9.6, 7);
  g.strokeStyle = rgba('#4a4038', 0.55); g.lineWidth = 0.3;
  for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(26, 10.5 + k * 1.4); g.lineTo(33.5, 10.5 + k * 1.4); g.moveTo(36.5, 10.5 + k * 1.4); g.lineTo(43.5, 10.5 + k * 1.4); g.stroke(); }
  g.fillStyle = '#7a4a2a'; g.fillRect(34.6, 9, 0.8, 7);
  // Tools: calipers, a lens, a little hammer.
  g.strokeStyle = '#b8b2a4'; g.lineWidth = 0.6;
  g.beginPath(); g.moveTo(52, 16); g.lineTo(56, 10); g.lineTo(60, 16); g.stroke();
  blob(g, 14, 13, 3, 2, '#d8e8e8', '#9ab0b4', '#5a6e72');
  g.fillStyle = P.wood.dark; g.fillRect(62, 14, 7, 1.2); g.fillStyle = '#6e6b65'; g.fillRect(66, 12.5, 2.4, 4);
  // The lamp.
  g.fillStyle = '#8a6a32'; g.fillRect(5, 6, 2, 9); g.fillRect(2.5, 14, 7, 1.6);
  const glow = g.createRadialGradient(6, 4, 0, 6, 4, 14);
  glow.addColorStop(0, `rgba(255,214,140,${frame ? 0.8 : 0.65})`); glow.addColorStop(1, 'rgba(255,190,110,0)');
  g.fillStyle = glow; g.fillRect(0, 0, 24, 18);
  blob(g, 6, 4, 3.2, 3.6, '#fff4cc', '#f2c66a', '#b88634');
  g.fillStyle = '#6a4a22'; g.fillRect(3.6, 0.2, 4.8, 1.2);
  return p;
}

/** The Engine, as a model on its stand: a brass ring with seven sockets, six of them lit. */
export function engineModel(frame: number): Paint {
  const p = paint(56, 52), g = p.g;
  withShadow(g, 3, 2, 0.5, () => {
    const gr = g.createLinearGradient(0, 38, 0, 50);
    gr.addColorStop(0, '#7a6a52'); gr.addColorStop(1, '#4a3e2e');
    g.fillStyle = gr; g.beginPath(); g.ellipse(28, 44, 24, 6.5, 0, 0, Math.PI * 2); g.fill();
  });
  g.fillStyle = '#5a4a36'; g.fillRect(4, 42, 48, 3);
  // Struts.
  g.strokeStyle = '#9a7a3e'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(12, 43); g.lineTo(20, 22); g.moveTo(44, 43); g.lineTo(36, 22); g.moveTo(28, 45); g.lineTo(28, 30); g.stroke();
  // The ring, seen at an angle.
  const ring = (rx: number, ry: number, w: number, col: string) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.ellipse(28, 22, rx, ry, 0, 0, Math.PI * 2); g.stroke(); };
  ring(20, 13, 3.2, '#6a5226');
  ring(20, 13, 2.2, '#c8a052');
  g.strokeStyle = '#f2d890'; g.lineWidth = 0.7; g.beginPath(); g.ellipse(28, 22, 20, 13, 0, Math.PI * 1.05, Math.PI * 1.6); g.stroke();
  // Seven sockets round the ring; the last one is empty.
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i / 7) * Math.PI * 2;
    const x = 28 + Math.cos(a) * 20, y = 22 + Math.sin(a) * 13;
    blob(g, x, y, 2.6, 2.4, '#e2c27a', '#9a7a3e', '#5a4420');
    if (i < 6) {
      const pulse = frame ? 0.75 : 0.55;
      const gl = g.createRadialGradient(x, y, 0, x, y, 6);
      gl.addColorStop(0, `rgba(150,236,214,${pulse})`); gl.addColorStop(1, 'rgba(120,220,200,0)');
      g.fillStyle = gl; g.fillRect(x - 6, y - 6, 12, 12);
      blob(g, x, y - 0.3, 1.5, 1.5, '#e6fff6', '#8fe0c8', '#3e8f80');
    } else {
      g.fillStyle = '#1e1a14'; g.beginPath(); g.arc(x, y, 1.3, 0, Math.PI * 2); g.fill();
    }
  }
  // The hub.
  blob(g, 28, 22, 5, 4, '#e8cf8a', '#a8843e', '#5e4620');
  g.fillStyle = '#2a2016'; g.beginPath(); g.arc(28, 22, 1.6, 0, Math.PI * 2); g.fill();
  return p;
}

/** Yara's cot against the wall, with a blanket and a rag doll. */
export function cot(): Paint {
  const p = paint(30, 46), g = p.g;
  withShadow(g, 2, 2, 0.5, () => { g.fillStyle = P.wood.dark; g.beginPath(); g.roundRect(1, 1, 28, 44, 2.5); g.fill(); });
  g.fillStyle = P.wood.base; g.fillRect(1, 1, 28, 4);
  blob(g, 15, 10, 9.5, 3.4, '#f6f1e4', '#e2dac8', '#b5ab98');
  const bl = g.createLinearGradient(0, 16, 0, 44);
  bl.addColorStop(0, '#8fa6b8'); bl.addColorStop(1, '#5a6f82');
  g.fillStyle = bl; g.beginPath(); g.roundRect(3, 16, 24, 27, 2); g.fill();
  g.strokeStyle = rgba('#e6dcc6', 0.5); g.lineWidth = 0.5;
  for (let y = 20; y < 42; y += 5) { g.beginPath(); g.moveTo(4, y); g.lineTo(26, y); g.stroke(); }
  // The rag doll.
  blob(g, 21, 11, 2.2, 2.2, '#f2d8b8', '#d8b090', '#a07a5a');
  g.fillStyle = '#a8604f'; g.beginPath(); g.roundRect(18.6, 13, 4.8, 5, 1.2); g.fill();
  return p;
}

/** Yara's low table, covered in green drawings. */
export function drawTable(): Paint {
  const p = paint(28, 18), g = p.g;
  for (const x of [3, 23]) { g.fillStyle = P.wood.deep; g.fillRect(x, 8, 2, 9); }
  withShadow(g, 1.5, 1.5, 0.5, () => { g.fillStyle = P.wood.light; g.beginPath(); g.roundRect(1, 3, 26, 7, 1.5); g.fill(); });
  g.fillStyle = P.wood.dark; g.fillRect(1, 9, 26, 2);
  for (const [x, y, a] of [[5, 3.5, -0.2], [13, 4, 0.15], [19, 3.2, -0.05]] as const) {
    g.save(); g.translate(x + 3.5, y + 2.5); g.rotate(a);
    g.fillStyle = '#efe8d6'; g.fillRect(-3.5, -2.5, 7, 5);
    g.fillStyle = '#6fae4a'; g.fillRect(-3, 0.6, 6, 1.6);
    g.fillStyle = '#4d8a3a'; g.beginPath(); g.arc(-1, -0.4, 1.2, 0, 7); g.fill();
    g.fillStyle = '#e8c860'; g.fillRect(1.6, -1.8, 0.7, 0.7);
    g.restore();
  }
  return p;
}

/** A tray of seven stones on a stand: six glow, one is dull and cold. */
export function stoneTray(frame: number): Paint {
  const p = paint(30, 26), g = p.g;
  g.fillStyle = P.wood.deep; g.fillRect(13.5, 10, 3, 15);
  g.fillStyle = P.wood.dark; g.beginPath(); g.ellipse(15, 24.5, 7, 1.8, 0, 0, 7); g.fill();
  withShadow(g, 1.5, 1.5, 0.5, () => { g.fillStyle = '#3a2e26'; g.beginPath(); g.roundRect(1, 4, 28, 8, 2); g.fill(); });
  g.fillStyle = '#5a2e2e'; g.beginPath(); g.roundRect(2.4, 5, 25.2, 5.6, 1.4); g.fill();
  for (let i = 0; i < 7; i++) {
    const x = 5 + i * 3.4, y = 7.6;
    if (i < 6) {
      const gl = g.createRadialGradient(x, y, 0, x, y, 5);
      gl.addColorStop(0, `rgba(150,236,214,${frame ? 0.55 : 0.4})`); gl.addColorStop(1, 'rgba(120,220,200,0)');
      g.fillStyle = gl; g.fillRect(x - 5, y - 5, 10, 10);
      blob(g, x, y, 1.4, 1.6, '#e6fff6', '#8fe0c8', '#3e8f80');
    } else blob(g, x, y, 1.4, 1.6, '#9a9a96', '#6a6a66', '#3a3a38');
  }
  return p;
}

/** A small cabinet with Yara's medicine bottles on top. */
export function cabinet(): Paint {
  const p = paint(26, 34), g = p.g;
  withShadow(g, 2, 2, 0.5, () => {
    const gr = g.createLinearGradient(0, 8, 26, 8);
    gr.addColorStop(0, P.wood.light); gr.addColorStop(1, P.wood.dark);
    g.fillStyle = gr; g.beginPath(); g.roundRect(1, 10, 24, 23, 1.5); g.fill();
  });
  g.strokeStyle = P.wood.deep; g.lineWidth = 0.6; g.strokeRect(3, 13, 9, 17); g.strokeRect(14, 13, 9, 17);
  g.fillStyle = '#c8a052'; g.fillRect(10.5, 20, 1, 2); g.fillRect(14.5, 20, 1, 2);
  for (const [x, h, col] of [[4, 7, '#8a5a3a'], [9, 5, '#a8c0b8'], [13, 8, '#6a4a3a'], [18, 6, '#8a5a3a']] as const) {
    g.fillStyle = rgba(col, 0.85); g.beginPath(); g.roundRect(x, 10 - h, 3.6, h, 1); g.fill();
    g.fillStyle = '#e6dcc6'; g.fillRect(x + 0.4, 10 - h * 0.6, 2.8, h * 0.3);
    g.fillStyle = '#3a2a22'; g.fillRect(x + 0.8, 9 - h, 2, 1.2);
  }
  // A spoon.
  g.strokeStyle = '#c8c2b4'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(22, 9.4); g.lineTo(25, 8); g.stroke();
  return p;
}

/** The iron stove in the corner, glowing (two frames). */
export function stove(frame: number): Paint {
  const p = paint(26, 40), g = p.g;
  g.fillStyle = '#2a2826'; g.fillRect(10, 0, 5, 16);
  withShadow(g, 2, 2, 0.5, () => { blob(g, 13, 26, 11, 12, '#6a6662', '#3a3836', '#1e1c1b'); });
  g.fillStyle = '#1a1210'; g.beginPath(); g.roundRect(7, 24, 12, 8, 2); g.fill();
  const gl = g.createRadialGradient(13, 29, 0, 13, 29, 9);
  gl.addColorStop(0, `rgba(255,170,80,${frame ? 0.95 : 0.8})`); gl.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = gl; g.fillRect(3, 20, 20, 18);
  g.fillStyle = '#2a2826'; g.fillRect(4, 36, 3, 4); g.fillRect(19, 36, 3, 4);
  return p;
}

/** Edwin's box: closed, then open with a stone far too bright. */
export function haleBox(open: number): Paint {
  const p = paint(20, 16), g = p.g;
  if (open) {
    const gl = g.createRadialGradient(10, 7, 0, 10, 7, 10);
    gl.addColorStop(0, 'rgba(220,200,255,0.85)'); gl.addColorStop(1, 'rgba(190,160,255,0)');
    g.fillStyle = gl; g.fillRect(0, 0, 20, 16);
  }
  withShadow(g, 1.5, 1.5, 0.5, () => { g.fillStyle = '#3a2428'; g.beginPath(); g.roundRect(2, 7, 16, 8, 1.5); g.fill(); });
  g.fillStyle = '#c9a75a'; g.fillRect(9, 9, 2, 2);
  if (open) {
    g.fillStyle = '#5a2e3a'; g.fillRect(3, 8, 14, 3);
    blob(g, 10, 8, 3, 2.6, '#ffffff', '#d8c8ff', '#8a6ad8');
  } else {
    g.fillStyle = '#4a2e34'; g.beginPath(); g.roundRect(1.5, 5.5, 17, 3.5, 1.2); g.fill();
  }
  return p;
}
