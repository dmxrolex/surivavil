import { PixelCanvas } from './pixel';
import { mix } from './palette';
import { Model, at, add, curls, mul, norm, sub, pose, render, screenOf, strands, type Build, type Mat, type Pose, type Rig, type V } from './puppet';

/**
 * The cast as pixel puppets. Each character is a build (proportions), a
 * palette, and a dress() function that hangs shapes on the posed skeleton.
 */
export const FRAME_W = 56;
export const FRAME_H = 72;
const FEET_Y = 66;

type Ramp = readonly [string, string, string, string];
const M = (ramp: Ramp, extra: Partial<Mat> = {}): Mat => ({ ramp, ...extra });

// Shared materials.
const METAL = M(['#e3dfd2', '#a7a399', '#6e6b65', '#46443f'], { bias: 0.08 });
const WOOD = M(['#b8895c', '#8a6240', '#5f412a', '#3d2a1c']);
const ORE = M(['#c3e6da', '#7fb8ae', '#4f8580', '#2f5552'], { bias: 0.1 });
const LEATHER = M(['#a8784e', '#7a5434', '#543921', '#352315']);

export interface Character {
  build: Build;
  mats: Record<string, Mat>;
  face: FaceKey;
  dress(m: Model, r: Rig, o: DressOpts): void;
}

export interface DressOpts {
  blink?: boolean;
  /** Tool or prop in the hands. */
  hold?: 'pick' | 'hammer' | 'ore' | 'horse' | 'spoon' | 'crayon';
  glint?: boolean;
  /** Drawn large (portrait): big face parts and close-up textures. */
  big?: boolean;
  /** Portrait mouth open. */
  talk?: boolean;
}

interface FaceKey { lash: string; iris: string; irisDark: string; brow: string; mouth: string; blush?: string; nose: string }

// ---------------------------------------------------------------- shared parts

function legs(m: Model, r: Rig, cloth: string, boot: string, k = 1) {
  for (const s of [0, 1]) {
    const g = s ? 'legL' : 'legR';
    m.cone(r.hip[s], r.knee[s], 3.1 * k, 2.7 * k, cloth, g);
    m.cone(r.knee[s], add(r.ankle[s], [0, 1.5 * k, 0]), 2.7 * k, 2.4 * k, cloth, g);
    // Boot: a shaft and a foot pointing forward.
    const a = r.ankle[s];
    m.cone(add(a, [0, 3 * k, 0]), a, 2.7 * k, 2.6 * k, boot, g + 'b');
    m.cone(add(a, [0, -0.2, -0.6 * k]), add(a, [s ? 0.4 : -0.4, -0.4, 3.4 * k]), 2.3 * k, 2.0 * k, boot, g + 'b');
  }
}

function arms(m: Model, r: Rig, sleeve: string, skin: string, rolled = false, k = 1) {
  for (const s of [0, 1]) {
    const g = s ? 'armL' : 'armR';
    m.sphere(r.shoulder[s], 2.9 * k, sleeve, g);
    m.cone(r.shoulder[s], r.elbow[s], 2.7 * k, 2.4 * k, sleeve, g);
    if (rolled) {
      m.cone(r.elbow[s], r.hand[s], 2.4 * k, 2.0 * k, skin, g + 'f');
      m.sphere(r.elbow[s], 2.6 * k, sleeve, g);
    } else m.cone(r.elbow[s], sub(r.hand[s], mul(r.foreDir[s], 1.2 * k)), 2.4 * k, 2.2 * k, sleeve, g);
    m.sphere(r.hand[s], 1.9 * k, skin, g + 'h');
  }
}

/** A long skirt hanging from the hips, flaring a little toward the hem. */
function skirt(m: Model, r: Rig, mat: string, len: number, top: number, hem: number) {
  m.cone(at(r.hips, 0, 1.5, 0), at(r.hips, 0, 1.5 - len, 0.4), top, hem, mat, 'skirt');
}

// Close-up face parts for portraits (light from the upper left).
const EYE = ['..sssssss..', '.PPPPPPPPP.', 'PPwwJJJJww.', '.pWWHKKIWW.', '..sWLLLLWs.', '...sssss...'];
const EYE_SHUT = ['...........', '...........', '..sssssss..', 'PPPPPPPPPP.', '..sPPPPPs..', '...........'];
const flip = (rows: string[]) => rows.map((r) => [...r].reverse().join(''));
const EYE_R = flip(EYE).map((r, j) => (j === 3 ? r.replace('IKKH', 'HKKI') : r));
const NOSE = ['..h.s..', '..h.s..', '..h..s.', '.h...s.', '.h...ss', 'h.ss..d', '.sdsds.', '..sss..'];
const MOUTH = ['.nmmmmmmmn.', '..lllllll..', '....sss....'];
const MOUTH_TALK = ['.nmmmmmmmn.', '..MTTTTTM..', '...MMMMM...', '...lllll...'];
const BROW = ['bbbbbb.....', 'Bbbbbbbbb..', '.....BBBbb.'];

/** Eyes, brows, nose and mouth pinned to the head sphere. Large versions for portraits. */
function face(m: Model, r: Rig, R: number, ch: Character, o: DressOpts, opts: { browRaise?: number; noMouth?: boolean } = {}) {
  const f = ch.face;
  const surf = (x: number, y: number) => {
    const z = Math.sqrt(Math.max(0, R * R - x * x - y * y));
    return { p: at(r.head, x, y, z), n: norm(sub(at(r.head, x, y, z), r.head.o)) };
  };
  const skin = ch.mats.skin.ramp;
  if (o.big) {
    const key = {
      s: skin[2], d: skin[3], h: skin[0], P: f.lash, p: mix(f.lash, skin[2], 0.45), W: '#ece3d3', w: mix('#ece3d3', skin[2], 0.55),
      J: mix(f.iris, f.lash, 0.5), I: f.iris, L: mix(f.iris, '#f7f0e2', 0.32), K: '#1a1314', H: '#f7f0e2',
      b: f.brow, B: mix(f.brow, '#120d0c', 0.4), m: f.mouth, n: mix(f.mouth, skin[2], 0.5), l: mix(skin[1], '#b8604f', 0.28),
      M: '#3b2220', T: '#ece3d3', r: f.blush ?? skin[2],
    };
    for (const side of [-1, 1]) {
      const e = surf(side * 2.9, -0.4);
      m.stamp(e.p, o.blink ? (side < 0 ? EYE_SHUT : flip(EYE_SHUT)) : side < 0 ? EYE : EYE_R, key, e.n);
      const br = surf(side * 3.0, 2.0 + (opts.browRaise ?? 0));
      m.stamp(br.p, side < 0 ? BROW : flip(BROW), key, br.n);
    }
    const no = surf(0.5, -2.6);
    m.stamp(no.p, NOSE, key, no.n);
    const mo = surf(0, -4.6);
    if (!opts.noMouth || o.talk) m.stamp(mo.p, o.talk ? MOUTH_TALK : MOUTH, key, mo.n);
    return;
  }
  const key = { P: f.lash, I: f.iris, J: f.irisDark, W: '#f6efe0', b: f.brow, m: f.mouth, r: f.blush ?? f.nose, n: f.nose };
  for (const side of [-1, 1]) {
    const e = surf(side * 2.9, -0.5);
    m.stamp(e.p, o.blink ? ['..', '..', 'PP'] : ['PP', 'WI', 'IJ'], key, e.n);
    const br = surf(side * 3.1, 2.3 + (opts.browRaise ?? 0));
    m.stamp(br.p, side < 0 ? ['bb.', '..b'] : ['.bb', 'b..'], key, br.n);
    if (f.blush) { const c = surf(side * 4.6, -3.4); m.stamp(c.p, ['r'], key, c.n); }
  }
  const no = surf(0.7, -2.9);
  m.stamp(no.p, ['n'], key, no.n);
  if (!opts.noMouth) { const mo = surf(0, -4.8); m.stamp(mo.p, ['mm'], key, mo.n); }
}

