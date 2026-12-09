import Phaser from 'phaser';
import { clearUI, el, ICON, mount, sheet, unmount } from '../ui/ui';
import { DIRS, WALK_FRAMES, type Dir } from '../art/cast';
import { sfx } from '../audio/sound';

export type Speaker = 'Torin' | 'Obren' | 'Leoric';
export interface Line { who?: Speaker; text: string; auto?: number }

/** Someone in the world who can walk and turn. */
export interface Actor {
  sprite: Phaser.GameObjects.Sprite;
  /** Texture key of the walk sheet, e.g. 'torin' uses 'torin-walk'. */
  name: 'torin' | 'obren' | 'leoric';
  facing: Dir;
}

/** Something the player can walk up to and use with E. */
export interface Spot {
  x: number;
  y: number;
  /** How close the player must be, in world pixels. */
  r: number;
  verb: string;
  label: string;
  use: () => Promise<void> | void;
  /** Removed after one use. */
  once?: boolean;
  /** Shows a small marker while unused. */
  marker?: boolean;
}

/** A floor area that runs a script when the player steps into it. */
export interface Zone { rect: Phaser.Geom.Rectangle; enter: () => Promise<void> | void; once?: boolean }

/** World zoom: the camera sits close to the characters, like a classic RPG. */
export const ZOOM = 2;
const BOX = { x: 150, y: 252, w: 484, h: 104 };
const PORTRAIT_POS = { x: 2, y: 360 };
const PLATE = { x: 16, y: 330, w: 108, h: 24 };
const WALK_SPEED = 64;

const KEYS_WALK = '<span class="key">W</span><span class="key">A</span><span class="key">S</span><span class="key">D</span> or arrows to walk';

/**
 * Everything the story scenes share: the two cameras, the dialogue box with
 * portraits, choices and notes, the pause menu, and walking around a map with
 * things to inspect. Scenes add the map and write the script.
 */
export abstract class StoryBase extends Phaser.Scene {
  protected world!: Phaser.GameObjects.Layer;
  protected ui!: Phaser.GameObjects.Layer;
  protected actors: Partial<Record<Speaker, Actor>> = {};
  protected quaking = false;

  // Dialogue.
  private box!: Phaser.GameObjects.Image;
  private portrait!: Phaser.GameObjects.Image;
  private plate!: Phaser.GameObjects.Image;
  private nextArrow!: Phaser.GameObjects.Image;
  private textEl?: HTMLElement;
  private nameEl?: HTMLElement;
  private speaking: Speaker | null = null;
  private talking = false;
  private advance?: () => void;
  /** While a choice list or a note is open, keys go to it. */
  private modal?: (key: 'up' | 'down' | 'ok') => void;

  private menuOpen = false;
  private closeMenu?: () => void;

  // Walking.
  protected control = false;
  private player?: Actor;
  private keys!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key[]>;
  protected blocks: Phaser.Geom.Rectangle[] = [];
  protected spots: Spot[] = [];
  protected zones: Zone[] = [];
  private markers = new Map<Spot, Phaser.GameObjects.Image>();
  private hint?: HTMLElement;
  private hintKey = '';
  private objective = '';
  private near?: Spot;
  private endRoam?: () => void;
  private busy = false;

