import Phaser from 'phaser';
import { clearUI, el, ICON, mount, sheet, unmount } from '../ui/ui';

interface Line { who?: 'Torin' | 'Obren' | 'Leoric'; text: string; auto?: number }

const SPEAKER: Record<string, string> = {
  Torin: '#9fb3c4',
  Obren: '#d1b26a',
  Leoric: '#a9c0a1',
};

/**
 * Story Mode. Right now it holds the opening of the Prologue:
 * the underground workstation minutes before the Sevenfold Collapse.
 */
export class StoryScene extends Phaser.Scene {
  private dialogue?: HTMLElement;
  private advance?: () => void;
  private menuOpen = false;
  private closeMenu?: () => void;
  private torin!: Phaser.GameObjects.Sprite;
  private obren!: Phaser.GameObjects.Sprite;
  private leoric!: Phaser.GameObjects.Sprite;
  private lanterns: Phaser.GameObjects.Sprite[] = [];
  private quaking = false;
  private dust: { img: Phaser.GameObjects.Image; baseX: number; speed: number; phase: number }[] = [];
  private onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') { e.preventDefault(); this.toggleMenu(); }
  };

  constructor() { super('Story'); }

  create(): void {
    clearUI();
    this.menuOpen = false;
    this.quaking = false;
    this.lanterns = [];
    this.cameras.main.fadeIn(1200, 11, 12, 14);

    this.buildScene();
    this.buildHud();

    window.addEventListener('keydown', this.onKey);
    this.events.once('shutdown', () => window.removeEventListener('keydown', this.onKey));

    const next = () => { if (!this.menuOpen) this.advance?.(); };
    this.input.keyboard!.on('keydown-SPACE', next);
    this.input.keyboard!.on('keydown-ENTER', next);
    this.input.on('pointerdown', next);

    this.run();
  }

  // ---------- The scene ----------

  private buildScene(): void {
    const { posts, glints } = this.registry.get('mine') as { posts: number[]; glints: [number, number][] };
    this.add.image(0, 0, 'mine').setOrigin(0).setDepth(-1000);

    // Lanterns hang from the beam next to each post, with a flat light pool on the floor.
    for (const px of posts) {
      const pool = this.add.image(px + 18, 142, 'pool-a').setDepth(-900);
      this.time.addEvent({
        delay: 180, loop: true,
        callback: () => { if (Math.random() < 0.35) pool.setTexture(pool.texture.key === 'pool-a' ? 'pool-b' : 'pool-a'); },
      });
      const l = this.add.sprite(px + 18, 34, 'lantern', '0').setOrigin(0.5, 0).setDepth(-500);
      l.play({ key: 'lantern-flicker', startFrame: Math.floor(Math.random() * 4) });
      this.lanterns.push(l);
    }

    // Glints on the strange ore. Each one blinks on its own rhythm.
    const picks = Phaser.Utils.Array.Shuffle(glints.slice()).slice(0, 9);
    for (const [gx, gy] of picks) {
      const g = this.add.image(gx, gy, 'twinkle', '0').setDepth(-800).setAlpha(0);
      this.time.addEvent({
        delay: Phaser.Math.Between(900, 2600), loop: true, startAt: Phaser.Math.Between(0, 800),
        callback: () => {
          this.tweens.add({ targets: g, alpha: { from: 1, to: 0 }, duration: 380, ease: 'Stepped', easeParams: [3] });
          g.setFrame(Math.random() < 0.5 ? '0' : '1');
        },
      });
    }

    // Props.
    this.add.image(468, 272, 'cart').setOrigin(0).setDepth(302);
    this.add.image(548, 132, 'crate').setOrigin(0).setDepth(152);
    this.add.image(560, 146, 'crate').setOrigin(0).setDepth(166);
    this.add.image(538, 152, 'sack').setOrigin(0).setDepth(168);
    this.add.image(40, 196, 'bench').setOrigin(0).setDepth(226);

    // The three of them.
    this.leoric = this.add.sprite(70, 210, 'leoric', '1').setOrigin(0.5, 1).setDepth(210);
    this.leoric.play('leoric-work');
    this.obren = this.add.sprite(262, 214, 'obren', '0').setOrigin(0.5, 1).setDepth(214);
    this.obren.play('obren-idle');
    this.torin = this.add.sprite(404, 148, 'torin', '0').setOrigin(0.5, 1).setDepth(146);
    this.torin.play('torin-mine');
    this.torin.on('animationupdate', (_a: unknown, frame: Phaser.Animations.AnimationFrame) => {
      if (frame.textureFrame === '1') this.chips(404, 109);
    });

    // Floating dust in the lantern light.
    this.dust = [];
    for (let i = 0; i < 28; i++) {
      const img = this.add.image(Phaser.Math.Between(0, 640), Phaser.Math.Between(40, 340), 'dust').setAlpha(0.35).setDepth(900);
      this.dust.push({ img, baseX: img.x, speed: Phaser.Math.FloatBetween(0.004, 0.012), phase: Math.random() * 6 });
    }
  }

  update(t: number, dt: number): void {
    for (const d of this.dust) {
      d.img.y -= dt * d.speed;
      if (d.img.y < 30) d.img.y = 350;
      d.img.x = Math.round(d.baseX + Math.sin(t * 0.0006 + d.phase) * 6);
    }
  }

  private chips(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      const c = this.add.image(x + Phaser.Math.Between(-3, 3), y, 'chip', String(Phaser.Math.Between(0, 2))).setDepth(950);
      const dx = Phaser.Math.Between(-14, 14);
      this.tweens.add({ targets: c, x: c.x + dx, duration: 420, ease: 'Linear' });
      this.tweens.add({
        targets: c, y: y + Phaser.Math.Between(20, 34), duration: 420, ease: 'Quad.In',
        onComplete: () => this.tweens.add({ targets: c, alpha: 0, duration: 600, delay: 300, onComplete: () => c.destroy() }),
      });
    }
  }

  private buildHud(): void {
    const hud = el('div', 'hud');
    hud.innerHTML = `<span class="pill"><span class="dot"></span>Story Mode · Prologue</span>`;
    const menuBtn = el('button', 'pill interactive', '<span class="key">Esc</span> Menu');
    menuBtn.style.cursor = 'pointer';
    menuBtn.style.font = 'inherit';
    menuBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    menuBtn.addEventListener('click', () => this.toggleMenu());
    hud.appendChild(menuBtn);
    mount(hud);
  }

  // ---------- The script ----------

  private async run(): Promise<void> {
    await this.wait(900);
    const chapter = mount(el('div', 'chapter',
      '<div class="eyebrow">Prologue</div><h1>The Last Three Days</h1><div class="rule"></div>'));
    await this.wait(3200);
    unmount(chapter, 600);
    await this.wait(900);

    const opening: Line[] = [
      { text: 'Titan. Year 412 of the Long Smog. Up there, the sky had been grey for as long as the children could remember.' },
      { text: 'Down here, nine hours into a shift, the dust was at least honest.' },
      { who: 'Obren', text: 'Torin. Come and look at this. The vein is... humming.' },
      { who: 'Torin', text: 'Everything hums after nine hours down here, Ob. One more seam, then we go home. Hanna’s making stew.' },
      { who: 'Leoric', text: 'Ob’s right. That’s not ore. That reads like one of Gorrath Vey’s test sites.' },
      { who: 'Obren', text: 'Vey? The madman building stones to fix the sky?' },
      { who: 'Leoric', text: 'Hush. ...Do you feel that?' },
    ];
    for (const line of opening) await this.say(line);

    await this.quake();

    await this.caption('Far above them, Gorrath Vey’s Sevenfold Engine had just broken apart.', 3800);
    await this.caption('In a single breath, the world they knew was gone.', 3400);
    await this.caption('<span style="font-size:1.5em;font-weight:600;color:#efe6d2">Three days later.</span>', 3000);
    this.endCard();
  }

  private async quake(): Promise<void> {
    this.quaking = true;
    this.torin.stop().setFrame('2');
    this.obren.stop().setFrame('3');
    this.leoric.stop().setFrame('1');
    this.lanterns.forEach((l) => l.play('lantern-swing'));
    this.cameras.main.shake(2600, 0.003);
    const debris = this.time.addEvent({ delay: 70, repeat: 70, callback: () => this.dropRock() });

    await this.say({ who: 'Torin', text: 'Down! Everyone down!', auto: 1500 });
    this.cameras.main.shake(2200, 0.007);
    await this.wait(1300);

    const flash = this.add.rectangle(320, 180, 640, 360, 0xefe6d2).setAlpha(0).setDepth(2000);
    this.tweens.add({ targets: flash, alpha: 0.85, duration: 140, yoyo: true, hold: 90 });
    await this.wait(700);
    debris.remove();
    this.hideDialogue();
    this.cameras.main.fadeOut(900, 0, 0, 0);
    await this.wait(1600);
    this.quaking = false;
  }

  private dropRock(): void {
    if (!this.quaking) return;
    const x = Phaser.Math.Between(10, 630);
    const floorY = Phaser.Math.Between(128, 340);
    const r = this.add.image(x, 22, 'rock', String(Phaser.Math.Between(0, 1))).setDepth(floorY);
    this.tweens.add({ targets: r, y: floorY, duration: 260 + (floorY - 22) * 1.4, ease: 'Quad.In' });
    if (Math.random() < 0.5) {
      const d = this.add.image(x, 22, 'dust').setAlpha(0.6).setDepth(960);
      this.tweens.add({ targets: d, y: 60 + Math.random() * 120, alpha: 0, duration: 1400, onComplete: () => d.destroy() });
    }
  }

  // ---------- Helpers ----------

  private wait(ms: number): Promise<void> {
    return new Promise((res) => this.time.delayedCall(ms, res));
  }

  /** Shows one line in the dialogue card with a typewriter effect. Resolves when the player moves on. */
  private say(line: Line): Promise<void> {
    return new Promise((resolve) => {
      if (!this.dialogue) {
        this.dialogue = mount(el('div', 'dialogue interactive'));
        this.dialogue.addEventListener('pointerdown', (e) => e.stopPropagation());
        this.dialogue.addEventListener('click', () => { if (!this.menuOpen) this.advance?.(); });
      }
      const box = this.dialogue;
      const who = line.who ? `<span class="who" style="color:${SPEAKER[line.who]}">${line.who}</span>` : '';
      box.innerHTML = `${who}<div class="text${line.who ? '' : ' narration'}"></div>
        <div class="next"><span class="key">Space</span>Continue</div>`;
      const textEl = box.querySelector<HTMLDivElement>('.text')!;
      let shown = 0;
      let typing = true;
      const typer = this.time.addEvent({
        delay: 24, repeat: line.text.length - 1,
        callback: () => {
          shown++;
          textEl.textContent = line.text.slice(0, shown);
          if (shown >= line.text.length) typing = false;
        },
      });
      const finish = () => {
        this.advance = undefined;
        resolve();
      };
      this.advance = () => {
        if (typing) {
          typer.remove();
          textEl.textContent = line.text;
          typing = false;
        } else finish();
      };
      if (line.auto) this.time.delayedCall(line.auto, () => { if (this.advance) finish(); });
    });
  }

  private hideDialogue(): void {
    unmount(this.dialogue, 300);
    this.dialogue = undefined;
    this.advance = undefined;
  }

  private async caption(html: string, ms: number): Promise<void> {
    const c = mount(el('div', 'caption', html));
    await this.wait(ms);
    unmount(c, 600);
    await this.wait(700);
  }

  private endCard(): void {
    const scrim = mount(el('div', 'scrim'));
    scrim.style.background = 'transparent';
    const card = el('div', 'sheet end-card');
    card.innerHTML = `
      <div class="eyebrow" style="font-size:.68em;letter-spacing:.16em;text-transform:uppercase;color:var(--faint);font-weight:600">End of this build</div>
      <h3>The way up comes next</h3>
      <p>In the next build, Torin climbs out of the mine and walks home through what is left of his village.</p>
      <div class="buttons"><button class="btn">Back to title</button><button class="btn primary">Replay prologue</button></div>`;
    mount(card);
    const [toTitle, replay] = card.querySelectorAll('button');
    toTitle.addEventListener('click', () => this.scene.start('Title', { quick: true }));
    replay.addEventListener('click', () => this.scene.restart());
  }

  private toggleMenu(): void {
    if (this.menuOpen) { this.closeMenu?.(); return; }
    this.menuOpen = true;
    this.scene.pause();
    this.closeMenu = sheet(
      'Modes',
      'Titan begins with the story. The other modes open as we build them.',
      [
        [
          { label: 'Story Mode', note: 'Prologue · The Last Three Days', icon: ICON.book, tint: '#56703f', active: true, onSelect: () => this.closeMenu?.() },
          { label: 'Co-op Expeditions', note: 'Play with up to 3 friends · Phase 10', icon: ICON.people, tint: '#3e4a56', locked: true },
          { label: 'Haven', note: 'The social town · Phase 10', icon: ICON.home, tint: '#4f4636', locked: true },
          { label: 'Border War', note: 'Clans fight for territory · Phase 11', icon: ICON.flag, tint: '#5a3a36', locked: true },
        ],
        [
          { label: 'Resume', icon: ICON.play, tint: '#2f3338', onSelect: () => this.closeMenu?.() },
          { label: 'Back to title', icon: ICON.back, tint: '#2f3338', onSelect: () => { this.closeMenu?.(); this.scene.start('Title', { quick: true }); } },
        ],
      ],
      () => {
        this.menuOpen = false;
        this.closeMenu = undefined;
        if (this.scene.isPaused()) this.scene.resume();
      },
    );
  }
}
