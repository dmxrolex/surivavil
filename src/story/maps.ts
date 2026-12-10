import type { Kind, Light, MapDef } from '../art/tiles';
import { TILE } from '../art/tiles';

/**
 * The prologue's maps after the Collapse. Each map is a tile grid (one
 * character per 16 px tile), the objects that stand on it, the lights that
 * reach into the dark, and named marks the story script uses for positions.
 */
export interface MapObject {
  tex: string;
  /** Bottom-centre of the object in world pixels. */
  x: number;
  y: number;
  /** Footprint that blocks walking, centred on the base: [width, height]. */
  block?: [number, number];
  frame?: string;
  flipX?: boolean;
  /** An animation to loop on it (the fire in the hearth). */
  anim?: string;
  /** Lies flat on the floor: always drawn under people. */
  flat?: boolean;
}

export interface StoryMap extends MapDef {
  id: string;
  objects: MapObject[];
  marks: Record<string, [number, number]>;
  /** Falling ash outdoors, floating dust underground or in a sunny room. */
  air: 'dust' | 'ash' | 'none';
  /** Smoke columns rising from ruins. */
  smoke?: [number, number][];
}

const t = (c: number, r: number): [number, number] => [c * TILE + TILE / 2, r * TILE + TILE / 2];

const LEGEND: Record<string, Kind> = {
  '#': 'rock', 'S': 'ruin', 'B': 'bank', ' ': 'void', 'R': 'rubble', 'H': 'shaft',
  '.': 'dirt', 'a': 'ash', ',': 'grass', '=': 'path', 'c': 'cobble', 'P': 'plank', 's': 'stone',
  'm': 'meadow', 'h': 'hill', 'f': 'rubble',
};

/** A small helper for drawing maps out of rectangles instead of typing every row. */
class Grid {
  private g: string[][];
  constructor(readonly cols: number, readonly rows: number, fill: string) {
    this.g = Array.from({ length: rows }, () => Array(cols).fill(fill));
  }
  set(c: number, r: number, ch: string): this {
    if (c >= 0 && r >= 0 && c < this.cols && r < this.rows) this.g[r][c] = ch;
    return this;
  }
  get(c: number, r: number): string { return this.g[r]?.[c] ?? ' '; }
  rect(c: number, r: number, w: number, h: number, ch: string): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(c + i, r + j, ch);
    return this;
  }
  /** A ruined house: a ring of low wall with a floor inside and gaps where it fell. */
  house(c: number, r: number, w: number, h: number, floor: string, gaps: [number, number][]): this {
    this.rect(c, r, w, h, 'S');
    this.rect(c + 1, r + 1, w - 2, h - 2, floor);
    for (const [gc, gr] of gaps) this.set(c + gc, r + gr, floor);
    return this;
  }
  /** A line of path tiles from one tile to another, two tiles wide. */
  road(c0: number, r0: number, c1: number, r1: number, ch: string): this {
    const n = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
    for (let i = 0; i <= n; i++) {
      const c = Math.round(c0 + ((c1 - c0) * i) / n), r = Math.round(r0 + ((r1 - r0) * i) / n);
      this.rect(c, r, 2, 2, ch);
    }
    return this;
  }
  scatter(seed: number, count: number, on: string, ch: string, area: [number, number, number, number] = [0, 0, this.cols, this.rows]): this {
    let s = seed;
    const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < count; i++) {
      const c = area[0] + Math.floor(rnd() * area[2]), r = area[1] + Math.floor(rnd() * area[3]);
      if (this.get(c, r) === on) this.set(c, r, ch);
    }
    return this;
  }
  toRows(): string[] { return this.g.map((row) => row.join('')); }
}

// ------------------------------------------------------------------ tunnel

const TUNNEL_ROWS = [
  '########################################',
  '##############################HH########',
  '##############################HH########',
  '##########......##############HH########',
  '#RRR####..........#####.....##HH########',
  'RRRRR.R...............................##',
  'RRRR..................................##',
  'RRRRR..............RR.................##',
  'RRRR.R.............RRR...............###',
  'RRRRR...............R...............####',
  'RRRR...............................#####',
  'RRRRR...........####...............#####',
  '#RRRR.........########............######',
  '##RRR.......###########.........########',
  '####.......#############.......#########',
  '########################################',
  '########################################',
];