  private onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') { e.preventDefault(); this.toggleMenu(); return; }
    if (this.menuOpen || !this.modal) return;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.modal('up');
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.modal('down');
  };

  /** Sets up cameras, dialogue, HUD and input. Call first in create(). */
  protected setup(w: number, h: number, hudLabel: string): void {
    clearUI();
    this.menuOpen = false;
    this.quaking = false;
    this.speaking = null;
    this.control = false;
    this.player = undefined;
    this.actors = {};
    this.blocks = [];
    this.spots = [];
    this.zones = [];
    this.markers.clear();
    this.modal = undefined;
    this.advance = undefined;
    this.busy = false;
    this.objective = '';

    this.world = this.add.layer();
    this.ui = this.add.layer().setDepth(10);
    const cam = this.cameras.main;
    cam.setZoom(ZOOM).setBounds(0, 0, w, h);
    cam.ignore(this.ui);
    const uiCam = this.cameras.add(0, 0, 640, 360);
    uiCam.ignore(this.world);

    this.buildDialogue();
    this.buildHud(hudLabel);

    window.addEventListener('keydown', this.onKey);
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', this.onKey);
      this.textEl = undefined;
      this.nameEl = undefined;
      this.hint = undefined;
    });

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      up: [kb.addKey(K.UP), kb.addKey(K.W)], down: [kb.addKey(K.DOWN), kb.addKey(K.S)],
      left: [kb.addKey(K.LEFT), kb.addKey(K.A)], right: [kb.addKey(K.RIGHT), kb.addKey(K.D)],
    };
    const ok = () => {
      if (this.menuOpen) return;
      if (this.modal) { this.modal('ok'); return; }
      if (this.control) { this.interact(); return; }
      this.advance?.();
    };
    kb.on('keydown-SPACE', ok);
    kb.on('keydown-ENTER', ok);
    kb.on('keydown-E', ok);
    this.input.on('pointerdown', () => { if (!this.modal && !this.control) ok(); });
  }

  update(_t: number, dt: number): void {
    if (this.control && !this.menuOpen && this.player) this.walk(dt);
  }

  /** Adds an object to the world layer. */
  protected w<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.world.add(obj);
    return obj;
  }

  // ---------------------------------------------------------------- actors

  protected addActor(who: Speaker, x: number, y: number, facing: Dir = 'down'): Actor {
    const name = who.toLowerCase() as Actor['name'];
    const sprite = this.w(this.add.sprite(x, y, `${name}-walk`).setOrigin(0.5, 1).setDepth(y));
    const a: Actor = { sprite, name, facing };
    this.actors[who] = a;
    this.face(a, facing);
    return a;
  }

  protected face(a: Actor, d: Dir): void {
    a.facing = d;
    a.sprite.stop();
    a.sprite.setTexture(`${a.name}-walk`, String(WALK_FRAMES * DIRS.length + DIRS.indexOf(d)));
  }

  protected faceToward(a: Actor, x: number, y: number): void {
    const dx = x - a.sprite.x, dy = y - a.sprite.y;
    this.face(a, Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
  }

  /** Walks an actor along straight segments. Resolves on arrival. */
  protected async walkTo(a: Actor, ...points: [number, number][]): Promise<void> {
    for (const [x, y] of points) {
      const dx = x - a.sprite.x, dy = y - a.sprite.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) continue;
      const d: Dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
      a.facing = d;
      a.sprite.play(`${a.name}-walk-${d}`, true);
      await new Promise<void>((res) => this.tweens.add({
        targets: a.sprite, x, y, duration: (dist / WALK_SPEED) * 1000,
        onUpdate: () => this.settle(a), onComplete: () => res(),
      }));
    }
    this.face(a, a.facing);
    this.settle(a);
  }

  /** Keeps an actor's depth and light right for where it stands. */
  protected settle(a: Actor): void {
    a.sprite.setDepth(a.sprite.y);
    const lvl = this.lightAt(a.sprite.x, a.sprite.y - 8);
    a.sprite.setTint([0xffffff, 0xb4aca2, 0x7a736c, 0x4a4642][lvl]);
  }

  /** Light level 0..3 at a world point; maps with lamps override this. */
  protected lightAt(_x: number, _y: number): number { return 0; }

  /** Is there room for feet at this spot? Scenes add walls; blocks are shared. */
  protected open(_x: number, _y: number): boolean { return true; }

  private free(x: number, y: number): boolean {
    const foot = new Phaser.Geom.Rectangle(x - 6, y - 4, 12, 5);
    if (!this.open(foot.left, foot.top) || !this.open(foot.right, foot.top) ||
        !this.open(foot.left, foot.bottom) || !this.open(foot.right, foot.bottom)) return false;
    for (const a of Object.values(this.actors)) {
      if (!a || a === this.player || !a.sprite.visible) continue;
      if (Math.abs(a.sprite.x - x) < 12 && Math.abs(a.sprite.y - y) < 7) return false;
    }
    return !this.blocks.some((b) => Phaser.Geom.Intersects.RectangleToRectangle(foot, b));
  }

  /** A blocking footprint centred on an object's base. */
  protected block(x: number, y: number, w: number, h: number): void {
    this.blocks.push(new Phaser.Geom.Rectangle(x - w / 2, y - h, w, h));
  }

  // ---------------------------------------------------------------- roaming

  /** Gives the player control until a script calls `stopRoam()`. */
  protected roam(who: Speaker, objective: string): Promise<void> {
    this.player = this.actors[who];
    this.objective = objective;
    this.followPlayer();
    this.hint ??= mount(el('div', 'hint'), false);
    this.hintKey = '';
    this.near = undefined;
    this.control = true;
    this.refreshHint();
    return new Promise((res) => { this.endRoam = res; });
  }

  protected stopRoam(): void {
    this.control = false;
    this.hint?.remove();
    this.hint = undefined;
    const p = this.player;
    if (p) this.face(p, p.facing);
    const done = this.endRoam;
    this.endRoam = undefined;
    done?.();
  }

  protected setObjective(text: string): void {
    this.objective = text;
    this.hintKey = '';
    this.refreshHint();
  }

  protected followPlayer(): void {
    if (!this.player) return;
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.startFollow(this.player.sprite, true, 0.12, 0.12, 0, 14);
  }

  protected addSpot(s: Spot): Spot {
    this.spots.push(s);
    if (s.marker) {
      const m = this.w(this.add.image(s.x, s.y - 14, 'spark').setDepth(5000).setAlpha(0.9));
      this.tweens.add({ targets: m, y: m.y - 3, duration: 700, yoyo: true, repeat: -1, ease: 'Stepped', easeParams: [3] });
      this.markers.set(s, m);
    }
    return s;
  }

  protected removeSpot(s: Spot): void {
    this.spots = this.spots.filter((x) => x !== s);
    this.markers.get(s)?.destroy();
    this.markers.delete(s);
    if (this.near === s) this.near = undefined;
  }

  private async interact(): Promise<void> {
    const s = this.near;
    if (!s || this.busy) return;
    this.busy = true;
    this.control = false;
    this.player?.sprite.stop();
    if (this.player) { this.faceToward(this.player, s.x, s.y); this.settle(this.player); }
    this.hint?.classList.add('hidden');
    if (s.once) this.removeSpot(s);
    await s.use();
    this.busy = false;
    // If the spot ended the roam, the script has moved on and owns the dialogue box now.
    if (this.endRoam) {
      this.hideBox();
      this.followPlayer();
      this.hint?.classList.remove('hidden');
      this.hintKey = '';
      this.near = undefined;
      this.control = true;
      this.refreshHint();
    }
  }

  private refreshHint(): void {
    if (!this.hint) return;
    const s = this.near;
    const key = s ? `${s.verb}|${s.label}` : `walk|${this.objective}`;
    if (key === this.hintKey) return;
    this.hintKey = key;
    this.hint.innerHTML = s
      ? `<span class="key">E</span> ${s.verb} <b>${s.label}</b>`
      : `${KEYS_WALK}${this.objective ? `<span class="sep"></span>${this.objective}` : ''}`;
  }

  private walk(dt: number): void {
    const a = this.player!;
    const p = a.sprite;
    const held = (k: Phaser.Input.Keyboard.Key[]) => k.some((x) => x.isDown);
    let vx = (held(this.keys.right) ? 1 : 0) - (held(this.keys.left) ? 1 : 0);
    let vy = (held(this.keys.down) ? 1 : 0) - (held(this.keys.up) ? 1 : 0);
    if (vx || vy) {
      const l = Math.hypot(vx, vy);
      vx /= l; vy /= l;
      const step = (WALK_SPEED * dt) / 1000;
      const nx = p.x + vx * step, ny = p.y + vy * step;
      if (this.free(nx, p.y)) p.x = nx;
      if (this.free(p.x, ny)) p.y = ny;
      const d: Dir = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 'left' : 'right') : vy < 0 ? 'up' : 'down';
      if (d !== a.facing || !p.anims.isPlaying) { a.facing = d; p.play(`${a.name}-walk-${d}`, true); }
    } else if (p.anims.isPlaying) {
      this.face(a, a.facing);
    }
    this.settle(a);

    // The nearest thing in reach, preferring what the player is facing.
    let best: Spot | undefined, bestD = Infinity;
    for (const s of this.spots) {
      const d = Phaser.Math.Distance.Between(p.x, p.y, s.x, s.y);
      if (d < s.r && d < bestD) { best = s; bestD = d; }
    }
    this.near = best;
    this.refreshHint();

    for (const z of this.zones) {
      if (!z.rect.contains(p.x, p.y)) continue;
      if (z.once) this.zones = this.zones.filter((x) => x !== z);
      this.runZone(z);
      break;
    }
  }

  private async runZone(z: Zone): Promise<void> {
    this.control = false;
    this.player?.sprite.stop();
    if (this.player) this.face(this.player, this.player.facing);
    this.hint?.classList.add('hidden');
    await z.enter();
    if (this.endRoam) {
      this.hideBox();
      this.followPlayer();
      this.hint?.classList.remove('hidden');
      this.control = true;
    }
  }

  // ---------------------------------------------------------------- dialogue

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

  protected hideBox(): void {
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

  /** Moves the camera so the speaker sits in the open space above the dialogue box. */
  protected focus(who: Speaker, ms = 900): void {
    const a = this.actors[who];
    if (!a || !a.sprite.visible) return;
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(a.sprite.x, a.sprite.y + 10, ms, 'Sine.easeInOut', true);
  }

  /** Shows one line with a typewriter effect. Resolves when the player moves on. */
  protected say(line: Line, opts: { pan?: boolean } = {}): Promise<void> {
    return new Promise((resolve) => {
      this.showBox(line.who);
      if (line.who && !this.quaking && opts.pan !== false) this.focus(line.who);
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

  protected async lines(list: Line[], opts: { pan?: boolean } = {}): Promise<void> {
    for (const l of list) await this.say(l, opts);
  }

  /**
   * Asks the player to pick a reply. The question stays in the box; the
   * answers appear in a rounded list above it. Resolves with the index.
   */
  protected choose(question: Line, answers: string[], opts: { pan?: boolean } = {}): Promise<number> {
    return new Promise((resolve) => {
      void this.say(question, opts);
      // Show the whole question at once so the answers make sense.
      this.advance?.();
      this.advance = undefined;
      this.nextArrow.setVisible(false);
      const list = mount(el('div', 'choices interactive'), true);
      let sel = 0;
      const rows = answers.map((text, i) => {
        const b = el('button', 'choice', `<span class="mark"></span><span>${text}</span>`);
        b.addEventListener('pointerenter', () => pick(i));
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.addEventListener('click', () => { pick(i); confirm(); });
        list.appendChild(b);
        return b;
      });
      const pick = (i: number) => {
        if (i !== sel) sfx('select');
        sel = (i + rows.length) % rows.length;
        rows.forEach((r, j) => r.classList.toggle('on', j === sel));
      };
      const confirm = () => {
        this.modal = undefined;
        unmount(list, 200);
        sfx('select');
        resolve(sel);
      };
      pick(0);
      this.modal = (k) => { if (k === 'up') pick(sel - 1); else if (k === 'down') pick(sel + 1); else confirm(); };
    });
  }

  /** Shows a written note on paper. Resolves when it is put away. */
  protected note(html: string, sign = ''): Promise<void> {
    return new Promise((resolve) => {
      sfx('paper');
      const scrim = mount(el('div', 'scrim note-scrim'));
      const paper = mount(el('div', 'note interactive', `<div class="body">${html}</div>${sign ? `<div class="sign">${sign}</div>` : ''}<div class="close"><span class="key">E</span> Put it away</div>`));
      const close = () => {
        this.modal = undefined;
        sfx('paper');
        unmount(paper, 300);
        unmount(scrim, 300);
        this.time.delayedCall(320, () => resolve());
      };
      scrim.addEventListener('click', close);
      paper.addEventListener('click', close);
      this.time.delayedCall(250, () => { this.modal = (k) => { if (k === 'ok') close(); }; });
    });
  }

  // ---------------------------------------------------------------- HUD and menu

  private buildHud(label: string): void {
    const hud = el('div', 'hud');
    hud.innerHTML = `<span class="pill"><span class="dot"></span>${label}</span>`;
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
          { label: 'Restart prologue', icon: ICON.book, tint: '#2f3338', onSelect: () => { this.closeMenu?.(); this.scene.start('Story'); } },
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

  // ---------------------------------------------------------------- helpers

  protected wait(ms: number): Promise<void> {
    return new Promise((res) => this.time.delayedCall(ms, res));
  }

  protected async caption(html: string, ms: number): Promise<void> {
    const c = mount(el('div', 'caption', html));
    await this.wait(ms);
    unmount(c, 600);
    await this.wait(700);
  }

  protected async chapter(eyebrow: string, title: string, ms = 3200): Promise<void> {
    const c = mount(el('div', 'chapter', `<div class="eyebrow">${eyebrow}</div><h1>${title}</h1><div class="rule"></div>`));
    await this.wait(ms);
    unmount(c, 600);
    await this.wait(700);
  }

  protected fadeOut(ms = 900): Promise<void> {
    return new Promise((res) => {
      this.cameras.main.fadeOut(ms, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => res());
    });
  }

  protected flags(): Record<string, string | boolean> {
    let f = this.registry.get('flags') as Record<string, string | boolean> | undefined;
    if (!f) { f = {}; this.registry.set('flags', f); }
    return f;
  }
}
