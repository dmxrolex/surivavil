import Phaser from 'phaser';
import { TILE, type BakedMap } from '../art/tiles';
import { MAPS, type StoryMap } from '../story/maps';
import { StoryBase, type Actor, type Speaker } from '../story/StoryBase';
import { ambient, cry, music, react, sfx, type Surface } from '../audio/sound';
import { el, mount } from '../ui/ui';
import { HomesteadScene } from './HomesteadScene';

/**
 * Story maps after the Collapse: the dark tunnel, the climb out, the burnt
 * village and Jonas's home. One scene loads any map; each map has its script.
 */
export class FieldScene extends StoryBase {
  private map!: StoryMap;
  private baked!: BakedMap;
  private props = new Map<string, Phaser.GameObjects.Sprite>();
  private air: { img: Phaser.GameObjects.Image; vx: number; vy: number; phase: number }[] = [];

  constructor() { super('Field'); }

  init(data: { map?: string }): void {
    this.map = MAPS[data.map ?? 'tunnel'];
  }

  create(): void {
    this.baked = this.registry.get(`map-${this.map.id}`) as BakedMap;
    const W = this.baked.cols * TILE, H = this.baked.rows * TILE;
    this.setup(W, H, 'Story Mode · Prologue');
    this.props.clear();
    this.air = [];
    this.w(this.add.image(0, 0, `map-${this.map.id}`).setOrigin(0).setDepth(-1000));

    for (const o of this.map.objects) {
      const img = this.w(this.add.sprite(o.x, o.y, o.tex, o.frame).setOrigin(0.5, 1).setDepth(o.flat ? -900 : o.y).setFlipX(!!o.flipX));
      if (o.anim) img.play(o.anim);
      const lvl = this.lightAt(o.x, o.y - img.height / 2);
      img.setTint([0xffffff, 0xb4aca2, 0x7a736c, 0x4a4642][lvl]);
      if (o.block) this.block(o.x, o.y, o.block[0], o.block[1]);
      this.props.set(o.tex + (o.frame ?? ''), img);
    }
    this.buildAir(W, H);
    for (const [sx, sy] of this.map.smoke ?? []) this.smokeColumn(sx, sy);

    const script = { morning: () => this.morning(), tunnel: () => this.tunnel(), village: () => this.village(), home: () => this.home() }[this.map.id];
    void script?.();
  }

  update(t: number, dt: number): void {
    super.update(t, dt);
    const cam = this.cameras.main.worldView;
    for (const a of this.air) {
      a.img.x += a.vx * dt + Math.sin(t * 0.001 + a.phase) * 0.05;
      a.img.y += a.vy * dt;
      // Particles wrap around the camera view so the air is always full.
      if (a.img.y > cam.bottom + 4) a.img.y = cam.top - 4;
      if (a.img.y < cam.top - 4) a.img.y = cam.bottom + 4;
      if (a.img.x > cam.right + 4) a.img.x = cam.left - 4;
      if (a.img.x < cam.left - 4) a.img.x = cam.right + 4;
    }
  }

  protected open(x: number, y: number): boolean {
    const c = Math.floor(x / TILE), r = Math.floor(y / TILE);
    if (c < 0 || r < 0 || c >= this.baked.cols || r >= this.baked.rows) return false;
    return !this.baked.solid[r * this.baked.cols + c];
  }

  protected minimapKey(): string { return `map-${this.map.id}`; }

  protected surfaceAt(x: number, y: number): Surface {
    const row = this.map.rows[Math.floor(y / TILE)] ?? '';
    const kind = this.map.legend[row[Math.floor(x / TILE)] ?? ''] ?? this.map.under;
    return kind === 'plank' ? 'wood' : kind === 'cobble' || kind === 'stone' ? 'stone' : 'dirt';
  }

  protected lightAt(x: number, y: number): number {
    return this.baked.shade(Math.round(x), Math.round(y));
  }

  private buildAir(W: number, H: number): void {
    if (this.map.air === 'none') return;
    const ash = this.map.air === 'ash';
    for (let i = 0; i < (ash ? 70 : 30); i++) {
      const img = this.w(this.add.image(Phaser.Math.Between(0, W), Phaser.Math.Between(0, H), ash ? 'ash' : 'dust', ash ? String(i % 2) : undefined)
        .setDepth(4000).setAlpha(ash ? 0.85 : 0.3));
      this.air.push({
        img, phase: Math.random() * 6,
        vx: ash ? Phaser.Math.FloatBetween(0.004, 0.012) : 0,
        vy: ash ? Phaser.Math.FloatBetween(0.012, 0.024) : -Phaser.Math.FloatBetween(0.003, 0.008),
      });
    }
  }

