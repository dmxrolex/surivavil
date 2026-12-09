import { PixelCanvas } from './pixel';
import { C, mix } from './palette';

/**
 * Characters are drawn in layers (skin, hair, clothes, gear) so that later
 * the 10 playable characters and every cosmetic can reuse the same body.
 * Body is 20x33 px; the frame is 30x46 so raised tools have room.
 */
export const FRAME_W = 30;
export const FRAME_H = 46;
const BX = 5;
const BY = 11;

type Tone = readonly [string, string]; // base, shade

export interface Look {
  skin: Tone;
  hair: Tone;
  hairStyle: 'short' | 'curly' | 'tied';
  beard: 'none' | 'short' | 'full';
  shirt: Tone;
  pants: Tone;
  boots: string;
  belt: string;
  apron?: Tone;
  goggles?: boolean;
}

export const LOOKS = {
  torin: {
    skin: ['#c99a76', '#a97b5c'], hair: ['#3b2a20', '#2a1d16'], hairStyle: 'short', beard: 'short',
    shirt: ['#56697a', '#43525f'], pants: ['#5a4a3a', '#47392c'], boots: '#33291f', belt: '#3a2c22',
  },
  obren: {
    skin: ['#b07a56', '#8f6044'], hair: ['#8a4f2e', '#6b3c23'], hairStyle: 'curly', beard: 'full',
    shirt: ['#a08540', '#7f6a33'], pants: ['#4d4b42', '#3b3a33'], boots: '#33291f', belt: '#3a2c22',
  },
  leoric: {
    skin: ['#e0b896', '#c39a7a'], hair: ['#2a2a2e', '#1d1d20'], hairStyle: 'tied', beard: 'none',
    shirt: ['#4f5e4d', '#3e4a3c'], pants: ['#4a4038', '#3a322b'], boots: '#2b2420', belt: '#3a2c22',
    apron: ['#7a5a3e', '#614630'], goggles: true,
  },
} satisfies Record<string, Look>;

type Pose =
  | { facing: 'down'; bob: number; blink: boolean; holdOre?: boolean; oreGlint?: boolean; hammer?: 'up' | 'down' }
  | { facing: 'up'; bob: number; pick?: 'up' | 'down' };

