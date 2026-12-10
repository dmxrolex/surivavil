import { rng, fbm2 } from './noise';
import { P, PAINT_SCALE, blob, foliage, paint, rgba, withShadow, type Paint } from './paint';
import type { CropId } from './hollow';

/**
 * Green Hollow, painted: the ground (grass, earth, stepping stones, the cliff,
 * the fence, the cabin floor) as one big canvas, and every object as its own
 * smooth sprite. Map characters: m grass, . earth, = stepping stones,
 * P plank floor, S cabin wall, h hill, f fence.
 */
const T = 16;

export function paintHollowGround(rows: string[], seed: number): Paint {
  const R = rows.length, C = Math.max(...rows.map((r) => r.length));
  const W = C * T, H = R * T;
  const p = paint(W, H);
  const g = p.g;
  const r = rng(seed);
  const at = (c: number, rr: number) => rows[Math.max(0, Math.min(R - 1, rr))][Math.max(0, Math.min(C - 1, c))] ?? 'm';
  const chAt = (x: number, y: number) => at(Math.floor(x / T), Math.floor(y / T));
  const isFace = (c: number, rr: number) => at(c, rr) === 'h' && at(c, rr + 1) !== 'h';

  // ---- Grass: a base, then wide soft patches of light and shade.
  g.fillStyle = P.grass.base;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < (W * H) / 900; i++) {
    const x = r() * W, y = r() * H, rad = 12 + r() * 40;
    const col = r() < 0.5 ? P.grass.light : P.grass.dark;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, rgba(col, 0.28));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // ---- Earth: tiles joined into soft rounded shapes.
  const earth = new Path2D();
  for (let rr = 0; rr < R; rr++)
    for (let c = 0; c < C; c++) {
      if (at(c, rr) !== '.') continue;
      const j = () => (r() - 0.5) * 2.4;
      earth.roundRect(c * T - 2.5 + j(), rr * T - 2.5 + j(), T + 5, T + 5, 7);
    }
  g.save();
  g.clip(earth);
  g.fillStyle = P.earth.base;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < (W * H) / 500; i++) {
    const x = r() * W, y = r() * H;
    if (chAt(x, y) !== '.') continue;
    const rad = 4 + r() * 14, col = r() < 0.5 ? P.earth.light : P.earth.dark;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, rgba(col, 0.35));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // Pebbles, each with a highlight and a tiny shadow.
  for (let i = 0; i < (W * H) / 140; i++) {
    const x = r() * W, y = r() * H;
    if (chAt(x, y) !== '.') continue;
    const rad = 0.5 + r() * 1.1;
    g.fillStyle = rgba(P.earth.deep, 0.5);
    g.beginPath(); g.ellipse(x + 0.3, y + 0.5, rad, rad * 0.7, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = r() < 0.5 ? P.earth.pale : P.stone.light;
    g.beginPath(); g.ellipse(x, y, rad, rad * 0.7, 0, 0, Math.PI * 2); g.fill();
  }
  // Inner shadow: the grass edge stands a little above the earth.
  innerShadow(p, earth, 2.5, 1.6, 0.6);
  g.restore();

  // ---- The cabin floor and walls (seen when the roof lifts).
  for (let rr = 0; rr < R; rr++)
    for (let c = 0; c < C; c++) {
      const ch = at(c, rr);
      const X = c * T, Y = rr * T;
      if (ch === 'P') {
        for (let b = 0; b < 4; b++) {
          const by = Y + b * 4, tone = fbm2(c * 0.7, rr * 4 + b, 1, seed) * 0.5 + 0.5;
          const gr = g.createLinearGradient(0, by, 0, by + 4);
          gr.addColorStop(0, tone > 0.55 ? P.floor.light : P.floor.base);
          gr.addColorStop(1, P.floor.dark);
          g.fillStyle = gr;
          g.fillRect(X, by, T, 4);
          g.fillStyle = P.floor.deep;
          g.fillRect(X, by + 3.6, T, 0.4);
          if ((c * 5 + rr * 3 + b * 7) % 6 === 0) g.fillRect(X + ((b * 5) % 14) + 1, by, 0.4, 4);
        }
      } else if (ch === 'S') {
        const face = at(c, rr + 1) !== 'S' && at(c, rr + 1) !== 'h';
        if (face) {
          const gr = g.createLinearGradient(0, Y, 0, Y + T);
          gr.addColorStop(0, P.wood.light); gr.addColorStop(1, P.wood.dark);
          g.fillStyle = gr; g.fillRect(X, Y, T, T);
          g.fillStyle = P.wood.deep;
          for (let x = 0; x < T; x += 4) g.fillRect(X + x, Y, 0.5, T);
          g.fillRect(X, Y + T - 1.2, T, 1.2);
        } else {
          // The top of a log wall: two logs side by side, running along the wall.
          const along = at(c, rr - 1) === 'S' || at(c, rr + 1) === 'S';
          for (let k = 0; k < 2; k++) {
            const o = 1.5 + k * 6.5;
            const gr = along ? g.createLinearGradient(X + o, 0, X + o + 6, 0) : g.createLinearGradient(0, Y + o, 0, Y + o + 6);
            gr.addColorStop(0, P.wood.light); gr.addColorStop(0.5, P.wood.base); gr.addColorStop(1, P.wood.deep);
            g.fillStyle = gr;
            if (along) g.fillRect(X + o, Y, 6, T); else g.fillRect(X, Y + o, T, 6);
          }
          g.fillStyle = P.wood.deep;
          if (along) { g.fillRect(X, Y, 1.5, T); g.fillRect(X + T - 1.5, Y, 1.5, T); } else { g.fillRect(X, Y, T, 1.5); g.fillRect(X, Y + T - 1.5, T, 1.5); }
        }
      }
    }
  // Soft shade on the floor along the walls.
  g.save();
  const floor = new Path2D();
  for (let rr = 0; rr < R; rr++) for (let c = 0; c < C; c++) if (at(c, rr) === 'P') floor.rect(c * T, rr * T, T, T);
  g.clip(floor);
  innerShadow(p, floor, 5, 2, 0.55);
  g.restore();

  // ---- Grass blades, batched by colour: dark first, light tips last.
  const shades = [P.grass.deep, P.grass.dark, P.grass.base, P.grass.light, P.grass.tip];
  const blades = shades.map(() => new Path2D());
  for (let y = 0; y < H; y += 1.25)
    for (let x = (y * 7) % 1.6; x < W; x += 1.6) {
      const bx = x + (r() - 0.5) * 1.4, by = y + (r() - 0.5) * 1.2;
      const ch = chAt(bx, by);
      const c = Math.floor(bx / T), rr = Math.floor(by / T);
      if (ch === 'P' || ch === 'S' || isFace(c, rr)) continue;
      if (ch === '.') continue;
      const n = fbm2(bx * 0.05, by * 0.05, 2, seed + 4);
      if (r() > 0.55 + n * 0.3) continue;
      const h = 1.6 + r() * 2.6 + n * 1.2, lean = (r() - 0.5) * 1.8;
      const k = Math.min(4, Math.max(0, Math.floor(r() * 3 + n * 2 + (r() < 0.25 ? 1 : 0))));
      const path = blades[k];
      path.moveTo(bx, by);
      path.quadraticCurveTo(bx + lean * 0.2, by - h * 0.6, bx + lean, by - h);
    }
  blades.forEach((path, i) => { g.strokeStyle = shades[i]; g.lineWidth = 0.55; g.stroke(path); });
  // Little flowers.
  const petals = ['#efe6cf', '#e6c757', '#d98ba3', '#b9a6e0'];
  for (let i = 0; i < (W * H) / 260; i++) {
    const x = r() * W, y = r() * H;
    if (chAt(x, y) !== 'm' || r() < 0.4) continue;
    g.fillStyle = petals[Math.floor(r() * petals.length)];
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * 0.8, y + Math.sin(a) * 0.8, 0.6, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#d99a3c'; g.beginPath(); g.arc(x, y, 0.45, 0, Math.PI * 2); g.fill();
  }

  // ---- The cliff face where the hill drops, with grass hanging over its lip.
  for (let rr = 0; rr < R; rr++)
    for (let c = 0; c < C; c++) {
      if (!isFace(c, rr)) continue;
      const X = c * T, Y = rr * T + 3;
      const gr = g.createLinearGradient(0, Y, 0, Y + 13);
      gr.addColorStop(0, P.earth.light); gr.addColorStop(0.5, P.earth.dark); gr.addColorStop(1, P.earth.deep);
      g.fillStyle = gr; g.fillRect(X, Y, T, 13);
      g.strokeStyle = rgba(P.earth.deep, 0.6); g.lineWidth = 0.5;
      for (const sy of [4, 8, 11]) {
        g.beginPath(); g.moveTo(X, Y + sy + Math.sin(c * 1.7 + sy) * 0.8);
        g.bezierCurveTo(X + 5, Y + sy - 0.8, X + 11, Y + sy + 0.8, X + T, Y + sy + Math.sin((c + 1) * 1.7 + sy) * 0.8); g.stroke();
      }
      for (let k = 0; k < 2; k++) blob(g, X + 3 + r() * 10, Y + 5 + r() * 6, 1.4 + r(), 1 + r() * 0.6, P.stone.light, P.stone.base, P.stone.dark);
      // Shade cast on the ground below.
      const sh = g.createLinearGradient(0, Y + 13, 0, Y + 20);
      sh.addColorStop(0, 'rgba(15,25,10,0.45)'); sh.addColorStop(1, 'rgba(15,25,10,0)');
      g.fillStyle = sh; g.fillRect(X, Y + 13, T, 7);
      // The grass lip.
      g.strokeStyle = P.grass.dark; g.lineWidth = 0.7;
      for (let x = X; x < X + T; x += 0.9) {
        const len = 1.5 + r() * 2.5;
        g.beginPath(); g.moveTo(x, Y - 0.5); g.quadraticCurveTo(x + 0.4, Y + len * 0.5, x + (r() - 0.5), Y + len); g.stroke();
      }
      g.fillStyle = P.grass.base; g.fillRect(X, Y - 1.5, T, 1.6);
    }

  // ---- Stepping stones.
  for (let rr = 0; rr < R; rr++)
    for (let c = 0; c < C; c++) {
      if (at(c, rr) !== '=') continue;
      const x = c * T + 8 + (r() - 0.5) * 3, y = rr * T + 8 + (r() - 0.5) * 3;
      const rx = 5.2 + r() * 1.4, ry = 4 + r() * 1;
      withShadow(g, 1.5, 1.2, 0.45, () => blob(g, x, y, rx, ry, P.stone.pale, P.stone.base, P.stone.dark));
      g.strokeStyle = rgba(P.stone.deep, 0.5); g.lineWidth = 0.35;
      g.beginPath(); g.moveTo(x - rx * 0.3, y - ry * 0.2); g.lineTo(x + rx * 0.1, y + ry * 0.4); g.stroke();
    }

  // ---- The fence: posts on every tile, rails between them, a soft shadow.
  const fence = (c: number, rr: number) => at(c, rr) === 'f';
  for (let rr = 0; rr < R; rr++)
    for (let c = 0; c < C; c++) {
      if (!fence(c, rr)) continue;
      const X = c * T, Y = rr * T;
      const rail = (x: number, y: number, w: number, h: number) =>
        withShadow(g, 1.2, 1.4, 0.4, () => {
          const gr = g.createLinearGradient(0, y, 0, y + h);
          gr.addColorStop(0, P.wood.light); gr.addColorStop(1, P.wood.dark);
          g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, w, h, Math.min(w, h) / 2); g.fill();
        });
      if (fence(c + 1, rr)) { rail(X + 8, Y + 5, 16, 1.8); rail(X + 8, Y + 9.5, 16, 1.8); }
      if (fence(c, rr + 1)) rail(X + 7.1, Y + 8, 1.8, 16);
      withShadow(g, 1.5, 1.6, 0.45, () => {
        const gr = g.createLinearGradient(X + 5.5, 0, X + 10.5, 0);
        gr.addColorStop(0, P.wood.pale); gr.addColorStop(0.4, P.wood.base); gr.addColorStop(1, P.wood.deep);
        g.fillStyle = gr; g.beginPath(); g.roundRect(X + 5.8, Y + 1.5, 4.4, 12.5, 1.4); g.fill();
      });
      g.fillStyle = P.wood.pale; g.beginPath(); g.ellipse(X + 8, Y + 2.2, 2, 0.9, 0, 0, Math.PI * 2); g.fill();
    }
  return p;
}