// ---------------------------------------------------------------- Jonas

const JONAS: Character = {
  build: { hipY: 17.5, hipW: 3.0, shoulderW: 6.2, torso: 12, neck: 1.4, headR: 8, upperArm: 6.4, foreArm: 6, thigh: 7.6, shin: 7.6 },
  mats: {
    skin: M(['#f3cda6', '#dca47c', '#b5715a', '#7f4841'], { bias: 0.06 }),
    hair: M(['#93623f', '#62402b', '#422821', '#2a181a']),
    coat: M(['#7fa8b2', '#567f8f', '#3c5d70', '#283f52']),
    scarf: M(['#d8744f', '#ae473b', '#7d3034', '#511f29']),
    pants: M(['#7e6d5b', '#5b4c41', '#3f342f', '#2a2220']),
    boots: M(['#946a4b', '#664431', '#452c22', '#2c1b17']),
    belt: LEATHER,
    metal: METAL, wood: WOOD,
  },
  face: { lash: '#2a1a18', iris: '#6f9bb5', irisDark: '#3e5f78', brow: '#3a221d', mouth: '#8b4a42', blush: '#d48a73', nose: '#b5715a' },
  dress(m, r, o) {
    legs(m, r, 'pants', 'boots');
    // Hips and coat.
    m.ellipsoid({ ...r.hips, o: at(r.hips, 0, 0.5, 0) }, [5.3, 3.4, 3.8], 'pants', 'pelvis');
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 0.6, 0) }, [6.6, 6.6, 4.4], 'coat', 'body');
    m.cone(at(r.chest, 0, 0, 0), at(r.hips, 0, -0.5, 0), 5.6, 5.8, 'coat', 'body');
    m.ellipsoid({ ...r.hips, o: at(r.hips, 0, 2.2, 0) }, [6.0, 1.2, 4.6], 'belt', 'belt');
    m.sphere(at(r.hips, -1.6, 2.2, 4.4), 0.9, 'metal', 'buckle');
    // Satchel strap across the chest and the bag at the hip.
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      m.sphere(at(r.chest, -5 + 9.8 * t, 5.2 - 9.5 * t, 4.0 + Math.sin(t * Math.PI) * 0.9), 0.85, 'belt', 'strap');
    }
    m.box({ ...r.hips, o: at(r.hips, 6.4, 1.2, 0.8) }, [1.4, 2.6, 3.0], 1, 'belt', 'bag');
    arms(m, r, 'coat', 'skin', true);
    // Neck, head, ears.
    m.cone(at(r.chest, 0, 5, 0), at(r.head, 0, -5, -1), 2.4, 2.3, 'skin', 'neck');
    m.ellipsoid(r.head, [7.8, 7.6, 7.4], 'skin', 'head');
    for (const s of [-1, 1]) m.sphere(at(r.head, s * 7.4, -0.8, -0.8), 1.6, 'skin', 'head');
    // Scarf: a thick ring round the neck with a knot and a hanging tail.
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 6.6, 0.2) }, [4.9, 2.0, 4.0], 'scarf', 'scarf');
    m.sphere(at(r.chest, 2.2, 5.6, 3.6), 1.9, 'scarf', 'scarf');
    m.cone(at(r.chest, 2.4, 5, 3.9), at(r.chest, 3.6, -1.5, 4.6), 1.7, 1.3, 'scarf', 'scarfTail');
    // Hair: a cap over the top and back, messy tufts on top, a fringe swept to the side.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, 3.0, -1.9) }, [8.1, 7.0, 7.9], 'hair', 'hair');
    m.ellipsoid({ ...r.head, o: at(r.head, 0, -1.5, -3.2) }, [7.9, 6.2, 5.2], 'hair', 'hair'); // back and nape
    const tufts: [number, number, number, number, number, number, number][] = [
      [-3, 6, 0, -6.5, 10.5, -1.5, 2.6], [1, 7, -1, 0.5, 11.5, -3.5, 2.6], [4, 6, -2, 7.5, 9.5, -4, 2.4],
      [-6, 3, -3, -10, 2.5, -4.5, 2.0], [6, 3, -4, 9.8, 1.5, -6, 2.0], [0, 4, -5, 1, 5, -10.5, 2.4],
    ];
    for (const [x, y, z, x2, y2, z2, rr] of tufts) m.cone(at(r.head, x, y, z), at(r.head, x2, y2, z2), rr, 0.6, 'hair', 'hair');
    for (let i = 0; i < 4; i++) {
      const x = -5 + i * 3;
      m.cone(at(r.head, x - 0.6, 6.2, 4.2), at(r.head, x + 1.8, 3.6 - (i % 2) * 0.9, 7.2), 1.9, 0.5, 'hair', 'fringe');
    }
    face(m, r, 7.6, JONAS, o);
    m.texture('hair', strands(r.head, at(r.head, 2, 9, -2), 0.32));
    props(m, r, o);
  },
};


