import Phaser from 'phaser';
import { registerAnim, registerFrames } from './pixel';
import { LOOKS, drawCharacter } from './characters';
import * as props from './props';
import { logo, logoSprout } from './logo';
import { buildMine } from './mine';
import { PORTRAITS, drawPortrait } from './portraits';
import { dialogueBox, namePlate, nextArrow } from './dialogue';
import { Planet } from './planet';
import { C } from './palette';

/** Assets the loading screen itself needs. */
export function buildLoadingAssets(scene: Phaser.Scene): void {
  const frames = [];
  for (let s = 0; s < 5; s++) for (let f = 0; f < 2; f++) frames.push(props.sapling(s, f === 0 ? 0 : 1));
  registerFrames(scene, 'sapling', frames);
  registerFrames(scene, 'stars', [props.starfield(640, 360, 7)]);
  registerFrames(scene, 'twinkle', [props.star(0), props.star(1)]);
  registerFrames(scene, 'horizon', [props.horizon(640)]);
}

/** Everything else, split into steps so the loading bar can move between them. */
export const BUILD_STEPS: [string, (scene: Phaser.Scene) => void][] = [
  ['Drawing the survivors', (scene) => {
    const t = LOOKS.torin, o = LOOKS.obren, l = LOOKS.leoric;
    registerFrames(scene, 'torin', [
      drawCharacter(t, { facing: 'up', bob: 0, pick: 'up' }),
      drawCharacter(t, { facing: 'up', bob: 0, pick: 'down' }),
      drawCharacter(t, { facing: 'up', bob: 0 }),
      drawCharacter(t, { facing: 'down', bob: 0, blink: false }),
    ]);
    registerFrames(scene, 'obren', [
      drawCharacter(o, { facing: 'down', bob: 0, blink: false, holdOre: true }),
      drawCharacter(o, { facing: 'down', bob: 1, blink: false, holdOre: true, oreGlint: true }),
      drawCharacter(o, { facing: 'down', bob: 0, blink: true, holdOre: true }),
      drawCharacter(o, { facing: 'down', bob: 0, blink: false }),
    ]);
    registerFrames(scene, 'leoric', [
      drawCharacter(l, { facing: 'down', bob: 0, blink: false, hammer: 'up' }),
      drawCharacter(l, { facing: 'down', bob: 0, blink: false, hammer: 'down' }),
      drawCharacter(l, { facing: 'down', bob: 0, blink: true, hammer: 'down' }),
    ]);
    if (scene.anims.exists('torin-mine')) scene.anims.remove('torin-mine');
    scene.anims.create({
      key: 'torin-mine', repeat: -1,
      frames: [{ key: 'torin', frame: '0', duration: 620 }, { key: 'torin', frame: '1', duration: 260 }],
    });
    if (scene.anims.exists('obren-idle')) scene.anims.remove('obren-idle');
    scene.anims.create({
      key: 'obren-idle', repeat: -1,
      frames: [
        { key: 'obren', frame: '0', duration: 700 }, { key: 'obren', frame: '1', duration: 520 },
        { key: 'obren', frame: '0', duration: 900 }, { key: 'obren', frame: '2', duration: 140 },
      ],
    });
    if (scene.anims.exists('leoric-work')) scene.anims.remove('leoric-work');
    scene.anims.create({
      key: 'leoric-work', repeat: -1,
      frames: [
        { key: 'leoric', frame: '0', duration: 420 }, { key: 'leoric', frame: '1', duration: 320 },
        { key: 'leoric', frame: '0', duration: 420 }, { key: 'leoric', frame: '1', duration: 900 },
        { key: 'leoric', frame: '2', duration: 140 }, { key: 'leoric', frame: '1', duration: 400 },
      ],
    });
  }],
  ['Painting the portraits', (scene) => {
    for (const [name, spec] of Object.entries(PORTRAITS)) {
      registerFrames(scene, `portrait-${name}`, [drawPortrait(spec, 0), drawPortrait(spec, 1), drawPortrait(spec, 2)]);
    }
    registerFrames(scene, 'dlg-box', [dialogueBox(242, 52)]);
    registerFrames(scene, 'dlg-plate', [namePlate(54, 12)]);
    registerFrames(scene, 'dlg-next', [nextArrow()]);
  }],
  ['Lighting the lanterns', (scene) => {
    registerFrames(scene, 'lantern', [0, 1, 2, 3].map(props.lantern));
    registerAnim(scene, 'lantern-flicker', 'lantern', [0, 1, 0, 0, 1], 6);
    registerAnim(scene, 'lantern-swing', 'lantern', [2, 3], 7);
    registerFrames(scene, 'pool-a', [props.lightPool(44, 15)]);
    registerFrames(scene, 'pool-b', [props.lightPool(41, 14)]);
  }],
  ['Stocking the workshop', (scene) => {
    registerFrames(scene, 'bench', [props.workbench()]);
    registerFrames(scene, 'cart', [props.minecart()]);
    registerFrames(scene, 'crate', [props.crate()]);
    registerFrames(scene, 'sack', [props.sack()]);
    registerFrames(scene, 'rock', [props.rockBit(0), props.rockBit(1)]);
    registerFrames(scene, 'dust', [props.dot('#cdbf9f')]);
    registerFrames(scene, 'chip', [props.dot('#7fa79f', 2), props.dot('#5f5a54', 2), props.dot(C.cream, 1)]);
  }],
  ['Carving the mine', (scene) => {
    const mine = buildMine();
    registerFrames(scene, 'mine', [mine.canvas]);
    scene.registry.set('mine', { posts: mine.posts, glints: mine.glints });
  }],
  ['Shaping Titan', (scene) => {
    scene.registry.set('planet', new Planet(scene, 'planet', 84));
  }],
  ['Writing the name', (scene) => {
    const l = logo(5);
    registerFrames(scene, 'logo', [l.canvas]);
    scene.registry.set('logoSproutX', l.sproutX);
    registerFrames(scene, 'logo-sprout', [logoSprout(0), logoSprout(1)]);
    registerAnim(scene, 'sprout-sway', 'logo-sprout', [0, 1], 1.6);
  }],
];
