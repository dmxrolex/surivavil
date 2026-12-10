import { PixelCanvas } from '../art/pixel';
import { url } from '../art/book';

/**
 * Pixel-art frames for the story UI, drawn once and used as CSS 9-slice
 * borders, so panels have the same stepped, hand-placed edges as the world
 * art while the text inside stays smooth and easy to read.
 *
 * One source pixel is shown as `--px` (3 screen pixels at 1280 wide).
 */

/** Light (top/left) and dark (bottom/right) colour of one ring, from the outside in. */
type Ring = [string, string];

const SIZE = 24;
export const SLICE = 10;

/**
 * A square frame with pixel-rounded corners. Each ring follows the rounded
 * outline one pixel further in; whatever is left is the fill (or clear).
 */
function frame(rings: Ring[], fill: string | null, round: number): PixelCanvas {
  const p = new PixelCanvas(SIZE, SIZE);
  const inside = (x: number, y: number, k: number) => {
    const lo = k, hi = SIZE - 1 - k, r = Math.max(round - k, 0);
    if (x < lo || y < lo || x > hi || y > hi) return false;
    const cx = Math.max(0, lo + r - x, x - (hi - r));
    const cy = Math.max(0, lo + r - y, y - (hi - r));
    return cx * cx + cy * cy <= r * r + r * 0.6;
  };
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      if (!inside(x, y, 0)) continue;
      let k = 0;
      while (k < rings.length && inside(x, y, k + 1)) k++;
      if (k < rings.length) {
        const light = Math.min(x, y) <= Math.min(SIZE - 1 - x, SIZE - 1 - y);
        p.set(x, y, rings[k][light ? 0 : 1]);
      } else if (fill) p.set(x, y, fill);
    }
  return p;
}

const OUT = '#0b0a08';

/** Speech panel: walnut fill, brass rim. */
const talk = () => frame([[OUT, OUT], ['#e6c47a', '#8c6930'], ['#3b2d20', '#1f1710'], ['#2a231c', '#1c1713']], '#191512', 5);
/** Portrait mount: the same brass rim, open in the middle. */
const face = () => frame([[OUT, OUT], ['#e6c47a', '#8c6930'], ['#3b2d20', '#1f1710']], null, 4);
/** Answer buttons: dark moss with a green rim; brighter when chosen. */
const choice = () => frame([[OUT, OUT], ['#86c95f', '#3b7429'], ['#24361f', '#141e11']], '#152012', 5);
const choiceOn = () => frame([[OUT, OUT], ['#d9f79c', '#73b84b'], ['#5c9a40', '#2f5c22']], '#223a1b', 5);

/** A small gold arrow pointing down (more to read). */
function arrowDown(): PixelCanvas {
  const rows = ['ooooooooo', 'oyyyyyyyo', 'ohyyyyydo', '.ohyyydo.', '..ohydo..', '...odo...', '....o....'];
  return sprite(rows);
}

/** A green arrow pointing right (the answer you are on). */
function pointer(): PixelCanvas {
  return sprite(['oo.....', 'oloo...', 'olggoo.', 'oggggeo', 'ogeeoo.', 'oeoo...', 'oo.....']);
}

function sprite(rows: string[]): PixelCanvas {
  const pal: Record<string, string> = { o: OUT, y: '#efc65e', h: '#fff1b0', d: '#a97a24', g: '#b8ee7c', l: '#e9ffc8', e: '#5f9a3c' };
  const p = new PixelCanvas(rows[0].length, rows.length);
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (pal[c]) p.set(x, y, pal[c]); }));
  return p;
}

let installed = false;

/** Adds the frame images to the page's styles. Safe to call more than once. */
export function installFrames(): void {
  if (installed) return;
  installed = true;
  const src = (key: string, draw: () => PixelCanvas) => `url(${url(`frame-${key}`, draw)})`;
  const css = `
    .talk-panel { border-image-source: ${src('talk', talk)}; }
    .talk-face { border-image-source: ${src('face', face)}; }
    .choice { border-image-source: ${src('choice', choice)}; }
    .choice.on { border-image-source: ${src('choice-on', choiceOn)}; }
    .talk-next::before, .cine-next::before { background-image: ${src('arrow-down', arrowDown)}; }
    .choice.on::after { background-image: ${src('pointer', pointer)}; }
  `;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
}