/** Tools and things carried in the hands. */
function props(m: Model, r: Rig, o: DressOpts) {
  if (o.hold === 'pick') {
    const h = mul(add(r.hand[0], r.hand[1]), 0.5);
    const dir = norm(add(r.foreDir[0], r.foreDir[1]));
    const top = add(h, mul(dir, 10));
    m.cone(sub(h, mul(dir, 2.5)), top, 0.9, 0.9, 'wood', 'pick');
    // Sprite convention: the pick head is drawn across the screen so it reads from behind.
    m.cone(add(top, [8, -1.6, 0]), add(top, [-8, -1.6, 0]), 0.5, 0.5, 'metal', 'pickhead');
    m.cone(add(top, [4, -0.6, 0]), add(top, [-4, -0.6, 0]), 1.1, 1.1, 'metal', 'pickhead');
  }
  if (o.hold === 'hammer') {
    const h = r.hand[0];
    const dir = r.foreDir[0];
    const top = add(h, mul(dir, 6.5));
    m.cone(sub(h, mul(dir, 1.5)), top, 0.8, 0.8, 'wood', 'hammer');
    const across = norm(cross3(dir, [1, 0, 0]));
    m.cone(add(top, mul(across, 2.6)), add(top, mul(across, -2.2)), 1.7, 1.5, 'metal', 'hammerhead');
  }
  if (o.hold === 'ore') {
    const h = mul(add(r.hand[0], r.hand[1]), 0.5);
    const c = add(h, [0, 1.6, 0.6]);
    m.sphere(c, 3.2, 'ore', 'ore');
    m.sphere(add(c, [-2.2, 1.6, 0.4]), 1.8, 'ore', 'ore');
    m.sphere(add(c, [2.0, 1.2, 0.8]), 1.6, 'ore', 'ore');
    if (o.glint) m.stamp(add(c, [-1, 2, 3]), ['.w.', 'www', '.w.'], { w: '#f6efe0' });
  }
  if (o.hold === 'horse') {
    // Sam's wooden horse, held up in his right hand.
    const h = r.hand[0];
    m.ellipsoid({ ...r.hips, o: add(h, [0, 2.2, 0.8]) }, [2.8, 1.3, 1.2], 'wood', 'toy');
    m.sphere(add(h, [2.4, 3.6, 0.8]), 1.1, 'wood', 'toy');
    for (const dx of [-1.8, 1.6]) m.cone(add(h, [dx, 1.4, 0.8]), add(h, [dx + (dx > 0 ? 0.7 : 0), -0.4, 0.8]), 0.5, 0.45, 'wood', 'toy');
  }
  if (o.hold === 'crayon') {
    const h = r.hand[0];
    m.cone(add(h, [0, 0.6, 0.4]), add(h, [0.8, -2.2, 1.6]), 0.45, 0.35, 'ribbon', 'crayon');
  }
  if (o.hold === 'spoon') {
    const h = r.hand[0];
    m.cone(add(h, [0, 1, 0]), add(h, [0.6, -6, 1.2]), 0.5, 0.5, 'wood', 'spoon');
  }
}

const cross3 = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------------------------------------------------------------- Ob

const OB: Character = {
  build: { hipY: 17, hipW: 3.8, shoulderW: 7.6, torso: 12.4, neck: 1.0, headR: 8.2, upperArm: 6.6, foreArm: 6.2, thigh: 7.4, shin: 7.4 },
  mats: {
    skin: M(['#e6b08a', '#c88c69', '#9e6650', '#6e4139'], { bias: 0.06 }),
    hair: M(['#e0915a', '#b5643a', '#86412a', '#56281e']),
    beard: M(['#c97a48', '#9c5131', '#723624', '#4a211a']),
    shirt: M(['#ece0c6', '#cdbb98', '#a08f70', '#6f604c']),
    vest: M(['#8c9a5e', '#69774a', '#4c5838', '#323b28']),
    pants: M(['#6e675a', '#504a40', '#38342e', '#252220']),
    boots: M(['#946a4b', '#664431', '#452c22', '#2c1b17']),
    belt: LEATHER, metal: METAL, wood: WOOD, ore: ORE,
  },
  face: { lash: '#2a1a18', iris: '#9a7a46', irisDark: '#5e4429', brow: '#7a3a24', mouth: '#6e3a30', nose: '#9e6650' },
  dress(m, r, o) {
    legs(m, r, 'pants', 'boots');
    m.ellipsoid({ ...r.hips, o: at(r.hips, 0, 0.5, 0) }, [6.0, 3.6, 4.4], 'pants', 'pelvis');
    // A big barrel chest and belly, shirt under an open vest.
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 0.8, 0.3) }, [7.8, 7.2, 5.4], 'shirt', 'body');
    m.cone(at(r.chest, 0, 0, 0.6), at(r.hips, 0, 0, 0.6), 6.8, 6.6, 'shirt', 'body');
    for (const sd of [-1, 1]) {
      m.ellipsoid({ ...r.chest, o: at(r.chest, sd * 4.6, 0.6, 0.6) }, [3.6, 7.6, 5.2], 'vest', 'vest' + sd);
      m.cone(at(r.chest, sd * 4.8, -1, 0.6), at(r.hips, sd * 4.8, 1, 0.8), 3.2, 3.2, 'vest', 'vest' + sd);
    }
    m.ellipsoid({ ...r.hips, o: at(r.hips, 0, 2.2, 0.5) }, [6.9, 1.3, 5.3], 'belt', 'belt');
    m.box({ ...r.hips, o: at(r.hips, 0, 2.2, 5.6) }, [1.4, 1.1, 0.5], 0.3, 'metal', 'buckle');
    arms(m, r, 'shirt', 'skin', true);
    for (const s of [0, 1]) m.cone(r.elbow[s], r.hand[s], 2.9, 2.4, 'skin', (s ? 'armL' : 'armR') + 'f'); // thick forearms
    m.ellipsoid(r.head, [8.0, 7.8, 7.6], 'skin', 'head');
    for (const s of [-1, 1]) m.sphere(at(r.head, s * 7.7, -0.6, -0.8), 1.7, 'skin', 'head');
    // Curly hair: a cluster of round curls over the top and back.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, 2.6, -1.8) }, [8.3, 7.2, 8.0], 'hair', 'hair');
    const balls: [number, number, number, number][] = [
      [-6, 6, 1, 2.8], [-2, 8, 1.5, 3], [2.5, 8, 1, 3], [6.2, 5.5, 0.5, 2.8], [-7.6, 2.5, -2, 2.6], [7.8, 2, -2.5, 2.6],
      [-4, 8.6, -3.5, 2.8], [1, 9.4, -2.5, 3], [5, 7.6, -4, 2.8], [-5, 4, 4.4, 2.3], [-1, 5.4, 5.6, 2.3], [3, 5, 5.2, 2.3], [6.4, 3, 3.6, 2.1],
      [0, 2, -8, 3], [-5, 0, -6.5, 2.6], [5, 0, -6.5, 2.6],
    ];
    balls.forEach(([x, y, z, rr], i) => m.sphere(at(r.head, x, y, z), rr, 'hair', i % 3 ? 'hair' : 'curl' + i));
    // Full beard: from the cheeks, over the chin, onto the chest.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, -4.6, 3.2) }, [7.2, 5.2, 5.0], 'beard', 'beard');
    m.cone(at(r.head, 0, -6, 3.6), at(r.chest, 0, 2.6, 5.4), 5.2, 3.4, 'beard', 'beard');
    for (const sd of [-1, 1]) m.sphere(at(r.head, sd * 6.4, -2.6, 2.4), 2.6, 'beard', 'beard');
    m.cone(at(r.head, -3.6, -2.4, 6.6), at(r.head, 3.6, -2.4, 6.6), 1.5, 1.5, 'beard', 'stache');
    face(m, r, 7.8, OB, o, { noMouth: true });
    m.texture('hair', curls(2.4));
    m.texture('beard', curls(2.0));
    props(m, r, o);
  },
};

// ---------------------------------------------------------------- Lauren