// ================================================================ objects

/** A broad leafy tree, 56 x 72; the trunk's foot is at the bottom centre. */
export function tree(v: number): Paint {
  const p = paint(56, 72), g = p.g;
  // Trunk with root flares, lit on the left.
  const gr = g.createLinearGradient(22, 0, 34, 0);
  gr.addColorStop(0, P.bark.light); gr.addColorStop(0.45, P.bark.base); gr.addColorStop(1, P.bark.deep);
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(24.5, 36); g.lineTo(31.5, 36);
  g.quadraticCurveTo(31, 60, 36, 70); g.quadraticCurveTo(28, 68, 20, 70);
  g.quadraticCurveTo(25, 60, 24.5, 36); g.fill();
  g.strokeStyle = rgba(P.bark.deep, 0.6); g.lineWidth = 0.4;
  for (const y of [44, 52, 60]) { g.beginPath(); g.moveTo(26, y); g.quadraticCurveTo(28, y + 2, 27, y + 5); g.stroke(); }
  // Shade from the crown on the top of the trunk.
  const sh = g.createLinearGradient(0, 36, 0, 46);
  sh.addColorStop(0, 'rgba(15,20,10,0.55)'); sh.addColorStop(1, 'rgba(15,20,10,0)');
  g.fillStyle = sh; g.fillRect(20, 36, 16, 10);
  foliage(g, 28, 25 + (v === 2 ? 2 : 0), 25 - v, 21, 900 + v * 17, 13 + v, 420);
  return p;
}

