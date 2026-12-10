import Phaser from 'phaser';
import { TILE, type BakedMap } from '../art/tiles';
import { PAINT_SCALE } from '../art/paint';

/** Painted sprites are drawn at PAINT_SCALE times world resolution. */
const K = 1 / PAINT_SCALE;
import { HOLLOW } from '../story/maps';
import { StoryBase, type Actor, type Line } from '../story/StoryBase';
import { ambient, music, sfx, type Surface } from '../audio/sound';
import { el, mount, unmount } from '../ui/ui';
import { CAN_SIZE, GROWTH, HOTBAR, ITEMS, Inventory, SLOTS, type ItemId } from '../game/items';
import { loadSave, newSave, writeSave, type HollowSave, type Plot } from '../game/save';

/** Real milliseconds per game minute: a day from 6:00 to 2:00 takes about fourteen minutes. */
const MS_PER_MIN = 700;
const DAY_START = 6 * 60;
const PASS_OUT = 26 * 60;
const TREE_HITS = 3;
const ROCK_HITS = 3;
/** Days before a felled tree is back (it is a sapling halfway there), and before a rock is. */
const TREE_REGROW = 5;
const ROCK_RETURN = 4;

interface Tree { x: number; y: number; sprite: Phaser.GameObjects.Image; hp: number; block?: Phaser.Geom.Rectangle }
interface Rock { x: number; y: number; v: number; sprite?: Phaser.GameObjects.Image; hp: number; block?: Phaser.Geom.Rectangle }
interface PlotView { soil: Phaser.GameObjects.Image; crop?: Phaser.GameObjects.Image }

/**
 * Chapter One: a year after the Collapse, in Green Hollow. Jonas works a
 * field, cuts wood, breaks stone, and sleeps. The days are the tutorial.
 */
export class HomesteadScene extends StoryBase {
  private baked!: BakedMap;
  private save!: HollowSave;
  private inv!: Inventory;
  private minute = 8 * 60;
  private tick = 0;
  private trees: Tree[] = [];
  private rocks: Rock[] = [];
  private plots = new Map<string, PlotView>();
  private cursor!: Phaser.GameObjects.Image;
  private roof!: Phaser.GameObjects.Image;
  private shadows = new Map<Actor, Phaser.GameObjects.Image>();
  private inside!: Phaser.Geom.Rectangle;
  private shade!: Phaser.GameObjects.Rectangle;
  private swinging = false;
  private pointer?: { x: number; y: number; at: number };
  private bar?: { root: HTMLElement; slots: HTMLElement[] };
  private clock?: HTMLElement;
  private toasts?: HTMLElement;
  private pack?: { root: HTMLElement; held: number | null };
  private icons = new Map<ItemId, string>();
  private warned = false;
  private sleeping = false;

  constructor() { super('Homestead'); }