  private smokeColumn(x: number, y: number): void {
    this.time.addEvent({
      delay: 520, loop: true, startAt: Phaser.Math.Between(0, 500),
      callback: () => {
        const s = this.w(this.add.image(x + Phaser.Math.Between(-3, 3), y, 'smoke', String(Phaser.Math.Between(0, 2))).setDepth(3000).setAlpha(0.7));
        this.tweens.add({
          targets: s, y: y - 70, x: s.x + Phaser.Math.Between(6, 20), alpha: 0, duration: 4200,
          onComplete: () => s.destroy(),
        });
      },
    });
  }

  private mark(name: string): [number, number] {
    return this.map.marks[name];
  }

  private place(who: Speaker, mark: string, facing: 'down' | 'up' | 'left' | 'right' = 'down') {
    const [x, y] = this.mark(mark);
    const a = this.addActor(who, x, y, facing);
    this.settle(a);
    return a;
  }

  private take(tex: string): void {
    sfx('pickup');
    const img = this.props.get(tex);
    if (img) this.tweens.add({ targets: img, alpha: 0, y: img.y - 4, duration: 300, onComplete: () => img.destroy() });
  }

  // ================================================================ the last morning

  private async morning(): Promise<void> {
    const cam = this.cameras.main;
    this.registry.set('flags', {});
    const f = this.flags();
    const jonas = this.place('Jonas', 'jonas', 'left');
    const martha = this.place('Martha', 'martha', 'up');
    const lily = this.place('Lily', 'lily', 'down');
    const sam = this.place('Sam', 'sam', 'down');
    const stir = () => martha.sprite.setTexture('martha', '0').play('martha-stir');
    const lilyIdle = () => lily.sprite.setTexture('lily', '0').play('lily-idle');
    const samIdle = () => sam.sprite.setTexture('sam', '3').play('sam-idle');
    stir(); lilyIdle(); samIdle();
    cam.centerOn(jonas.sprite.x - 40, jonas.sprite.y);
    cam.fadeIn(2000, 0, 0, 0);
    ambient('hearth');
    music(0.5);
    await this.wait(1200);
    await this.chapter('prologue');
    this.markBeat('morning');
    await this.lines([
      { text: 'Millbrook. A mining village under a grey sky.' },
      { text: 'Jonas had a shift at seven. As usual, he was late.' },
      { who: 'Martha', text: 'You’re late.' },
      { who: 'Jonas', text: 'I’m not late. I’m early for tomorrow.', react: 'laugh' },
      { who: 'Martha', text: 'Say goodbye to the children. Properly. Then come and get your lunch.' },
    ]);
    this.hideBox();

    const done = new Set<string>();
    const people: [string, Actor][] = [['sam', sam], ['lily', lily], ['martha', martha]];
    const next = (): [number, number] | undefined => {
      // Martha last: the children first, then the tin.
      const left = people.filter(([k]) => !done.has(k));
      const kids = left.filter(([k]) => k !== 'martha');
      const pick = (kids.length ? kids : left)
        .sort((a, b) => Phaser.Math.Distance.Between(jonas.sprite.x, jonas.sprite.y, a[1].sprite.x, a[1].sprite.y)
          - Phaser.Math.Distance.Between(jonas.sprite.x, jonas.sprite.y, b[1].sprite.x, b[1].sprite.y))[0];
      return pick ? [pick[1].sprite.x, pick[1].sprite.y] : undefined;
    };
    const check = () => {
      if (done.size >= 3) this.stopRoam();
      else this.setObjective(`Say goodbye (${done.size}/3)`, next);
    };

    this.addSpot({
      x: sam.sprite.x, y: sam.sprite.y, r: 26, verb: 'Talk to', label: 'Sam', once: true,
      use: async () => {
        this.faceToward(jonas, sam.sprite.x, sam.sprite.y);
        sam.sprite.setTexture('sam', '0').play('sam-show');
        const pick = await this.choose(
          { who: 'Sam', text: 'Dad! Look! I carved his leg myself.' },
          ['It’s perfect.', 'It’s a bit crooked.', 'Can he run on that?'], { pan: false },
        );
        f.sam = ['perfect', 'crooked', 'run'][pick];
        if (pick === 0) await this.lines([
          { who: 'Jonas', text: 'It’s perfect.' },
          { who: 'Sam', text: 'I know.' },
        ], { pan: false });
        else if (pick === 1) await this.lines([
          { who: 'Jonas', text: 'It’s a bit crooked.' },
          { who: 'Sam', text: 'It’s meant to be crooked. He’s running.' },
          { who: 'Jonas', text: 'Of course he is.', react: 'laugh' },
        ], { pan: false });
        else await this.lines([
          { who: 'Jonas', text: 'Can he run on that?' },
          { who: 'Sam', text: 'Faster than you.' },
          { who: 'Jonas', text: 'Everyone’s faster than me.', react: 'laugh' },
        ], { pan: false });
        await this.lines([
          { who: 'Sam', text: 'Pete says I can ride his bread cart to the square today.' },
          { who: 'Jonas', text: 'Hold on with both hands.' },
        ], { pan: false });
        samIdle();
        done.add('sam'); check();
      },
    });
    this.addSpot({
      x: lily.sprite.x, y: lily.sprite.y, r: 26, verb: 'Talk to', label: 'Lily', once: true,
      use: async () => {
        this.faceToward(jonas, lily.sprite.x, lily.sprite.y);
        lily.sprite.setTexture('lily', '0').stop();
        await this.lines([
          { who: 'Lily', text: 'Dad. Bring me a stone from the mine. A blue one.' },
          { who: 'Jonas', text: 'The mine is full of stones, Lily. They’re all grey.' },
          { who: 'Lily', text: 'Then find the one that isn’t.' },
        ], { pan: false });
        const pick = await this.choose({ who: 'Lily', text: 'Promise?' }, ['I promise.', 'I’ll try.'], { pan: false });
        if (pick === 1) await this.lines([
          { who: 'Jonas', text: 'I’ll try.' },
          { who: 'Lily', text: 'Trying isn’t promising.' },
          { who: 'Jonas', text: 'All right. I promise.', react: 'sigh' },
        ], { pan: false });
        else await this.say({ who: 'Jonas', text: 'I promise.' }, { pan: false });
        lily.sprite.setTexture('lily', '2');
        await this.lines([
          { who: 'Lily', text: 'Mum says green is for growing things.' },
          { who: 'Jonas', text: 'Nothing much grows around here.' },
          { who: 'Lily', text: 'That’s why I wear it.' },
        ], { pan: false });
        lilyIdle();
        done.add('lily'); check();
      },
    });
    const marthaSpot = this.addSpot({
      x: martha.sprite.x, y: martha.sprite.y + 10, r: 30, verb: 'Talk to', label: 'Martha',
      use: async () => {
        if (done.size < 2) {
          await this.say({ who: 'Martha', text: 'Children first. Then your lunch.' }, { pan: false });
          return;
        }
        this.removeSpot(marthaSpot);
        this.faceToward(jonas, martha.sprite.x, martha.sprite.y);
        martha.sprite.stop();
        this.face(martha, 'down');
        await this.lines([
          { who: 'Martha', text: 'Bread, cheese, and the last of the apples. Don’t let Ob eat it all.' },
          { who: 'Jonas', text: 'Ob doesn’t eat. He inhales.' },
          { who: 'Martha', text: 'Stew tonight. Be home before the lamps are lit.', react: 'laugh' },
        ], { pan: false });
        const pick = await this.choose({ who: 'Martha', text: 'Well?' }, ['Kiss her.', 'Steal some bread.', 'I’ll be home.'], { pan: false });
        f.martha = ['kiss', 'bread', 'home'][pick];
        if (pick === 0) await this.lines([
          { text: 'She smells of woodsmoke and flour.' },
          { who: 'Martha', text: 'Go on. You’re late.' },
        ], { pan: false });
        else if (pick === 1) await this.lines([
          { who: 'Martha', text: 'That’s your lunch, you thief.', react: 'laugh' },
          { who: 'Martha', text: 'Go. Before I change my mind about the stew.' },
        ], { pan: false });
        else await this.lines([
          { who: 'Jonas', text: 'I’ll be home. Before the lamps.' },
          { who: 'Martha', text: 'You always say that.' },
        ], { pan: false });
        sfx('pickup');
        done.add('martha'); check();
        stir();
      },
    });

    await this.roam('Jonas', 'Say goodbye (0/3)', next);

    // Out the door. He looks back once.
    const [dx, dy] = this.mark('door');
    this.zones.push({ rect: new Phaser.Geom.Rectangle(dx - 18, dy - 8, 36, 16), once: true, enter: () => this.stopRoam() });
    await this.roam('Jonas', 'Go to work', this.mark('door'));
    await this.walkTo(sam, [212, 112], [188, 112], [dx - 26, dy - 36]);
    this.face(jonas, 'up');
    await this.lines([
      { who: 'Sam', text: 'Bye, Dad!' },
      { who: 'Lily', text: 'Blue! Don’t forget!' },
      { who: 'Jonas', text: 'Before the lamps.' },
    ]);
    this.hideBox();
    await this.walkTo(jonas, this.mark('out'));
    music(0, 1, 3);
    await this.fadeOut(1800);
    ambient('none');
    this.scene.start('Story');
  }