export function stump(): Paint {
  const p = paint(22, 14), g = p.g;
  const gr = g.createLinearGradient(5, 0, 17, 0);
  gr.addColorStop(0, P.bark.light); gr.addColorStop(1, P.bark.deep);
  g.fillStyle = gr; g.beginPath(); g.moveTo(5, 5); g.lineTo(17, 5); g.lineTo(18.5, 13); g.lineTo(3.5, 13); g.closePath(); g.fill();
  blob(g, 11, 5, 6, 2.4, '#e6c48e', '#c9a16b', '#9c7448');
  g.strokeStyle = rgba('#7a5434', 0.7); g.lineWidth = 0.3;
  for (const k of [1.4, 2.8, 4.2]) { g.beginPath(); g.ellipse(11, 5, k, k * 0.4, 0, 0, Math.PI * 2); g.stroke(); }
  return p;
}

export function sapling(): Paint {
  const p = paint(18, 24), g = p.g;
  g.strokeStyle = P.bark.base; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(9, 23); g.quadraticCurveTo(8.5, 16, 9, 10); g.stroke();
  foliage(g, 9, 9, 7, 6.5, 77, 6, 60);
  return p;
}

export function bush(v: number): Paint {
  const p = paint(26, 19), g = p.g;
  foliage(g, 13, 11, 12, 7.5, 500 + v * 9, 8, 140);
  if (v === 1) for (const [x, y] of [[8, 9], [15, 7], [18, 12], [11, 13], [6, 13]]) {
    blob(g, x, y, 1.1, 1.1, '#f08a96', '#c9384e', '#7a1e2e');
  }
  return p;
}