const LAUREN: Character = {
  build: { hipY: 18.6, hipW: 2.9, shoulderW: 5.2, torso: 12.2, neck: 1.6, headR: 7.4, upperArm: 6.5, foreArm: 6.1, thigh: 8.1, shin: 8.1 },
  mats: {
    skin: M(['#f6dcbf', '#e2b896', '#bb8b6e', '#8a5c4e'], { bias: 0.06 }),
    hair: M(['#5e5b6a', '#3d3b47', '#292833', '#1a1921']),
    shirt: M(['#8ea283', '#6a7f63', '#4f604b', '#384436']),
    apron: M(['#b48a5f', '#8a6643', '#624830', '#40301f']),
    pants: M(['#6a5c50', '#4c4139', '#352e29', '#231e1b']),
    boots: M(['#7a5a44', '#523b2c', '#382720', '#241815']),
    glove: M(['#9a7b58', '#71583e', '#4f3d2b', '#33271c']),
    glass: M(['#c4e0dc', '#7fa9ab', '#52787d', '#344f55'], { bias: 0.15 }),
    belt: LEATHER, metal: METAL, wood: WOOD,
  },
  face: { lash: '#221a1c', iris: '#86ad7c', irisDark: '#4f704d', brow: '#2a2830', mouth: '#9a5a4c', blush: '#e0a088', nose: '#bb8b6e' },
  dress(m, r, o) {
    legs(m, r, 'pants', 'boots');
    m.ellipsoid({ ...r.hips, o: at(r.hips, 0, 0.5, 0) }, [4.8, 3.2, 3.6], 'pants', 'pelvis');
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 0.8, 0) }, [5.9, 6.6, 4.1], 'shirt', 'body');
    m.cone(at(r.chest, 0, 0, 0), at(r.hips, 0, 0, 0), 5.0, 5.0, 'shirt', 'body');
    // Long leather apron, from the chest to the knees.
    m.box({ ...r.chest, o: at(r.chest, 0, 0.5, 4.0) }, [3.6, 5.5, 0.8], 0.7, 'apron', 'apron');
    m.ellipsoid({ ...r.hips, o: at(r.hips, 0, -3.5, 3.4) }, [5.6, 9.5, 2.4], 'apron', 'apron');
    for (const sd of [-1, 1]) m.cone(at(r.chest, sd * 3.6, 6, 3.6), at(r.chest, sd * 3.2, 9, -1), 0.6, 0.6, 'belt', 'apronStrap');
    m.box({ ...r.chest, o: at(r.chest, 2.2, -8.5, 5.4) }, [1.7, 1.8, 0.5], 0.4, 'apron', 'pocket');
    arms(m, r, 'shirt', 'skin', true);
    for (const s of [0, 1]) m.sphere(r.hand[s], 2.1, 'glove', (s ? 'armL' : 'armR') + 'h');
    m.cone(at(r.chest, 0, 5, 0), at(r.head, 0, -5, -1), 2.1, 2.0, 'skin', 'neck');
    m.ellipsoid(r.head, [7.3, 7.5, 7.0], 'skin', 'head');
    for (const s of [-1, 1]) m.sphere(at(r.head, s * 7.0, -0.8, -0.8), 1.5, 'skin', 'head');
    // Hair pulled back into one long braid down her back.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, 2.4, -1.4) }, [7.7, 6.9, 7.6], 'hair', 'hair');
    for (let i = 0; i < 5; i++) {
      const y = 1 - i * 3.4, z = -7.2 - i * 0.7;
      m.sphere(at(r.head, (i % 2 ? 0.6 : -0.6), y, z), 2.3 - i * 0.2, 'hair', 'tail');
    }
    m.sphere(at(r.head, 0, -15.5, -10.2), 1.1, 'belt', 'tail');
    // Goggles pushed up on the forehead.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, 5.6, -1.2) }, [8.0, 1.3, 7.7], 'belt', 'band');
    for (const sd of [-1, 1]) {
      m.sphere(at(r.head, sd * 3.0, 6.6, 4.6), 2.2, 'metal', 'gog' + sd);
      m.sphere(at(r.head, sd * 3.0, 7.2, 5.4), 1.5, 'glass', 'lens' + sd);
    }
    face(m, r, 7.3, LAUREN, o, { browRaise: -0.3 });
    m.texture('hair', strands(r.head, at(r.head, 0, 4, 12), 0.18));
    props(m, r, o);
  },
};

// ---------------------------------------------------------------- Martha

const MARTHA: Character = {
  build: { hipY: 18, hipW: 2.8, shoulderW: 5.2, torso: 12, neck: 1.5, headR: 7.4, upperArm: 6.3, foreArm: 5.9, thigh: 8, shin: 8 },
  mats: {
    skin: M(['#f4d2b0', '#deac86', '#b87b62', '#83514a'], { bias: 0.06 }),
    hair: M(['#9a5537', '#743b27', '#52281e', '#341917']),
    dress: M(['#a7757a', '#83545c', '#613c45', '#422831']),
    apron: M(['#ece2cc', '#cfc2a4', '#a4977c', '#736a57']),
    pants: M(['#83545c', '#613c45', '#422831', '#2c1b22']),
    boots: M(['#7a5a44', '#523b2c', '#382720', '#241815']),
    belt: LEATHER, metal: METAL, wood: WOOD,
  },
  face: { lash: '#241819', iris: '#7d8f5e', irisDark: '#4f5e3a', brow: '#5a2e22', mouth: '#a0554c', blush: '#e2957f', nose: '#b87b62' },
  dress(m, r, o) {
    legs(m, r, 'pants', 'boots', 0.9);
    skirt(m, r, 'dress', 12.5, 4.8, 6.3);
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 0.6, 0) }, [5.6, 6.4, 4.0], 'dress', 'body');
    m.cone(at(r.chest, 0, 0, 0), at(r.hips, 0, 1, 0), 4.8, 4.9, 'dress', 'body');
    // A work apron tied at the waist.
    m.box({ ...r.hips, o: at(r.hips, 0, -3.6, 5.0) }, [3.4, 7.2, 0.7], 0.6, 'apron', 'apron');
    m.ellipsoid({ ...r.hips, o: at(r.hips, 0, 2, 0) }, [5.4, 1.0, 4.4], 'apron', 'apronTie');
    arms(m, r, 'dress', 'skin', true, 0.92);
    m.cone(at(r.chest, 0, 5, 0), at(r.head, 0, -5, -1), 2.1, 2.0, 'skin', 'neck');
    m.ellipsoid(r.head, [7.2, 7.4, 6.9], 'skin', 'head');
    for (const sd of [-1, 1]) m.sphere(at(r.head, sd * 6.9, -0.8, -0.8), 1.4, 'skin', 'head');
    // Hair parted in the middle, pinned up in a bun, two loose locks by the face.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, 2.6, -1.6) }, [7.7, 6.8, 7.5], 'hair', 'hair');
    m.sphere(at(r.head, 0, 4.4, -7.2), 3.7, 'hair', 'bun');
    for (const sd of [-1, 1]) m.cone(at(r.head, sd * 6.2, 3, 3.2), at(r.head, sd * 7.0, -4.5, 3.4), 1.4, 0.7, 'hair', 'lock');
    face(m, r, 7.1, MARTHA, o);
    m.texture('hair', strands(r.head, at(r.head, 0, 9, 4), 0.2));
    props(m, r, o);
  },
};

// ---------------------------------------------------------------- Lily (9)

