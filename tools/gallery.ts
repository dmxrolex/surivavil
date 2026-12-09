// Dev-only portrait viewer: http://localhost:5173/tools/gallery.html (puppets: /tools/puppets.html)
// Portraits, at 2x (as in game) and 4x.
import { PORTRAITS, drawPortrait } from '../src/art/portraits';
const pc = document.getElementById('c') as HTMLCanvasElement;
const ports = Object.values(PORTRAITS).flatMap((s) => [drawPortrait(s, 0), drawPortrait(s, 1), drawPortrait(s, 2)]);
pc.width = 3 * (100 * 4 + 8) + 8;
pc.height = 3 * (100 * 4 + 8) + 8;
const pctx = pc.getContext('2d')!;
pctx.fillStyle = '#2a2f31'; pctx.fillRect(0, 0, pc.width, pc.height);
pctx.imageSmoothingEnabled = false;
ports.forEach((f, i) => pctx.drawImage(f.toCanvas(), 8 + (i % 3) * 408, 8 + Math.floor(i / 3) * 408, 400, 400));