  // ================================================================ the tunnel

  private async tunnel(): Promise<void> {
    this.markBeat('collapse');
    const cam = this.cameras.main;
    const jonas = this.place('Jonas', 'jonas', 'left');
    const ob = this.place('Ob', 'ob', 'right');
    const lauren = this.place('Lauren', 'lauren', 'up');
    const [lx, ly] = this.mark('lantern');
    this.w(this.add.image(lx, ly + 2, 'pool-a').setDepth(-900));
    this.w(this.add.sprite(lx, ly + 2, 'lantern', '0').setOrigin(0.5, 1).setDepth(ly)).play('lantern-flicker');
    cam.centerOn(jonas.sprite.x + 40, jonas.sprite.y);
    cam.fadeIn(1800, 0, 0, 0);
    ambient('tunnel');
    await this.wait(1400);

    await this.lines([
      { text: 'Three days in the dark.' },
      { text: 'The water ran out yesterday. The last lamp would not last the night.' },
    ]);
    await this.walkTo(lauren, [lauren.sprite.x, lauren.sprite.y + 6]);
    this.face(lauren, 'left');
    await this.lines([
      { who: 'Lauren', text: 'Jonas. Ob. Feel that? Air. It’s moving.', react: 'gasp' },
      { who: 'Ob', text: 'The old vent shaft. That’s been shut for years.', react: 'hm' },
      { who: 'Lauren', text: 'Someone didn’t shut it properly. There’s a ladder. And light at the top.' },
      { who: 'Jonas', text: 'Light.', react: 'breath' },
      { who: 'Lauren', text: 'Get your things. We climb while we can still see.' },
    ]);
    this.hideBox();
    this.face(ob, 'down');

    const f = this.flags();
    // The pick first, then the lunch tin, then the ladder.
    const gather = (): [number, number] =>
      !f.pick ? this.mark('pick') : !f.note ? this.mark('tin') : [this.mark('shaft')[0], this.mark('shaft')[1] + 4];
    const [px, py] = this.mark('pick');
    this.addSpot({
      x: px, y: py, r: 22, verb: 'Pick up', label: 'your pick', once: true, marker: true, auto: true,
      use: async () => {
        await this.lines([
          { text: 'His pick. The handle broke on the first night.' },
          { who: 'Jonas', text: 'Still good for something.' },
        ], { pan: false });
        this.take('pick-broken');
        f.pick = true;
        this.setObjective('Get your lunch tin', gather);
      },
    });
    const [tx, ty] = this.mark('tin');
    this.addSpot({
      x: tx, y: ty, r: 22, verb: 'Pick up', label: 'your lunch tin', once: true, marker: true, auto: true,
      use: async () => {
        await this.lines([
          { text: 'His lunch tin. Empty since the second day.' },
          { text: 'There is a folded paper inside the lid. He never saw her put it there.' },
        ], { pan: false });
        await this.note(
          'Don’t let Ob eat all the bread.<br><br>Sam drew you a sun. He says it’s for down there, where you can’t see the real one.<br><br>Be home before the lamps are lit.',
          '— M.',
        );
        this.take('tin');
        f.note = true;
        await this.say({ who: 'Jonas', text: 'I’m coming, Martha.', react: 'breath' }, { pan: false });
        this.setObjective('Climb the ladder', gather);
      },
    });
    const [cx, cy] = this.mark('collapse');
    this.addSpot({
      x: cx, y: cy, r: 30, verb: 'Look at', label: 'the rockfall', once: true,
      use: () => this.lines([
        { text: 'Behind this rock: the carts, the benches, the way they came in.', react: 'sigh' },
        { who: 'Jonas', text: 'We were never going to dig through that.' },
      ], { pan: false }),
    });
    this.addSpot({
      x: ob.sprite.x, y: ob.sprite.y, r: 26, verb: 'Talk to', label: 'Ob', once: true,
      use: async () => {
        this.faceToward(ob, jonas.sprite.x, jonas.sprite.y);
        const pick = await this.choose(
          { who: 'Ob', text: 'Jonas... when we get up there. If it’s bad—' },
          ['It won’t be.', 'Then we face it together.', 'Say nothing.'], { pan: false },
        );
        f.ob = ['hope', 'together', 'silent'][pick];
        if (pick === 0) await this.lines([
          { who: 'Jonas', text: 'It won’t be. Martha will have the stew on. She’ll be angry we’re late.' },
          { who: 'Ob', text: '...Yeah. She’ll throw the ladle at you.', react: 'laugh' },
        ], { pan: false });
        else if (pick === 1) await this.lines([
          { who: 'Jonas', text: 'Then we face it together.' },
          { who: 'Ob', text: 'Together.', react: 'hm' },
        ], { pan: false });
        else { react('Ob', 'sigh'); await this.say({ text: 'Jonas doesn’t answer. Ob doesn’t ask again.' }, { pan: false }); }
      },
    });
    this.addSpot({
      x: lauren.sprite.x, y: lauren.sprite.y, r: 26, verb: 'Talk to', label: 'Lauren', once: true,
      use: async () => {
        this.faceToward(lauren, jonas.sprite.x, jonas.sprite.y);
        await this.lines([
          { who: 'Lauren', text: 'The rungs are old iron. They’ll hold.' },
          { who: 'Jonas', text: 'Will they?' },
          { who: 'Lauren', text: 'Probably.', react: 'hm' },
        ], { pan: false });
      },
    });
    const [sx, sy] = this.mark('shaft');
    this.addSpot({
      x: sx, y: sy + 4, r: 22, verb: 'Climb', label: 'the ladder',
      use: async () => {
        if (!f.note) { await this.say({ who: 'Jonas', text: 'Not without my tin.' }, { pan: false }); return; }
        this.stopRoam();
      },
    });

    await this.roam('Jonas', 'Get your pick', gather);

    // The climb.
    await this.say({ who: 'Lauren', text: 'I’ll go first. Ob, you go last. Nobody looks down.' });
    this.hideBox();
    const [bx, by] = this.mark('shaft');
    const climb = async (a: typeof jonas) => {
      await this.walkTo(a, [bx, by + 8]);
      this.face(a, 'up');
      react(a.sprite === ob.sprite ? 'Ob' : a.sprite === lauren.sprite ? 'Lauren' : 'Jonas', 'effort');
      for (let i = 0; i < 6; i++) {
        sfx('climb');
        await new Promise<void>((res) => this.tweens.add({ targets: a.sprite, y: a.sprite.y - 6, duration: 260, onComplete: () => res() }));
        a.sprite.setTint([0xb4aca2, 0x7a736c, 0x4a4642][Math.min(2, Math.floor(i / 2))]);
      }
      this.tweens.add({ targets: a.sprite, alpha: 0, y: a.sprite.y - 10, duration: 500 });
      await this.wait(400);
    };
    // Jonas steps aside so the others can pass.
    await this.walkTo(jonas, [bx + 30, by + 34]);
    this.face(jonas, 'up');
    await climb(lauren);
    await climb(ob);
    await climb(jonas);
    await this.fadeOut(1400);
    ambient('none');
    this.markBeat('climb');
    await this.caption('Two hundred rungs. Nobody spoke.', 3200);
    this.scene.start('Field', { map: 'village' });
  }

