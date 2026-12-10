// Dev-only portrait viewer: http://localhost:5173/tools/gallery.html (puppets: /tools/puppets.html)
import { CAST, walkSheet, FRAME_W, FRAME_H } from '../src/art/cast';
import { PORTRAITS, drawPortrait } from '../src/art/portraits';

const pc = document.getElementById('c') as HTMLCanvasElement;
const ports = Object.values(PORTRAITS).flatMap((ch) => [drawPortrait(ch, 0), drawPortrait(ch, 1), drawPortrait(ch, 2)]);
const walk = walkSheet(CAST.jonas);
const S = 3;
const ROWS = Math.ceil(ports.length / 3);
pc.width = 3 * (100 * S + 8) + 8;
pc.height = ROWS * (100 * S + 8) + 8 + 4 * (FRAME_H * 3 + 4) + 8;
const pctx = pc.getContext('2d')!;
pctx.fillStyle = '#2a2f31'; pctx.fillRect(0, 0, pc.width, pc.height);
pctx.imageSmoothingEnabled = false;
ports.forEach((f, i) => pctx.drawImage(f.toCanvas(), 8 + (i % 3) * (100 * S + 8), 8 + Math.floor(i / 3) * (100 * S + 8), 100 * S, 100 * S));
const y0 = ROWS * (100 * S + 8) + 8;
walk.forEach((f, i) => {
  const row = i < 24 ? Math.floor(i / 6) : Math.floor((i - 24));
  const col = i < 24 ? i % 6 : 7;
  pctx.drawImage(f.toCanvas(), 8 + col * (FRAME_W * 3 + 4), y0 + row * (FRAME_H * 3 + 4), FRAME_W * 3, FRAME_H * 3);
});
