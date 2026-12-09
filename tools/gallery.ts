// Dev-only sprite sheet viewer: http://localhost:5173/tools/gallery.html
import { LOOKS, drawCharacter, FRAME_W, FRAME_H } from '../src/art/characters';

const t = LOOKS.torin, o = LOOKS.obren, l = LOOKS.leoric;
const frames = [
  drawCharacter(t, { facing: 'down' }),
  drawCharacter(t, { facing: 'down', blink: true }),
  drawCharacter(t, { facing: 'up' }),
  drawCharacter(t, { facing: 'up', pick: 'up' }),
  drawCharacter(t, { facing: 'up', pick: 'down' }),
  drawCharacter(o, { facing: 'down' }),
  drawCharacter(o, { facing: 'down', carry: true, glint: true }),
  drawCharacter(l, { facing: 'down' }),
  drawCharacter(l, { facing: 'down', hammer: 'up' }),
  drawCharacter(l, { facing: 'down', hammer: 'down' }),
];
const params = new URLSearchParams(location.search);
const big = Number(params.get('s') ?? 8);
const c = document.getElementById('c') as HTMLCanvasElement;
const pad = 8;
c.width = frames.length * (FRAME_W * big + pad) + pad;
c.height = FRAME_H * big + pad * 2 + FRAME_H * 2 + pad + FRAME_H + pad;
const ctx = c.getContext('2d')!;
ctx.imageSmoothingEnabled = false;
frames.forEach((f, i) => {
  const src = f.toCanvas();
  ctx.drawImage(src, pad + i * (FRAME_W * big + pad), pad, FRAME_W * big, FRAME_H * big);
  ctx.drawImage(src, pad + i * (FRAME_W * 2 + pad), pad * 2 + FRAME_H * big, FRAME_W * 2, FRAME_H * 2);
  ctx.drawImage(src, pad + i * (FRAME_W + pad), pad * 3 + FRAME_H * big + FRAME_H * 2, FRAME_W, FRAME_H);
});
(window as any).__done = true;

// Portraits, at 2x (as in game) and 4x.
import { PORTRAITS, drawPortrait } from '../src/art/portraits';
const pc = document.createElement('canvas');
document.body.appendChild(pc);
pc.id = 'p';
const ports = Object.values(PORTRAITS).flatMap((s) => [drawPortrait(s, 0), drawPortrait(s, 1), drawPortrait(s, 2)]);
pc.width = 3 * (100 * 4 + 8) + 8;
pc.height = 3 * (100 * 4 + 8) + 8;
const pctx = pc.getContext('2d')!;
pctx.fillStyle = '#2a2f31'; pctx.fillRect(0, 0, pc.width, pc.height);
pctx.imageSmoothingEnabled = false;
ports.forEach((f, i) => pctx.drawImage(f.toCanvas(), 8 + (i % 3) * 408, 8 + Math.floor(i / 3) * 408, 400, 400));