  // ================================================================ the village

  private async village(): Promise<void> {
    this.markBeat('village');
    const cam = this.cameras.main;
    const jonas = this.place('Jonas', 'start', 'down');
    const ob = this.place('Ob', 'ob', 'down');
    const lauren = this.place('Lauren', 'lauren', 'down');
    cam.centerOn(jonas.sprite.x, jonas.sprite.y);
    cam.fadeIn(2600, 214, 206, 190);
    ambient('wind');
    await this.wait(2000);
    await this.lines([
      { text: 'Daylight. Grey, and far too quiet.' },
      { text: 'Ash was falling like snow that would not melt.' },
      { who: 'Ob', text: 'Why is it so quiet?', react: 'breath' },
    ]);
    this.hideBox();

    // The reveal: Jonas walks to the edge of the hill and the camera looks over the village.
    await this.walkTo(jonas, this.mark('lookout'));
    this.face(jonas, 'down');
    const [vx, vy] = this.mark('view');
    cam.stopFollow();
    cam.pan(vx, vy, 4200, 'Sine.easeInOut', true);
    await this.wait(5200);
    cam.pan(jonas.sprite.x, jonas.sprite.y + 10, 1800, 'Sine.easeInOut', true);
    await this.wait(1900);
    await this.walkTo(ob, [jonas.sprite.x - 26, jonas.sprite.y - 6]);
    await this.walkTo(lauren, [jonas.sprite.x - 50, jonas.sprite.y - 12]);
    await this.lines([
      { who: 'Lauren', text: 'No...', react: 'gasp' },
      { who: 'Jonas', text: 'Martha.', react: 'breath' },
      { who: 'Jonas', text: 'MARTHA!', react: 'effort' },
      { who: 'Ob', text: 'Jonas, wait! We go together—' },
      { who: 'Lauren', text: 'Let him go, Ob. Your mum’s house is on the low road. Come on.', react: 'sigh' },
      { who: 'Ob', text: '...Mum.' },
    ]);
    this.hideBox();
    // Ob and Lauren head down the ramp and west, out of sight.
    void (async () => {
      const ramp: [number, number] = [276, 190];
      await this.walkTo(lauren, ramp, [270, 300], this.mark('partL'));
      lauren.sprite.setVisible(false);
    })();
    void (async () => {
      await this.wait(500);
      await this.walkTo(ob, [276, 190], [262, 300], this.mark('partL'));
      ob.sprite.setVisible(false);
    })();

    const f = this.flags();
    const spot = (mark: string, verb: string, label: string, run: () => Promise<void>) => {
      const [x, y] = this.mark(mark);
      this.addSpot({ x, y, r: 28, verb, label, once: true, use: run });
    };
    spot('well', 'Look at', 'the well', () => this.say({ text: 'The well rope burned through. The bucket is somewhere at the bottom.', react: 'hm' }, { pan: false }));
    spot('notice', 'Read', 'the notice', async () => {
      await this.note(
        '<b>Notice from the village council.</b><br><br>Doctor Gorr’s workers will be on the north ridge until the ninth. Keep children indoors.<br><br>If you hear humming from the ground, tell the council.',
        'Posted three weeks ago',
      );
      f.notice = true;
      await this.say({ who: 'Jonas', text: 'Humming.', react: 'hm' }, { pan: false });
    });
    this.addSpot({
      x: 560, y: 394, r: 30, verb: 'Look at', label: 'Pete’s bread cart', once: true,
      use: () => this.say({ text: 'Pete’s bread cart. Sam was going to ride it to the square.', react: 'sigh' }, { pan: false }),
    });
    const [dx, dy] = this.mark('door');
    this.zones.push({
      rect: new Phaser.Geom.Rectangle(dx - 18, dy - 10, 36, 16), once: true,
      enter: () => this.stopRoam(),
    });

    await this.roam('Jonas', 'Go home', this.mark('door'));
    this.face(jonas, 'down');
    await this.fadeOut(900);
    this.scene.start('Field', { map: 'home' });
  }