export const TUNNEL: StoryMap = {
  id: 'tunnel',
  rows: TUNNEL_ROWS,
  legend: LEGEND,
  under: 'dirt',
  seed: 404,
  dark: 3,
  lights: [
    { x: 238, y: 128, r: 150 },
    { x: 496, y: 92, r: 96 },
  ] as Light[],
  air: 'dust',
  objects: [
    { tex: 'beam', frame: '0', x: 380, y: 150, block: [40, 6] },
    { tex: 'beam', frame: '1', x: 150, y: 222, block: [40, 6] },
    { tex: 'heap', frame: '0', x: 410, y: 210, block: [30, 8] },
    { tex: 'heap', frame: '1', x: 548, y: 176, block: [30, 8] },
    { tex: 'pick-broken', x: 120, y: 166 },
    { tex: 'tin', x: 262, y: 142 },
  ],
  marks: {
    jonas: [140, 150], ob: [218, 132], lauren: [528, 126], lantern: [238, 120],
    shaft: [496, 98], collapse: [68, 140], pick: [120, 166], tin: [262, 142],
    climb: [496, 72],
  },
};

// ------------------------------------------------------------------ village

function village(): StoryMap {
  const g = new Grid(60, 40, ',');
  // Ash everywhere the fire went, dead grass at the edges.
  g.rect(12, 6, 48, 34, 'a');
  g.scatter(9, 90, 'a', ',', [12, 6, 48, 34]);
  g.scatter(11, 60, ',', 'a');
  // The hill with the pithead, and the bank that drops to the village.
  g.rect(0, 0, 60, 2, 'B');
  g.rect(0, 2, 26, 9, ',');
  g.rect(0, 9, 26, 2, 'B');
  g.rect(26, 2, 34, 2, 'B');
  g.rect(16, 9, 3, 2, '='); // the ramp down
  g.rect(4, 3, 10, 6, 'a');
  // Roads: down from the ramp, along the square, east to Jonas's row.
  g.road(16, 10, 16, 20, '=');
  g.rect(14, 18, 14, 8, 'c'); // the square
  g.road(27, 22, 47, 22, '=');
  g.road(47, 22, 47, 27, '=');
  // Houses, burnt to their walls.
  g.house(28, 6, 9, 7, 'P', [[4, 6], [5, 6], [8, 3], [0, 4], [3, 0]]);
  g.house(40, 5, 8, 7, 'a', [[3, 6], [7, 2], [7, 3], [5, 0]]);
  g.house(51, 8, 8, 8, 'P', [[0, 4], [0, 5], [3, 7]]);
  g.house(2, 14, 9, 7, 'a', [[8, 3], [8, 4], [2, 6], [4, 0]]);
  g.house(30, 26, 8, 7, 'P', [[3, 0], [4, 0], [7, 4], [0, 2]]);
  g.house(3, 26, 9, 8, 'a', [[8, 2], [8, 3], [5, 7], [0, 5]]);
  // Jonas's house: the door faces the road.
  g.house(43, 28, 11, 9, 'P', [[4, 0], [5, 0], [10, 6]]);
  // Rubble from fallen walls and roofs.
  for (const [c, r] of [[31, 9], [33, 8], [43, 8], [54, 11], [55, 12], [5, 17], [33, 29], [7, 30], [20, 12], [38, 17], [24, 33], [57, 20], [56, 30]] as const) g.set(c, r, 'R');
  // Fields beyond the houses, burnt.
  g.rect(40, 14, 8, 5, 's');
  return {
    id: 'village',
    rows: g.toRows(),
    legend: LEGEND,
    under: 'ash',
    seed: 913,
    air: 'ash',
    objects: [
      { tex: 'headframe', x: 120, y: 116, block: [56, 10] },
      { tex: 'tree', frame: '0', x: 60, y: 140, block: [10, 6] },
      { tex: 'tree', frame: '1', x: 300, y: 300, block: [10, 6] },
      { tex: 'tree', frame: '0', x: 690, y: 420, block: [10, 6], flipX: true },
      { tex: 'tree', frame: '1', x: 204, y: 540, block: [10, 6] },
      { tex: 'tree', frame: '0', x: 900, y: 360, block: [10, 6] },
      { tex: 'well', x: 344, y: 360, block: [26, 12] },
      { tex: 'notice', x: 420, y: 330, block: [22, 6] },
      { tex: 'wagon', x: 560, y: 392, block: [40, 10] },
      { tex: 'fence', frame: '0', x: 660, y: 300, block: [32, 4] },
      { tex: 'fence', frame: '1', x: 700, y: 300, block: [32, 4] },
      { tex: 'fence', frame: '1', x: 250, y: 470, block: [32, 4] },
      { tex: 'heap', frame: '1', x: 470, y: 470, block: [30, 8] },
      { tex: 'beam', frame: '0', x: 520, y: 150, block: [40, 6] },
      { tex: 'beam', frame: '1', x: 120, y: 360, block: [40, 6] },
    ],
    smoke: [[500, 120], [700, 110], [90, 280], [860, 180], [540, 470]],
    marks: {
      shaft: [120, 104], start: [150, 132], ob: [176, 134], lauren: [124, 136],
      lookout: [280, 138], square: [330, 330], door: [768, 452], well: [344, 362],
      notice: [420, 332], partL: [-20, 360], view: [560, 330],
    },
  };
}
export const VILLAGE = village();