/** A field rock; variant 1 shows copper ore. */
export function rock(v: number): Paint {
  const p = paint(26, 20), g = p.g;
  const r = rng(40 + v);
  g.beginPath();
  const pts = 9;
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * Math.PI * 2, rad = 1 + (r() - 0.5) * 0.18;
    const x = 13 + Math.cos(a) * 11 * rad, y = 12 + Math.sin(a) * 7.5 * rad - (Math.sin(a) < 0 ? 1.5 : 0);
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  const gr = g.createRadialGradient(9, 7, 1, 13, 12, 13);
  gr.addColorStop(0, P.stone.pale); gr.addColorStop(0.5, P.stone.base); gr.addColorStop(1, P.stone.deep);
  g.fillStyle = gr; g.fill();
  g.strokeStyle = rgba(P.stone.deep, 0.8); g.lineWidth = 0.5; g.stroke();
  g.strokeStyle = rgba(P.stone.deep, 0.55); g.lineWidth = 0.45;
  g.beginPath(); g.moveTo(10, 6); g.lineTo(12, 10); g.lineTo(11, 14); g.stroke();
  if (v === 1) for (let i = 0; i < 7; i++) blob(g, 6 + r() * 14, 8 + r() * 7, 1 + r() * 0.6, 0.8, '#f2bf83', '#cf8448', '#8a4f25');
  return p;
}

/** One worked tile: dry (0) or watered (1). */
export function soil(wet: number): Paint {
  const p = paint(16, 16), g = p.g;
  const top = wet ? '#6e4c35' : '#a0704a', mid = wet ? '#53382a' : '#835a3a', low = wet ? '#3c281e' : '#64432b';
  g.fillStyle = low; g.beginPath(); g.roundRect(0.8, 1, 14.4, 14.4, 3); g.fill();
  for (let row = 0; row < 3; row++) {
    const y = 2 + row * 4.4;
    const gr = g.createLinearGradient(0, y, 0, y + 3.6);
    gr.addColorStop(0, top); gr.addColorStop(1, mid);
    g.fillStyle = gr; g.beginPath(); g.roundRect(1.6, y, 12.8, 3.4, 1.6); g.fill();
  }
  if (wet) { g.fillStyle = 'rgba(170,200,220,0.45)'; for (const [x, y] of [[4, 3], [10, 7.5], [6, 12]]) { g.beginPath(); g.ellipse(x, y, 1.2, 0.4, 0, 0, Math.PI * 2); g.fill(); } }
  return p;
}