  // ================================================================ home

  private async home(): Promise<void> {
    this.markBeat('home');
    const cam = this.cameras.main;
    const jonas = this.place('Jonas', 'enter', 'up');
    cam.centerOn(jonas.sprite.x, jonas.sprite.y - 40);
    cam.fadeIn(1200, 0, 0, 0);
    ambient('ruin');
    await this.walkTo(jonas, this.mark('door'));
    await this.wait(600);
    await this.lines([
      { who: 'Jonas', text: 'Martha?' },
      { who: 'Jonas', text: 'Lily? Sam?' },
      { text: 'No one answered.' },
    ]);
    this.hideBox();

    const f = this.flags();
    const found = new Set<string>();
    const at = (mark: string) => this.mark(mark);
    const items: [string, [number, number]][] = [['pot', [at('pot')[0], at('pot')[1] + 6]], ['horse', at('horse')], ['ribbon', at('ribbon')]];
    // The nearest thing not yet found.
    const next = (): [number, number] | undefined => {
      const p = jonas.sprite;
      let best: [number, number] | undefined, bd = Infinity;
      for (const [k, pos] of items) {
        if (found.has(k)) continue;
        const d = Phaser.Math.Distance.Between(p.x, p.y, pos[0], pos[1]);
        if (d < bd) { bd = d; best = pos; }
      }
      return best;
    };
    const check = () => {
      if (found.size >= 3) this.stopRoam();
      else this.setObjective(`Search the house (${found.size}/3)`, next);
    };
    const [ox, oy] = at('pot');
    this.addSpot({
      x: ox, y: oy + 6, r: 26, verb: 'Look at', label: 'the stew pot', once: true, auto: true,
      use: async () => {
        sfx('pot');
        await this.lines([
          { text: 'The stew pot. There is only ash in it.' },
          { who: 'Jonas', text: 'I’m late, Martha.', react: 'breath' },
        ], { pan: false });
        found.add('pot'); check();
      },
    });
    const [hx, hy] = at('horse');
    this.addSpot({
      x: hx, y: hy, r: 22, verb: 'Pick up', label: 'Sam’s horse', once: true, marker: true, auto: true,
      use: async () => {
        const answer = { perfect: 'It’s perfect, Sam.', crooked: 'He’s running.', run: 'Faster than me.' }[String(f.sam)] ?? 'He’s running.';
        await this.lines([
          { text: 'Sam’s wooden horse.' },
          { text: 'The leg is still crooked.', react: 'sigh' },
          { who: 'Jonas', text: answer },
        ], { pan: false });
        this.take('horse');
        f.horse = true;
        found.add('horse'); check();
      },
    });
    const [rx, ry] = at('ribbon');
    this.addSpot({
      x: rx, y: ry, r: 22, verb: 'Pick up', label: 'Lily’s ribbon', once: true, marker: true, auto: true,
      use: async () => {
        await this.say({ text: 'Lily’s ribbon. The only green thing left.', react: 'breath' }, { pan: false });
        this.take('ribbon');
        f.ribbon = true;
        found.add('ribbon'); check();
      },
    });
    const [bx, by] = at('bed');
    this.addSpot({
      x: bx, y: by + 6, r: 26, verb: 'Look at', label: 'the children’s bed', once: true,
      use: () => this.say({ text: 'The bed Sam and Lily shared. They fought over the blanket every night.' }, { pan: false }),
    });

    await this.roam('Jonas', 'Search the house (0/3)', next);

    // He stops in front of the hearth.
    await this.walkTo(jonas, at('kneel'));
    this.face(jonas, 'up');
    await this.wait(900);
    // He goes down on one knee, the ribbon in his hands.
    jonas.sprite.setTexture('jonas-kneel', '0').play('jonas-kneel');
    react('Jonas', 'sigh');
    await this.wait(1400);
    if (f.stone) {
      await this.say({ text: 'He takes the blue stone out of his pocket and sets it on the hearth.' }, { pan: false });
      const [kx, ky] = at('pot');
      this.w(this.add.image(kx + 10, ky + 16, 'blue-stone').setDepth(ky + 16));
      sfx('pickup');
      music(0.42, 0.94, 4);
      await this.say({ who: 'Jonas', text: 'I found you a blue one.' }, { pan: false });
    } else {
      music(0.42, 0.94, 4);
    }
    this.hideBox();
    await this.wait(3200);

    const [ex, ey] = at('doorOut');
    const ob = this.addActor('Ob', ex - 10, ey, 'up');
    const lauren = this.addActor('Lauren', ex + 14, ey + 8, 'up');
    this.settle(ob); this.settle(lauren);
    const [dx, dy] = at('door');
    void this.walkTo(lauren, [dx - 34, dy - 4]);
    await this.walkTo(ob, [dx - 4, dy - 24]);
    // Jonas stays on his knees; he does not turn around.
    await this.lines([
      { who: 'Ob', text: 'Jonas...', react: 'sigh' },
      { who: 'Lauren', text: 'We went door to door. Every house on the row.' },
      { who: 'Lauren', text: 'There’s no one, Jonas. There’s no one anywhere.' },
    ]);
    this.hideBox();
    // He breaks, quietly, with his back to them.
    await this.sob(jonas);
    await this.say({ who: 'Ob', text: 'Mum’s house is gone too.' }, { pan: false });
    this.hideBox();
    await this.wait(900);
    react('Jonas', 'sniff');
    await this.wait(700);
    const pick = await this.choose(
      { who: 'Ob', text: 'It’ll be dark soon. Don’t stay here on your own.' },
      ['Help me look. Just once more.', 'I need a minute. Please.', '…'],
      { pan: false },
    );
    f.home = ['search', 'alone', 'silent'][pick];
    if (pick === 0) {
      // He wipes his face, gets up and turns to them.
      react('Jonas', 'sniff');
      this.faceToward(jonas, ob.sprite.x, ob.sprite.y);
      await this.wait(500);
      await this.lines([
        { who: 'Jonas', text: 'The chapel. The mill. They could be anywhere.' },
        { who: 'Ob', text: 'Then we look. All night, if it takes all night.', react: 'sigh' },
      ]);
    } else if (pick === 1) {
      await this.lines([
        { who: 'Jonas', text: 'I need a minute. Please.' },
        { who: 'Lauren', text: 'We’ll be right outside the door.', react: 'hm' },
      ], { pan: false });
      this.hideBox();
      void this.walkTo(lauren, [dx - 20, dy + 10]);
      await this.walkTo(ob, [dx, dy + 10]);
      await this.sob(jonas, 'cry-2');
    } else {
      await this.walkTo(ob, [jonas.sprite.x + 18, jonas.sprite.y + 4]);
      await this.say({ text: 'Jonas says nothing. Ob sits down beside him, and stays.', react: 'breath' });
      this.hideBox();
      await this.sob(jonas, 'cry-2');
    }
    this.hideBox();

    await this.fadeOut(2400);
    ambient('none');
    await this.caption('They searched for three more days.', 3400);
    await this.caption('They found no one.', 3400);
    await this.caption('Jonas tied the green ribbon around his wrist. He never took it off.', 4200);
    await this.caption('<span class="big">One year later.</span>', 3200);
    await this.chapter('one');
    this.endCard();
  }