const LILY: Character = {
  build: { hipY: 12.4, hipW: 2.1, shoulderW: 4.0, torso: 8.6, neck: 0.9, headR: 7.0, upperArm: 4.4, foreArm: 4.1, thigh: 5.5, shin: 5.5 },
  mats: {
    skin: M(['#f6d8b8', '#e2b08c', '#bd8266', '#87554b'], { bias: 0.06 }),
    hair: M(['#c08a52', '#966339', '#6c4429', '#452a1c']),
    dress: M(['#cdb173', '#a88c50', '#7f6639', '#564427']),
    ribbon: M(['#a8c07e', '#8fae68', '#6f9150', '#4f6b3a']),
    pants: M(['#6e675a', '#504a40', '#38342e', '#252220']),
    boots: M(['#7a5a44', '#523b2c', '#382720', '#241815']),
    belt: LEATHER, metal: METAL, wood: WOOD,
  },
  face: { lash: '#2a1c18', iris: '#6f9bb5', irisDark: '#3e5f78', brow: '#7a4f2e', mouth: '#a8604f', blush: '#eaa08a', nose: '#bd8266' },
  dress(m, r, o) {
    legs(m, r, 'pants', 'boots', 0.68);
    skirt(m, r, 'dress', 7.2, 3.6, 4.6);
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 0.3, 0) }, [4.2, 4.8, 3.1], 'dress', 'body');
    m.cone(at(r.chest, 0, 0, 0), at(r.hips, 0, 1, 0), 3.6, 3.7, 'dress', 'body');
    arms(m, r, 'dress', 'skin', true, 0.68);
    m.ellipsoid(r.head, [6.9, 6.9, 6.6], 'skin', 'head');
    for (const sd of [-1, 1]) m.sphere(at(r.head, sd * 6.6, -0.8, -0.8), 1.3, 'skin', 'head');
    // A fringe and one long braid over her shoulder, tied with the green ribbon.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, 2.4, -1.3) }, [7.3, 6.5, 7.2], 'hair', 'hair');
    for (let i = 0; i < 4; i++) m.cone(at(r.head, -4.5 + i * 3, 6, 3.8), at(r.head, -3.6 + i * 3, 3.4, 6.4), 1.6, 0.5, 'hair', 'fringe');
    for (let i = 0; i < 5; i++) m.sphere(at(r.head, 5.4 + i * 0.3, -3 - i * 2.6, -0.5 + i * 0.6), 1.9 - i * 0.18, 'hair', 'braid');
    m.ellipsoid({ ...r.head, o: at(r.head, 6.6, -16, 2.6) }, [2.2, 1.0, 1.4], 'ribbon', 'ribbon');
    m.cone(at(r.head, 6.6, -16.4, 2.6), at(r.head, 6.0, -19.5, 3.2), 0.7, 0.4, 'ribbon', 'ribbon');
    face(m, r, 6.7, LILY, o);
    m.texture('hair', strands(r.head, at(r.head, 0, 8, 4), 0.2));
    props(m, r, o);
  },
};

// ---------------------------------------------------------------- Sam (6)

const SAM: Character = {
  build: { hipY: 10.8, hipW: 2.0, shoulderW: 3.7, torso: 7.6, neck: 0.7, headR: 6.8, upperArm: 3.9, foreArm: 3.6, thigh: 4.7, shin: 4.7 },
  mats: {
    skin: M(['#f3cda6', '#dca47c', '#b5715a', '#7f4841'], { bias: 0.06 }),
    hair: M(['#93623f', '#62402b', '#422821', '#2a181a']),
    shirt: M(['#b9806a', '#955b49', '#6c3f35', '#472824']),
    pants: M(['#7e6d5b', '#5b4c41', '#3f342f', '#2a2220']),
    boots: M(['#946a4b', '#664431', '#452c22', '#2c1b17']),
    belt: LEATHER, metal: METAL, wood: WOOD,
  },
  face: { lash: '#2a1a18', iris: '#6f9bb5', irisDark: '#3e5f78', brow: '#3a221d', mouth: '#a0554c', blush: '#e0957c', nose: '#b5715a' },
  dress(m, r, o) {
    legs(m, r, 'pants', 'boots', 0.64);
    m.ellipsoid({ ...r.hips, o: at(r.hips, 0, 0.5, 0) }, [3.6, 2.4, 2.8], 'pants', 'pelvis');
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 0.3, 0) }, [4.2, 4.6, 3.2], 'shirt', 'body');
    m.cone(at(r.chest, 0, 0, 0), at(r.hips, 0, 0, 0), 3.7, 3.8, 'shirt', 'body');
    arms(m, r, 'shirt', 'skin', false, 0.64);
    m.ellipsoid(r.head, [6.8, 6.7, 6.5], 'skin', 'head');
    for (const sd of [-1, 1]) m.sphere(at(r.head, sd * 6.5, -0.8, -0.8), 1.3, 'skin', 'head');
    // His father's messy hair, in small.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, 2.6, -1.6) }, [7.1, 6.2, 7.0], 'hair', 'hair');
    const tufts: [number, number, number, number, number, number, number][] = [
      [-3, 5, 0, -6, 9, -1, 2.2], [1, 6, -1, 0.5, 10, -3, 2.2], [4, 5, -2, 6.5, 8.5, -3.5, 2.0], [0, 3, -4, 1, 4, -9, 2.0],
    ];
    for (const [x, y, z, x2, y2, z2, rr] of tufts) m.cone(at(r.head, x, y, z), at(r.head, x2, y2, z2), rr, 0.5, 'hair', 'hair');
    for (let i = 0; i < 4; i++) m.cone(at(r.head, -4.5 + i * 3, 5.6, 3.6), at(r.head, -2.6 + i * 3, 3.2, 6.3), 1.6, 0.4, 'hair', 'fringe');
    face(m, r, 6.5, SAM, o);
    m.texture('hair', strands(r.head, at(r.head, 2, 8, -2), 0.3));
    props(m, r, o);
  },
};

// ---------------------------------------------------------------- Doctor Gorr

/** Round wire spectacles over the small sprite's eyes. */
function spectacles(m: Model, r: Rig, R: number, o: DressOpts) {
  if (o.big) return;
  for (const side of [-1, 1]) {
    const x = side * 2.9, y = -0.5;
    const z = Math.sqrt(Math.max(0, R * R - x * x - y * y)) + 0.6;
    const p = at(r.head, x, y, z);
    m.stamp(p, ['.mm.', 'm..m', '.mm.'], { m: '#d9cfb4' }, norm(sub(p, r.head.o)));
  }
}

