import Phaser from 'phaser';
import { StoryBase, ZOOM, type Actor } from '../story/StoryBase';
import { ambient, coughFit, react, sfx, type Surface } from '../audio/sound';
import { LAB_H, LAB_W, LAB_WALL, VISTA_H, VISTA_W } from '../art/gorr';
import type { BakedMap } from '../art/tiles';
import { resetFrom } from '../story/progress';

/** Where things stand in the workshop (feet / base points). */
const AT = {
  bench: [96, 100], engine: [240, 136], tray: [288, 98], cabinet: [326, 94], stove: [322, 152],
  cot: [34, 178], desk: [80, 184], window: [176, 76],
  gorr: [100, 114], yara: [82, 202], door: [176, 230], edwinStop: [176, 150], box: [124, 86],
} satisfies Record<string, [number, number]>;

/**
 * Before Jonas: the state of Titan, then one night in Doctor Gorr's workshop.
 * Gorr's work is told through his own thoughts and the things on his bench;
 * Edwin Hale, who will help Jonas later, brings the stone that breaks the world.
 */
export class GorrScene extends StoryBase {
  private vistas: Phaser.GameObjects.Image[] = [];
  private lab?: Phaser.GameObjects.Image;
  private haleBox?: Phaser.GameObjects.Image;

  constructor() { super('Gorr'); }

  protected chapterNote = 'Prologue · The Doctor';

  create(): void {
    this.setup(VISTA_W, VISTA_H, 'Story Mode · Prologue');
    this.registry.set('flags', {});
    // A new story from the very start.
    resetFrom('opening');
    void this.run();
  }

  protected open(x: number, y: number): boolean {
    return x > 16 && x < LAB_W - 16 && y > LAB_WALL + 10 && y < LAB_H - 12;
  }

  protected surfaceAt(): Surface { return 'wood'; }

  protected minimapKey(): string | null { return this.lab ? 'lab' : null; }

  /** The same light bands baked into the room, so people dim as they leave the lamp. */
  protected lightAt(x: number, y: number): number {
    const lab = this.registry.get('lab') as BakedMap | undefined;
    return lab ? Math.min(2, lab.shade(Math.round(x), Math.round(y))) : 0;
  }

  // ================================================================ Titan

  private async titan(): Promise<void> {
    this.markBeat('titan');
    const cam = this.cameras.main;
    cam.setZoom(1.82).setBounds(0, 0, VISTA_W, VISTA_H).centerOn(VISTA_W / 2, VISTA_H / 2);
    // A slow push in over the whole sequence, so the land is never quite still.
    cam.zoomTo(2.05, 40000, 'Sine.easeInOut');
    this.vistas = [0, 1, 2].map((i) => this.w(this.add.image(0, 0, 'vista', String(i)).setOrigin(0).setScale(VISTA_W / this.textures.get('vista').get('0').width).setDepth(-2000 + i).setAlpha(i ? 0 : 1)));
    ambient('wind');
    cam.fadeIn(2200, 0, 0, 0);
    await this.wait(1600);
    const show = async (i: number) => {
      this.tweens.add({ targets: this.vistas[i], alpha: 1, duration: 2200, ease: 'Sine.InOut' });
      await this.wait(1400);
    };
    await this.lines([
      { text: 'This is Titan.', mood: 'wonder' },
      { text: 'Long ago it was green from one sea to the other. It fed eleven billion people, and there was room for every one of them.', mood: 'wonder' },
    ]);
    await show(1);
    await this.lines([
      { text: 'Then the dust came. Not down from the sky, but up out of the ground.', mood: 'ominous' },
      { text: 'First one field went grey. Then a valley. Then a town. The rivers grew thin, and the children began to cough.', mood: 'ominous' },
      { text: 'People called it the weather. They said it would pass.', mood: 'calm' },
    ]);
    await show(2);
    await this.lines([
      { text: 'It did not pass. Six years ago the last stars went out behind the dust.', mood: 'grave' },
      { text: 'One man said it was not the weather. He said the ground itself was dying, and that it could still be healed.', mood: 'calm' },
      { text: 'People called him mad. He had been working on it for thirty years.', mood: 'calm' },
      { text: 'His name was Doctor Gorr.', mood: 'grave' },
    ]);
    this.hideBox();
    // Down to the one lit window.
    cam.pan(600, 194, 2600, 'Sine.easeInOut', true);
    cam.zoomTo(7, 2800, 'Sine.easeIn', true);
    await this.wait(1900);
    await this.fadeOut(900);
    this.vistas.forEach((v) => v.destroy());
    this.vistas = [];
  }

