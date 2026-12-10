import Phaser from 'phaser';
import { StoryBase, ZOOM } from '../story/StoryBase';
import { ambient, sfx } from '../audio/sound';

/**
 * The mine, nine hours into the shift, minutes before the Collapse. The
 * prologue opens at home (FieldScene 'morning'); after the quake it moves on
 * to the tunnel.
 */
/** Where the blue stone lies on the mine floor, between Jonas and Ob. */
const STONE: [number, number] = [372, 246];

export class StoryScene extends StoryBase {
  private lanterns: Phaser.GameObjects.Sprite[] = [];
  private dust: { img: Phaser.GameObjects.Image; baseX: number; speed: number; phase: number }[] = [];
  private wallBottom: (x: number) => number = () => 130;

  constructor() { super('Story'); }

  create(): void {
    this.lanterns = [];
    this.dust = [];
    if (!this.registry.get('flags')) this.registry.set('flags', {});
    this.setup(640, 360, 'Story Mode · Prologue');
    const cam = this.cameras.main;
    cam.centerOn(404, 138);
    cam.fadeIn(1200, 11, 12, 14);
    this.buildScene();
    ambient('mine');
    void this.run();
  }

  update(t: number, dt: number): void {
    super.update(t, dt);
    for (const d of this.dust) {
      d.img.y -= dt * d.speed;
      if (d.img.y < 30) d.img.y = 350;
      d.img.x = Math.round(d.baseX + Math.sin(t * 0.0006 + d.phase) * 6);
    }
  }

  protected minimapKey(): string { return 'mine'; }

  protected open(x: number, y: number): boolean {
    if (x < 8 || x > 632 || y > 354) return false;
    return y >= this.wallBottom(Math.round(x)) + 4;
  }

  // ---------- The scene ----------

  private buildScene(): void {
    const { posts, glints, wallBottom } = this.registry.get('mine') as { posts: number[]; glints: [number, number][]; wallBottom: (x: number) => number };
    this.wallBottom = wallBottom;
    this.w(this.add.image(0, 0, 'mine').setOrigin(0).setDepth(-1000));

    for (const px of posts) {
      const pool = this.w(this.add.image(px + 18, 142, 'pool-a').setDepth(-900));
      this.time.addEvent({
        delay: 180, loop: true,
        callback: () => { if (Math.random() < 0.35) pool.setTexture(pool.texture.key === 'pool-a' ? 'pool-b' : 'pool-a'); },
      });
      const l = this.w(this.add.sprite(px + 18, 34, 'lantern', '0').setOrigin(0.5, 0).setDepth(-500));
      l.play({ key: 'lantern-flicker', startFrame: Math.floor(Math.random() * 4) });
      this.lanterns.push(l);
    }

    const picks = Phaser.Utils.Array.Shuffle(glints.slice()).slice(0, 9);
    for (const [gx, gy] of picks) {
      const g = this.w(this.add.image(gx, gy, 'twinkle', '0').setDepth(-800).setAlpha(0));
      this.time.addEvent({
        delay: Phaser.Math.Between(900, 2600), loop: true, startAt: Phaser.Math.Between(0, 800),
        callback: () => {
          this.tweens.add({ targets: g, alpha: { from: 1, to: 0 }, duration: 380, ease: 'Stepped', easeParams: [3] });
          g.setFrame(Math.random() < 0.5 ? '0' : '1');
        },
      });
    }

    const solid = (img: Phaser.GameObjects.Image, top = 6) => {
      // Only the lower part of a prop blocks feet, so Jonas can stand just behind it.
      this.blocks.push(new Phaser.Geom.Rectangle(img.x + 1, img.y + top, img.width - 2, img.height - top));
      return img;
    };
    solid(this.w(this.add.image(468, 272, 'cart').setOrigin(0).setDepth(302)), 10);
    solid(this.w(this.add.image(548, 132, 'crate').setOrigin(0).setDepth(152)));
    solid(this.w(this.add.image(560, 146, 'crate').setOrigin(0).setDepth(166)));
    solid(this.w(this.add.image(538, 152, 'sack').setOrigin(0).setDepth(168)));
    solid(this.w(this.add.image(180, 198, 'bench').setOrigin(0).setDepth(228)), 8);
    this.blocks.push(new Phaser.Geom.Rectangle(431, 126, 43, 16)); // coal heap
    this.blocks.push(new Phaser.Geom.Rectangle(200, 204, 24, 12)); // Lauren
    this.blocks.push(new Phaser.Geom.Rectangle(302, 204, 33, 13)); // Ob

    const lauren = this.addActor('Lauren', 212, 214).sprite;
    lauren.setTexture('lauren', '1').play('lauren-work');
    const ob = this.addActor('Ob', 318, 214).sprite;
    ob.setTexture('ob', '0').play('ob-idle');
    const jonas = this.addActor('Jonas', 404, 152).sprite;
    jonas.setTexture('jonas', '0').play('jonas-mine');
    jonas.on('animationupdate', (a: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (a.key === 'jonas-mine' && frame.textureFrame === '1') { this.chips(404, 106); sfx('pick'); }
    });

    for (let i = 0; i < 28; i++) {
      const img = this.w(this.add.image(Phaser.Math.Between(0, 640), Phaser.Math.Between(40, 340), 'dust').setAlpha(0.35).setDepth(900));
      this.dust.push({ img, baseX: img.x, speed: Phaser.Math.FloatBetween(0.004, 0.012), phase: Math.random() * 6 });
    }
  }