/** Crop frames: 0 seed, 1 sprout, 2 young, 3 ready. */
export function crop(id: CropId, stage: number): Paint {
  const p = paint(16, 20), g = p.g;
  if (stage === 0) {
    for (const [x, y] of [[6, 15], [9.5, 14], [8, 16.5]]) blob(g, x, y, 0.8, 0.6, '#efe2c2', '#cdb98d', '#8e7a55');
    return p;
  }
  const leaf = (x0: number, y0: number, x1: number, y1: number, w: number) => {
    const a = Math.atan2(y1 - y0, x1 - x0), len = Math.hypot(x1 - x0, y1 - y0);
    g.save(); g.translate(x0, y0); g.rotate(a);
    const gr = g.createLinearGradient(0, -w, 0, w);
    gr.addColorStop(0, P.leaf.tip); gr.addColorStop(0.5, P.leaf.light); gr.addColorStop(1, P.leaf.dark);
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -w, len, 0); g.quadraticCurveTo(len * 0.5, w, 0, 0); g.fill();
    g.strokeStyle = rgba(P.leaf.deep, 0.7); g.lineWidth = 0.25; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.9, 0); g.stroke();
    g.restore();
  };
  if (stage === 1) { leaf(8, 16, 5.5, 12.5, 1.3); leaf(8, 16, 10.5, 12, 1.3); return p; }
  const big = stage === 3;
  if (big && id === 'turnip') {
    blob(g, 8, 15.5, 3.4, 3, '#f5ecdc', '#e2d2bd', '#a99580');
    g.fillStyle = rgba('#a5578c', 0.85); g.beginPath(); g.ellipse(8, 13.6, 3.2, 1.4, 0, Math.PI, 0); g.fill();
  }
  if (big && id === 'potato') { blob(g, 5.5, 16.5, 2.4, 1.6, '#d9ad78', '#b4834f', '#7a5330'); blob(g, 10.5, 16.8, 2.2, 1.5, '#d9ad78', '#b4834f', '#7a5330'); }
  const s = big ? 1.25 : 1;
  if (id === 'turnip') { leaf(8, 14, 3, 6 / s + 2, 1.8 * s); leaf(8, 14, 13, 6 / s + 2, 1.8 * s); leaf(8, 14, 8, 4 / s + 1, 1.6 * s); }
  else { leaf(8, 15, 2.5, 9, 1.7 * s); leaf(8, 15, 13.5, 9, 1.7 * s); leaf(8, 15, 5.5, 5.5 / s + 1, 1.6 * s); leaf(8, 15, 10.5, 5 / s + 1, 1.6 * s); }
  return p;
}

/** Where the tool lands: soft rounded corners around one tile. */
export function cursor(): Paint {
  const p = paint(16, 16), g = p.g;
  g.strokeStyle = 'rgba(250,244,228,0.9)'; g.lineWidth = 0.9;
  const k = 4;
  for (const [x, y, dx, dy] of [[1, 1, 1, 1], [15, 1, -1, 1], [1, 15, 1, -1], [15, 15, -1, -1]]) {
    g.beginPath(); g.moveTo(x, y + dy * k); g.lineTo(x, y + dy * 1.5); g.quadraticCurveTo(x, y, x + dx * 1.5, y); g.lineTo(x + dx * k, y); g.stroke();
  }
  return p;
}