  // ================================================================ the workshop

  private buildLab(): { gorr: Actor; yara: Actor } {
    const cam = this.cameras.main;
    cam.setZoom(ZOOM).setBounds(0, 0, LAB_W, LAB_H);
    this.lab = this.w(this.add.image(0, 0, 'lab').setOrigin(0).setDepth(-1000));
    const put = (key: string, [x, y]: [number, number], block?: [number, number], anim?: string) => {
      const img = this.w(this.add.sprite(x, y, key, '0').setOrigin(0.5, 1).setDepth(y));
      img.setTint([0xffffff, 0xb4aca2, 0x7a736c, 0x4a4642][this.lightAt(x, y - img.height / 2)]);
      if (anim) img.play(anim);
      if (block) this.block(x, y, block[0], block[1]);
      return img;
    };
    put('g-bench', AT.bench, [70, 10], 'g-bench');
    put('g-engine', AT.engine, [44, 12], 'g-engine');
    put('g-tray', AT.tray, [10, 4], 'g-tray');
    put('g-cabinet', AT.cabinet, [24, 8]);
    put('g-stove', AT.stove, [20, 8], 'g-stove');
    put('g-cot', AT.cot, [30, 46]);
    put('g-desk', AT.desk, [26, 6]);

    const gorr = this.addActor('Gorr', ...AT.gorr, 'up');
    gorr.sprite.setTexture('gorr', '0').play('gorr-work');
    const yara = this.addActor('Yara', ...AT.yara, 'up');
    yara.sprite.setTexture('yara', '0').play('yara-draw');
    this.block(AT.yara[0], AT.yara[1], 14, 6);
    this.settle(gorr); this.settle(yara);
    cam.centerOn(AT.gorr[0] + 40, AT.gorr[1] - 10);
    return { gorr, yara };
  }

  /** One coughing fit. It ends in exactly one place, so a second fit can follow cleanly. */
  private cough(yara: Actor, then: 'draw' | 'idle' = 'draw'): Promise<void> {
    return new Promise((res) => {
      coughFit();
      yara.sprite.setTexture('yara', '2').play({ key: 'yara-cough', repeat: 0 });
      yara.sprite.once('animationcomplete-yara-cough', () => {
        yara.sprite.play(then === 'draw' ? 'yara-draw' : 'yara-idle');
        this.time.delayedCall(then === 'idle' ? 350 : 0, res);
      });
    });
  }

  private async run(): Promise<void> {
    await this.titan();
    await this.wait(500);
    await this.chapter('opening');

    const { gorr, yara } = this.buildLab();
    this.markBeat('lab');
    ambient('workshop');
    this.cameras.main.fadeIn(1600, 0, 0, 0);
    await this.caption('<span class="big">Doctor Gorr’s workshop. Midnight.</span>', 2600);

    await this.lines([
      { who: 'Gorr', text: 'Six stones, steady. And the seventh still won’t wake.', react: 'hm' },
      { who: 'Gorr', text: 'One more season. Maybe two.', react: 'sigh' },
    ]);
    this.hideBox();
    await this.cough(yara);
    this.face(gorr, 'down');
    await this.lines([
      { who: 'Gorr', text: 'Yara. It’s past midnight.' },
      { who: 'Yara', text: 'I’m not tired. I have to finish the trees.' },
      { who: 'Gorr', text: '...Five minutes. Then bed.' },
    ]);
    this.hideBox();

    await this.workshop(gorr, yara);
    await this.edwin(gorr, yara);
    await this.morning(gorr, yara);

    await this.caption('<span class="big">Three days later.</span>', 2800);
    await this.caption('Far from the plain, in the mining village of Millbrook, a man named Jonas was waking up.', 4200);
    this.scene.start('Field', { map: 'morning' });
  }