  private chips(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      const c = this.w(this.add.image(x + Phaser.Math.Between(-3, 3), y, 'chip', String(Phaser.Math.Between(0, 2))).setDepth(950));
      this.tweens.add({ targets: c, x: c.x + Phaser.Math.Between(-14, 14), duration: 420 });
      this.tweens.add({
        targets: c, y: y + Phaser.Math.Between(20, 34), duration: 420, ease: 'Quad.In',
        onComplete: () => this.tweens.add({ targets: c, alpha: 0, duration: 600, delay: 300, onComplete: () => c.destroy() }),
      });
    }
  }

  // ---------- The script ----------

  private async run(): Promise<void> {
    this.markBeat('mine');
    await this.wait(900);
    await this.caption('<span class="big">Millbrook mine. Nine hours later.</span>', 2600);

    await this.lines([
      { who: 'Ob', text: 'Jonas. Come here. This rock is humming.', react: 'hm' },
      { who: 'Jonas', text: 'Everything hums after nine hours, Ob.', react: 'laugh' },
      { who: 'Ob', text: 'Just come and look. Please.' },
    ]);
    this.hideBox();

    // On the way: a blue stone in the rubble, for Lily.
    const f = this.flags();
    const jonas = this.actors.Jonas!;
    const obS = this.actors.Ob!.sprite;
    const [sx, sy] = STONE;
    const stone = this.w(this.add.image(sx, sy, 'blue-stone').setOrigin(0.5, 1).setDepth(sy));
    this.tweens.add({ targets: stone, alpha: { from: 1, to: 0.55 }, duration: 700, yoyo: true, repeat: -1 });
    this.face(jonas, 'down');
    const goal = (): [number, number] => (f.stone ? [obS.x, obS.y] : [sx, sy]);
    this.addSpot({
      x: sx, y: sy, r: 22, verb: 'Pick up', label: 'a blue stone', once: true, marker: true, auto: true,
      use: async () => {
        this.tweens.killTweensOf(stone);
        stone.destroy();
        sfx('pickup');
        f.stone = true;
        await this.lines([
          { text: 'A small stone, blue as Lily’s eyes.', mood: 'tender' },
          { who: 'Jonas', text: 'There you are.' },
        ], { pan: false });
        this.setObjective('See what Ob found', goal);
      },
    });
    this.addSpot({
      x: obS.x, y: obS.y, r: 38, verb: 'Talk to', label: 'Ob',
      use: async () => {
        if (!f.stone) { await this.say({ who: 'Jonas', text: 'One second, Ob. I promised Lily a blue one.' }, { pan: false }); return; }
        this.stopRoam();
      },
    });
    await this.roam('Jonas', 'Find a blue stone for Lily', goal);
    this.faceToward(jonas, obS.x, obS.y);

    await this.lines([
      { who: 'Jonas', text: 'All right. What am I looking at?', react: 'sigh' },
      { who: 'Ob', text: 'Put your hand on it.' },
      { text: 'The rock was warm. It hummed, low and steady, like a held note.', mood: 'wonder' },
      { who: 'Lauren', text: 'That’s not natural. Gorr’s men were up on the ridge all month. Testing something.', react: 'hm' },
      { who: 'Ob', text: 'Doctor Gorr? The one who says he can fix the sky?' },
      { who: 'Lauren', text: 'He says a lot of things.' },
      { who: 'Jonas', text: 'Then it’s his problem. One more cart and we go home. Martha’s making stew.' },
      { who: 'Ob', text: 'Is there enough for me?' },
      { who: 'Jonas', text: 'There’s never enough for you.', react: 'laugh' },
      { who: 'Lauren', text: 'Quiet. ...Listen.', react: 'gasp' },
    ]);

    await this.quake();

    await this.caption('Far away, Doctor Gorr’s great machine broke apart.', 3600);
    await this.caption('The ground shook from one end of the world to the other.', 3600);
    await this.caption('<span class="big">Three days later.</span>', 3000);
    this.scene.start('Field', { map: 'tunnel' });
  }

  private async quake(): Promise<void> {
    this.markBeat('collapse');
    this.quaking = true;
    const jonas = this.actors.Jonas!;
    this.face(jonas, 'down');
    this.actors.Ob!.sprite.stop().setFrame('3');
    this.actors.Lauren!.sprite.stop().setFrame('1');
    this.lanterns.forEach((l) => l.play('lantern-swing'));
    const cam = this.cameras.main;
    sfx('rumble');
    // Pull back to show the whole mine shaking.
    cam.pan(320, 180, 900, 'Sine.easeInOut', true);
    cam.zoomTo(ZOOM / 2, 900, 'Sine.easeInOut', true);
    cam.shake(2800, 0.004);
    const debris = this.time.addEvent({ delay: 70, repeat: 70, callback: () => this.dropRock() });

    await this.say({ who: 'Jonas', text: 'Down! Get down!', auto: 1600, react: 'effort' });
    cam.shake(2200, 0.008);
    sfx('rumble');
    await this.wait(1300);

    const flash = this.w(this.add.rectangle(320, 180, 640, 360, 0xefe6d2).setAlpha(0).setDepth(2000));
    this.tweens.add({ targets: flash, alpha: 0.85, duration: 140, yoyo: true, hold: 90 });
    sfx('thud');
    await this.wait(700);
    debris.remove();
    this.hideBox();
    cam.fadeOut(900, 0, 0, 0);
    ambient('none');
    await this.wait(1600);
    this.quaking = false;
  }

  private dropRock(): void {
    if (!this.quaking) return;
    const x = Phaser.Math.Between(10, 630);
    const floorY = Phaser.Math.Between(128, 340);
    const r = this.w(this.add.image(x, 22, 'rock', String(Phaser.Math.Between(0, 1))).setDepth(floorY));
    this.tweens.add({ targets: r, y: floorY, duration: 260 + (floorY - 22) * 1.4, ease: 'Quad.In' });
    if (Math.random() < 0.5) {
      const d = this.w(this.add.image(x, 22, 'dust').setAlpha(0.6).setDepth(960));
      this.tweens.add({ targets: d, y: 60 + Math.random() * 120, alpha: 0, duration: 1400, onComplete: () => d.destroy() });
    }
  }
}