/** The well: a ring of stones, a little roof on two posts, a bucket. */
export function well(): Paint {
  const p = paint(32, 38), g = p.g;
  // Posts and roof.
  for (const x of [5, 25]) { g.fillStyle = P.wood.dark; g.fillRect(x, 8, 2, 22); g.fillStyle = P.wood.light; g.fillRect(x, 8, 0.7, 22); }
  g.fillStyle = P.wood.base; g.fillRect(5, 12, 22, 1.4);
  g.strokeStyle = '#d9cfb8'; g.lineWidth = 0.4; g.beginPath(); g.moveTo(16, 13); g.lineTo(16, 20); g.stroke();
  blob(g, 16, 21.5, 1.8, 1.4, P.wood.light, P.wood.base, P.wood.deep);
  withShadow(g, 1.5, 1.2, 0.4, () => {
    const gr = g.createLinearGradient(0, 2, 0, 10);
    gr.addColorStop(0, P.roof.pale); gr.addColorStop(1, P.roof.dark);
    g.fillStyle = gr; g.beginPath(); g.moveTo(1, 10); g.lineTo(16, 2); g.lineTo(31, 10); g.closePath(); g.fill();
  });
  // The stone ring, back half then the dark water, then the front half.
  blob(g, 16, 30, 13, 6.5, P.stone.light, P.stone.base, P.stone.dark);
  g.fillStyle = '#1c2a30'; g.beginPath(); g.ellipse(16, 28.5, 9, 3.6, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(120,160,180,0.35)'; g.beginPath(); g.ellipse(14, 28, 4, 1.2, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = rgba(P.stone.deep, 0.6); g.lineWidth = 0.4;
  for (let i = 0; i < 7; i++) { const a = Math.PI * (0.1 + i * 0.13); const x = 16 + Math.cos(a) * 12.5, y = 30 + Math.sin(a) * 6; g.beginPath(); g.moveTo(x, y - 2); g.lineTo(x, y + 0.5); g.stroke(); }
  return p;
}

/**
 * The cabin from outside, 200 x 156: shingled roof, a chimney, timber walls,
 * two lit windows and the open door (left edge at `door`, local x).
 */
export function house(door: number): Paint {
  const W = 200, H = 156, RB = 112;
  const p = paint(W, H), g = p.g;
  // Roof: rows of shingles, each row lit at its top edge, shaded under the next.
  withShadow(g, 4, 3, 0.45, () => { g.fillStyle = P.roof.dark; g.beginPath(); g.roundRect(0, 8, W, RB - 8, 3); g.fill(); });
  for (let y = 10, row = 0; y < RB - 2; y += 6, row++) {
    for (let x = -((row % 2) * 6); x < W; x += 12) {
      const gr = g.createLinearGradient(0, y, 0, y + 6.5);
      gr.addColorStop(0, P.roof.light); gr.addColorStop(0.6, P.roof.base); gr.addColorStop(1, P.roof.deep);
      g.fillStyle = gr;
      g.beginPath(); g.roundRect(Math.max(1, x + 0.4), y, Math.min(11.2, W - 1 - Math.max(1, x + 0.4)), 6.6, [0, 0, 2.2, 2.2]); g.fill();
    }
  }
  // Ridge and the ends of the roof, darker for depth.
  const ridge = g.createLinearGradient(0, 6, 0, 13);
  ridge.addColorStop(0, P.roof.pale); ridge.addColorStop(1, P.roof.dark);
  g.fillStyle = ridge; g.beginPath(); g.roundRect(0, 6, W, 6, 3); g.fill();
  const ends = g.createLinearGradient(0, 0, W, 0);
  ends.addColorStop(0, 'rgba(10,25,20,0.35)'); ends.addColorStop(0.08, 'rgba(10,25,20,0)'); ends.addColorStop(0.92, 'rgba(10,25,20,0)'); ends.addColorStop(1, 'rgba(10,25,20,0.45)');
  g.fillStyle = ends; g.fillRect(0, 6, W, RB - 6);
  // Chimney.
  withShadow(g, 2, 2, 0.4, () => {
    const gr = g.createLinearGradient(44, 0, 60, 0);
    gr.addColorStop(0, P.stone.light); gr.addColorStop(1, P.stone.dark);
    g.fillStyle = gr; g.beginPath(); g.roundRect(44, 0, 16, 26, 1.5); g.fill();
  });
  g.fillStyle = P.stone.deep; g.fillRect(43, 0, 18, 2.2);
  g.strokeStyle = rgba(P.stone.deep, 0.45); g.lineWidth = 0.4;
  for (let y = 5; y < 26; y += 4) { g.beginPath(); g.moveTo(44, y); g.lineTo(60, y); g.stroke(); }
  // Timber wall with shade under the eaves.
  const wall = g.createLinearGradient(0, RB, 0, H);
  wall.addColorStop(0, P.wood.dark); wall.addColorStop(0.15, P.wood.base); wall.addColorStop(1, P.wood.dark);
  g.fillStyle = wall; g.fillRect(2, RB, W - 4, H - RB - 4);
  g.fillStyle = rgba(P.wood.deep, 0.7);
  for (let x = 2; x < W - 2; x += 8) g.fillRect(x, RB, 0.6, H - RB - 4);
  g.fillStyle = rgba(P.wood.pale, 0.25);
  for (let x = 3; x < W - 2; x += 8) g.fillRect(x, RB, 0.6, H - RB - 4);
  const eave = g.createLinearGradient(0, RB, 0, RB + 8);
  eave.addColorStop(0, 'rgba(20,8,4,0.65)'); eave.addColorStop(1, 'rgba(20,8,4,0)');
  g.fillStyle = eave; g.fillRect(2, RB, W - 4, 8);
  // Stone footing.
  const foot = g.createLinearGradient(0, H - 5, 0, H);
  foot.addColorStop(0, P.stone.base); foot.addColorStop(1, P.stone.deep);
  g.fillStyle = foot; g.fillRect(0, H - 5, W, 5);
  // Windows, warm inside.
  for (const wx of [26, 150]) {
    withShadow(g, 1, 1, 0.5, () => { g.fillStyle = '#d6b27c'; g.beginPath(); g.roundRect(wx, 120, 24, 21, 1.5); g.fill(); });
    const glass = g.createLinearGradient(wx, 122, wx + 20, 139);
    glass.addColorStop(0, '#8fb3c8'); glass.addColorStop(0.5, '#4d6e85'); glass.addColorStop(1, '#2f4658');
    g.fillStyle = glass; g.fillRect(wx + 2, 122, 20, 17);
    g.fillStyle = '#d6b27c'; g.fillRect(wx + 11.2, 122, 1.6, 17); g.fillRect(wx + 2, 129.6, 20, 1.6);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.moveTo(wx + 3, 128); g.lineTo(wx + 8, 123); g.lineTo(wx + 10, 123); g.lineTo(wx + 5, 128); g.fill();
    // A planter of flowers under each window.
    g.fillStyle = P.wood.dark; g.fillRect(wx - 1, 141, 26, 3);
    for (let i = 0; i < 7; i++) blob(g, wx + 1.5 + i * 3.5, 140, 1.4, 1.2, i % 2 ? '#f0c6d0' : '#f4e2a0', i % 2 ? '#d98ba3' : '#e6c757', '#8a5a40');
  }
  // The open door.
  withShadow(g, 1, 1, 0.5, () => { g.fillStyle = '#d6b27c'; g.beginPath(); g.roundRect(door - 2, 115, 20, H - 119, [2, 2, 0, 0]); g.fill(); });
  const dark = g.createLinearGradient(0, 117, 0, H - 4);
  dark.addColorStop(0, '#120a06'); dark.addColorStop(1, '#3a2416');
  g.fillStyle = dark; g.fillRect(door, 117, 16, H - 121);
  return p;
}

// ---------------------------------------------------------------- the cabin inside

export function hearth(frame: number): Paint {
  const p = paint(40, 42), g = p.g;
  withShadow(g, 2, 2, 0.5, () => {
    const gr = g.createLinearGradient(0, 0, 40, 0);
    gr.addColorStop(0, P.stone.light); gr.addColorStop(1, P.stone.dark);
    g.fillStyle = gr; g.beginPath(); g.roundRect(1, 2, 38, 38, 2.5); g.fill();
  });
  g.strokeStyle = rgba(P.stone.deep, 0.4); g.lineWidth = 0.4;
  for (let y = 7; y < 40; y += 5) { g.beginPath(); g.moveTo(2, y); g.lineTo(38, y); g.stroke(); }
  g.fillStyle = '#1a120c'; g.beginPath(); g.roundRect(8, 14, 24, 24, [10, 10, 0, 0]); g.fill();
  // Fire with a glow.
  const glow = g.createRadialGradient(20, 33, 0, 20, 33, 16);
  glow.addColorStop(0, 'rgba(255,190,90,0.75)'); glow.addColorStop(1, 'rgba(255,140,60,0)');
  g.fillStyle = glow; g.fillRect(4, 14, 32, 26);
  const flame = (x: number, h: number, col: string) => { g.fillStyle = col; g.beginPath(); g.moveTo(x - 3, 37); g.quadraticCurveTo(x - 3, 37 - h * 0.6, x + (frame ? 1 : -1), 37 - h); g.quadraticCurveTo(x + 3, 37 - h * 0.5, x + 3, 37); g.fill(); };
  flame(16, frame ? 11 : 9, '#e0662e'); flame(23, frame ? 9 : 12, '#e0662e'); flame(19.5, frame ? 8 : 10, '#f4b84c'); flame(19.5, 5, '#fff0b8');
  g.fillStyle = P.bark.base; g.fillRect(11, 36, 18, 2);
  g.fillStyle = P.stone.base; g.fillRect(0, 38, 40, 4);
  // The pot hanging over it.
  blob(g, 20, 22, 5, 4, '#6a6a68', '#3c3c3a', '#1c1c1b');
  g.strokeStyle = '#2a2a28'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(20, 14); g.lineTo(20, 18); g.stroke();
  return p;
}

export function table(): Paint {
  const p = paint(36, 22), g = p.g;
  for (const x of [4, 30]) { g.fillStyle = P.wood.deep; g.fillRect(x, 8, 2.4, 13); }
  withShadow(g, 2, 2, 0.45, () => {
    const gr = g.createLinearGradient(0, 2, 0, 11);
    gr.addColorStop(0, P.wood.pale); gr.addColorStop(1, P.wood.base);
    g.fillStyle = gr; g.beginPath(); g.roundRect(1, 2, 34, 9, 2); g.fill();
  });
  g.fillStyle = P.wood.dark; g.fillRect(1, 10, 34, 2.5);
  blob(g, 11, 6, 3, 1.6, '#f2ede2', '#d8d0c2', '#a49c8e');
  blob(g, 24, 6, 2.2, 1.6, '#c7a070', '#9a7044', '#6a4826');
  return p;
}

export function stool(): Paint {
  const p = paint(12, 11), g = p.g;
  g.fillStyle = P.wood.deep; g.fillRect(2.5, 4, 1.4, 7); g.fillRect(8.1, 4, 1.4, 7);
  blob(g, 6, 4, 5, 2.4, P.wood.pale, P.wood.base, P.wood.dark);
  return p;
}

export function bed(): Paint {
  const p = paint(28, 38), g = p.g;
  withShadow(g, 2, 2, 0.45, () => { g.fillStyle = P.wood.dark; g.beginPath(); g.roundRect(1, 1, 26, 36, 2.5); g.fill(); });
  g.fillStyle = P.wood.base; g.fillRect(1, 1, 26, 4);
  blob(g, 14, 9, 9, 3.4, '#fbf6ea', '#e8e0d0', '#b9ae9c');
  // A patched quilt.
  const cols = ['#7b9a6a', '#c9a76a', '#8a7fa6', '#b87962', '#6f9bb0'];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) { g.fillStyle = cols[(x + y * 2) % cols.length]; g.fillRect(3 + x * 7.4, 14 + y * 5.5, 7.4, 5.5); }
  const fold = g.createLinearGradient(0, 14, 0, 36);
  fold.addColorStop(0, 'rgba(255,255,255,0.18)'); fold.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = fold; g.fillRect(3, 14, 22.2, 22);
  return p;
}

