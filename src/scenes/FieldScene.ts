import Phaser from 'phaser';
import { TILE, type BakedMap } from '../art/tiles';
import { MAPS, type StoryMap } from '../story/maps';
import { StoryBase, type Speaker } from '../story/StoryBase';
import { ambient, react, sfx, type Surface } from '../audio/sound';
import { el, mount } from '../ui/ui';

/**
 * Story maps after the Collapse: the dark tunnel, the climb out, the burnt
 * village and Torin's home. One scene loads any map; each map has its script.
 */
export class FieldScene extends StoryBase {
  private map!: StoryMap;
  private baked!: BakedMap;
  private props = new Map<string, Phaser.GameObjects.Image>();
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
      const img = this.w(this.add.image(o.x, o.y, o.tex, o.frame).setOrigin(0.5, 1).setDepth(o.y).setFlipX(!!o.flipX));
      const lvl = this.lightAt(o.x, o.y - img.height / 2);
      img.setTint([0xffffff, 0xb4aca2, 0x7a736c, 0x4a4642][lvl]);
      if (o.block) this.block(o.x, o.y, o.block[0], o.block[1]);
      this.props.set(o.tex + (o.frame ?? ''), img);
    }
    this.buildAir(W, H);
    for (const [sx, sy] of this.map.smoke ?? []) this.smokeColumn(sx, sy);

    const script = { tunnel: () => this.tunnel(), village: () => this.village(), home: () => this.home() }[this.map.id];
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

  // ================================================================ the tunnel

  private async tunnel(): Promise<void> {
    const cam = this.cameras.main;
    const torin = this.place('Torin', 'torin', 'left');
    const obren = this.place('Obren', 'obren', 'right');
    const leoric = this.place('Leoric', 'leoric', 'up');
    const [lx, ly] = this.mark('lantern');
    this.w(this.add.image(lx, ly + 2, 'pool-a').setDepth(-900));
    this.w(this.add.sprite(lx, ly + 2, 'lantern', '0').setOrigin(0.5, 1).setDepth(ly)).play('lantern-flicker');
    cam.centerOn(torin.sprite.x + 40, torin.sprite.y);
    cam.fadeIn(1800, 0, 0, 0);
    ambient('tunnel');
    await this.wait(1400);

    await this.lines([
      { text: 'The lamp oil ran out on the second day. They saved the last lantern for when it mattered.' },
      { text: 'They dug toward the main shaft until their hands bled. The rock kept coming down.' },
    ]);
    await this.walkTo(leoric, [leoric.sprite.x, leoric.sprite.y + 6]);
    this.face(leoric, 'left');
    await this.lines([
      { who: 'Leoric', text: 'Torin. Ob. Over here. Feel that? Air. It’s moving.', react: 'gasp' },
      { who: 'Obren', text: 'The old vent shaft? That’s been shut since Vey’s surveyors left.', react: 'hm' },
      { who: 'Leoric', text: 'Somebody forgot to shut it properly. There’s a ladder. And light at the top.' },
      { who: 'Torin', text: 'Light.', react: 'breath' },
      { who: 'Leoric', text: 'Get your things. We climb while the lamp lasts.' },
    ]);
    this.hideBox();
    this.face(obren, 'down');

    const f = this.flags();
    // The pick first, then Hanna's note, then the ladder.
    const gather = (): [number, number] =>
      !f.pick ? this.mark('pick') : !f.note ? this.mark('tin') : [this.mark('shaft')[0], this.mark('shaft')[1] + 4];
    const [px, py] = this.mark('pick');
    this.addSpot({
      x: px, y: py, r: 22, verb: 'Inspect', label: 'your pick', once: true, marker: true, auto: true,
      use: async () => {
        await this.say({ text: 'The haft split on the first night, against rock that would not move. You keep the head anyway.', react: 'sigh' }, { pan: false });
        this.take('pick-broken');
        f.pick = true;
      },
    });
    const [tx, ty] = this.mark('tin');
    this.addSpot({
      x: tx, y: ty, r: 22, verb: 'Read', label: 'Hanna’s note', once: true, marker: true, auto: true,
      use: async () => {
        await this.say({ text: 'Your lunch tin. You saved the last of the bread for the second day. Her note is still folded inside.' }, { pan: false });
        await this.note(
          'For the long shift. Don’t let Ob eat all the bread.<br><br>Jory drew you a sun. He says it’s for down there, where you can’t see the real one.<br><br>Come home before the lamps are lit.',
          '— H.',
        );
        this.take('tin');
        f.note = true;
        await this.say({ who: 'Torin', text: 'I’m coming home, Han.', react: 'breath' }, { pan: false });
        this.setObjective('Climb the vent shaft', gather);
      },
    });
    const [cx, cy] = this.mark('collapse');
    this.addSpot({
      x: cx, y: cy, r: 30, verb: 'Inspect', label: 'the collapse',
      use: () => this.lines([
        { text: 'Somewhere behind this rock: the cart, the bench, the coal heap. Eleven years of shifts.', react: 'sigh' },
        { who: 'Torin', text: 'We were never going to dig through that.' },
      ], { pan: false }),
    });
    let talkedObren = false;
    this.addSpot({
      x: obren.sprite.x, y: obren.sprite.y, r: 26, verb: 'Talk to', label: 'Obren',
      use: async () => {
        this.faceToward(obren, torin.sprite.x, torin.sprite.y);
        if (talkedObren) { await this.say({ who: 'Obren', text: 'Go on. I’m right behind you.' }, { pan: false }); return; }
        talkedObren = true;
        const pick = await this.choose(
          { who: 'Obren', text: 'Torin... when we get up there. If it’s bad—' },
          ['It won’t be.', 'Then we face it together.', 'Say nothing.'], { pan: false },
        );
        f.obren = ['hope', 'together', 'silent'][pick];
        if (pick === 0) await this.lines([
          { who: 'Torin', text: 'It won’t be. Hanna will have the stew on, and she’ll be furious we’re late.' },
          { who: 'Obren', text: '...Yeah. Yeah, she will.', react: 'laugh' },
        ], { pan: false });
        else if (pick === 1) await this.lines([
          { who: 'Torin', text: 'Then we face it together. Same as down here.' },
          { who: 'Obren', text: 'Same as down here.', react: 'hm' },
        ], { pan: false });
        else { react('Obren', 'sigh'); await this.say({ text: 'You don’t answer. Obren doesn’t ask again.' }, { pan: false }); }
      },
    });
    this.addSpot({
      x: leoric.sprite.x, y: leoric.sprite.y, r: 26, verb: 'Talk to', label: 'Leoric',
      use: async () => {
        this.faceToward(leoric, torin.sprite.x, torin.sprite.y);
        await this.say({ who: 'Leoric', text: 'The rungs are old iron. Vey-era. They’ll hold. Probably.', react: 'hm' }, { pan: false });
      },
    });
    const [sx, sy] = this.mark('shaft');
    this.addSpot({
      x: sx, y: sy + 4, r: 22, verb: 'Climb', label: 'the ladder',
      use: async () => {
        if (!f.note) { await this.say({ who: 'Torin', text: 'Not yet. Hanna’s note is still by the lantern.' }, { pan: false }); return; }
        this.stopRoam();
      },
    });

    await this.roam('Torin', 'Gather your things', gather);

    // The climb.
    await this.say({ who: 'Leoric', text: 'I’ll go first. Ob, you’re last. Nobody looks down.' });
    this.hideBox();
    const [bx, by] = this.mark('shaft');
    const climb = async (a: typeof torin) => {
      await this.walkTo(a, [bx, by + 8]);
      this.face(a, 'up');
      react(a.sprite === obren.sprite ? 'Obren' : a.sprite === leoric.sprite ? 'Leoric' : 'Torin', 'effort');
      for (let i = 0; i < 6; i++) {
        sfx('climb');
        await new Promise<void>((res) => this.tweens.add({ targets: a.sprite, y: a.sprite.y - 6, duration: 260, onComplete: () => res() }));
        a.sprite.setTint([0xb4aca2, 0x7a736c, 0x4a4642][Math.min(2, Math.floor(i / 2))]);
      }
      this.tweens.add({ targets: a.sprite, alpha: 0, y: a.sprite.y - 10, duration: 500 });
      await this.wait(400);
    };
    // Torin steps aside so the others can pass.
    await this.walkTo(torin, [bx + 30, by + 34]);
    this.face(torin, 'up');
    await climb(leoric);
    await climb(obren);
    await climb(torin);
    await this.fadeOut(1400);
    ambient('none');
    await this.caption('Two hundred rungs. Nobody counted out loud.', 3200);
    this.scene.start('Field', { map: 'village' });
  }

  // ================================================================ the village

  private async village(): Promise<void> {
    const cam = this.cameras.main;
    const torin = this.place('Torin', 'start', 'down');
    const obren = this.place('Obren', 'obren', 'down');
    const leoric = this.place('Leoric', 'leoric', 'down');
    cam.centerOn(torin.sprite.x, torin.sprite.y);
    cam.fadeIn(2600, 214, 206, 190);
    ambient('wind');
    await this.wait(2000);
    await this.lines([
      { text: 'Daylight. Or what was left of it.' },
      { text: 'Ash was falling, slow and grey, like snow that would not melt.' },
      { who: 'Obren', text: 'Where’s the bell? Why can’t I hear the bell?', react: 'breath' },
    ]);
    this.hideBox();

    // The reveal: Torin walks to the edge of the hill and the camera looks over the village.
    await this.walkTo(torin, this.mark('lookout'));
    this.face(torin, 'down');
    const [vx, vy] = this.mark('view');
    cam.stopFollow();
    cam.pan(vx, vy, 4200, 'Sine.easeInOut', true);
    await this.wait(5200);
    cam.pan(torin.sprite.x, torin.sprite.y + 10, 1800, 'Sine.easeInOut', true);
    await this.wait(1900);
    await this.walkTo(obren, [torin.sprite.x - 26, torin.sprite.y - 6]);
    await this.walkTo(leoric, [torin.sprite.x - 50, torin.sprite.y - 12]);
    await this.lines([
      { who: 'Leoric', text: 'Gods.', react: 'gasp' },
      { who: 'Torin', text: 'Hanna.', react: 'breath' },
      { who: 'Torin', text: 'HANNA!', react: 'effort' },
      { who: 'Obren', text: 'Torin, wait. We go together, we—' },
      { react: 'sigh', who: 'Leoric', text: 'Let him go, Ob. We’ll check the lower row. Your sister’s house. Then we find him.' },
    ]);
    this.hideBox();
    // Obren and Leoric head down the ramp and west, out of sight.
    void (async () => {
      const ramp: [number, number] = [276, 190];
      await this.walkTo(leoric, ramp, [270, 300], this.mark('partL'));
      leoric.sprite.setVisible(false);
    })();
    void (async () => {
      await this.wait(500);
      await this.walkTo(obren, [276, 190], [262, 300], this.mark('partL'));
      obren.sprite.setVisible(false);
    })();

    const f = this.flags();
    const spot = (mark: string, verb: string, label: string, run: () => Promise<void>) => {
      const [x, y] = this.mark(mark);
      this.addSpot({ x, y, r: 28, verb, label, use: run });
    };
    spot('well', 'Inspect', 'the well', () => this.say({ text: 'The rope burned through. The bucket is still down there, somewhere in the dark.', react: 'hm' }, { pan: false }));
    spot('notice', 'Read', 'the council notice', async () => {
      await this.note(
        '<b>By order of the Vale Council.</b><br><br>Surveyors in the service of Gorrath Vey will work the north ridge until the ninth. Keep children and animals indoors.<br><br>Report any humming from the ground to the council house.',
        'Posted on the second day of Thaw',
      );
      f.notice = true;
      await this.say({ who: 'Torin', text: 'Humming.', react: 'hm' }, { pan: false });
    });
    this.addSpot({
      x: 560, y: 394, r: 30, verb: 'Inspect', label: 'Pell’s cart',
      use: () => this.say({ text: 'Pell’s bread cart. Jory used to ride on the back of it all the way down to the square.', react: 'sigh' }, { pan: false }),
    });
    const [dx, dy] = this.mark('door');
    this.zones.push({
      rect: new Phaser.Geom.Rectangle(dx - 18, dy - 10, 36, 16), once: true,
      enter: () => this.stopRoam(),
    });

    await this.roam('Torin', 'Go home', this.mark('door'));
    this.face(torin, 'down');
    await this.fadeOut(900);
    this.scene.start('Field', { map: 'home' });
  }

  // ================================================================ home

  private async home(): Promise<void> {
    const cam = this.cameras.main;
    const torin = this.place('Torin', 'enter', 'up');
    cam.centerOn(torin.sprite.x, torin.sprite.y - 40);
    cam.fadeIn(1200, 0, 0, 0);
    ambient('ruin');
    await this.walkTo(torin, this.mark('door'));
    await this.lines([
      { text: 'The door was gone. The roof was gone.' },
      { text: 'The walls still stood, as if out of habit.' },
    ]);
    this.hideBox();

    const f = this.flags();
    const found = new Set<string>();
    const items: [string, [number, number]][] = [['pot', [this.mark('pot')[0], this.mark('pot')[1] + 6]], ['horse', this.mark('horse')], ['ribbon', this.mark('ribbon')]];
    // The nearest thing not yet found.
    const next = (): [number, number] | undefined => {
      const p = torin.sprite;
      let best: [number, number] | undefined, bd = Infinity;
      for (const [k, at] of items) {
        if (found.has(k)) continue;
        const d = Phaser.Math.Distance.Between(p.x, p.y, at[0], at[1]);
        if (d < bd) { bd = d; best = at; }
      }
      return best;
    };
    const check = () => {
      if (found.size >= 3) this.stopRoam();
      else this.setObjective(`Search the house (${found.size}/3)`, next);
    };
    const at = (mark: string) => this.mark(mark);
    const [ox, oy] = at('pot');
    this.addSpot({
      x: ox, y: oy + 6, r: 26, verb: 'Inspect', label: 'the stew pot', once: true, auto: true,
      use: async () => {
        sfx('pot');
        await this.lines([
          { text: 'The stew pot hangs where it always hangs. There is only ash in it.' },
          { who: 'Torin', text: 'You said you’d make stew.', react: 'breath' },
        ], { pan: false });
        found.add('pot'); check();
      },
    });
    const [hx, hy] = at('horse');
    this.addSpot({
      x: hx, y: hy, r: 22, verb: 'Pick up', label: 'Jory’s horse', once: true, marker: true, auto: true,
      use: async () => {
        await this.say({ text: 'Jory’s wooden horse. One leg is his own carving, crooked. He was so proud of that leg.', react: 'sigh' }, { pan: false });
        this.take('horse');
        f.horse = true;
        found.add('horse'); check();
      },
    });
    const [rx, ry] = at('ribbon');
    this.addSpot({
      x: rx, y: ry, r: 22, verb: 'Pick up', label: 'Elin’s ribbon', once: true, marker: true, auto: true,
      use: async () => {
        await this.say({ text: 'Elin’s ribbon. Green. She said green was for growing things. It is the only green left in the house.', react: 'breath' }, { pan: false });
        this.take('ribbon');
        f.ribbon = true;
        found.add('ribbon'); check();
      },
    });
    const [bx, by] = at('bed');
    this.addSpot({
      x: bx, y: by + 6, r: 26, verb: 'Inspect', label: 'the children’s bed',
      use: () => this.say({ text: 'The bed Jory and Elin shared, and fought over, every single night.' }, { pan: false }),
    });

    await this.roam('Torin', 'Search the house (0/3)', next);

    // He stops in front of the hearth.
    await this.walkTo(torin, at('kneel'));
    this.face(torin, 'up');
    await this.wait(700);
    // He goes down on one knee, the ribbon held to his chest.
    torin.sprite.setTexture('torin-kneel', '0').play('torin-kneel');
    sfx('pickup');
    react('Torin', 'sigh');
    await this.wait(1200);
    await this.say({ text: 'He called their names until his voice gave out.' }, { pan: false });
    this.hideBox();
    await this.wait(600);

    const [ex, ey] = at('doorOut');
    const obren = this.addActor('Obren', ex - 10, ey, 'up');
    const leoric = this.addActor('Leoric', ex + 14, ey + 8, 'up');
    this.settle(obren); this.settle(leoric);
    const [dx, dy] = at('door');
    void this.walkTo(leoric, [dx - 34, dy - 4]);
    await this.walkTo(obren, [dx - 4, dy - 24]);
    // Torin stays on his knees; he does not turn around.
    await this.lines([
      { who: 'Obren', text: 'Torin...', react: 'sigh' },
      { who: 'Leoric', text: 'We went through every house on the row. There’s no one. No one at all.' },
    ]);
    const pick = await this.choose(
      { who: 'Obren', text: 'Come away now. Please. There’s nothing left here.' },
      ['Help me look again.', 'Leave me alone.', 'Hold the ribbon.'],
    );
    f.home = ['search', 'alone', 'ribbon'][pick];
    if (pick === 0) {
      // He gets up and turns to them.
      this.faceToward(torin, obren.sprite.x, obren.sprite.y);
      await this.wait(400);
    }
    if (pick === 0) await this.lines([
      { who: 'Torin', text: 'Help me look again. They could be under— they could be anywhere.' },
      { who: 'Obren', text: 'All right. All right, brother. We look again.', react: 'sigh' },
    ]);
    else if (pick === 1) await this.lines([
      { who: 'Torin', text: 'Go. Leave me.' },
      { who: 'Leoric', text: 'We’ll be just outside. We’re not going anywhere.', react: 'hm' },
    ]);
    else await this.say({ text: 'You hold the ribbon until your hands stop shaking. They don’t.', react: 'breath' });
    this.hideBox();

    await this.fadeOut(2400);
    ambient('none');
    await this.caption('They searched that day, and the next, and the one after.', 3600);
    await this.caption('Nothing was left of Hanna, Elin and Jory to bury.', 4200);
    await this.caption('Torin tied the green ribbon around his wrist, and did not take it off.', 4000);
    await this.caption('<span style="font-size:1.5em;font-weight:600;color:#efe6d2">One year later.</span>', 3200);
    await this.chapter('Chapter One', 'A Year of Silence', 3400);
    this.endCard();
  }

  private endCard(): void {
    const scrim = mount(el('div', 'scrim'));
    scrim.style.background = 'transparent';
    const card = el('div', 'sheet end-card');
    card.innerHTML = `
      <div style="font-size:.68em;letter-spacing:.16em;text-transform:uppercase;color:var(--faint);font-weight:600">End of the Prologue</div>
      <h3>Verdant Hollow comes next</h3>
      <p>In the next build, Torin, Obren and Leoric make a homestead in Verdant Hollow: farm, chop, mine, craft and cook.</p>
      <div class="buttons"><button class="btn">Back to title</button><button class="btn primary">Replay prologue</button></div>`;
    mount(card);
    const [toTitle, replay] = card.querySelectorAll('button');
    toTitle.addEventListener('click', () => this.scene.start('Title', { quick: true }));
    replay.addEventListener('click', () => this.scene.start('Story'));
  }
}