const EYE = '#241f1c';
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
  const [shirt, shirtS] = look.shirt;

  // Legs and boots stay planted while the upper body breathes.
  r(5, 23, 5, 7, look.pants[0]);
  r(10, 23, 5, 7, look.pants[0]);
  r(9, 24, 1, 6, look.pants[1]);
  r(13, 23, 2, 7, look.pants[1]);
  r(5, 30, 5, 3, look.boots);
  r(10, 30, 5, 3, look.boots);
  r(5, 30, 3, 1, mix(look.boots, '#efe6d2', 0.14));
  r(10, 30, 3, 1, mix(look.boots, '#efe6d2', 0.14));

  // Torso (tunic hangs just over the belt).
  r(4, 13 + b, 12, 10 - b, shirt);
  r(13, 13 + b, 3, 10 - b, shirtS);
  clr(4, 13 + b); clr(15, 13 + b);
  r(4, 21, 12, 1, look.belt);
  r(4, 22, 12, 1, shirtS);
  if (front) {
    r(8, 13 + b, 4, 1, skinS);
    r(9, 14 + b, 2, 1, skinS);
    s(7, 17 + b, shirtS); s(7, 18 + b, shirtS);
    if (!look.apron) { s(9, 21, '#b5a27a'); s(10, 21, '#b5a27a'); }
    if (look.apron) {
      const [a, aS] = look.apron;
      r(5, 15 + b, 10, 13 - b, a);
      r(12, 15 + b, 3, 13 - b, aS);
      s(6, 13 + b, aS); s(6, 14 + b, aS); s(13, 13 + b, aS); s(13, 14 + b, aS);
      r(7, 19 + b, 5, 1, aS);
    }
  }

  // Arms, unless a pose moves them.
  const armsDown =
    !(pose.facing === 'up' && pose.pick) && !(front && (pose.holdOre || pose.hammer === 'up'));
  const leftArm = () => {
    r(2, 14 + b, 2, 8, shirt); s(3, 13 + b, shirt);
    r(2, 22 + b, 2, 2, skin);
  };
  const rightArm = () => {
    r(16, 14 + b, 2, 8, shirtS); s(16, 13 + b, shirtS);
    r(16, 22 + b, 2, 2, skinS);
  };
  if (armsDown) { leftArm(); rightArm(); }

  // Neck and head.
  const hy = b;
  r(8, 12 + b, 4, 1, skinS);
  r(4, hy + 3, 12, 9, skin);
  r(14, hy + 4, 2, 7, skinS);
  clr(4, hy + 11); clr(15, hy + 11);
  s(3, hy + 6, skin); s(3, hy + 7, skin);
  s(16, hy + 6, skinS); s(16, hy + 7, skinS);

  if (front) {
    // Hair, front view.
    r(6, hy, 8, 1, hair);
    r(5, hy + 1, 10, 1, hair);
    r(4, hy + 2, 12, 2, hair);
    r(13, hy + 1, 3, 3, hairS);
    r(4, hy + 4, 1, 3, hair);
    r(15, hy + 4, 1, 3, hairS);
    if (look.hairStyle === 'curly') {
      s(3, hy + 2, hair); s(3, hy + 3, hair); s(3, hy + 4, hair);
      s(16, hy + 2, hairS); s(16, hy + 3, hairS); s(16, hy + 4, hairS);
      s(5, hy - 1, hair); s(8, hy - 1, hair); s(11, hy - 1, hair); s(14, hy - 1, hairS);
      s(6, hy + 4, hair); s(10, hy + 4, hair);
    }
    if (look.hairStyle === 'tied') { r(5, hy + 4, 1, 2, hair); }
    if (look.goggles) {
      r(4, hy + 3, 12, 1, '#8c7f64');
      r(6, hy + 2, 2, 2, '#5f7a80'); r(12, hy + 2, 2, 2, '#5f7a80');
      s(6, hy + 2, '#8fb0b5'); s(12, hy + 2, '#8fb0b5');
    }
    // Brows, eyes, nose, mouth.
    s(6, hy + 5, hairS); s(7, hy + 5, hairS); s(12, hy + 5, hairS); s(13, hy + 5, hairS);
    if (pose.blink) {
      s(7, hy + 7, skinS); s(12, hy + 7, skinS);
    } else {
      s(7, hy + 6, EYE); s(7, hy + 7, EYE); s(12, hy + 6, EYE); s(12, hy + 7, EYE);
    }
    s(10, hy + 8, skinS);
    s(9, hy + 10, skinS); s(10, hy + 10, skinS);
    // Beard.
    if (look.beard === 'short') {
      r(5, hy + 9, 10, 2, hair);
      r(6, hy + 11, 8, 1, hairS);
      s(4, hy + 8, hair); s(15, hy + 8, hairS);
      s(9, hy + 10, skinS); s(10, hy + 10, skinS);
    } else if (look.beard === 'full') {
      r(4, hy + 8, 12, 4, hair);
      r(13, hy + 8, 3, 4, hairS);
      r(5, hy + 12, 10, 1, hair);
      r(7, hy + 13, 6, 1, hairS);
      s(9, hy + 9, skinS); s(10, hy + 9, skinS);
    }
  } else {
    // Back view: the head is hair.
    r(6, hy, 8, 1, hair);
    r(5, hy + 1, 10, 1, hair);
    r(4, hy + 2, 12, 9, hair);
    r(13, hy + 1, 3, 10, hairS);
    r(5, hy + 11, 10, 1, hairS);
    if (look.hairStyle === 'tied') r(9, hy + 11, 2, 4, hairS);
    if (look.hairStyle === 'curly') {
      s(3, hy + 3, hair); s(16, hy + 3, hairS); s(7, hy - 1, hair); s(12, hy - 1, hair);
    }
  }

  // Poses with tools.
  if (front && pose.holdOre) {
    r(2, 14 + b, 2, 4, shirt); r(16, 14 + b, 2, 4, shirtS);
    r(3, 17 + b, 4, 2, shirt); r(13, 17 + b, 4, 2, shirtS);
    r(7, 15 + b, 6, 5, ORE[1]);
    r(7, 15 + b, 4, 3, ORE[0]);
    s(6, 18 + b, skin); s(13, 18 + b, skinS);
    if (pose.oreGlint) { s(8, 15 + b, C.cream); s(9, 16 + b, '#c8ddd6'); }
  }
  if (front && pose.hammer === 'up') {
    leftArm();
    r(16, 7 + b, 2, 7, shirtS);
    r(16, 5 + b, 2, 2, skinS);
    r(18, 0 + b, 1, 6, WOOD[0]);
    r(16, -2 + b, 6, 2, METAL[0]);
    r(16, -1 + b, 6, 1, METAL[1]);
  } else if (front && pose.hammer === 'down') {
    r(18, 23 + b, 1, 3, WOOD[0]);
    r(16, 26 + b, 6, 2, METAL[0]);
    r(16, 27 + b, 6, 1, METAL[1]);
  }
  if (pose.facing === 'up' && pose.pick === 'up') {
    r(6, 3 + b, 2, 11, shirt);
    r(12, 3 + b, 2, 11, shirtS);
    r(6, 2 + b, 2, 1, skin); r(12, 2 + b, 2, 1, skinS);
    r(9, -9 + b, 2, 13, WOOD[0]);
    r(10, -9 + b, 1, 13, WOOD[1]);
    r(1, -11 + b, 18, 2, METAL[0]);
    r(1, -10 + b, 18, 1, METAL[1]);
    s(0, -9 + b, METAL[1]); s(19, -9 + b, METAL[1]);
  } else if (pose.facing === 'up' && pose.pick === 'down') {
    r(6, 8 + b, 2, 6, shirt);
    r(12, 8 + b, 2, 6, shirtS);
    r(9, -3 + b, 2, 4, WOOD[0]);
    r(5, -4 + b, 10, 1, METAL[0]);
    s(4, -3 + b, METAL[1]); s(15, -3 + b, METAL[1]);
  }

  return p.outline(C.outline);
}