  /** Gorr walks his workshop; his thoughts explain the work. Ends when he talks to Yara. */
  private async workshop(gorr: Actor, yara: Actor): Promise<void> {
    const seen = new Set<string>();
    const needed = ['journal', 'engine', 'stones'];
    const where: Record<string, [number, number]> = { journal: [AT.bench[0], AT.bench[1] + 6], engine: AT.engine, stones: [AT.tray[0], AT.tray[1] + 6] };
    const goal = (): [number, number] => {
      const next = needed.find((n) => !seen.has(n));
      return next ? where[next] : [yara.sprite.x, yara.sprite.y];
    };
    const look = (id: string) => {
      seen.add(id);
      if (needed.every((n) => seen.has(n))) this.setObjective('Talk to Yara', goal);
    };

    this.addSpot({
      x: AT.bench[0], y: AT.bench[1] + 8, r: 26, verb: 'Read', label: 'your journal', once: true, marker: true,
      use: async () => {
        await this.note(
          '<b>Day 10,958</b><br><br>The dust is not dust. It is the ground giving up. Deep down, the life of this world is running out, the way heat runs out of a stone left in the snow.' +
          '<br><br>Shovels cannot fix that. But the life can be put back, all at once, everywhere.' +
          '<br><br>Seven stones, grown slowly from what is still alive down there. Set all seven in the Engine and turn it once, and the life goes back into the ground across all of Titan in a single breath.' +
          '<br><br>Six are ready. The seventh is slow.<br><br>Yara takes three spoons of medicine a day now.',
          '— G.',
        );
        await this.lines([{ who: 'Gorr', text: 'Thirty years of pages, and they all say one thing. It can still be saved.' }], { pan: false });
        look('journal');
      },
    });
    this.addSpot({
      x: AT.engine[0], y: AT.engine[1] + 4, r: 32, verb: 'Look at', label: 'the Engine', once: true, marker: true,
      use: async () => {
        await this.lines([
          { who: 'Gorr', text: 'The Engine. Only the model, of course. The real one stands out on the plain, as tall as a church.' },
          { who: 'Gorr', text: 'Seven sockets, one for each stone. Seven places where the ground is oldest.' },
          { who: 'Gorr', text: 'All seven stones, or nothing. With a wrong one in it, the ground wouldn’t drink. It would choke.' },
          { who: 'Gorr', text: 'Get it right, and the whole world turns green in one breath.' },
        ], { pan: false });
        look('engine');
      },
    });
    this.addSpot({
      x: AT.tray[0], y: AT.tray[1] + 6, r: 20, verb: 'Look at', label: 'the stones', once: true, marker: true,
      use: async () => {
        await this.lines([
          { who: 'Gorr', text: 'Six of them hum when I hold them. Warm, like something asleep.' },
          { who: 'Gorr', text: 'The seventh is still cold. You can’t hurry a stone. They grow, slowly, like pearls.' },
        ], { pan: false });
        look('stones');
      },
    });
    this.addSpot({
      x: AT.window[0], y: AT.window[1], r: 24, verb: 'Look out of', label: 'the window', once: true,
      use: () => this.lines([
        { who: 'Gorr', text: 'No stars again. There haven’t been any for six years.' },
        { who: 'Gorr', text: 'Yara was four the last time. She doesn’t remember them.' },
      ], { pan: false }),
    });
    this.addSpot({
      x: AT.cabinet[0], y: AT.cabinet[1] + 8, r: 20, verb: 'Look at', label: 'the medicine', once: true,
      use: () => this.lines([
        { who: 'Gorr', text: 'Her medicine. Last winter it was one spoon a day. Now it’s three.' },
        { who: 'Gorr', text: '...The bottle’s nearly empty again.', react: 'sigh' },
      ], { pan: false }),
    });
    this.addSpot({
      x: AT.stove[0], y: AT.stove[1] + 4, r: 20, verb: 'Warm your hands at', label: 'the stove', once: true,
      use: () => this.lines([{ who: 'Gorr', text: 'The last of the coal. Edwin will send more. Edwin always sends more.' }], { pan: false }),
    });
    this.addSpot({
      x: AT.yara[0], y: AT.yara[1], r: 26, verb: 'Talk to', label: 'Yara',
      use: async () => {
        if (!needed.every((n) => seen.has(n))) {
          await this.lines([
            { who: 'Yara', text: 'Not yet, Papa! It’s not ready. Go and do your work.' },
            { who: 'Gorr', text: 'Yes, ma’am.', react: 'laugh' },
          ], { pan: false });
          return;
        }
        this.stopRoam();
      },
    });

    await this.roam('Gorr', 'Go over your work: the journal, the Engine, the stones', goal);
    this.markersOff();

    // Yara's drawing.
    yara.sprite.stop().setTexture('yara', '4').play('yara-idle');
    this.faceToward(gorr, yara.sprite.x, yara.sprite.y);
    await this.lines([
      { who: 'Gorr', text: 'Let me see these trees.' },
      { who: 'Yara', text: 'It isn’t finished. Don’t laugh.' },
    ]);
    this.hideBox();
    await this.note('<i>A drawing in green crayon. A wide field, one tree, and a girl lying in the grass with no mask on. Above her, the sky is full of small yellow dots.</i>');
    await this.lines([
      { who: 'Yara', text: 'Those are stars. You said there used to be stars.' },
      { who: 'Yara', text: 'Is it true? Grass you can lie down in? Air that doesn’t hurt?' },
    ]);
    const pick = await this.choose({ who: 'Yara', text: 'Will I see it?' }, ['You will. I promise.', 'I’m trying, Yara. Every day.']);
    if (pick === 0) {
      await this.lines([
        { who: 'Gorr', text: 'You will. I promise.' },
        { who: 'Yara', text: 'Then I’ll put in more stars.', react: 'laugh' },
      ]);
    } else {
      await this.lines([
        { who: 'Gorr', text: 'I’m trying. Every single day.' },
        { who: 'Yara', text: 'I know. You look tired, Papa.' },
      ]);
    }
    this.flags().promised = pick === 0;
  }

