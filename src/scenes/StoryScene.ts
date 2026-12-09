import Phaser from 'phaser';
import { clearUI, el, ICON, mount, sheet, unmount } from '../ui/ui';
import { DIRS, WALK_FRAMES, type Dir } from '../art/cast';

type Speaker = 'Torin' | 'Obren' | 'Leoric';
interface Line { who?: Speaker; text: string; auto?: number }

/** World zoom: the camera sits close to the characters, like a classic RPG. */
const ZOOM = 2;

/** Dialogue layout, in 640x360 game pixels. Art is drawn at half size and shown at 2x. */
const BOX = { x: 150, y: 252, w: 484, h: 104 };
const PORTRAIT_POS = { x: 2, y: 360 };
const PLATE = { x: 16, y: 330, w: 108, h: 24 };

/** Walking speed in world pixels per second, and how close Torin must be to talk. */
const WALK_SPEED = 64;
const TALK_RANGE = 38;

/**
 * Story Mode. Right now it holds the opening of the Prologue:
 * the underground workstation minutes before the Sevenfold Collapse.
 */
export class StoryScene extends Phaser.Scene {
  private world!: Phaser.GameObjects.Layer;
  private ui!: Phaser.GameObjects.Layer;
  private cast!: Record<Speaker, Phaser.GameObjects.Sprite>;
  private lanterns: Phaser.GameObjects.Sprite[] = [];
  private dust: { img: Phaser.GameObjects.Image; baseX: number; speed: number; phase: number }[] = [];

  // Dialogue parts.
  private box!: Phaser.GameObjects.Image;
  private portrait!: Phaser.GameObjects.Image;
  private plate!: Phaser.GameObjects.Image;
  private nextArrow!: Phaser.GameObjects.Image;
  private textEl?: HTMLElement;
  private nameEl?: HTMLElement;
  private speaking: Speaker | null = null;
  private talking = false;

  private advance?: () => void;
  private menuOpen = false;
  private closeMenu?: () => void;
  private quaking = false;

  // Walking.
  private control = false;
  private facing: Dir = 'down';
  private keys!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key[]>;
  private blocks: Phaser.Geom.Rectangle[] = [];
  private wallBottom: (x: number) => number = () => 130;
  private hint?: HTMLElement;
  private nearObren = false;
  private onTalk?: () => void;