const GORR: Character = {
  build: { hipY: 18.8, hipW: 2.8, shoulderW: 5.6, torso: 12.6, neck: 1.6, headR: 7.6, upperArm: 6.8, foreArm: 6.3, thigh: 8.0, shin: 8.0 },
  mats: {
    skin: M(['#eccbb0', '#d1a586', '#a87563', '#74494a'], { bias: 0.06 }),
    hair: M(['#e4e1da', '#b9b5ad', '#8b877f', '#5c5953']),
    coat: M(['#a89a7c', '#7f735b', '#5b5241', '#3b352b']),
    shirt: M(['#e8e0cc', '#c7bca4', '#9a8f78', '#6a6252']),
    pants: M(['#5d5a55', '#45433f', '#302f2c', '#201f1d']),
    boots: M(['#6e5140', '#4c372b', '#33251e', '#211814']),
    belt: LEATHER, metal: METAL, wood: WOOD, ore: ORE,
  },
  face: { lash: '#2a1e1c', iris: '#8a9aa6', irisDark: '#55636e', brow: '#cfcac0', mouth: '#7e4a44', nose: '#a87563' },
  dress(m, r, o) {
    legs(m, r, 'pants', 'boots');
    m.ellipsoid({ ...r.hips, o: at(r.hips, 0, 0.5, 0) }, [4.8, 3.2, 3.6], 'pants', 'pelvis');
    // A long work coat, open over a pale shirt, down to the knees.
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 0.6, 0) }, [6.0, 6.6, 4.1], 'coat', 'body');
    m.cone(at(r.chest, 0, 0, 0), at(r.hips, 0, 0, 0), 5.2, 5.3, 'coat', 'body');
    m.box({ ...r.chest, o: at(r.chest, 0, 1.2, 3.6) }, [1.6, 5.4, 0.8], 0.6, 'shirt', 'shirt');
    skirt(m, r, 'coat', 9.5, 5.4, 6.4);
    // Pockets full of tools.
    m.box({ ...r.chest, o: at(r.chest, 3.4, -1.5, 3.9) }, [1.6, 1.6, 0.5], 0.4, 'coat', 'pocket');
    m.cone(at(r.chest, 3.0, -0.4, 4.2), at(r.chest, 3.2, 1.6, 4.4), 0.35, 0.35, 'metal', 'pen');
    arms(m, r, 'coat', 'skin');
    m.cone(at(r.chest, 0, 5, 0), at(r.head, 0, -5, -1), 2.0, 1.9, 'skin', 'neck');
    m.ellipsoid(r.head, [7.4, 7.7, 7.1], 'skin', 'head');
    for (const sd of [-1, 1]) m.sphere(at(r.head, sd * 7.1, -0.8, -0.8), 1.6, 'skin', 'head');
    // Thin grey hair, high forehead, swept back and standing up at the sides.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, 2.2, -2.6) }, [7.8, 6.4, 7.0], 'hair', 'hair');
    for (const sd of [-1, 1]) {
      m.cone(at(r.head, sd * 6.2, 2.5, -1), at(r.head, sd * 9.4, 4.5, -3.5), 2.0, 0.6, 'hair', 'tuft');
      m.cone(at(r.head, sd * 5.6, 4.5, -3), at(r.head, sd * 7.6, 8, -6), 1.8, 0.5, 'hair', 'tuft');
    }
    // A short grey beard.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, -5.2, 2.8) }, [6.0, 3.6, 4.6], 'hair', 'beard');
    face(m, r, 7.3, GORR, o, { noMouth: true });
    spectacles(m, r, 7.3, o);
    m.texture('hair', strands(r.head, at(r.head, 0, 4, -10), 0.22));
    props(m, r, o);
  },
};

// ---------------------------------------------------------------- Yara (10), Gorr's daughter

const YARA: Character = {
  build: { hipY: 12.8, hipW: 2.1, shoulderW: 4.0, torso: 8.8, neck: 1.0, headR: 7.0, upperArm: 4.5, foreArm: 4.2, thigh: 5.7, shin: 5.7 },
  mats: {
    skin: M(['#f0d6c2', '#d9b39c', '#b08472', '#7c5551'], { bias: 0.06 }),
    hair: M(['#4a3a3a', '#322626', '#221a1b', '#150f11']),
    dress: M(['#9fb8c8', '#7894a8', '#577387', '#3c5163']),
    shawl: M(['#e6dcc6', '#c6b99c', '#9c8f74', '#6c624f']),
    ribbon: M(['#a8c07e', '#8fae68', '#6f9150', '#4f6b3a']),
    pants: M(['#6e675a', '#504a40', '#38342e', '#252220']),
    boots: M(['#7a5a44', '#523b2c', '#382720', '#241815']),
    belt: LEATHER, metal: METAL, wood: WOOD,
  },
  face: { lash: '#1e1416', iris: '#8a9aa6', irisDark: '#55636e', brow: '#2a1f20', mouth: '#a0605a', blush: '#d99a8c', nose: '#b08472' },
  dress(m, r, o) {
    legs(m, r, 'pants', 'boots', 0.68);
    skirt(m, r, 'dress', 7.6, 3.6, 4.8);
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 0.3, 0) }, [4.2, 4.8, 3.1], 'dress', 'body');
    m.cone(at(r.chest, 0, 0, 0), at(r.hips, 0, 1, 0), 3.6, 3.7, 'dress', 'body');
    // A knitted shawl round her shoulders.
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 3.2, 0) }, [5.2, 2.8, 3.9], 'shawl', 'shawl');
    m.cone(at(r.chest, 0, 2.6, 0), at(r.chest, 0, -2.6, -0.6), 4.8, 3.6, 'shawl', 'shawl');
    arms(m, r, 'shawl', 'skin', false, 0.68);
    m.ellipsoid(r.head, [6.9, 6.9, 6.6], 'skin', 'head');
    for (const sd of [-1, 1]) m.sphere(at(r.head, sd * 6.6, -0.8, -0.8), 1.3, 'skin', 'head');
    // Long straight dark hair, parted, down her back.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, 2.4, -1.4) }, [7.3, 6.6, 7.3], 'hair', 'hair');
    m.cone(at(r.head, 0, -1, -4.2), at(r.head, 0, -13, -5.4), 6.2, 4.6, 'hair', 'hair');
    for (const sd of [-1, 1]) m.cone(at(r.head, sd * 6.0, 2, 2.6), at(r.head, sd * 6.6, -8, 1.6), 1.6, 1.0, 'hair', 'lock');
    face(m, r, 6.7, YARA, o);
    m.texture('hair', strands(r.head, at(r.head, 0, 9, 3), 0.2));
    props(m, r, o);
  },
};

// ---------------------------------------------------------------- Edwin Hale