  private markersOff(): void {
    for (const s of [...this.spots]) this.removeSpot(s);
  }

  /** Edwin Hale comes in from the dark with the council's news and a stone. */
  private async edwin(gorr: Actor, yara: Actor): Promise<void> {
    this.markBeat('edwin');
    this.hideBox();
    for (let i = 0; i < 3; i++) { sfx('thud'); await this.wait(280); }
    await this.wait(300);
    this.face(gorr, 'down');
    yara.sprite.stop().setTexture('yara-walk', '0');
    this.face(yara, 'right');

    const edwin = this.addActor('Edwin', AT.door[0], AT.door[1], 'up');
    edwin.sprite.setAlpha(0);
    this.tweens.add({ targets: edwin.sprite, alpha: 1, duration: 500 });
    this.cameras.main.stopFollow();
    this.cameras.main.pan(AT.edwinStop[0] - 20, AT.edwinStop[1], 1400, 'Sine.easeInOut', true);
    await this.walkTo(edwin, AT.edwinStop);
    this.faceToward(edwin, gorr.sprite.x, gorr.sprite.y);
    this.faceToward(gorr, edwin.sprite.x, edwin.sprite.y);

    await this.lines([
      { who: 'Edwin', text: 'Gorr. Forgive the hour. I saw your lamp from the road.' },
      { who: 'Gorr', text: 'Edwin. Shut the door, you’re letting the dust in.' },
      { who: 'Edwin', text: 'Good evening, Yara.' },
      { who: 'Yara', text: 'Hello, Mister Hale.' },
      { who: 'Edwin', text: 'The council met tonight. I’ll be plain with you. They’re done waiting.', react: 'sigh' },
      { who: 'Edwin', text: 'Thirty years of their money, and all they’ve seen is a lamp in a window.' },
      { who: 'Gorr', text: 'They’ve seen six stones.' },
      { who: 'Edwin', text: 'They’ve seen six rocks that glow. On Friday they vote to shut you down and sell the Engine for scrap.' },
      { who: 'Gorr', text: 'Then they’re fools. Give me one more season, and the seventh stone will—' },
      { who: 'Edwin', text: 'You don’t have a season. You have three days.' },
      { who: 'Edwin', text: 'So I brought you this.' },
    ]);
    this.hideBox();

    // The box goes on the bench, and opens.
    await this.walkTo(edwin, [AT.box[0] + 6, AT.box[1] + 26]);
    this.face(edwin, 'up');
    this.haleBox = this.w(this.add.image(AT.box[0], AT.box[1], 'g-box', '0').setOrigin(0.5, 1).setDepth(AT.bench[1] + 1));
    sfx('set-down');
    await this.wait(600);
    this.haleBox.setFrame('1');
    sfx('box-open');
    const glow = this.w(this.add.circle(AT.box[0], AT.box[1] - 2, 16, 0xc8b0ff, 0.18).setDepth(AT.bench[1] + 2).setBlendMode(Phaser.BlendModes.ADD));
    this.tweens.add({ targets: glow, alpha: { from: 0.12, to: 0.3 }, duration: 600, yoyo: true, repeat: -1 });
    this.faceToward(gorr, AT.box[0], AT.box[1]);
    this.face(edwin, 'left');

    await this.lines([
      { who: 'Edwin', text: 'From the deep seam under the Hale works. Stronger than all six of yours put together.' },
      { who: 'Gorr', text: 'That’s too bright. Who tested it?', react: 'hm' },
      { who: 'Edwin', text: '...It’s been tested. By people I trust.' },
      { who: 'Gorr', text: 'Stones aren’t dug up, Edwin. They’re grown. I don’t know what this is.' },
      { who: 'Edwin', text: 'It’s the seventh stone. It’s Yara breathing clean air by spring.' },
      { who: 'Gorr', text: 'Don’t. Don’t use her.' },
    ]);
    const keep = await this.choose({ who: 'Edwin', text: 'Then at least keep it. Just in case.' }, ['Leave it. I won’t use it.', 'Take it with you, Edwin.']);
    if (keep === 0) {
      await this.lines([{ who: 'Gorr', text: 'Leave it. I won’t use it.' }, { who: 'Edwin', text: 'Of course not.' }]);
    } else {
      await this.lines([
        { who: 'Gorr', text: 'Take it with you.' },
        { who: 'Edwin', text: 'I’ll leave it all the same. You can throw it in the river, if you can find one.' },
      ]);
    }
    await this.say({ who: 'Edwin', text: 'Three days, old friend. Turn it, or lose it forever.' });
    this.hideBox();
    await this.walkTo(edwin, [AT.edwinStop[0], AT.edwinStop[1] + 30]);
    this.faceToward(edwin, yara.sprite.x, yara.sprite.y);
    await this.wait(500);
    await this.lines([
      { who: 'Edwin', text: '...Goodnight, Yara.' },
      { who: 'Yara', text: 'Goodnight, Mister Hale.' },
    ]);
    this.hideBox();
    react('Edwin', 'sigh');
    this.tweens.add({ targets: edwin.sprite, alpha: 0, duration: 700, delay: 500 });
    await this.walkTo(edwin, [AT.door[0], AT.door[1] - 4]);
    edwin.sprite.setVisible(false);
    sfx('thud');
    await this.wait(700);
  }