  create(): void {
    this.chapterNote = 'Chapter One · A Year of Silence';
    this.baked = this.registry.get('map-hollow') as BakedMap;
    const W = this.baked.cols * TILE, H = this.baked.rows * TILE;
    this.setup(W, H, 'Story Mode · Chapter One');
    document.getElementById('ui')!.classList.add('farm');
    this.events.once('shutdown', () => {
      document.getElementById('ui')!.classList.remove('farm');
      window.removeEventListener('keydown', this.onFarmKey, true);
    });

    this.save = loadSave() ?? newSave();
    this.inv = new Inventory(this.save.inv);
    this.save.inv = this.inv.slots;
    this.minute = this.save.tut === 0 && this.save.day === 1 ? 8 * 60 : DAY_START;
    this.plots.clear();
    this.shadows.clear();
    this.warned = false;
    this.sleeping = false;
    this.swinging = false;
    this.pack = undefined;

    this.w(this.add.image(0, 0, 'map-hollow').setOrigin(0).setScale(K).setDepth(-1000));
    for (const o of HOLLOW.objects) {
      const img = this.w(this.add.sprite(o.x, o.y, o.tex, o.frame).setOrigin(0.5, 1).setScale(K).setDepth(o.flat ? -900 : o.y));
      if (o.anim) img.play(o.anim);
      if (o.block) this.block(o.x, o.y, o.block[0], o.block[1]);
    }
    this.cursor = this.w(this.add.image(0, 0, 'cursor').setOrigin(0).setScale(K).setDepth(-850).setVisible(false));
    this.shade = this.w(this.add.rectangle(0, 0, W, H, 0xffffff).setOrigin(0).setDepth(4500).setBlendMode(Phaser.BlendModes.MULTIPLY));

    this.buildNodes();
    for (const [x, y, v] of HOLLOW.bushes) {
      this.w(this.add.image(x + 1, y - 1, 'soft-shadow').setScale(K * 0.8, K * 0.7).setDepth(-890));
      this.w(this.add.image(x, y, 'bush', String(v)).setOrigin(0.5, 1).setScale(K).setDepth(y));
      this.block(x, y, 16, 5);
    }
    // The cabin from outside. Its roof lifts away while Jonas is indoors.
    const cab = HOLLOW.cabin;
    const bottom = (cab.r + cab.h) * TILE;
    this.roof = this.w(this.add.image((cab.c + cab.w / 2) * TILE, bottom, 'house').setOrigin(0.5, 1).setScale(K).setDepth(bottom));
    this.inside = new Phaser.Geom.Rectangle((cab.c + 1) * TILE, (cab.r + 1) * TILE, (cab.w - 2) * TILE, (cab.h - 1) * TILE - 4);
    for (const key of Object.keys(this.save.farm)) this.drawPlot(key);
    this.buildBar();
    this.addSpot({ ...this.markSpot('well', 30), verb: 'Fill', label: 'the watering can', use: () => this.fillCan() });
    this.addSpot({ ...this.markSpot('bed', 20), verb: 'Sleep', label: 'until morning', use: () => this.askSleep() });

    window.addEventListener('keydown', this.onFarmKey, true);
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      if (this.control && !this.pack) this.select((this.save.sel + (dy > 0 ? 1 : HOTBAR - 1)) % HOTBAR);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const wp = this.cameras.main.getWorldPoint(p.x, p.y);
      this.pointer = { x: wp.x, y: wp.y, at: this.time.now };
    });

    this.applyLight();
    void this.begin();
  }

  // ================================================================ story

  private async begin(): Promise<void> {
    const cam = this.cameras.main;
    const [wx, wy] = HOLLOW.marks.wake;
    const jonas = this.addActor('Jonas', wx, wy, 'down');
    const ob = this.addActor('Ob', ...HOLLOW.marks.ob, 'right');
    const lauren = this.addActor('Lauren', ...HOLLOW.marks.lauren, 'right');
    [jonas, ob, lauren].forEach((a) => this.settle(a));
    this.addTalk(ob, () => this.obLines());
    this.addTalk(lauren, () => this.laurenLines());
    cam.centerOn(wx, wy);
    this.soundForTime();

    if (!this.save.flags.intro) {
      ob.sprite.setPosition(184, 172);
      this.face(ob, 'up');
      this.settle(ob);
      cam.fadeIn(1800, 0, 0, 0);
      await this.caption('Green Hollow. The one valley the fire went around.', 3600);
      await this.lines([
        { who: 'Ob', text: "You're up." },
        { who: 'Jonas', text: 'Was I asleep?' },
        { who: 'Ob', text: 'You were snoring. So, yes.', react: 'laugh' },
        { who: 'Ob', text: "Lauren's been at the field since it got light. She saved you a corner." },
        { who: 'Jonas', text: 'A corner.' },
        { who: 'Ob', text: "Turnips. They're quick. You can't kill a turnip." },
        { who: 'Ob', text: '...Well. You could. Don\'t.' },
      ]);
      void this.walkTo(ob, [184, 214], HOLLOW.marks.ob).then(() => this.face(ob, 'right'));
      this.save.flags.intro = true;
      this.hideBox();
    } else {
      cam.fadeIn(1400, 0, 0, 0);
      await this.caption(`Day ${this.save.day}`, 1800);
    }
    void this.roam('Jonas', '');
    this.updateTutorial();
  }

  private obLines(): Line[] {
    const t = this.save.tut;
    if (t <= 2) return [{ who: 'Ob', text: "Lauren's the one with the plan. I just carry things." }];
    if (t === 3) return [{ who: 'Ob', text: 'Wood comes from trees, funny enough. Three good swings.' }, { who: 'Ob', text: 'Stand back when it goes.' }];
    if (t === 4) return [{ who: 'Ob', text: "Rocks south of the road. Hit the cracked side. It's always the cracked side." }];
    const say: Line[][] = [
      [{ who: 'Ob', text: 'Lauren talks to the turnips.' }, { who: 'Ob', text: "Don't tell her I told you." }],
      [{ who: 'Ob', text: 'I keep looking at the road south.' }, { who: 'Jonas', text: 'Nothing on it.' }, { who: 'Ob', text: 'That\'s what bothers me.', react: 'sigh' }],
      [{ who: 'Ob', text: "A whole valley, still green. You'd think someone would come looking." }],
      [{ who: 'Ob', text: "Gorr's machine. If that's what did it..." }, { who: 'Ob', text: '...someone should go and see.' }],
    ];
    return say[this.save.day % say.length];
  }

  private laurenLines(): Line[] {
    const t = this.save.tut;
    if (t === 0) return [{ who: 'Lauren', text: 'Hoe first. Then seeds. Then water, or don\'t bother.' }];
    if (t === 1) return [{ who: 'Lauren', text: 'One seed a square. Not too deep.' }];
    if (t === 2) return [{ who: 'Lauren', text: 'The well is by the cabin. They drink every day, same as us.' }];
    const say: Line[][] = [
      [{ who: 'Lauren', text: 'The soil here is good. Nobody knows why.' }],
      [{ who: 'Lauren', text: 'Martha would have laughed at your rows.' }, { who: 'Jonas', text: 'She would.', react: 'breath' }],
      [{ who: 'Lauren', text: "Water in the morning. That's what my gran said." }, { who: 'Lauren', text: "I don't know if it matters. I do it anyway." }],
      [{ who: 'Lauren', text: "You're sleeping better." }, { who: 'Jonas', text: 'Some nights.' }],
    ];
    return say[this.save.day % say.length];
  }

  private addTalk(a: Actor, lines: () => Line[]): void {
    const who = a.name === 'ob' ? 'Ob' : 'Lauren';
    this.addSpot({
      x: a.sprite.x, y: a.sprite.y, r: 24, verb: 'Talk to', label: who,
      use: async () => {
        const back = a.facing;
        const me = this.you!;
        this.faceToward(a, me.sprite.x, me.sprite.y);
        await this.lines(lines());
        this.face(a, back);
      },
    });
  }

  private markSpot(name: string, r: number) {
    const [x, y] = HOLLOW.marks[name];
    return { x, y, r };
  }

  // ================================================================ the tutorial

  /** Moves the objective along as the work gets done. */
  private updateTutorial(): void {
    const s = this.save;
    const plots = Object.values(s.farm);
    const tilled = plots.length;
    const planted = plots.filter((p) => p.crop).length;
    const watered = plots.filter((p) => p.crop && p.wet).length;
    const [fc, fr, fw, fh] = HOLLOW.field;
    const field: [number, number] = [(fc + fw / 2) * TILE, (fr + fh / 2) * TILE];
    const steps: [() => boolean, () => void][] = [
      [() => tilled >= 3, () => this.setObjective(`Till three squares of the field (${Math.min(tilled, 3)}/3)`, field)],
      [() => planted >= 3, () => this.setObjective(`Plant turnip seeds in them (${Math.min(planted, 3)}/3)`, field)],
      [() => watered >= 3 || (planted >= 3 && watered === planted), () => this.setObjective(this.save.water ? `Water the seeds (${Math.min(watered, 3)}/3)` : 'The can is empty. Fill it at the well', this.save.water ? field : HOLLOW.marks.well)],
      [() => this.inv.count('wood') >= 5, () => this.setObjective(`Cut wood for the fire (${this.inv.count('wood')}/5)`, () => this.nearestTree())],
      [() => this.inv.count('stone') >= 3, () => this.setObjective(`Break rocks for stone (${this.inv.count('stone')}/3)`, () => this.nearestRock())],
      [() => false, () => this.setObjective('That will do for today. Go to bed', HOLLOW.marks.bed)],
    ];
    while (s.tut < steps.length - 1 && steps[s.tut][0]()) s.tut++;
    if (s.tut < steps.length) { steps[s.tut][1](); return; }
    // After the first night: the day's own work.
    const dry = plots.filter((p) => p.crop && !p.wet && this.stage(p) < 3).length;
    const ready = plots.filter((p) => p.crop && this.stage(p) === 3).length;
    if (ready) this.setObjective(`Harvest what's ready (${ready})`, () => this.nearestPlot((p) => !!p.crop && this.stage(p) === 3));
    else if (dry) this.setObjective(this.save.water ? `Water the crops (${dry} dry)` : 'Fill the can at the well', this.save.water ? () => this.nearestPlot((p) => !!p.crop && !p.wet) : HOLLOW.marks.well);
    else if (this.minute >= 21 * 60) this.setObjective('Go to bed', HOLLOW.marks.bed);
    else this.setObjective('The day is yours. Plant, cut, gather');
  }

  private nearestTree(): [number, number] | undefined {
    const me = this.you?.sprite;
    let best: Tree | undefined, d = Infinity;
    for (const t of this.trees) {
      if (!t.hp || !me) continue;
      const dd = Phaser.Math.Distance.Between(me.x, me.y, t.x, t.y);
      if (dd < d) { d = dd; best = t; }
    }
    return best && [best.x, best.y];
  }

  private nearestRock(): [number, number] | undefined {
    const me = this.you?.sprite;
    let best: Rock | undefined, d = Infinity;
    for (const r of this.rocks) {
      if (!r.sprite || !me) continue;
      const dd = Phaser.Math.Distance.Between(me.x, me.y, r.x, r.y);
      if (dd < d) { d = dd; best = r; }
    }
    return best && [best.x, best.y];
  }

  private nearestPlot(test: (p: Plot) => boolean): [number, number] | undefined {
    const me = this.you?.sprite;
    let best: [number, number] | undefined, d = Infinity;
    for (const [key, p] of Object.entries(this.save.farm)) {
      if (!test(p) || !me) continue;
      const [c, r] = key.split(',').map(Number);
      const x = c * TILE + 8, y = r * TILE + 8;
      const dd = Phaser.Math.Distance.Between(me.x, me.y, x, y);
      if (dd < d) { d = dd; best = [x, y]; }
    }
    return best;
  }

  // ================================================================ trees and rocks

  private buildNodes(): void {
    const day = this.save.day;
    this.trees = HOLLOW.trees.map(([x, y], i) => {
      const cut = this.save.trees[i] ?? null;
      this.w(this.add.image(x + 3, y - 2, 'soft-shadow').setScale(K * 1.5, K * 1.2).setDepth(-890));
      const sprite = this.w(this.add.image(x, y, 'oak', String(i % 3)).setOrigin(0.5, 1).setScale(K).setDepth(y));
      const t: Tree = { x, y, sprite, hp: 0 };
      this.showTree(t, cut === null ? 'tree' : day - cut >= Math.ceil(TREE_REGROW / 2) ? 'young' : 'stump', i);
      return t;
    });
    this.rocks = HOLLOW.rocks.map(([x, y, v], i) => {
      const r: Rock = { x, y, v, hp: 0 };
      if ((this.save.rocks[i] ?? null) === null) this.showRock(r);
      return r;
    });
  }

  private showTree(t: Tree, state: 'tree' | 'stump' | 'young', i: number): void {
    t.sprite.setAlpha(1).setAngle(0).setX(t.x);
    if (t.block) this.blocks = this.blocks.filter((b) => b !== t.block);
    t.block = undefined;
    if (state === 'tree') {
      t.sprite.setTexture('oak', String(i % 3));
      t.hp = TREE_HITS;
      this.block(t.x, t.y, 12, 6);
    } else {
      t.sprite.setTexture(state === 'stump' ? 'stump' : 'young-tree');
      t.hp = 0;
      this.block(t.x, t.y, state === 'stump' ? 14 : 6, 5);
    }
    t.block = this.blocks[this.blocks.length - 1];
  }

  private showRock(r: Rock): void {
    r.sprite = this.w(this.add.image(r.x, r.y, 'boulder', String(r.v)).setOrigin(0.5, 1).setScale(K).setDepth(r.y));
    r.hp = ROCK_HITS;
    this.block(r.x, r.y, 18, 8);
    r.block = this.blocks[this.blocks.length - 1];
  }

  // ================================================================ the field

  private stage(p: Plot): number {
    if (!p.crop) return -1;
    const g = GROWTH[p.crop.id];
    return p.crop.days >= g[2] ? 3 : p.crop.days >= g[1] ? 2 : p.crop.days >= g[0] ? 1 : 0;
  }

  private drawPlot(key: string): void {
    const p = this.save.farm[key];
    const [c, r] = key.split(',').map(Number);
    let v = this.plots.get(key);
    if (!p) {
      v?.soil.destroy(); v?.crop?.destroy();
      this.plots.delete(key);
      return;
    }
    if (!v) {
      v = { soil: this.w(this.add.image(c * TILE, r * TILE, 'soil', '0').setOrigin(0).setScale(K).setDepth(-950)) };
      this.plots.set(key, v);
    }
    v.soil.setFrame(p.wet ? '1' : '0');
    if (p.crop) {
      v.crop ??= this.w(this.add.image(c * TILE + 8, r * TILE + 15, `crop-${p.crop.id}`, '0').setOrigin(0.5, 1).setScale(K).setDepth(r * TILE + 15));
      v.crop.setTexture(`crop-${p.crop.id}`, String(this.stage(p)));
    } else {
      v.crop?.destroy();
      v.crop = undefined;
    }
  }

  /** Grass and bare earth can be worked; floors, paths, and anything standing in the way cannot. */
  private tillable(c: number, r: number): boolean {
    const ch = HOLLOW.rows[r]?.[c];
    if (ch !== 'm' && ch !== '.') return false;
    const rect = new Phaser.Geom.Rectangle(c * TILE + 1, r * TILE + 1, TILE - 2, TILE - 2);
    return !this.blocks.some((b) => Phaser.Geom.Intersects.RectangleToRectangle(rect, b));
  }

  // ================================================================ using tools

  private get held(): ItemId | undefined {
    return this.inv.slots[this.save.sel]?.id;
  }

  /** The point the tool lands on: the mouse if it is close, else a step in front of Jonas. */
  private aim(): { x: number; y: number; c: number; r: number } | undefined {
    const me = this.you;
    if (!me) return undefined;
    const fx = me.sprite.x, fy = me.sprite.y - 4;
    const p = this.pointer;
    if (p && this.time.now - p.at < 2500 && Math.abs(p.x - fx) < 26 && Math.abs(p.y - fy) < 26)
      return { x: p.x, y: p.y, c: Math.floor(p.x / TILE), r: Math.floor(p.y / TILE) };
    const [dx, dy] = { down: [0, 14], up: [0, -14], left: [-13, 0], right: [13, 0] }[me.facing];
    const x = fx + dx, y = fy + dy;
    return { x, y, c: Math.floor(x / TILE), r: Math.floor(y / TILE) };
  }

  protected act(): boolean {
    if (this.swinging || !this.control || this.pack || this.sleeping) return false;
    const at = this.aim();
    if (!at) return false;
    const key = `${at.c},${at.r}`;
    const plot = this.save.farm[key];
    const item = this.held;
    // Ripe crops come up whatever is in hand.
    if (plot?.crop && this.stage(plot) === 3) { this.harvest(key, plot); return true; }
    if (!item) return false;
    const me = this.you!;
    if (this.pointer && this.time.now - this.pointer.at < 2500) this.faceToward(me, at.x, at.y + 4);

    switch (item) {
      case 'hoe':
        this.swing(item, at);
        if (!plot && this.tillable(at.c, at.r)) {
          this.time.delayedCall(120, () => {
            this.save.farm[key] = { wet: false };
            this.drawPlot(key);
            this.puff(at.c * TILE + 8, at.r * TILE + 10, 0x6a5040);
            sfx('dig');
            this.updateTutorial();
          });
        }
        return true;
      case 'can':
        if (!this.save.water) { this.toast('The can is empty. Fill it at the well.'); sfx('bump'); return true; }
        this.swing(item, at);
        sfx('water');
        this.splash(at.c * TILE + 8, at.r * TILE + 10);
        if (plot && !plot.wet) {
          this.save.water--;
          this.renderBar();
          plot.wet = true;
          this.time.delayedCall(200, () => { this.drawPlot(key); this.updateTutorial(); });
        }
        return true;
      case 'axe': {
        this.swing(item, at);
        const t = this.trees.find((tr) => tr.hp > 0 && Math.abs(tr.x - at.x) < 14 && Math.abs(tr.y - 3 - at.y) < 14);
        if (t) this.time.delayedCall(110, () => this.chop(t));
        return true;
      }
      case 'pickaxe': {
        this.swing(item, at);
        const r = this.rocks.find((rk) => rk.sprite && Math.abs(rk.x - at.x) < 15 && Math.abs(rk.y - 6 - at.y) < 13);
        if (r) this.time.delayedCall(110, () => this.strike(r));
        return true;
      }
      default: {
        const grows = ITEMS[item].grows;
        if (!grows) return false;
        if (!plot || plot.crop) { this.toast(plot ? 'Something is already growing there.' : 'Seeds go in tilled soil. Use the hoe first.'); return true; }
        plot.crop = { id: grows, days: 0 };
        plot.idle = 0;
        this.inv.takeOne(this.save.sel);
        sfx('harvest');
        this.drawPlot(key);
        this.renderBar();
        this.updateTutorial();
        return true;
      }
    }
  }

  /** The tool swings through an arc in front of Jonas. */
  private swing(item: ItemId, at: { x: number; y: number }): void {
    const me = this.you!.sprite;
    this.swinging = true;
    const left = at.x < me.x - 2 || this.you!.facing === 'left';
    const tool = this.w(this.add.image(me.x + (left ? -4 : 4), me.y - 12, `icon-${item}`).setOrigin(0.2, 0.85).setFlipX(left).setDepth(me.y + 1));
    if (this.you!.facing === 'up') tool.setDepth(me.y - 1);
    tool.setAngle(left ? 50 : -50);
    sfx('swing');
    this.tweens.add({
      targets: tool, angle: left ? -40 : 40, x: tool.x + (left ? -3 : 3), y: tool.y + 3, duration: 130, ease: 'Quad.easeIn',
      onComplete: () => this.tweens.add({ targets: tool, alpha: 0, duration: 120, delay: 60, onComplete: () => tool.destroy() }),
    });
    this.tweens.add({ targets: me, scaleY: 0.94, duration: 70, yoyo: true });
    this.time.delayedCall(300, () => { this.swinging = false; });
  }

  private chop(t: Tree): void {
    t.hp--;
    sfx('chop');
    this.chips(t.x, t.y - 10, 0xb8895c);
    this.tweens.add({ targets: t.sprite, x: t.x + 1.5, duration: 45, yoyo: true, repeat: 2, onComplete: () => t.sprite.setX(t.x) });
    if (t.hp > 0) return;
    // Timber: the tree leans away from Jonas and goes over.
    const i = this.trees.indexOf(t);
    const away = this.you!.sprite.x < t.x ? 1 : -1;
    sfx('fell');
    const fallen = this.w(this.add.image(t.x, t.y, 'oak', String(i % 3)).setOrigin(0.5, 1).setScale(K).setDepth(t.y));
    this.save.trees[i] = this.save.day;
    this.showTree(t, 'stump', i);
    this.tweens.add({
      targets: fallen, angle: 88 * away, duration: 700, ease: 'Quad.easeIn',
      onComplete: () => {
        this.cameras.main.shake(140, 0.003);
        this.chips(t.x + away * 30, t.y - 2, 0x7f9a5c, 10);
        this.tweens.add({ targets: fallen, alpha: 0, duration: 400, onComplete: () => fallen.destroy() });
        this.gain('wood', 4);
      },
    });
  }

  private strike(r: Rock): void {
    r.hp--;
    sfx('pick');
    this.chips(r.x, r.y - 8, 0x8a8378);
    this.tweens.add({ targets: r.sprite, x: r.x + 1, duration: 40, yoyo: true, repeat: 1, onComplete: () => r.sprite?.setX(r.x) });
    if (r.hp > 0) return;
    sfx('break');
    this.chips(r.x, r.y - 6, 0x6d675e, 12);
    r.sprite?.destroy();
    r.sprite = undefined;
    this.blocks = this.blocks.filter((b) => b !== r.block);
    r.block = undefined;
    this.save.rocks[this.rocks.indexOf(r)] = this.save.day;
    this.gain('stone', 2 + Phaser.Math.Between(0, 1));
    if (r.v === 1) this.gain('ore', 2);
  }

  private harvest(key: string, p: Plot): void {
    const id = p.crop!.id;
    p.crop = undefined;
    sfx('harvest');
    const v = this.plots.get(key);
    if (v?.crop) {
      const img = v.crop;
      v.crop = undefined;
      this.tweens.add({ targets: img, y: img.y - 10, alpha: 0, duration: 380, onComplete: () => img.destroy() });
    }
    this.drawPlot(key);
    this.gain(id, id === 'potato' ? Phaser.Math.Between(2, 3) : 1);
  }

  private gain(id: ItemId, n: number): void {
    const left = this.inv.add(id, n);
    sfx('pickup');
    this.toast(`<img src="${this.icon(id)}"> +${n - left} ${ITEMS[id].name}`);
    if (left) this.toast('Your pack is full.');
    this.renderBar();
    this.updateTutorial();
  }

  private async fillCan(): Promise<void> {
    if (this.inv.count('can') === 0) return;
    sfx('water');
    this.save.water = CAN_SIZE;
    this.renderBar();
    const i = this.inv.slots.findIndex((s) => s?.id === 'can');
    if (i >= 0 && i < HOTBAR) this.select(i);
    this.toast('The can is full.');
    this.updateTutorial();
    await this.wait(250);
  }

  // ---------------------------------------------------------------- little effects

  private chips(x: number, y: number, color: number, n = 5): void {
    for (let i = 0; i < n; i++) {
      const c = this.w(this.add.rectangle(x, y, 2, 2, color).setDepth(y + 40));
      this.tweens.add({
        targets: c, x: x + Phaser.Math.Between(-12, 12), y: y + Phaser.Math.Between(-10, 6), alpha: 0,
        duration: Phaser.Math.Between(260, 480), ease: 'Quad.easeOut', onComplete: () => c.destroy(),
      });
    }
  }

  private puff(x: number, y: number, color: number): void {
    for (let i = 0; i < 4; i++) {
      const c = this.w(this.add.rectangle(x + Phaser.Math.Between(-5, 5), y, 3, 2, color).setDepth(y));
      this.tweens.add({ targets: c, y: y - Phaser.Math.Between(3, 7), alpha: 0, duration: 380, onComplete: () => c.destroy() });
    }
  }

  private splash(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      const d = this.w(this.add.rectangle(x + Phaser.Math.Between(-6, 6), y - 12, 1, 2, 0x9fb8c8).setDepth(y + 20));
      this.tweens.add({ targets: d, y: y + Phaser.Math.Between(-2, 4), alpha: 0, duration: 300, delay: i * 30, onComplete: () => d.destroy() });
    }
  }

  // ================================================================ time

  update(t: number, dt: number): void {
    super.update(t, dt);
    if (!this.you) return;
    if (this.control && !this.paused && !this.pack && !this.sleeping) {
      this.tick += dt;
      while (this.tick >= MS_PER_MIN) { this.tick -= MS_PER_MIN; this.onMinute(); }
    }
    // The tile the tool will land on.
    const at = this.control ? this.aim() : undefined;
    const item = this.held;
    const show = !!at && !!item && (ITEMS[item].kind === 'tool' || ITEMS[item].kind === 'seed');
    this.cursor.setVisible(show);
    if (show) this.cursor.setPosition(at!.c * TILE, at!.r * TILE);
    // Trees go see-through when Jonas walks behind them.
    const me = this.you.sprite;
    for (const a of Object.values(this.actors)) {
      if (!a) continue;
      let sh = this.shadows.get(a);
      if (!sh) { sh = this.w(this.add.image(0, 0, 'soft-shadow').setScale(K * 0.62)); this.shadows.set(a, sh); }
      sh.setPosition(a.sprite.x, a.sprite.y - 1).setDepth(a.sprite.y - 0.5).setVisible(a.sprite.visible);
    }
    const indoors = this.inside.contains(me.x, me.y);
    this.roof.setAlpha(Phaser.Math.Linear(this.roof.alpha, indoors ? 0 : 1, Math.min(1, dt / 120)));
    for (const tr of this.trees) {
      if (!tr.hp) continue;
      const behind = me.y < tr.y - 4 && me.y > tr.y - 62 && Math.abs(me.x - tr.x) < 22;
      tr.sprite.setAlpha(behind ? 0.55 : 1);
    }
  }

  private onMinute(): void {
    this.minute++;
    if (this.minute % 10 === 0) { this.renderClock(); this.applyLight(); }
    if (this.minute % 60 === 0) this.soundForTime();
    if (this.minute === 21 * 60) this.updateTutorial();
    if (this.minute >= 24 * 60 && !this.warned) {
      this.warned = true;
      this.toast("It's late. Jonas can barely keep his eyes open.");
    }
    if (this.minute >= PASS_OUT) void this.sleep(true);
  }

  private soundForTime(): void {
    const h = this.minute / 60;
    ambient(h >= 5 && h < 20 ? 'meadow' : 'night');
  }

  /** Tints the whole world for the hour: grey dawn, plain day, warm evening, blue night. */
  private applyLight(): void {
    const h = this.minute / 60;
    const keys: [number, number][] = [[6, 0x9aa0bc], [7.5, 0xffffff], [17, 0xffffff], [19, 0xf2d6b4], [20.5, 0x7a7fa0], [22, 0x50567a], [26, 0x454b6e]];
    let col = keys[keys.length - 1][1];
    for (let i = 0; i < keys.length - 1; i++) {
      const [h0, c0] = keys[i], [h1, c1] = keys[i + 1];
      if (h >= h0 && h < h1) {
        const a = Phaser.Display.Color.ValueToColor(c0), b = Phaser.Display.Color.ValueToColor(c1);
        const m = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, 100, Math.round(((h - h0) / (h1 - h0)) * 100));
        col = Phaser.Display.Color.GetColor(m.r, m.g, m.b);
        break;
      }
    }
    if (h < 6) col = keys[0][1];
    this.shade.setFillStyle(col);
    this.shade.setVisible(col !== 0xffffff);
  }

  private async askSleep(): Promise<void> {
    const early = this.minute < 18 * 60;
    const pick = await this.choose({ who: 'Jonas', text: early ? "It's still light out. Sleep anyway?" : 'Sleep until morning?' }, ['Sleep', 'Not yet']);
    if (pick === 0) await this.sleep(false);
  }

  /** Night passes: watered crops grow, the soil dries, the woods and rocks come back, the game is saved. */
  private async sleep(passedOut: boolean): Promise<void> {
    if (this.sleeping) return;
    this.sleeping = true;
    const wasControl = this.control;
    this.control = false;
    this.closePack();
    this.you?.sprite.stop();
    if (passedOut) this.toast('Jonas falls asleep where he stands.');
    await this.fadeOut(passedOut ? 1400 : 1000);
    const s = this.save;
    s.day++;
    for (const [key, p] of Object.entries(s.farm)) {
      if (p.crop) { if (p.wet) p.crop.days++; }
      else if ((p.idle = (p.idle ?? 0) + 1) >= 3) delete s.farm[key];
      p.wet = false;
    }
    s.trees = s.trees.map((cut) => (cut !== null && cut !== undefined && s.day - cut >= TREE_REGROW ? null : cut));
    s.rocks = s.rocks.map((b) => (b !== null && b !== undefined && s.day - b >= ROCK_RETURN ? null : b));
    if (s.tut === 5) s.tut = 6;
    writeSave(s);

    // Redraw the world for the new day.
    for (const key of [...this.plots.keys()]) this.drawPlot(key);
    for (const key of Object.keys(s.farm)) this.drawPlot(key);
    this.trees.forEach((t, i) => {
      const cut = s.trees[i] ?? null;
      this.showTree(t, cut === null ? 'tree' : s.day - cut >= Math.ceil(TREE_REGROW / 2) ? 'young' : 'stump', i);
    });
    this.rocks.forEach((r, i) => { if ((s.rocks[i] ?? null) === null && !r.sprite) this.showRock(r); });
    this.minute = passedOut ? 9 * 60 : DAY_START;
    this.tick = 0;
    this.warned = false;
    const me = this.you!;
    me.sprite.setPosition(...HOLLOW.marks.wake);
    this.face(me, 'down');
    this.settle(me);
    this.cameras.main.centerOn(...HOLLOW.marks.wake);
    this.applyLight();
    this.renderClock();
    this.soundForTime();
    this.cameras.main.fadeIn(1200, 0, 0, 0);
    await this.caption(passedOut ? `Day ${s.day}. He wakes late, aching.` : `Day ${s.day}`, 1800);
    this.sleeping = false;
    this.control = wasControl;
    this.updateTutorial();
  }

  // ================================================================ the hotbar, the pack and the clock

  private icon(id: ItemId): string {
    let url = this.icons.get(id);
    if (!url) {
      url = (this.textures.get(`icon-${id}`).getSourceImage() as HTMLCanvasElement).toDataURL();
      this.icons.set(id, url);
    }
    return url;
  }

  private buildBar(): void {
    const root = el('div', 'hotbar');
    const slots: HTMLElement[] = [];
    for (let i = 0; i < HOTBAR; i++) {
      const s = el('div', 'slot interactive');
      s.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.select(i); });
      root.appendChild(s);
      slots.push(s);
    }
    this.bar = { root: mount(root), slots };
    this.toasts = mount(el('div', 'toasts'), false);
    const hud = document.querySelector('#ui .hud');
    this.clock = el('span', 'pill clock');
    hud?.insertBefore(this.clock, hud.lastChild);
    this.renderBar();
    this.renderClock();
  }

  private slotHtml(i: number): string {
    const s = this.inv.slots[i];
    if (!s) return '';
    const meter = s.id === 'can' ? `<span class="meter"><i style="width:${(this.save.water / CAN_SIZE) * 100}%"></i></span>` : '';
    return `<img src="${this.icon(s.id)}" alt="">${s.n > 1 ? `<span class="n">${s.n}</span>` : ''}${meter}`;
  }

  private renderBar(): void {
    if (!this.bar) return;
    this.bar.slots.forEach((el, i) => {
      el.innerHTML = this.slotHtml(i) + `<span class="k">${i + 1}</span>`;
      el.classList.toggle('sel', i === this.save.sel);
      el.title = this.inv.slots[i] ? ITEMS[this.inv.slots[i]!.id].name : '';
    });
    if (this.pack) this.renderPack();
    this.refreshIdleHint();
  }

  private select(i: number): void {
    if (i === this.save.sel) return;
    this.save.sel = i;
    sfx('select');
    this.renderBar();
  }

  protected idleHint(): string {
    const id = this.held;
    if (!id) return '<span class="key">1</span>–<span class="key">8</span> pick a tool<span class="sep"></span><span class="key">Tab</span> pack';
    const def = ITEMS[id];
    const verb = { tool: 'use', seed: 'plant', crop: 'holding', material: 'holding' }[def.kind];
    const key = def.kind === 'tool' || def.kind === 'seed' ? '<span class="key">Space</span> ' : '';
    return `${key}${verb} <b>${def.name}</b><span class="sep"></span><span class="key">Tab</span> pack`;
  }

  private renderClock(): void {
    if (!this.clock) return;
    const m = this.minute % (24 * 60);
    const h = Math.floor(m / 60), mm = Math.floor((m % 60) / 10) * 10;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    const night = this.minute >= 20 * 60 || this.minute < 6 * 60;
    this.clock.innerHTML = `<span class="dot${night ? ' moon' : ''}"></span>Day ${this.save.day} · ${h12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
  }

  private toast(html: string): void {
    if (!this.toasts) return;
    const t = el('div', 'toast', html);
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 3) this.toasts.firstChild?.remove();
    window.setTimeout(() => { t.classList.add('out'); window.setTimeout(() => t.remove(), 400); }, 2200);
  }

  private onFarmKey = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (e.code === 'Tab' || e.code === 'KeyI') {
      e.preventDefault();
      if (this.pack) this.closePack();
      else if (this.control && !this.paused && !this.sleeping) this.openPack();
      return;
    }
    if (this.pack && e.code === 'Escape') { e.stopImmediatePropagation(); this.closePack(); return; }
    const n = /^Digit([1-8])$/.exec(e.code);
    if (n && !this.paused) this.select(Number(n[1]) - 1);
  };

  private openPack(): void {
    const root = el('div', 'pack interactive');
    root.innerHTML = '<div class="pack-head"><h3>Pack</h3><span class="sub">Click two slots to swap them. The top row is your hotbar.</span></div><div class="pack-grid"></div>';
    root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.pack = { root: mount(root), held: null };
    this.control = false;
    this.you?.sprite.stop();
    if (this.you) this.face(this.you, this.you.facing);
    sfx('page');
    this.renderPack();
  }

  private renderPack(): void {
    if (!this.pack) return;
    const grid = this.pack.root.querySelector('.pack-grid')!;
    grid.innerHTML = '';
    for (let i = 0; i < SLOTS; i++) {
      const s = el('div', 'slot' + (i < HOTBAR ? ' top' : '') + (this.pack.held === i ? ' held' : '') + (i === this.save.sel ? ' sel' : ''), this.slotHtml(i));
      const item = this.inv.slots[i];
      if (item) s.title = ITEMS[item.id].name;
      s.addEventListener('click', () => {
        const p = this.pack!;
        if (p.held === null) { if (this.inv.slots[i]) p.held = i; }
        else { this.inv.swap(p.held, i); p.held = null; sfx('select'); this.renderBar(); }
        this.renderPack();
      });
      grid.appendChild(s);
    }
  }

  private closePack(): void {
    if (!this.pack) return;
    unmount(this.pack.root, 250);
    this.pack = undefined;
    sfx('page');
    if (!this.sleeping) this.control = true;
  }

  // ================================================================ map queries

  protected open(x: number, y: number): boolean {
    const c = Math.floor(x / TILE), r = Math.floor(y / TILE);
    if (c < 0 || r < 0 || c >= this.baked.cols || r >= this.baked.rows) return false;
    return !this.baked.solid[r * this.baked.cols + c];
  }

  protected minimapKey(): string { return 'map-hollow'; }

  protected surfaceAt(x: number, y: number): Surface {
    const ch = HOLLOW.rows[Math.floor(y / TILE)]?.[Math.floor(x / TILE)];
    return ch === 'P' || ch === '=' ? 'wood' : 'dirt';
  }

  /** Starts Chapter One fresh (used by the prologue's end card and the title). */
  static fresh(scene: Phaser.Scene): void {
    writeSave(newSave());
    music(0, 1, 1);
    scene.scene.start('Homestead');
  }
}