const EDWIN: Character = {
  build: { hipY: 17.8, hipW: 3.2, shoulderW: 6.6, torso: 12.4, neck: 1.3, headR: 7.8, upperArm: 6.5, foreArm: 6.1, thigh: 7.8, shin: 7.8 },
  mats: {
    skin: M(['#ecc4a2', '#d09d7a', '#a86e58', '#76463e'], { bias: 0.06 }),
    hair: M(['#5a4d48', '#3c322f', '#292221', '#1a1515']),
    coat: M(['#5d5f72', '#414356', '#2e2f3f', '#1e1f2b']),
    vest: M(['#a4544e', '#7d3a38', '#5a2829', '#3a1a1c']),
    shirt: M(['#f0ebe0', '#d2cabb', '#a69e90', '#736c62']),
    pants: M(['#4a4a52', '#36363d', '#26262b', '#18181c']),
    boots: M(['#4a3a32', '#332822', '#231b18', '#151010'], { bias: 0.1 }),
    belt: LEATHER, metal: M(['#f1dc9a', '#c9a75a', '#8e7038', '#5a4422'], { bias: 0.12 }), wood: WOOD,
  },
  face: { lash: '#231a19', iris: '#6a5a44', irisDark: '#43382b', brow: '#2f2624', mouth: '#86493f', nose: '#a86e58' },
  dress(m, r, o) {
    legs(m, r, 'pants', 'boots');
    m.ellipsoid({ ...r.hips, o: at(r.hips, 0, 0.5, 0) }, [5.4, 3.4, 3.9], 'pants', 'pelvis');
    // A good dark coat over a red waistcoat and a white shirt, a gold watch chain.
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 0.6, 0) }, [6.9, 6.8, 4.6], 'coat', 'body');
    m.cone(at(r.chest, 0, 0, 0), at(r.hips, 0, -0.5, 0), 5.9, 6.0, 'coat', 'body');
    m.box({ ...r.chest, o: at(r.chest, 0, 0, 4.0) }, [2.4, 6.4, 0.8], 0.6, 'vest', 'vest');
    m.box({ ...r.chest, o: at(r.chest, 0, 4.6, 4.2) }, [1.2, 1.6, 0.6], 0.4, 'shirt', 'collar');
    m.cone(at(r.chest, -1.6, -2.4, 4.9), at(r.chest, 1.8, -3.6, 4.9), 0.3, 0.3, 'metal', 'chain');
    skirt(m, r, 'coat', 7.5, 6.2, 6.8);
    arms(m, r, 'coat', 'skin');
    m.cone(at(r.chest, 0, 5, 0), at(r.head, 0, -5, -1), 2.4, 2.3, 'skin', 'neck');
    m.ellipsoid({ ...r.chest, o: at(r.chest, 0, 6.2, 0) }, [4.4, 1.8, 3.8], 'coat', 'collar');
    m.ellipsoid(r.head, [7.6, 7.7, 7.3], 'skin', 'head');
    for (const sd of [-1, 1]) m.sphere(at(r.head, sd * 7.3, -0.8, -0.8), 1.6, 'skin', 'head');
    // Neat hair combed back flat, with a part.
    m.ellipsoid({ ...r.head, o: at(r.head, 0, 2.8, -1.6) }, [8.0, 6.6, 7.7], 'hair', 'hair');
    m.ellipsoid({ ...r.head, o: at(r.head, 0, -1.0, -3.4) }, [7.7, 5.6, 5.0], 'hair', 'hair');
    // A trimmed moustache.
    m.cone(at(r.head, -2.8, -3.4, 7.0), at(r.head, 2.8, -3.4, 7.0), 0.9, 0.9, 'hair', 'stache');
    face(m, r, 7.5, EDWIN, o, { noMouth: true });
    m.texture('hair', strands(r.head, at(r.head, -3, 8, 6), 0.4));
    props(m, r, o);
  },
};

export const CAST = { jonas: JONAS, ob: OB, lauren: LAUREN, martha: MARTHA, lily: LILY, sam: SAM, gorr: GORR, yara: YARA, edwin: EDWIN };

export interface Shot { pose: Pose; yaw: number; dress?: DressOpts }

export function drawPuppet(ch: Character, shot: Shot): PixelCanvas {
  const rig = pose(ch.build, shot.pose);
  const m = new Model(ch.mats);
  ch.dress(m, rig, shot.dress ?? {});
  const p = render(m, { w: FRAME_W, h: FRAME_H, ox: FRAME_W / 2, oy: FEET_Y, yaw: shot.yaw, pitch: 0.4 });
  shadow(p);
  return p;
}

function shadow(p: PixelCanvas) {
  for (let x = -10; x <= 10; x++)
    for (let y = -2; y <= 2; y++) {
      if ((x * x) / 110 + (y * y) / 5 > 1) continue;
      const px = FRAME_W / 2 + x, py = FEET_Y + y;
      if (!p.has(px, py)) p.set(px, py, '#0d0b0a', 80);
    }
}


// ---------------------------------------------------------------- the prologue's frames

const STAND: Pose = {
  sway: 0.6, head: { turn: 0.12, pitch: -0.12 },
  armR: { pitch: 0.12, spread: 0.2, bend: 0.3 }, armL: { pitch: -0.05, spread: 0.16, bend: 0.35 },
  legR: { pitch: 0.06, spread: 0.12 }, legL: { pitch: -0.08, spread: 0.08, bend: 0.15 },
};
const PICK_UP: Pose = {
  lean: -0.08, armR: { pitch: 2.9, spread: 0.32, bend: -0.1 }, armL: { pitch: 2.9, spread: 0.32, bend: -0.1 },
  legR: { spread: 0.14 }, legL: { spread: 0.14 },
};
const PICK_DOWN: Pose = {
  lean: 0.22, bob: -0.6, armR: { pitch: 2.15, spread: 0.2, bend: 0.1 }, armL: { pitch: 2.15, spread: 0.2, bend: 0.1 },
  legR: { pitch: -0.12, spread: 0.14 }, legL: { pitch: 0.18, spread: 0.14, bend: 0.2 },
};
const CARRY: Pose = {
  sway: -0.4, head: { pitch: -0.1, turn: 0.15 },
  armR: { pitch: 0.7, spread: -0.22, bend: 1.05 }, armL: { pitch: 0.7, spread: -0.22, bend: 1.05 },
  legR: { spread: 0.12 }, legL: { spread: 0.12, pitch: 0.05 },
};
const HAMMER_UP: Pose = {
  head: { pitch: 0.15 }, lean: 0.05,
  armR: { pitch: 2.5, spread: 0.35, bend: 0.5 }, armL: { pitch: 0.5, spread: 0.1, bend: 0.9 },
  legR: { spread: 0.1 }, legL: { spread: 0.1 },
};
const HAMMER_DOWN: Pose = {
  head: { pitch: 0.25 }, lean: 0.12, bob: -0.4,
  armR: { pitch: 0.9, spread: 0.15, bend: 0.4 }, armL: { pitch: 0.5, spread: 0.1, bend: 0.9 },
  legR: { spread: 0.1 }, legL: { spread: 0.1 },
};
const BACK = Math.PI;
const STIR_A: Pose = {
  lean: 0.12, head: { pitch: 0.25 },
  armR: { pitch: 0.9, spread: 0.05, bend: 0.7 }, armL: { pitch: 0.3, spread: 0.15, bend: 0.8 },
};
const STIR_B: Pose = { ...STIR_A, armR: { pitch: 1.05, spread: 0.25, bend: 0.55 } };
const COUGH: Pose = {
  lean: 0.28, head: { pitch: 0.35 },
  armR: { pitch: 1.5, spread: -0.1, bend: 2.0 }, armL: { pitch: 0.5, spread: 0.0, bend: 1.2 },
};
const SHOW: Pose = {
  head: { pitch: -0.2 },
  armR: { pitch: 2.4, spread: 0.25, bend: 0.3 }, armL: { pitch: 0.1, spread: 0.2, bend: 0.3 },
};

