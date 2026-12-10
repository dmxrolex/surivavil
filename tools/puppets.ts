// Dev-only: the puppet cast in several poses. http://localhost:5173/tools/puppets.html
import { CAST, SHEETS, drawPuppet, FRAME_W, FRAME_H, type Shot } from '../src/art/cast';

const t0 = performance.now();
const turn: Shot[] = [0, 0.4, Math.PI / 2, Math.PI].map((yaw) => ({ pose: { sway: 0.6, head: { pitch: -0.12 }, armR: { pitch: 0.12, spread: 0.2, bend: 0.3 }, armL: { pitch: -0.05, spread: 0.16, bend: 0.35 } }, yaw }));
const names = Object.keys(CAST) as (keyof typeof CAST)[];
const list: [keyof typeof CAST, Shot][] = [
  ...names.flatMap((k) => SHEETS[k].map((s) => [k, s] as [keyof typeof CAST, Shot])),
  ...names.flatMap((k) => turn.map((s) => [k, s] as [keyof typeof CAST, Shot])),
];
const frames = list.map(([k, s]) => drawPuppet(CAST[k], s));
const ms = performance.now() - t0;
const s = Number(new URLSearchParams(location.search).get('s') ?? 6);
const c = document.getElementById('c') as HTMLCanvasElement;
const pad = 8;
c.width = 12 * (FRAME_W * s + pad) + pad;
const perRow = 12;
const rowsN = Math.ceil(list.length / perRow);
c.width = Math.max(c.width, list.length * (FRAME_W + 4) + pad * 2);
c.height = rowsN * (FRAME_H * s + pad) + FRAME_H + pad * 3 + 20;
const ctx = c.getContext('2d')!;
ctx.imageSmoothingEnabled = false;
frames.forEach((f, i) => {
  const src = f.toCanvas();
  const col = i % perRow, row = Math.floor(i / perRow);
  ctx.drawImage(src, pad + col * (FRAME_W * s + pad), pad + row * (FRAME_H * s + pad), FRAME_W * s, FRAME_H * s);
  ctx.drawImage(src, pad + i * (FRAME_W + 4), rowsN * (FRAME_H * s + pad) + pad, FRAME_W, FRAME_H);
});
ctx.fillStyle = '#ddd'; ctx.font = '14px sans-serif';
ctx.fillText(`${frames.length} frames in ${ms.toFixed(0)} ms`, pad, c.height - 8);
