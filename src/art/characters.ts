import { PixelCanvas } from './pixel';
import { C, mix } from './palette';

/**
 * World sprites. Classic RPG proportions: a big head so faces read at a glance.
 * Drawn in layers (skin, hair, clothes, gear) so all 10 characters and every
 * cosmetic reuse the same body. Body is 22x34 px inside a 34x48 frame.
 */
export const FRAME_W = 34;
export const FRAME_H = 48;
const BX = 6;
const BY = 12;

type Tone = readonly [string, string]; // base, shade

export interface Look {
  skin: Tone;
  hair: Tone;
  eyes: string;
  hairStyle: 'short' | 'curly' | 'tied';
  beard: 'none' | 'short' | 'full';
  shirt: Tone;
  pants: Tone;
  boots: string;
  belt: string;
  apron?: Tone;
  goggles?: boolean;
  strap?: string;
}

export const LOOKS = {
  torin: {
    skin: ['#d2a27c', '#ad7f5f'], hair: ['#3d2b21', '#291c15'], eyes: '#5a7388', hairStyle: 'short', beard: 'short',
    shirt: ['#5a6e80', '#445462'], pants: ['#5a4a3a', '#45372b'], boots: '#33291f', belt: '#3a2c22', strap: '#6b4a32',
  },
  obren: {
    skin: ['#b98060', '#946348'], hair: ['#94552f', '#6e3e22'], eyes: '#5e4128', hairStyle: 'curly', beard: 'full',
    shirt: ['#a88b45', '#836c35'], pants: ['#4d4b42', '#3b3a33'], boots: '#33291f', belt: '#3a2c22',
  },
  leoric: {
    skin: ['#e3bc9a', '#c49c7c'], hair: ['#2c2c31', '#1c1c20'], eyes: '#4f7556', hairStyle: 'tied', beard: 'none',
    shirt: ['#51604f', '#3e4a3c'], pants: ['#4a4038', '#3a322b'], boots: '#2b2420', belt: '#3a2c22',
    apron: ['#7d5c40', '#614630'], goggles: true,
  },
} satisfies Record<string, Look>;

type Pose =
  | { facing: 'down'; bob: number; blink: boolean; holdOre?: boolean; oreGlint?: boolean; hammer?: 'up' | 'down' }
  | { facing: 'up'; bob: number; pick?: 'up' | 'down' };

const LASH = '#221c19';
const LIP = '#94604c';
const METAL: Tone = ['#a39e95', '#6e6a64'];
const WOOD: Tone = ['#8a6442', '#654730'];
const ORE: Tone = ['#8fb3aa', '#4f7a78'];