export const SHEETS: Record<keyof typeof CAST, Shot[]> = {
  jonas: [
    { pose: PICK_UP, yaw: BACK, dress: { hold: 'pick' } },
    { pose: PICK_DOWN, yaw: BACK, dress: { hold: 'pick' } },
    { pose: STAND, yaw: BACK },
    { pose: STAND, yaw: 0.3 },
  ],
  ob: [
    { pose: CARRY, yaw: 0.4, dress: { hold: 'ore' } },
    { pose: { ...CARRY, breath: 1 }, yaw: 0.4, dress: { hold: 'ore', glint: true } },
    { pose: CARRY, yaw: 0.4, dress: { hold: 'ore', blink: true } },
    { pose: STAND, yaw: 0.4 },
  ],
  lauren: [
    { pose: HAMMER_UP, yaw: 0.15, dress: { hold: 'hammer' } },
    { pose: HAMMER_DOWN, yaw: 0.15, dress: { hold: 'hammer' } },
    { pose: HAMMER_DOWN, yaw: 0.15, dress: { hold: 'hammer', blink: true } },
  ],
  // At the hearth, stirring the pot (seen from behind and to the side), then looking round.
  martha: [
    { pose: STIR_A, yaw: BACK - 0.5, dress: { hold: 'spoon' } },
    { pose: STIR_B, yaw: BACK - 0.5, dress: { hold: 'spoon' } },
    { pose: STAND, yaw: 0.2 },
    { pose: STAND, yaw: 0.2, dress: { blink: true } },
  ],
  lily: [
    { pose: STAND, yaw: 0.3 },
    { pose: STAND, yaw: 0.3, dress: { blink: true } },
    { pose: { ...STAND, armR: { pitch: 1.2, spread: 0.2, bend: 1.9 } }, yaw: 0.3 },
  ],
  // Holding the horse up to show it off.
  sam: [
    { pose: SHOW, yaw: 0.2, dress: { hold: 'horse' } },
    { pose: { ...SHOW, bob: -0.6 }, yaw: 0.2, dress: { hold: 'horse' } },
    { pose: SHOW, yaw: 0.2, dress: { hold: 'horse', blink: true } },
    { pose: STAND, yaw: 0.2, dress: { hold: 'horse' } },
  ],
  // Doctor Gorr bent over his bench, then standing.
  gorr: [
    { pose: STIR_A, yaw: BACK + 0.4 },
    { pose: STIR_B, yaw: BACK + 0.4 },
    { pose: { ...STAND, head: { pitch: 0.1 } }, yaw: 0.25 },
    { pose: { ...STAND, head: { pitch: 0.1 } }, yaw: 0.25, dress: { blink: true } },
  ],
  // Yara drawing at her table, then coughing into her hand.
  yara: [
    { pose: { ...STIR_A, armR: { pitch: 0.8, spread: 0.05, bend: 0.6 } }, yaw: BACK - 0.6, dress: { hold: 'crayon' } },
    { pose: { ...STIR_A, armR: { pitch: 0.95, spread: 0.2, bend: 0.5 } }, yaw: BACK - 0.6, dress: { hold: 'crayon' } },
    { pose: COUGH, yaw: 0.3 },
    { pose: { ...COUGH, bob: -0.8, lean: 0.38 }, yaw: 0.3 },
    { pose: STAND, yaw: 0.3 },
    { pose: STAND, yaw: 0.3, dress: { blink: true } },
  ],
  edwin: [
    { pose: STAND, yaw: 0.2 },
    { pose: STAND, yaw: 0.2, dress: { blink: true } },
    { pose: SHOW, yaw: 0.2 },
  ],
};

/** Jonas on one knee, head bowed, both hands holding the ribbon to his chest. Seen from behind, a little to his left. */
const KNEEL: Pose = {
  bob: -8, lean: 0.28, head: { pitch: 0.42, tilt: 0.05 },
  armR: { pitch: 0.55, spread: -0.28, bend: 1.35 }, armL: { pitch: 0.5, spread: -0.24, bend: 1.4 },
  legR: { pitch: 0.12, spread: 0.1, bend: 1.62 },
  legL: { pitch: 1.35, spread: 0.12, bend: 1.3 },
};
/** Two frames: still, then a slow breath with the head dropping a little further. */
export const KNEEL_SHOTS: Shot[] = [
  { pose: KNEEL, yaw: BACK + 0.75 },
  { pose: { ...KNEEL, breath: 0.8, head: { pitch: 0.52, tilt: 0.08 } }, yaw: BACK + 0.75 },
];

// ---------------------------------------------------------------- walking

export const DIRS = ['down', 'left', 'right', 'up'] as const;
export type Dir = (typeof DIRS)[number];
export const YAW: Record<Dir, number> = { down: 0.0, left: -Math.PI / 2, right: Math.PI / 2, up: Math.PI };
export const WALK_FRAMES = 6;

/**
 * One frame of a 6-frame walk. Legs swing opposite the arms; the swinging leg
 * bends as it passes under the body; the body is highest when the legs pass and
 * dips at full stride (the head bob carries most of the motion).
 */
export function walkPose(i: number): Pose {
  const p = (i / WALK_FRAMES) * Math.PI * 2;
  const s = Math.sin(p), c = Math.cos(p);
  return {
    bob: -1.1 * Math.abs(s), lean: 0.07, head: { pitch: -0.08 },
    legR: { pitch: 0.52 * s, spread: 0.07, bend: 0.1 + 0.65 * Math.max(0, c) },
    legL: { pitch: -0.52 * s, spread: 0.07, bend: 0.1 + 0.65 * Math.max(0, -c) },
    armR: { pitch: -0.42 * s, spread: 0.16, bend: 0.35 },
    armL: { pitch: 0.42 * s, spread: 0.16, bend: 0.35 },
  };
}

/** Walk frames for every direction (dir index * 6 + frame), then 4 standing frames. */
export function walkSheet(ch: Character): PixelCanvas[] {
  const out: PixelCanvas[] = [];
  for (const d of DIRS) for (let i = 0; i < WALK_FRAMES; i++) out.push(drawPuppet(ch, { pose: walkPose(i), yaw: YAW[d] }));
  for (const d of DIRS) out.push(drawPuppet(ch, { pose: { ...STAND, head: { pitch: -0.12 } }, yaw: YAW[d] }));
  return out;
}

// ---------------------------------------------------------------- portraits

export const PORTRAIT = 100;
const PORTRAIT_POSE: Pose = {
  sway: 0.2, head: { turn: 0.08, pitch: -0.04 },
  armR: { pitch: 0.05, spread: 0.2, bend: 0.2 }, armL: { pitch: 0.05, spread: 0.2, bend: 0.2 },
};

/** A dialogue bust drawn from the same puppet, close up. Frames: 0 neutral, 1 talking, 2 blink. */
export function drawPortrait(ch: Character, frame: 0 | 1 | 2): PixelCanvas {
  const rig = pose(ch.build, PORTRAIT_POSE);
  const m = new Model(ch.mats);
  ch.dress(m, rig, { big: true, talk: frame === 1, blink: frame === 2 });
  const cam = { yaw: 0.3, pitch: 0.1, scale: 4.3 };
  const [hx, hy] = screenOf(rig.head.o, { ...cam, ox: 0, oy: 0 });
  return render(m, { w: PORTRAIT, h: PORTRAIT, ox: 50 - hx, oy: 43 - hy, ...cam });
}