  private onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') { e.preventDefault(); this.toggleMenu(); }
  };

  constructor() { super('Story'); }

  create(): void {
    clearUI();
    this.menuOpen = false;
    this.quaking = false;
    this.lanterns = [];
    this.dust = [];
    this.speaking = null;
    this.control = false;
    this.nearObren = false;
    this.onTalk = undefined;

    // Two cameras: the world camera zooms and shakes; the UI camera stays still.
    this.world = this.add.layer();
    this.ui = this.add.layer().setDepth(10);
    const cam = this.cameras.main;
    cam.setZoom(ZOOM).setBounds(0, 0, 640, 360).centerOn(404, 138);
    cam.ignore(this.ui);
    const uiCam = this.cameras.add(0, 0, 640, 360);
    uiCam.ignore(this.world);
    cam.fadeIn(1200, 11, 12, 14);

    this.buildScene();
    this.buildDialogue();
    this.buildHud();

    window.addEventListener('keydown', this.onKey);
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', this.onKey);
      this.textEl = undefined;
      this.nameEl = undefined;
    });

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      up: [kb.addKey(K.UP), kb.addKey(K.W)], down: [kb.addKey(K.DOWN), kb.addKey(K.S)],
      left: [kb.addKey(K.LEFT), kb.addKey(K.A)], right: [kb.addKey(K.RIGHT), kb.addKey(K.D)],
    };
    const next = () => {
      if (this.menuOpen) return;
      if (this.control) { if (this.nearObren) this.onTalk?.(); return; }
      this.advance?.();
    };
    this.input.keyboard!.on('keydown-SPACE', next);
    this.input.keyboard!.on('keydown-ENTER', next);
    this.input.on('pointerdown', next);

    this.run();
  }

  update(t: number, dt: number): void {
    if (this.control && !this.menuOpen) this.walk(dt);
    for (const d of this.dust) {
      d.img.y -= dt * d.speed;
      if (d.img.y < 30) d.img.y = 350;
      d.img.x = Math.round(d.baseX + Math.sin(t * 0.0006 + d.phase) * 6);
    }
  }

  private w<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.world.add(obj);
    return obj;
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
      // Only the lower part of a prop blocks feet, so Torin can stand just behind it.
      this.blocks.push(new Phaser.Geom.Rectangle(img.x + 1, img.y + top, img.width - 2, img.height - top));
      return img;
    };
    this.blocks = [];
    solid(this.w(this.add.image(468, 272, 'cart').setOrigin(0).setDepth(302)), 10);
    solid(this.w(this.add.image(548, 132, 'crate').setOrigin(0).setDepth(152)));
    solid(this.w(this.add.image(560, 146, 'crate').setOrigin(0).setDepth(166)));
    solid(this.w(this.add.image(538, 152, 'sack').setOrigin(0).setDepth(168)));
    solid(this.w(this.add.image(180, 198, 'bench').setOrigin(0).setDepth(228)), 8);
    this.blocks.push(new Phaser.Geom.Rectangle(431, 126, 43, 16)); // coal heap
    this.blocks.push(new Phaser.Geom.Rectangle(200, 204, 24, 12)); // Leoric
    this.blocks.push(new Phaser.Geom.Rectangle(302, 204, 33, 13)); // Obren

    const leoric = this.w(this.add.sprite(212, 214, 'leoric', '1').setOrigin(0.5, 1).setDepth(214));
    leoric.play('leoric-work');
    const obren = this.w(this.add.sprite(318, 214, 'obren', '0').setOrigin(0.5, 1).setDepth(214));
    obren.play('obren-idle');
    const torin = this.w(this.add.sprite(404, 152, 'torin', '0').setOrigin(0.5, 1).setDepth(152));
    torin.play('torin-mine');
    torin.on('animationupdate', (a: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (a.key === 'torin-mine' && frame.textureFrame === '1') this.chips(404, 106);
    });
    this.cast = { Torin: torin, Obren: obren, Leoric: leoric };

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

  /** Moves the camera so the speaker sits in the open space above the dialogue box. */
  private focus(who: Speaker, ms = 900): void {
    const s = this.cast[who];
    this.cameras.main.stopFollow();
    this.cameras.main.pan(s.x, s.y + 10, ms, 'Sine.easeInOut', true);
  }

  // ---------- Dialogue box ----------

  private buildDialogue(): void {
    const ui = <T extends Phaser.GameObjects.GameObject>(o: T) => { this.ui.add(o); return o; };
    this.box = ui(this.add.image(BOX.x, BOX.y, 'dlg-box').setOrigin(0).setScale(2).setVisible(false));
    this.portrait = ui(this.add.image(PORTRAIT_POS.x, PORTRAIT_POS.y, 'portrait-torin', '0').setOrigin(0, 1).setScale(2).setVisible(false));
    this.plate = ui(this.add.image(PLATE.x, PLATE.y, 'dlg-plate').setOrigin(0).setScale(2).setVisible(false));
    this.nextArrow = ui(this.add.image(BOX.x + BOX.w - 24, BOX.y + BOX.h - 16, 'dlg-next').setScale(2).setVisible(false));
    this.tweens.add({ targets: this.nextArrow, y: '+=2', duration: 420, yoyo: true, repeat: -1, ease: 'Stepped', easeParams: [2] });

    // The mouth moves while a line types; the eyes blink now and then.
    this.time.addEvent({
      delay: 110, loop: true,
      callback: () => {
        if (!this.speaking || this.portrait.frame.name === '2') return;
        this.portrait.setFrame(this.talking && this.portrait.frame.name === '0' ? '1' : '0');
      },
    });
    this.time.addEvent({
      delay: 2600, loop: true,
      callback: () => {
        if (!this.speaking) return;
        this.portrait.setFrame('2');
        this.time.delayedCall(130, () => { if (this.speaking) this.portrait.setFrame('0'); });
      },
    });
  }

  private showBox(who?: Speaker): void {
    this.box.setVisible(true);
    const withFace = !!who;
    this.portrait.setVisible(withFace);
    this.plate.setVisible(withFace);
    if (who) this.portrait.setTexture(`portrait-${who.toLowerCase()}`, '0');
    this.speaking = who ?? null;

    if (!this.textEl) {
      this.textEl = mount(el('div', 'dlg-text'), false);
      this.nameEl = mount(el('div', 'dlg-name'), false);
      Object.assign(this.nameEl.style, {
        left: `${(PLATE.x / 640) * 100}%`, top: `${(PLATE.y / 360) * 100}%`,
        width: `${(PLATE.w / 640) * 100}%`, height: `${(PLATE.h / 360) * 100}%`,
      });
    }
    const left = withFace ? 216 : BOX.x + 28;
    Object.assign(this.textEl.style, {
      left: `${(left / 640) * 100}%`,
      top: `${((BOX.y + 16) / 360) * 100}%`,
      width: `${((BOX.x + BOX.w - 34 - left) / 640) * 100}%`,
    });
    this.textEl.classList.toggle('narration', !withFace);
    this.nameEl!.textContent = who ?? '';
    this.nameEl!.style.display = withFace ? 'flex' : 'none';
  }

  private hideBox(): void {
    this.box.setVisible(false);
    this.portrait.setVisible(false);
    this.plate.setVisible(false);
    this.nextArrow.setVisible(false);
    this.speaking = null;
    this.textEl?.remove();
    this.nameEl?.remove();
    this.textEl = undefined;
    this.nameEl = undefined;
    this.advance = undefined;
  }

  /** Shows one line with a typewriter effect. Resolves when the player moves on. */
  private say(line: Line): Promise<void> {
    return new Promise((resolve) => {
      this.showBox(line.who);
      if (line.who && !this.quaking) this.focus(line.who);
      const textEl = this.textEl!;
      textEl.textContent = '';
      this.nextArrow.setVisible(false);
      let shown = 0;
      this.talking = true;
      const done = () => {
        this.talking = false;
        textEl.textContent = line.text;
        this.nextArrow.setVisible(true);
        if (this.speaking) this.portrait.setFrame('0');
      };
      const typer = this.time.addEvent({
        delay: 26, repeat: line.text.length - 1,
        callback: () => {
          shown++;
          textEl.textContent = line.text.slice(0, shown);
          if (shown >= line.text.length) done();
        },
      });
      const finish = () => { this.advance = undefined; resolve(); };
      this.advance = () => {
        if (this.talking) { typer.remove(); done(); } else finish();
      };
      if (line.auto) this.time.delayedCall(line.auto, () => { if (this.advance) finish(); });
    });
  }

  // ---------- HUD and menu ----------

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

  // ---------- The script ----------

  private async run(): Promise<void> {
    await this.wait(900);
    const chapter = mount(el('div', 'chapter',
      '<div class="eyebrow">Prologue</div><h1>The Last Three Days</h1><div class="rule"></div>'));
    await this.wait(3200);
    unmount(chapter, 600);
    await this.wait(700);

    const opening: Line[] = [
      { text: 'Titan. Year 412 of the Long Smog. Up there, the sky had been grey for as long as the children could remember.' },
      { text: 'Down here, nine hours into a shift, the dust was at least honest.' },
      { who: 'Obren', text: 'Torin. Come and look at this. The vein is... humming.' },
      { who: 'Torin', text: 'Everything hums after nine hours down here, Ob. One more seam, then we go home. Hanna’s making stew.' },
      { who: 'Obren', text: 'Just come here. Please.' },
    ];
    for (const line of opening) await this.say(line);

    // The player walks Torin over to Obren.
    this.hideBox();
    await this.walkToObren();

    const rest: Line[] = [
      { who: 'Torin', text: 'All right, all right. What am I looking at?' },
      { who: 'Leoric', text: 'Ob’s right. That’s not ore. That reads like one of Gorrath Vey’s test sites.' },
      { who: 'Obren', text: 'Vey? The madman building stones to fix the sky?' },
      { who: 'Leoric', text: 'Hush. ...Do you feel that?' },
    ];
    for (const line of rest) await this.say(line);

    await this.quake();

    await this.caption('Far above them, Gorrath Vey’s Sevenfold Engine had just broken apart.', 3800);
    await this.caption('In a single breath, the world they knew was gone.', 3400);
    await this.caption('<span style="font-size:1.5em;font-weight:600;color:#efe6d2">Three days later.</span>', 3000);
    this.endCard();
  }

  private async quake(): Promise<void> {
    this.quaking = true;
    this.cast.Torin.stop().setTexture('torin-walk', String(WALK_FRAMES * DIRS.length + DIRS.indexOf('down')));
    this.cast.Obren.stop().setFrame('3');
    this.cast.Leoric.stop().setFrame('1');
    this.lanterns.forEach((l) => l.play('lantern-swing'));
    const cam = this.cameras.main;
    // Pull back to show the whole mine shaking.
    cam.pan(320, 180, 900, 'Sine.easeInOut', true);
    cam.zoomTo(1, 900, 'Sine.easeInOut', true);
    cam.shake(2800, 0.004);
    const debris = this.time.addEvent({ delay: 70, repeat: 70, callback: () => this.dropRock() });

    await this.say({ who: 'Torin', text: 'Down! Everyone down!', auto: 1600 });
    cam.shake(2200, 0.008);
    await this.wait(1300);

    const flash = this.w(this.add.rectangle(320, 180, 640, 360, 0xefe6d2).setAlpha(0).setDepth(2000));
    this.tweens.add({ targets: flash, alpha: 0.85, duration: 140, yoyo: true, hold: 90 });
    await this.wait(700);
    debris.remove();
    this.hideBox();
    cam.fadeOut(900, 0, 0, 0);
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

  // ---------- Walking ----------

  /** Hands Torin to the player until they walk up to Obren and talk to him. */
  private walkToObren(): Promise<void> {
    const torin = this.cast.Torin;
    torin.stop();
    this.face('down');
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.startFollow(torin, true, 0.12, 0.12, 0, 14);
    this.hint = mount(el('div', 'hint',
      '<span class="key">W</span><span class="key">A</span><span class="key">S</span><span class="key">D</span> or arrows to walk' +
      '<span class="sep"></span>Walk over to Obren'), false);
    this.control = true;
    return new Promise((resolve) => {
      this.onTalk = () => {
        this.control = false;
        this.onTalk = undefined;
        this.hint?.remove();
        this.hint = undefined;
        this.nearObren = false;
        torin.stop();
        // Turn to face Obren.
        const dx = this.cast.Obren.x - torin.x, dy = this.cast.Obren.y - torin.y;
        this.face(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
        resolve();
      };
    });
  }

  private face(d: Dir): void {
    this.facing = d;
    this.cast.Torin.setTexture('torin-walk', String(WALK_FRAMES * DIRS.length + DIRS.indexOf(d)));
  }

  private walk(dt: number): void {
    const torin = this.cast.Torin;
    const held = (k: Phaser.Input.Keyboard.Key[]) => k.some((x) => x.isDown);
    let vx = (held(this.keys.right) ? 1 : 0) - (held(this.keys.left) ? 1 : 0);
    let vy = (held(this.keys.down) ? 1 : 0) - (held(this.keys.up) ? 1 : 0);
    if (vx || vy) {
      const l = Math.hypot(vx, vy);
      vx /= l; vy /= l;
      const step = (WALK_SPEED * dt) / 1000;
      const nx = torin.x + vx * step, ny = torin.y + vy * step;
      if (this.free(nx, torin.y)) torin.x = nx;
      if (this.free(torin.x, ny)) torin.y = ny;
      const d: Dir = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 'left' : 'right') : vy < 0 ? 'up' : 'down';
      if (d !== this.facing || !torin.anims.isPlaying) { this.facing = d; torin.play(`torin-walk-${d}`, true); }
    } else if (torin.anims.isPlaying) {
      torin.stop();
      this.face(this.facing);
    }
    torin.setDepth(torin.y);

    const near = Phaser.Math.Distance.Between(torin.x, torin.y, this.cast.Obren.x, this.cast.Obren.y) < TALK_RANGE;
    if (near !== this.nearObren && this.hint) {
      this.nearObren = near;
      this.hint.innerHTML = near
        ? '<span class="key">Space</span> Talk to Obren'
        : '<span class="key">W</span><span class="key">A</span><span class="key">S</span><span class="key">D</span> or arrows to walk<span class="sep"></span>Walk over to Obren';
    }
  }

  /** Is there room for Torin's feet at this spot? */
  private free(x: number, y: number): boolean {
    const foot = new Phaser.Geom.Rectangle(x - 6, y - 4, 12, 5);
    if (foot.left < 8 || foot.right > 632 || foot.bottom > 354) return false;
    if (foot.top < this.wallBottom(Math.round(x)) + 4) return false;
    return !this.blocks.some((b) => Phaser.Geom.Intersects.RectangleToRectangle(foot, b));
  }

  // ---------- Helpers ----------

  private wait(ms: number): Promise<void> {
    return new Promise((res) => this.time.delayedCall(ms, res));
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
      <div style="font-size:.68em;letter-spacing:.16em;text-transform:uppercase;color:var(--faint);font-weight:600">End of this build</div>
      <h3>The way up comes next</h3>
      <p>In the next build, Torin climbs out of the mine and walks home through what is left of his village.</p>
      <div class="buttons"><button class="btn">Back to title</button><button class="btn primary">Replay prologue</button></div>`;
    mount(card);
    const [toTitle, replay] = card.querySelectorAll('button');
    toTitle.addEventListener('click', () => this.scene.start('Title', { quick: true }));
    replay.addEventListener('click', () => this.scene.restart());
  }
}