export function drawCharacter(look: Look, pose: Pose): PixelCanvas {
  const p = new PixelCanvas(FRAME_W, FRAME_H);
  const s = (x: number, y: number, c: string) => p.set(BX + x, BY + y, c);
  const r = (x: number, y: number, w: number, h: number, c: string) => p.rect(BX + x, BY + y, w, h, c);
  const clr = (x: number, y: number) => p.clear(BX + x, BY + y);
  const b = pose.bob;
  const front = pose.facing === 'down';
  const [skin, skinS] = look.skin;
  const [hair, hairS] = look.hair;
  const hairHi = mix(hair, C.cream, 0.22);
  const [shirt, shirtS] = look.shirt;

  // Legs and boots stay planted while the upper body breathes.
  r(6, 25, 5, 6, look.pants[0]);
  r(11, 25, 5, 6, look.pants[0]);
  s(10, 26, look.pants[1]); s(10, 27, look.pants[1]);
  r(14, 25, 2, 6, look.pants[1]);
  r(6, 31, 5, 3, look.boots);
  r(11, 31, 5, 3, look.boots);
  r(6, 31, 3, 1, mix(look.boots, C.cream, 0.16));
  r(11, 31, 3, 1, mix(look.boots, C.cream, 0.16));

  // Torso.
  r(5, 16 + b, 12, 9 - b, shirt);
  r(14, 16 + b, 3, 9 - b, shirtS);
  clr(5, 16 + b); clr(16, 16 + b);
  r(5, 23, 12, 1, look.belt);
  r(5, 24, 12, 1, shirtS);
  if (front) {
    r(9, 16 + b, 4, 1, skinS);
    r(10, 17 + b, 2, 1, skinS);
    if (look.strap) for (let i = 0; i < 6; i++) s(6 + i, 17 + b + i, look.strap);
    if (!look.apron) { s(10, 23, '#b5a27a'); s(11, 23, '#b5a27a'); }
    if (look.apron) {
      const [a, aS] = look.apron;
      r(6, 18 + b, 10, 12 - b, a);
      r(13, 18 + b, 3, 12 - b, aS);
      s(7, 16 + b, aS); s(7, 17 + b, aS); s(14, 16 + b, aS); s(14, 17 + b, aS);
      r(8, 21 + b, 4, 1, aS);
    }
  }

  // Arms, unless a pose moves them.
  const armsDown =
    !(pose.facing === 'up' && pose.pick) && !(front && (pose.holdOre || pose.hammer === 'up'));
  const leftArm = () => { s(4, 16 + b, shirt); r(3, 17 + b, 2, 7, shirt); r(3, 24 + b, 2, 2, skin); };
  const rightArm = () => { s(17, 16 + b, shirtS); r(17, 17 + b, 2, 7, shirtS); r(17, 24 + b, 2, 2, skinS); };
  if (armsDown) { leftArm(); rightArm(); }

  // Head.
  const h = b;
  r(8, 15 + h, 6, 1, skinS); // neck
  if (front) {
    r(4, 4 + h, 14, 9, skin);
    r(5, 13 + h, 12, 1, skin);
    r(6, 14 + h, 10, 1, skin);
    r(15, 5 + h, 3, 8, skinS);
    s(15, 13 + h, skinS); s(16, 13 + h, skinS); s(15, 14 + h, skinS);
    s(3, 9 + h, skin); s(3, 10 + h, skin); s(18, 9 + h, skinS); s(18, 10 + h, skinS);

    // Hair.
    r(6, h, 10, 1, hair);
    r(4, 1 + h, 14, 1, hair);
    r(3, 2 + h, 16, 3, hair);
    r(15, 1 + h, 4, 4, hairS);
    s(7, 2 + h, hairHi); s(8, 2 + h, hairHi); s(6, 3 + h, hairHi);
    // Fringe: a ragged line of strands over the forehead.
    const fringe = look.hairStyle === 'tied' ? [] : [3, 4, 5, 7, 8, 11, 12, 14, 16, 17, 18];
    for (const x of fringe) s(x, 5 + h, x > 14 ? hairS : hair);
    if (look.hairStyle !== 'tied') { s(4, 6 + h, hair); s(8, 6 + h, hair); s(12, 6 + h, hair); }
    r(3, 5 + h, 1, 5, hair); r(18, 5 + h, 1, 5, hairS);
    if (look.hairStyle === 'curly') {
      s(5, h - 1, hair); s(9, h - 1, hair); s(13, h - 1, hairS);
      s(2, 3 + h, hair); s(2, 5 + h, hair); s(2, 7 + h, hair);
      s(19, 3 + h, hairS); s(19, 5 + h, hairS); s(19, 7 + h, hairS);
    }
    if (look.goggles) {
      r(3, 5 + h, 16, 1, '#8c7f64');
      r(6, 4 + h, 3, 2, '#5f7a80'); r(13, 4 + h, 3, 2, '#5f7a80');
      s(6, 4 + h, '#9cbcc0'); s(13, 4 + h, '#9cbcc0');
    }

    // Face: brows, eyes, nose, mouth, cheeks.
    r(6, 7 + h, 3, 1, hairS); r(13, 7 + h, 3, 1, hairS);
    if (pose.blink) {
      r(7, 10 + h, 2, 1, LASH); r(13, 10 + h, 2, 1, LASH);
    } else {
      r(7, 8 + h, 2, 1, LASH); r(13, 8 + h, 2, 1, LASH);
      s(7, 9 + h, C.cream); s(8, 9 + h, look.eyes);
      s(13, 9 + h, C.cream); s(14, 9 + h, look.eyes);
      r(7, 10 + h, 2, 1, mix(look.eyes, LASH, 0.5)); r(13, 10 + h, 2, 1, mix(look.eyes, LASH, 0.5));
    }
    s(11, 11 + h, skinS);
    r(10, 13 + h, 2, 1, LIP);
    const blush = mix(skin, '#b8665a', 0.3);
    s(6, 12 + h, blush); s(15, 12 + h, blush);

    if (look.beard === 'short') {
      r(9, 12 + h, 4, 1, hair);
      r(5, 11 + h, 1, 3, hair); r(16, 11 + h, 1, 3, hairS);
      r(6, 13 + h, 4, 1, hair); r(12, 13 + h, 4, 1, hairS);
      r(6, 14 + h, 10, 1, hair); r(13, 14 + h, 3, 1, hairS);
      r(8, 15 + h, 6, 1, hairS);
    } else if (look.beard === 'full') {
      r(4, 11 + h, 2, 2, hair); r(16, 11 + h, 2, 2, hairS);
      r(8, 12 + h, 6, 1, hair);
      r(4, 13 + h, 6, 1, hair); r(12, 13 + h, 6, 1, hairS);
      r(4, 14 + h, 14, 2, hair); r(13, 14 + h, 5, 2, hairS);
      r(6, 16 + h, 10, 1, hair);
      r(8, 17 + h, 6, 1, hairS);
      s(7, 15 + h, hairHi); s(10, 16 + h, hairHi);
    }
  } else {
    // Back view: the head is hair.
    r(6, h, 10, 1, hair);
    r(4, 1 + h, 14, 1, hair);
    r(3, 2 + h, 16, 12, hair);
    r(15, 1 + h, 4, 13, hairS);
    r(5, 14 + h, 12, 1, hairS);
    s(7, 2 + h, hairHi); s(8, 3 + h, hairHi); s(6, 5 + h, hairHi);
    s(2, 9 + h, skin); s(2, 10 + h, skin); s(19, 9 + h, skinS); s(19, 10 + h, skinS);
    if (look.hairStyle === 'tied') r(10, 14 + h, 2, 4, hairS);
    if (look.hairStyle === 'curly') { s(2, 4 + h, hair); s(19, 4 + h, hairS); s(7, h - 1, hair); s(13, h - 1, hairS); }
  }

  // Poses with tools.
  if (front && pose.holdOre) {
    r(3, 17 + b, 2, 4, shirt); r(17, 17 + b, 2, 4, shirtS);
    r(4, 20 + b, 4, 2, shirt); r(14, 20 + b, 4, 2, shirtS);
    r(8, 18 + b, 6, 5, ORE[1]);
    r(8, 18 + b, 4, 3, ORE[0]);
    s(7, 21 + b, skin); s(14, 21 + b, skinS);
    if (pose.oreGlint) { s(9, 18 + b, C.cream); s(10, 19 + b, '#c8ddd6'); }
  }
  if (front && pose.hammer === 'up') {
    leftArm();
    r(17, 8 + b, 2, 9, shirtS);
    r(17, 6 + b, 2, 2, skinS);
    r(19, b, 1, 7, WOOD[0]);
    r(17, -2 + b, 6, 2, METAL[0]);
    r(17, -1 + b, 6, 1, METAL[1]);
  } else if (front && pose.hammer === 'down') {
    r(19, 25 + b, 1, 3, WOOD[0]);
    r(17, 28 + b, 6, 2, METAL[0]);
    r(17, 29 + b, 6, 1, METAL[1]);
  }
  if (pose.facing === 'up' && pose.pick === 'up') {
    r(6, 3 + b, 2, 14, shirt);
    r(14, 3 + b, 2, 14, shirtS);
    r(6, 2 + b, 2, 1, skin); r(14, 2 + b, 2, 1, skinS);
    r(10, -10 + b, 2, 14, WOOD[0]);
    r(11, -10 + b, 1, 14, WOOD[1]);
    r(1, -12 + b, 20, 2, METAL[0]);
    r(1, -11 + b, 20, 1, METAL[1]);
    s(0, -10 + b, METAL[1]); s(21, -10 + b, METAL[1]);
  } else if (pose.facing === 'up' && pose.pick === 'down') {
    r(6, 9 + b, 2, 8, shirt);
    r(14, 9 + b, 2, 8, shirtS);
    r(10, -3 + b, 2, 5, WOOD[0]);
    r(5, -4 + b, 12, 1, METAL[0]);
    s(4, -3 + b, METAL[1]); s(17, -3 + b, METAL[1]);
  }

  return p.outline(C.outline);
}