  /** The bad night, and the choice in the grey morning. */
  private async morning(gorr: Actor, yara: Actor): Promise<void> {
    this.markBeat('engine');
    this.face(yara, 'right');
    await this.cough(yara, 'idle');
    await this.cough(yara, 'idle');
    await this.say({ who: 'Gorr', text: 'Yara? Yara. Here, sit up. Slow breaths.', react: 'gasp' });
    this.hideBox();
    await this.walkTo(gorr, [AT.yara[0] + 18, AT.yara[1] - 4]);
    this.face(gorr, 'left');
    await this.fadeOut(1400);
    ambient('wind');
    await this.lines([
      { text: 'That night Yara coughed until morning. Gorr sat with her, held her hand, and counted every breath.', mood: 'tender' },
      { text: 'When the grey light came, the medicine bottle was empty.', mood: 'grave' },
    ]);
    this.hideBox();

    // Morning: Yara asleep at last, Gorr alone with Edwin's box.
    yara.sprite.setVisible(false);
    this.lab?.setTint(0xc4c8d4);
    gorr.sprite.setPosition(AT.box[0] + 2, AT.bench[1] + 16);
    this.face(gorr, 'up');
    this.settle(gorr);
    const cam = this.cameras.main;
    cam.centerOn(gorr.sprite.x + 30, gorr.sprite.y - 10);
    cam.fadeIn(1800, 0, 0, 0);
    await this.wait(1600);
    await this.say({ who: 'Gorr', text: 'Thirty years. And at the end of it, a stone I didn’t grow.', react: 'sigh' });
    const choice = await this.choose({ who: 'Gorr', text: 'If I wait, she may never see the spring.' }, ['Set Edwin’s stone in the Engine', 'Wait for your own stone']);
    if (choice === 1) {
      react('Yara', 'cough');
      await this.say({ text: 'From the cot came a small, dry cough.', mood: 'grave' });
      react('Yara', 'breath');
      await this.wait(900);
      await this.say({ who: 'Gorr', text: '...No. No more waiting.' });
    }
    this.hideBox();

    // He carries the stone to the model and sets it in the last socket.
    this.haleBox?.setFrame('0');
    sfx('pickup');
    await this.walkTo(gorr, [AT.engine[0] - 16, AT.engine[1] - 30]);
    this.face(gorr, 'down');
    await this.wait(400);
    const x = AT.engine[0] - 28 + 12.4, y = AT.engine[1] - 52 + 13.9;
    const lit = this.w(this.add.circle(x, y, 1.6, 0xf0e8ff).setDepth(AT.engine[1] + 2));
    const halo = this.w(this.add.circle(x, y, 7, 0xc8b0ff, 0.5).setDepth(AT.engine[1] + 2).setBlendMode(Phaser.BlendModes.ADD));
    this.tweens.add({ targets: halo, scale: { from: 0.6, to: 1.4 }, alpha: { from: 0.6, to: 0.2 }, duration: 520, yoyo: true, repeat: -1 });
    void lit;
    sfx('stone-set');
    this.cameras.main.shake(300, 0.002);
    this.time.delayedCall(1400, () => sfx('engine-wake'));
    await this.lines([
      { who: 'Gorr', text: 'Seven.' },
      { who: 'Gorr', text: 'Forgive me, Yara. If this is wrong, the wrong is mine.' },
    ]);
    this.hideBox();
    await this.note(
      'Edwin,<br><br>Tell the council they will have their day. We turn the Engine in three days, at noon.<br><br>Bring your men. And bring whatever papers came with that stone.',
      '— Gorr',
    );
    await this.fadeOut(1600);
    ambient('none');
    this.hideBox();
  }
}