  /**
   * Jonas cries: a recording of held-in sobbing, with his shoulders jerking
   * on each sob. Resolves when the worst of it has passed.
   */
  private async sob(jonas: Actor, take: 'cry-1' | 'cry-2' = 'cry-1'): Promise<void> {
    cry(take);
    const y = jonas.sprite.y;
    // Sob onsets in each take, in ms, so the shoulders move with the sound.
    const beats = take === 'cry-1' ? [200, 2300, 2600, 4700, 6500] : [250, 2650, 3250, 4000];
    for (const t of beats) {
      this.time.delayedCall(t, () => {
        this.tweens.add({ targets: jonas.sprite, y: y + 1, duration: 90, yoyo: true, repeat: 2, ease: 'Stepped', onComplete: () => { jonas.sprite.y = y; } });
      });
    }
    await this.wait(take === 'cry-1' ? 5600 : 4300);
  }

  private endCard(): void {
    const scrim = mount(el('div', 'scrim'));
    scrim.style.background = 'transparent';
    const card = el('div', 'sheet end-card');
    card.innerHTML = `
      <div style="font-size:.68em;letter-spacing:.16em;text-transform:uppercase;color:var(--faint);font-weight:600">End of the Prologue</div>
      <h3>Chapter One: Green Hollow</h3>
      <p>A year on, Jonas, Ob and Lauren live in the one valley the fire missed. Work the field, cut wood, break stone, and get through the days.</p>
      <div class="buttons"><button class="btn">Back to title</button><button class="btn">Replay prologue</button><button class="btn primary">Begin Chapter One</button></div>`;
    mount(card);
    const [toTitle, replay, next] = card.querySelectorAll('button');
    toTitle.addEventListener('click', () => this.scene.start('Title', { quick: true }));
    replay.addEventListener('click', () => { music(0, 1, 1); this.scene.start('Field', { map: 'morning' }); });
    next.addEventListener('click', () => HomesteadScene.fresh(this));
    toTitle.addEventListener('click', () => music(0, 1, 1));
  }
}