// ------------------------------------------------------------------ home

function home(): StoryMap {
  const g = new Grid(22, 15, 'a');
  g.scatter(3, 40, 'a', ',');
  g.house(3, 1, 16, 12, 'P', [[7, 11], [8, 11], [15, 4], [0, 8]]);
  // The wall between the kitchen and the children's room, half fallen.
  g.rect(12, 2, 1, 10, 'S');
  g.set(12, 6, 'P').set(12, 7, 'P').set(12, 3, 'P');
  g.set(16, 10, 'R').set(5, 10, 'R').set(13, 2, 'R');
  return {
    id: 'home',
    rows: g.toRows(),
    legend: LEGEND,
    under: 'plank',
    seed: 77,
    air: 'ash',
    objects: [
      { tex: 'hearth', x: 128, y: 76, block: [36, 10] },
      { tex: 'table', x: 96, y: 150, block: [30, 8] },
      { tex: 'bed', x: 252, y: 100, block: [26, 14] },
      { tex: 'beam', frame: '1', x: 92, y: 184, block: [40, 6] },
      { tex: 'horse', x: 232, y: 120 },
      { tex: 'ribbon', x: 84, y: 102 },
    ],
    smoke: [[300, 60]],
    marks: {
      enter: [176, 236], pot: [128, 80], horse: [232, 120], ribbon: [84, 102], bed: [252, 104],
      kneel: [128, 100], door: [176, 184], doorOut: [176, 236],
    },
  };
}
export const HOME = home();

// ------------------------------------------------------------------ the last morning

/** The same house on the morning before the Collapse: whole, warm, and full. */
function morning(): StoryMap {
  const g = new Grid(22, 15, ',');
  g.scatter(5, 30, ',', '.');
  g.road(10, 12, 10, 14, '=');
  g.house(3, 1, 16, 12, 'P', [[7, 11], [8, 11]]);
  g.rect(12, 2, 1, 10, 'S');
  g.set(12, 6, 'P').set(12, 7, 'P');
  return {
    id: 'morning',
    rows: g.toRows(),
    legend: LEGEND,
    under: 'plank',
    seed: 77,
    burnt: false,
    air: 'dust',
    objects: [
      { tex: 'rug', x: 128, y: 112, flat: true },
      { tex: 'hearth-lit', x: 128, y: 76, block: [36, 10], anim: 'hearth-fire' },
      { tex: 'table-set', x: 96, y: 160, block: [36, 10] },
      { tex: 'stool', x: 66, y: 158, block: [10, 4] },
      { tex: 'stool', x: 126, y: 158, block: [10, 4] },
      { tex: 'bed-made', x: 252, y: 100, block: [26, 14] },
    ],
    marks: {
      jonas: [196, 104], martha: [128, 92], lily: [96, 132], sam: [236, 132],
      door: [176, 184], out: [176, 236], kitchen: [150, 130],
    },
  };
}
export const MORNING = morning();

// ------------------------------------------------------------------ Green Hollow