export function crate(): Paint {
  const p = paint(20, 18), g = p.g;
  withShadow(g, 1.5, 1.5, 0.45, () => {
    const gr = g.createLinearGradient(0, 1, 0, 17);
    gr.addColorStop(0, P.wood.light); gr.addColorStop(1, P.wood.dark);
    g.fillStyle = gr; g.beginPath(); g.roundRect(1, 1, 18, 16, 1.5); g.fill();
  });
  g.strokeStyle = P.wood.deep; g.lineWidth = 0.6;
  g.strokeRect(2, 2, 16, 14); g.beginPath(); g.moveTo(2, 2); g.lineTo(18, 16); g.stroke();
  return p;
}

export function rug(): Paint {
  const p = paint(46, 26), g = p.g;
  g.fillStyle = '#8e4a3a'; g.beginPath(); g.ellipse(23, 13, 22, 12, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#d8b07a'; g.lineWidth = 1; g.beginPath(); g.ellipse(23, 13, 18, 9, 0, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#b8714f'; g.beginPath(); g.ellipse(23, 13, 12, 5.5, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#e2c58f'; g.lineWidth = 0.6; g.beginPath(); g.ellipse(23, 13, 7, 3, 0, 0, Math.PI * 2); g.stroke();
  return p;
}

/**
 * A soft shadow cast inward from the edge of `shape` (already the clip): the
 * outside is cut out as an image and drawn with a shadow, so overlapping
 * sub-shapes merge cleanly.
 */
function innerShadow(p: Paint, shape: Path2D, blur: number, dy: number, alpha: number): void {
  const make = () => { const c = document.createElement('canvas'); c.width = p.c.width; c.height = p.c.height; return c; };
  const mask = make(), mg = mask.getContext('2d')!;
  mg.scale(PAINT_SCALE, PAINT_SCALE);
  mg.fill(shape);
  const out = make(), og = out.getContext('2d')!;
  og.fillStyle = '#000';
  og.fillRect(0, 0, out.width, out.height);
  og.globalCompositeOperation = 'destination-out';
  og.drawImage(mask, 0, 0);
  const g = p.g;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.shadowColor = `rgba(20,14,8,${alpha})`;
  g.shadowBlur = blur * PAINT_SCALE;
  g.shadowOffsetX = dy * 0.4 * PAINT_SCALE;
  g.shadowOffsetY = dy * PAINT_SCALE;
  g.drawImage(out, 0, 0);
  g.restore();
}
