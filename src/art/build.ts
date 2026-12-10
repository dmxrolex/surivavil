import Phaser from 'phaser';
import { registerAnim, registerFrames } from './pixel';
import { CAST, DIRS, KNEEL_SHOTS, SHEETS, WALK_FRAMES, drawPuppet, walkSheet } from './cast';
import * as props from './props';
import { logo, logoSprout } from './logo';
import { buildMine } from './mine';
import { PORTRAITS, drawPortrait } from './portraits';
import { dialogueBox, namePlate, nextArrow } from './dialogue';
import { Planet } from './planet';
import { C } from './palette';
import * as ruins from './ruins';
import * as hollow from './hollow';
import { bakeMap } from './tiles';
import { HOLLOW, MAPS } from '../story/maps';
import { bakeHollow } from './hollowmap';
import * as hp from './hollowpaint';
import * as gp from './gorrpaint';
import { groundShadow, registerPainted } from './paint';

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
    for (const [name, shots] of Object.entries(SHEETS))
      registerFrames(scene, name, shots.map((shot) => drawPuppet(CAST[name as keyof typeof CAST], shot)));
    // Everyone can walk in four directions.
    for (const name of Object.keys(CAST) as (keyof typeof CAST)[]) {
      const tex = `${name}-walk`;
      registerFrames(scene, tex, walkSheet(CAST[name]));
      DIRS.forEach((d, di) => {
        const key = `${tex}-${d}`;
        if (scene.anims.exists(key)) scene.anims.remove(key);
        scene.anims.create({
          key, repeat: -1, frameRate: 10,
          frames: Array.from({ length: WALK_FRAMES }, (_, i) => ({ key: tex, frame: String(di * WALK_FRAMES + i) })),
        });
      });
    }
    registerFrames(scene, 'jonas-kneel', KNEEL_SHOTS.map((shot) => drawPuppet(CAST.jonas, shot)));
    if (scene.anims.exists('jonas-kneel')) scene.anims.remove('jonas-kneel');
    scene.anims.create({
      key: 'jonas-kneel', repeat: -1,
      frames: [{ key: 'jonas-kneel', frame: '0', duration: 1500 }, { key: 'jonas-kneel', frame: '1', duration: 1100 }],
    });
    if (scene.anims.exists('jonas-mine')) scene.anims.remove('jonas-mine');
    scene.anims.create({
      key: 'jonas-mine', repeat: -1,
      frames: [{ key: 'jonas', frame: '0', duration: 620 }, { key: 'jonas', frame: '1', duration: 260 }],
    });
    if (scene.anims.exists('ob-idle')) scene.anims.remove('ob-idle');
    scene.anims.create({
      key: 'ob-idle', repeat: -1,
      frames: [
        { key: 'ob', frame: '0', duration: 700 }, { key: 'ob', frame: '1', duration: 520 },
        { key: 'ob', frame: '0', duration: 900 }, { key: 'ob', frame: '2', duration: 140 },
      ],
    });
    const anim = (key: string, frames: [string, string, number][]) => {
      if (scene.anims.exists(key)) scene.anims.remove(key);
      scene.anims.create({ key, repeat: -1, frames: frames.map(([k, f, duration]) => ({ key: k, frame: f, duration })) });
    };
    anim('martha-stir', [['martha', '0', 520], ['martha', '1', 520]]);
    anim('martha-idle', [['martha', '2', 2600], ['martha', '3', 140]]);
    anim('lily-idle', [['lily', '0', 2200], ['lily', '1', 140], ['lily', '0', 1400], ['lily', '2', 900]]);
    anim('sam-show', [['sam', '0', 380], ['sam', '1', 380], ['sam', '0', 380], ['sam', '1', 380], ['sam', '2', 140]]);
    anim('sam-idle', [['sam', '3', 3000]]);
    anim('gorr-work', [['gorr', '0', 700], ['gorr', '1', 500], ['gorr', '0', 900], ['gorr', '1', 400]]);
    anim('gorr-idle', [['gorr', '2', 2600], ['gorr', '3', 140]]);
    anim('yara-draw', [['yara', '0', 600], ['yara', '1', 420], ['yara', '0', 1300], ['yara', '1', 380]]);
    anim('yara-cough', [['yara', '2', 260], ['yara', '3', 200], ['yara', '2', 220], ['yara', '3', 260], ['yara', '2', 600]]);
    anim('yara-idle', [['yara', '4', 2400], ['yara', '5', 140]]);
    anim('edwin-idle', [['edwin', '0', 2800], ['edwin', '1', 140]]);
    if (scene.anims.exists('lauren-work')) scene.anims.remove('lauren-work');
    scene.anims.create({
      key: 'lauren-work', repeat: -1,
      frames: [
        { key: 'lauren', frame: '0', duration: 420 }, { key: 'lauren', frame: '1', duration: 320 },
        { key: 'lauren', frame: '0', duration: 420 }, { key: 'lauren', frame: '1', duration: 900 },
        { key: 'lauren', frame: '2', duration: 140 }, { key: 'lauren', frame: '1', duration: 400 },
      ],
    });
  }],
  ['Lighting the doctor’s lamp', (scene) => {
    registerPainted(scene, 'vista', [gp.vista(0), gp.vista(1), gp.vista(2)]);
    registerPainted(scene, 'lab', [gp.labRoom()]);
    registerPainted(scene, 'g-bench', [gp.bench(0), gp.bench(1)]);
    registerPainted(scene, 'g-engine', [gp.engineModel(0), gp.engineModel(1)]);
    registerPainted(scene, 'g-tray', [gp.stoneTray(0), gp.stoneTray(1)]);
    registerPainted(scene, 'g-stove', [gp.stove(0), gp.stove(1)]);
    registerPainted(scene, 'g-cot', [gp.cot()]);
    registerPainted(scene, 'g-desk', [gp.drawTable()]);
    registerPainted(scene, 'g-cabinet', [gp.cabinet()]);
    registerPainted(scene, 'g-box', [gp.haleBox(0), gp.haleBox(1)]);
    const loop = (key: string, ms: number) => {
      if (scene.anims.exists(key)) scene.anims.remove(key);
      scene.anims.create({ key, repeat: -1, frames: [{ key, frame: '0', duration: ms }, { key, frame: '1', duration: ms * 0.7 }] });
    };
    loop('g-bench', 260); loop('g-engine', 900); loop('g-tray', 1100); loop('g-stove', 340);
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
    scene.registry.set('mine', { posts: mine.posts, glints: mine.glints, wallBottom: mine.wallBottom });
  }],
  ['Raking the ash', (scene) => {
    registerFrames(scene, 'beam', [ruins.beam(0), ruins.beam(1)]);
    registerFrames(scene, 'tree', [ruins.deadTree(0), ruins.deadTree(1)]);
    registerFrames(scene, 'heap', [ruins.rubbleHeap(0), ruins.rubbleHeap(1)]);
    registerFrames(scene, 'fence', [ruins.fence(0), ruins.fence(1)]);
    registerFrames(scene, 'headframe', [ruins.headframe()]);
    registerFrames(scene, 'well', [ruins.well()]);
    registerFrames(scene, 'notice', [ruins.notice()]);
    registerFrames(scene, 'wagon', [ruins.wagon()]);
    registerFrames(scene, 'hearth', [ruins.hearth()]);
    registerFrames(scene, 'table', [ruins.table()]);
    registerFrames(scene, 'bed', [ruins.bed()]);
    registerFrames(scene, 'horse', [ruins.toyHorse()]);
    registerFrames(scene, 'ribbon', [ruins.ribbon()]);
    registerFrames(scene, 'tin', [ruins.tin()]);
    registerFrames(scene, 'pick-broken', [ruins.brokenPick()]);
    registerFrames(scene, 'smoke', [ruins.smoke(3), ruins.smoke(4), ruins.smoke(5)]);
    registerFrames(scene, 'ash', [props.dot('#b9b2a6'), props.dot('#8d877e', 2)]);
    registerFrames(scene, 'spark', [ruins.spark()]);
    registerFrames(scene, 'you-arrow', [ruins.youArrow()]);
    registerFrames(scene, 'goal-pin', [ruins.goalPin()]);
    registerFrames(scene, 'goal-arrow', [ruins.goalArrow()]);
    registerFrames(scene, 'ring', [ruins.ring()]);
    registerFrames(scene, 'hearth-lit', [ruins.hearthLit(0), ruins.hearthLit(1)]);
    registerAnim(scene, 'hearth-fire', 'hearth-lit', [0, 1], 5);
    registerFrames(scene, 'table-set', [ruins.tableSet()]);
    registerFrames(scene, 'bed-made', [ruins.bedMade()]);
    registerFrames(scene, 'rug', [ruins.rug()]);
    registerFrames(scene, 'stool', [ruins.stool()]);
    registerFrames(scene, 'blue-stone', [ruins.blueStone()]);
  }],
  ['Planting Green Hollow', (scene) => {
    // Painted, not pixel: see art/paint.ts. Only the hotbar icons stay pixel.
    registerPainted(scene, 'oak', [hp.tree(0), hp.tree(1), hp.tree(2)]);
    registerPainted(scene, 'stump', [hp.stump()]);
    registerPainted(scene, 'young-tree', [hp.sapling()]);
    registerPainted(scene, 'boulder', [hp.rock(0), hp.rock(1)]);
    registerPainted(scene, 'bush', [hp.bush(0), hp.bush(1)]);
    registerPainted(scene, 'soil', [hp.soil(0), hp.soil(1)]);
    for (const id of ['turnip', 'potato'] as const)
      registerPainted(scene, `crop-${id}`, [0, 1, 2, 3].map((st) => hp.crop(id, st)));
    registerPainted(scene, 'cursor', [hp.cursor()]);
    registerPainted(scene, 'soft-shadow', [groundShadow()]);
    registerPainted(scene, 'h-well', [hp.well()]);
    registerPainted(scene, 'h-hearth', [hp.hearth(0), hp.hearth(1)]);
    registerAnim(scene, 'h-fire', 'h-hearth', [0, 1], 5);
    registerPainted(scene, 'h-table', [hp.table()]);
    registerPainted(scene, 'h-stool', [hp.stool()]);
    registerPainted(scene, 'h-bed', [hp.bed()]);
    registerPainted(scene, 'h-crate', [hp.crate()]);
    registerPainted(scene, 'h-rug', [hp.rug()]);
    for (const [id, draw] of Object.entries(hollow.ICONS)) registerFrames(scene, `icon-${id}`, [draw()]);
    const cab = HOLLOW.cabin;
    registerPainted(scene, 'house', [hp.house((cab.door - cab.c) * 16 + 4)]);
    // Collision comes from the tile grid; the picture is painted.
    const baked = bakeHollow(HOLLOW.rows, HOLLOW.seed);
    registerPainted(scene, 'map-hollow', [hp.paintHollowGround(HOLLOW.rows, HOLLOW.seed)]);
    scene.registry.set('map-hollow', baked);
  }],
  ['Walking the old roads', (scene) => {
    for (const m of Object.values(MAPS)) {
      const baked = bakeMap(m);
      registerFrames(scene, `map-${m.id}`, [baked.canvas]);
      scene.registry.set(`map-${m.id}`, baked);
    }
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