/** The homestead: a stone cabin, a field to work, a well, and woods and rocks that grow back. */
export interface HollowMap extends StoryMap {
  /** Bottom-centre of each tree trunk. */
  trees: [number, number][];
  /** Bottom-centre of each rock, and its variant (1 has ore). */
  rocks: [number, number, number][];
  /** The tiles that can be worked with the hoe: [col, row, w, h]. */
  field: [number, number, number, number];
  /** Bottom-centre of each bush, and its variant (1 has berries). */
  bushes: [number, number, number][];
  /** The cabin's outer walls in tiles [col, row, w, h] and its door column: the roof covers them. */
  cabin: { c: number; r: number; w: number; h: number; door: number };
}

function hollow(): HollowMap {
  const g = new Grid(44, 30, 'm');
  // A green hillside closes the hollow to the north.
  g.rect(0, 0, 44, 2, 'h').rect(0, 2, 4, 1, 'h').rect(33, 2, 7, 1, 'h').rect(42, 2, 2, 2, 'h');
  // A few patches of bare earth, each a small rounded blob.
  for (const [c, r] of [[2, 11], [36, 9], [27, 19], [9, 22], [39, 24], [15, 27]] as const)
    g.rect(c, r, 3, 2, '.').set(c + 1, r - 1, '.').set(c + 1, r + 2, '.');
  g.house(5, 3, 12, 9, 'P', [[6, 8]]);
  // The field, fenced, with a gate at the bottom.
  g.rect(20, 4, 12, 9, '.');
  g.rect(19, 3, 14, 1, 'f').rect(19, 13, 14, 1, 'f').rect(19, 3, 1, 11, 'f').rect(32, 3, 1, 11, 'f');
  g.set(25, 13, '.').set(26, 13, '.');
  // Plank stepping paths: door to the well, the well to the gate, and on south.
  g.rect(11, 12, 1, 4, '=').rect(11, 15, 11, 1, '=').rect(21, 15, 1, 15, '=').rect(22, 14, 4, 1, '=').rect(25, 14, 1, 1, '=');
  return {
    id: 'hollow',
    rows: g.toRows(),
    legend: LEGEND,
    under: 'meadow',
    seed: 1207,
    burnt: false,
    air: 'none',
    field: [20, 4, 12, 9],
    cabin: { c: 5, r: 3, w: 12, h: 9, door: 11 },
    objects: [
      { tex: 'h-rug', x: 184, y: 152, flat: true },
      { tex: 'h-hearth', x: 128, y: 108, block: [38, 10], anim: 'h-fire' },
      { tex: 'h-table', x: 132, y: 168, block: [32, 8] },
      { tex: 'h-stool', x: 104, y: 166, block: [10, 4] },
      { tex: 'h-bed', x: 236, y: 118, block: [26, 14] },
      { tex: 'h-crate', x: 240, y: 174, block: [18, 8] },
      { tex: 'h-well', x: 280, y: 228, block: [26, 10] },
    ],
    trees: [
      [24, 74], [62, 112], [20, 176], [46, 236], [18, 296], [64, 338], [26, 398], [56, 456],
      [120, 410], [176, 458], [236, 430], [110, 474], [292, 474],
      [562, 92], [606, 136], [654, 102], [692, 168], [586, 232], [646, 254], [690, 318], [630, 470], [684, 430],
    ],
    rocks: [
      [432, 322, 0], [472, 352, 1], [522, 312, 0], [452, 404, 0], [542, 384, 1], [504, 444, 0],
      [170, 264, 0], [236, 300, 1], [596, 404, 0], [140, 318, 0],
    ],
    bushes: [
      [76, 210, 0], [262, 214, 1], [300, 120, 0], [304, 60, 1], [536, 196, 0], [560, 300, 1], [392, 284, 0],
      [96, 370, 1], [200, 360, 0], [384, 452, 1], [588, 470, 0], [660, 380, 0], [536, 60, 1], [150, 220, 0],
    ],
    marks: {
      wake: [196, 142], bed: [236, 122], door: [184, 184], out: [184, 210],
      well: [280, 236], field: [416, 136], ob: [132, 236], lauren: [440, 238], south: [352, 470],
    },
  };
}
export const HOLLOW = hollow();

export const MAPS: Record<string, StoryMap> = { morning: MORNING, tunnel: TUNNEL, village: VILLAGE, home: HOME };
export { t as tileCentre };
