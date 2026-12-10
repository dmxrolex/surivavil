import Phaser from 'phaser';
import { clearUI, el, ICON, mount, sheet, unmount } from '../ui/ui';
import { DIRS, WALK_FRAMES, type Dir } from '../art/cast';
import { loadNarration, music, narratorVoice, playNarration, react, setNarratorVoice, sfx, step, voice, type Reaction, type Surface } from '../audio/sound';
import * as book from '../art/book';
import { CHAPTERS, chapterById, chapterShare, chapterState, currentChapter, done, mark, resetFrom, startChapter, storyShare } from './progress';

export type Speaker = 'Jonas' | 'Ob' | 'Lauren' | 'Martha' | 'Lily' | 'Sam' | 'Gorr' | 'Yara' | 'Edwin';
/** One line of dialogue. No speaker means the narrator. `react` plays a wordless sound
 *  (a sigh, a laugh...) as the line starts: the speaker's, or Jonas's for narration. */
/** How the narrator reads a line (used when voicing it, see tools/build_vo.py). */
export type Mood = 'calm' | 'light' | 'wonder' | 'ominous' | 'grave' | 'tender';
export interface Line { who?: Speaker; text: string; mood?: Mood; auto?: number; react?: Reaction }

/** Someone in the world who can walk and turn. */
export interface Actor {
  sprite: Phaser.GameObjects.Sprite;
  /** Texture key of the walk sheet, e.g. 'jonas' uses 'jonas-walk'. */
  name: 'jonas' | 'ob' | 'lauren' | 'martha' | 'lily' | 'sam' | 'gorr' | 'yara' | 'edwin';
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
  /** Jonas notices it by himself when he walks close; no button needed. */
  auto?: boolean;
}

/** Where the current objective is: a fixed point, or one that follows something. */
export type Goal = [number, number] | (() => [number, number] | undefined);

/** A floor area that runs a script when the player steps into it. */
export interface Zone { rect: Phaser.Geom.Rectangle; enter: () => Promise<void> | void; once?: boolean }

/** World zoom: the camera sits close to the characters, like a classic RPG. */
export const ZOOM = 4;
const WALK_SPEED = 64;

/** Each person's colour, for their name in the dialogue box. */
const NAME_COLOUR: Record<Speaker, string> = {
  Jonas: '#e8b86a', Martha: '#ee9f86', Lily: '#9fd69a', Sam: '#86c3ec', Ob: '#d6a878',
  Lauren: '#c8a8ec', Gorr: '#a9c6e0', Yara: '#8fdcc4', Edwin: '#e58c7c',
};

const PORTRAIT_URLS = new Map<Speaker, string>();

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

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

  // Dialogue: a panel with the speaker's portrait and name, all in the HTML layer.
  private talk?: { root: HTMLElement; face: HTMLElement; name: HTMLElement; text: HTMLElement; next: HTMLElement };
  private faceFrame = 0;
  /** The narrator: film bars, a dimmed world and centred text, with no box or portrait. */
  private cine?: { root: HTMLElement; text: HTMLElement; next: HTMLElement };
  private speaking: Speaker | null = null;
  private talking = false;
  private advance?: () => void;
  /** While a choice list or a note is open, keys go to it (a number picks a choice directly). */
  private modal?: (key: 'up' | 'down' | 'ok' | number) => void;
  private journalBtn?: HTMLElement;
  private closeJournal?: () => void;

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
  private goal?: Goal;
  private objectiveEl?: HTMLElement;
  private youArrow?: Phaser.GameObjects.Image;
  private goalPin?: Phaser.GameObjects.Image;
  private goalArrow?: Phaser.GameObjects.Image;
  private mini?: { root: HTMLElement; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; scale: number; w: number; h: number };
  private miniTimer = 0;
  private moved = false;

  private onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      e.preventDefault();
      if (this.closeJournal) this.closeJournal(); else this.toggleMenu();
      return;
    }
    if (e.code === 'KeyJ' && !e.repeat) { this.toggleJournal(); return; }
    if (this.menuOpen || !this.modal) return;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.modal('up');
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.modal('down');
    else if (/^(Digit|Numpad)[1-9]$/.test(e.code)) this.modal(Number(e.code.slice(-1)) - 1);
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
    this.cine = undefined;
    this.talk = undefined;
    this.closeJournal = undefined;
    this.goal = undefined;
    this.objectiveEl = undefined;
    this.mini = undefined;
    this.moved = false;

    this.world = this.add.layer();
    this.ui = this.add.layer().setDepth(10);
    const cam = this.cameras.main;
    cam.setZoom(ZOOM).setBounds(0, 0, w, h);
    cam.ignore(this.ui);
    const uiCam = this.cameras.add(0, 0, 1280, 720).setZoom(2).centerOn(320, 180);
    uiCam.ignore(this.world);

    this.buildDialogue();
    this.buildHud(hudLabel);
    this.buildGuides();

    window.addEventListener('keydown', this.onKey);
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', this.onKey);
      this.talk = undefined;
      this.journalBtn = undefined;
      this.closeJournal = undefined;
      this.hint = undefined;
      this.cine = undefined;
      this.objectiveEl = undefined;
      this.mini = undefined;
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
      if (this.control) { if (this.near) void this.interact(); else this.act(); return; }
      this.advance?.();
    };
    // Space and a click use the tool in hand where a scene has tools; E always talks and inspects.
    const act = () => {
      if (this.menuOpen) return;
      if (!this.modal && this.control && !this.near && this.act()) return;
      ok();
    };
    kb.on('keydown-SPACE', act);
    kb.on('keydown-ENTER', ok);
    kb.on('keydown-E', ok);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.modal || this.menuOpen) return;
      if (this.control) { if (p.leftButtonDown()) this.act(); return; }
      ok();
    });
  }

  /** Uses the tool in hand (scenes with tools override this). True if something happened. */
  protected act(): boolean { return false; }

  /** What the bottom hint says when nothing is in reach (scenes with tools override this). */
  protected idleHint(): string { return ''; }

  /** Shown under Story Mode in the pause menu. */
  protected chapterNote = 'Prologue · The Last Three Days';

  /** Asks the hint to redraw (when the tool in hand changes). */
  protected refreshIdleHint(): void { this.hintKey = ''; this.refreshHint(); }

  /** Whether the pause menu or a modal (choice, note) has the keys. */
  protected get paused(): boolean { return this.menuOpen || !!this.modal; }

  /** The actor the player is controlling, if any. */
  protected get you(): Actor | undefined { return this.player; }

  update(_t: number, dt: number): void {
    if (this.control && !this.menuOpen && this.player) this.walk(dt);
    this.updateGuides(dt);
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
    // Footsteps land on the two frames where a foot is planted.
    sprite.on('animationupdate', (anim: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
      if (!anim.key.includes('-walk-') || (frame.index !== 2 && frame.index !== 5) || !sprite.visible) return;
      step(this.surfaceAt(sprite.x, sprite.y), a === this.player && this.control ? 1 : 0.55);
    });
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

  /** What the ground is made of at a world point, for footsteps. */
  protected surfaceAt(_x: number, _y: number): Surface { return 'dirt'; }

  /** Light level 0..3 at a world point; maps with lamps override this. */
  protected lightAt(_x: number, _y: number): number { return 0; }

  /** Is there room for feet at this spot? Scenes add walls; blocks are shared. */
  protected open(_x: number, _y: number): boolean { return true; }

  private free(x: number, y: number): boolean {
    const foot = new Phaser.Geom.Rectangle(x - 5, y - 3, 10, 4);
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
  protected roam(who: Speaker, objective: string, goal?: Goal): Promise<void> {
    this.player = this.actors[who];
    this.setObjective(objective, goal);
    this.pulse();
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

  /** The goal shown in the corner card, with an arrow toward `goal` when it is off screen. */
  protected setObjective(text: string, goal?: Goal): void {
    const changed = text !== this.objective;
    this.objective = text;
    this.goal = goal;
    this.hintKey = '';
    this.refreshHint();
    if (!this.objectiveEl) return;
    this.objectiveEl.querySelector('.text')!.textContent = text;
    if (changed && text) {
      sfx('objective');
      this.objectiveEl.classList.remove('flash');
      void this.objectiveEl.offsetWidth;
      this.objectiveEl.classList.add('flash');
    }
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

  private async interact(spot?: Spot): Promise<void> {
    const s = spot ?? this.near;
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
    const idle = this.moved ? this.idleHint() : '';
    const key = s ? `${s.verb}|${s.label}` : idle ? `idle|${idle}` : this.moved ? 'none' : 'walk';
    if (key === this.hintKey) return;
    this.hintKey = key;
    this.hint.classList.toggle('gone', key === 'none');
    this.hint.innerHTML = s
      ? `<span class="key">E</span> ${s.verb} <b>${s.label}</b>`
      : idle || (key === 'walk' ? KEYS_WALK : '');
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
      this.moved = true;
      const step = (WALK_SPEED * dt) / 1000;
      const nx = p.x + vx * step, ny = p.y + vy * step;
      const movedX = this.free(nx, p.y);
      if (movedX) p.x = nx;
      const movedY = this.free(p.x, ny);
      if (movedY) p.y = ny;
      // Corner help: walking straight into the edge of a doorway or a corner,
      // slide sideways around it instead of sticking on a single pixel.
      if (!movedX && !vy) this.slide(p, nx, p.y, 0, 1, step);
      if (!movedY && !vx) this.slide(p, p.x, ny, 1, 0, step);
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
    if (best?.auto && !this.busy) { void this.interact(best); return; }

    for (const z of this.zones) {
      if (!z.rect.contains(p.x, p.y)) continue;
      if (z.once) this.zones = this.zones.filter((x) => x !== z);
      this.runZone(z);
      break;
    }
  }

  /** Tries small side steps (along ax, ay) that would let the blocked move through. */
  private slide(p: Phaser.GameObjects.Sprite, tx: number, ty: number, ax: number, ay: number, step: number): void {
    for (let o = 1; o <= 12; o++)
      for (const sgn of [1, -1]) {
        if (this.free(tx + ax * o * sgn, ty + ay * o * sgn)) {
          const m = Math.min(step, o);
          if (this.free(p.x + ax * m * sgn, p.y + ay * m * sgn)) { p.x += ax * m * sgn; p.y += ay * m * sgn; }
          return;
        }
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

  // ---------------------------------------------------------------- guides

  /** The texture shown in the minimap; scenes with a map return its key. */
  protected minimapKey(): string | null { return null; }

  /** The marker over the player, the objective card, the goal pin and edge arrow, and the minimap. */
  private buildGuides(): void {
    this.youArrow = this.w(this.add.image(0, 0, 'you-arrow').setDepth(6000).setVisible(false));
    this.goalPin = this.w(this.add.image(0, 0, 'goal-pin').setOrigin(0.5, 1).setDepth(6000).setVisible(false));
    this.goalArrow = this.add.image(0, 0, 'goal-arrow').setScale(2).setVisible(false);
    this.ui.add(this.goalArrow);

    this.objectiveEl = mount(el('div', 'objective', '<span class="flag"></span><span class="text"></span>'), false);

    const key = this.minimapKey();
    if (key && this.textures.exists(key)) {
      const src = this.textures.get(key).getSourceImage() as HTMLCanvasElement;
      // Scale from world units (a painted map's texture can be larger than the world).
      const bounds = this.cameras.main.getBounds();
      const scale = Math.min(132 / bounds.width, 92 / bounds.height);
      const w = Math.round(bounds.width * scale), h = Math.round(bounds.height * scale);
      const root = mount(el('div', 'minimap'), false);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      root.appendChild(canvas);
      root.style.aspectRatio = `${w} / ${h}`;
      // The map itself, drawn once, a little darker so the dots stand out.
      const bg = document.createElement('canvas');
      bg.width = w; bg.height = h;
      const b = bg.getContext('2d')!;
      b.imageSmoothingEnabled = true;
      b.imageSmoothingQuality = 'high';
      b.drawImage(src, 0, 0, w, h);
      b.fillStyle = 'rgba(12, 13, 16, 0.25)';
      b.fillRect(0, 0, w, h);
      const ctx = canvas.getContext('2d')!;
      this.mini = { root, canvas, ctx, scale, w, h };
      (this.mini as unknown as { bg: HTMLCanvasElement }).bg = bg;
    }
  }

  private goalPos(): [number, number] | undefined {
    const g = this.goal;
    return typeof g === 'function' ? g() : g;
  }

  private updateGuides(dt: number): void {
    const show = this.control && !!this.player && !this.menuOpen;
    const t = this.time.now;
    const bob = Math.round(Math.sin(t / 220) * 1.5);

    // Jonas's marker: a small bobbing arrow over his head while you control him.
    const you = this.youArrow;
    if (you) {
      you.setVisible(show);
      if (show) you.setPosition(Math.round(this.player!.sprite.x), Math.round(this.player!.sprite.y - 62 + bob));
    }

    // The goal: a pin when it is on screen, an arrow at the edge when it is not.
    const goal = show ? this.goalPos() : undefined;
    const cam = this.cameras.main;
    const view = cam.worldView;
    let onScreen = false;
    if (goal) {
      onScreen = goal[0] > view.x + 8 && goal[0] < view.right - 8 && goal[1] > view.y + 8 && goal[1] < view.bottom - 8;
      const near = this.player && Phaser.Math.Distance.Between(this.player.sprite.x, this.player.sprite.y, goal[0], goal[1]) < 26;
      this.goalPin?.setVisible(onScreen && !near).setPosition(goal[0], goal[1] - 26 + bob);
      if (!onScreen && this.goalArrow) {
        const sx = (goal[0] - view.x) * cam.zoom, sy = (goal[1] - view.y) * cam.zoom;
        const ang = Math.atan2(sy - 180, sx - 320);
        // Push the arrow to the edge of the screen, along the line to the goal.
        const k = Math.min(Math.abs(290 / Math.cos(ang)), Math.abs(150 / Math.sin(ang)));
        this.goalArrow.setVisible(true).setRotation(ang)
          .setPosition(Math.round(320 + Math.cos(ang) * k), Math.round(180 + Math.sin(ang) * k));
      } else this.goalArrow?.setVisible(false);
    } else {
      this.goalPin?.setVisible(false);
      this.goalArrow?.setVisible(false);
    }

    this.objectiveEl?.classList.toggle('show', show && !!this.objective);

    const m = this.mini;
    if (!m) return;
    m.root.classList.toggle('show', show);
    this.miniTimer -= dt;
    if (!show || this.miniTimer > 0) return;
    this.miniTimer = 100;
    const c = m.ctx, k = m.scale;
    c.clearRect(0, 0, m.w, m.h);
    c.drawImage((m as unknown as { bg: HTMLCanvasElement }).bg, 0, 0);
    // What the camera sees.
    c.strokeStyle = 'rgba(239, 230, 210, 0.35)';
    c.lineWidth = 1;
    c.strokeRect(Math.round(view.x * k) + 0.5, Math.round(view.y * k) + 0.5, Math.round(view.width * k), Math.round(view.height * k));
    const dot = (x: number, y: number, r: number, fill: string, ring?: string) => {
      c.beginPath();
      c.arc(x * k, y * k, r, 0, Math.PI * 2);
      if (ring) { c.lineWidth = 2; c.strokeStyle = ring; c.stroke(); }
      c.fillStyle = fill;
      c.fill();
    };
    for (const s of this.spots) if (s.marker) dot(s.x, s.y, 1.6, '#cfc3a6');
    if (goal) dot(goal[0], goal[1], 2.6 + (Math.sin(t / 200) > 0 ? 0.8 : 0), '#8fae68', '#1b1e22');
    for (const a of Object.values(this.actors)) {
      if (!a || a === this.player || !a.sprite.visible) continue;
      dot(a.sprite.x, a.sprite.y, 2, '#7f97a6', '#1b1e22');
    }
    if (this.player) dot(this.player.sprite.x, this.player.sprite.y, 2.6, '#efe6d2', '#1b1e22');
  }

  /** A ring that spreads from the player's feet when control is handed over. */
  private pulse(): void {
    const p = this.player?.sprite;
    if (!p) return;
    for (const delay of [0, 350]) {
      const r = this.w(this.add.image(p.x, p.y - 1, 'ring').setDepth(p.y - 1).setAlpha(0).setScale(0.4));
      this.tweens.add({ targets: r, scale: 1.6, alpha: { from: 0.9, to: 0 }, duration: 900, delay, onComplete: () => r.destroy() });
    }
  }

  // ---------------------------------------------------------------- dialogue

  private buildDialogue(): void {
    // The mouth moves while a line types; the eyes blink now and then.
    this.time.addEvent({
      delay: 110, loop: true,
      callback: () => {
        if (!this.speaking || this.faceFrame === 2) return;
        this.setFace(this.talking && this.faceFrame === 0 ? 1 : 0);
      },
    });
    this.time.addEvent({
      delay: 2600, loop: true,
      callback: () => {
        if (!this.speaking) return;
        this.setFace(2);
        this.time.delayedCall(130, () => { if (this.speaking) this.setFace(0); });
      },
    });
  }

  private setFace(f: number): void {
    this.faceFrame = f;
    if (this.talk) this.talk.face.style.backgroundPositionX = `${f * 50}%`;
  }

  /** A portrait's three frames (still, talking, blinking) as one image for the HTML layer. */
  private portraitUrl(who: Speaker): string {
    let u = PORTRAIT_URLS.get(who);
    if (!u) {
      u = (this.textures.get(`portrait-${who.toLowerCase()}`).getSourceImage() as HTMLCanvasElement).toDataURL();
      PORTRAIT_URLS.set(who, u);
    }
    return u;
  }

  private showBox(who: Speaker): void {
    this.hideNarration();
    if (!this.talk) {
      const root = mount(el('div', 'talk'), false);
      root.innerHTML = '<div class="talk-panel"><div class="talk-name"><span class="n"></span></div><div class="talk-text"></div><div class="talk-next"></div></div><div class="talk-face"></div>';
      this.talk = {
        root, face: root.querySelector('.talk-face')!, name: root.querySelector('.talk-name')!,
        text: root.querySelector('.talk-text')!, next: root.querySelector('.talk-next')!,
      };
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('on')));
    }
    const t = this.talk;
    if (this.speaking !== who) {
      t.face.style.backgroundImage = `url(${this.portraitUrl(who)})`;
      t.name.querySelector('.n')!.textContent = who;
      t.root.style.setProperty('--who', NAME_COLOUR[who]);
      // A small nudge when the speaker changes, so the eye follows.
      t.face.classList.remove('swap');
      void t.face.offsetWidth;
      t.face.classList.add('swap');
    }
    this.speaking = who;
    this.setFace(0);
  }

  /** Switches from the speech box to the narrator's look. */
  private showNarration(): HTMLElement {
    this.hideTalk();
    if (!this.cine) {
      const root = mount(el('div', 'cine'), false);
      root.innerHTML = '<div class="cine-dim"></div><div class="cine-bar top"></div><div class="cine-bar bottom"><div class="cine-text"></div><div class="cine-next"></div></div>';
      this.cine = { root, text: root.querySelector('.cine-text')!, next: root.querySelector('.cine-next')! };
      // Let the bars slide in on the next frame.
      requestAnimationFrame(() => requestAnimationFrame(() => this.cine?.root.classList.add('on')));
    }
    return this.cine.text;
  }

  private hideNarration(): void {
    const c = this.cine;
    if (!c) return;
    this.cine = undefined;
    c.root.classList.remove('on');
    window.setTimeout(() => c.root.remove(), 450);
  }

  private hideTalk(): void {
    const t = this.talk;
    this.speaking = null;
    if (!t) return;
    this.talk = undefined;
    t.root.classList.remove('on');
    window.setTimeout(() => t.root.remove(), 260);
  }

  protected hideBox(): void {
    this.hideNarration();
    this.hideTalk();
    this.advance = undefined;
  }

  /** While the narrator speaks, the camera lets go of everyone and drifts slowly. */
  private drift(): void {
    const cam = this.cameras.main;
    cam.stopFollow();
    const mid = cam.midPoint;
    cam.pan(mid.x + 16, mid.y - 6, 6000, 'Sine.easeInOut', true);
  }

  /** Moves the camera so the speaker sits in the open space above the dialogue box. */
  protected focus(who: Speaker, ms = 900): void {
    const a = this.actors[who];
    if (!a || !a.sprite.visible) return;
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(a.sprite.x, a.sprite.y + 10, ms, 'Sine.easeInOut', true);
  }

  /**
   * Shows one line. People's lines type out in the box beside their portrait;
   * the narrator's lines type out between film bars, read aloud by the
   * narrator's voice when there is a recording, while the camera drifts on
   * its own. Resolves when the player moves on.
   */
  protected async say(line: Line, opts: { pan?: boolean } = {}): Promise<void> {
    return this.show(line, opts, await this.recording(line));
  }

  /** The narrator's recording for a line, if it is ready within a moment; otherwise null (read in silence). */
  private async recording(line: Line): Promise<AudioBuffer | null> {
    if (line.who || !narratorVoice()) return null;
    // Better a short beat of silence before the line than the line without its voice.
    return Promise.race([loadNarration(line.text), this.wait(2500).then(() => null)]);
  }

  /** Shows a line straight away (say() without the wait for the recording). */
  private show(line: Line, opts: { pan?: boolean }, rec: AudioBuffer | null): Promise<void> {
    return new Promise((resolve) => {
      const who = line.who;
      if (line.react) react(who ?? 'Jonas', line.react);
      let textEl: HTMLElement;
      if (who) {
        this.showBox(who);
        if (!this.quaking && opts.pan !== false) this.focus(who);
        textEl = this.talk!.text;
      } else {
        textEl = this.showNarration();
        if (!this.quaking && opts.pan !== false) this.drift();
      }
      const setNext = (on: boolean) => (who ? this.talk?.next : this.cine?.next)?.classList.toggle('on', on);
      setNext(false);
      this.talking = true;
      let typer: Phaser.Time.TimerEvent;
      let done: () => void;
      // Typewriter for everyone. The whole line is laid out first (the rest is
      // hidden, not missing) so words never jump to the next line mid-word.
      // The narrator types a little slower and rests on punctuation.
      let shown = 0;
      const text = line.text;
      const draw = () => { textEl.innerHTML = `${esc(text.slice(0, shown))}<span class="ghost">${esc(text.slice(shown))}</span>`; };
      draw();
      done = () => { this.talking = false; shown = text.length; draw(); setNext(true); if (who && this.speaking) this.setFace(0); };
      // With a recording, the text keeps pace with the voice instead of pausing on its own.
      const stopVoice = rec ? playNarration(rec) : undefined;
      const step = who ? 24 : rec ? Phaser.Math.Clamp((rec.duration * 1000 * 0.8) / text.length, 22, 70) : 32;
      const tick = () => {
        if (!this.talking) return;
        shown++;
        draw();
        const ch = text[shown - 1];
        if (who) voice(who, ch, shown);
        if (shown >= text.length) { done(); return; }
        const rest = who || rec ? 0 : ch === ',' || ch === ';' ? 140 : '.!?…—'.includes(ch) && text[shown] === ' ' ? 260 : 0;
        typer = this.time.delayedCall(step + rest, tick);
      };
      typer = this.time.delayedCall(who ? step : 160, tick);
      const finish = () => { this.advance = undefined; stopVoice?.(); if (who) sfx('ui-next'); resolve(); };
      this.advance = () => {
        if (this.talking) { typer.remove(); done(); } else finish();
      };
      // A line that moves on by itself still lets the narrator finish speaking.
      const auto = line.auto && rec ? Math.max(line.auto, rec.duration * 1000 + 300) : line.auto;
      if (auto) this.time.delayedCall(auto, () => { if (this.advance) finish(); });
    });
  }

  protected async lines(list: Line[], opts: { pan?: boolean } = {}): Promise<void> {
    // Fetch the narrator's recordings for the whole passage up front.
    if (narratorVoice()) for (const l of list) if (!l.who) void loadNarration(l.text);
    for (const l of list) await this.say(l, opts);
  }

  /**
   * Asks the player to pick a reply. The question stays in the box; the
   * answers stack above it, numbered. Arrows or the mouse move, E or a click
   * confirms, and a number key picks directly. Resolves with the index.
   */
  protected async choose(question: Line, answers: string[], opts: { pan?: boolean } = {}): Promise<number> {
    const rec = await this.recording(question);
    return new Promise((resolve) => {
      void this.show(question, opts, rec);
      // Show the whole question at once so the answers make sense.
      this.advance?.();
      this.advance = undefined;
      this.talk?.next.classList.remove('on');
      this.cine?.next.classList.remove('on');
      const list = el('div', 'choices interactive');
      list.innerHTML = `<div class="choices-head">${question.who ? 'Your answer' : 'Choose'}</div>`;
      let sel = 0;
      let closed = false;
      const rows = answers.map((text, i) => {
        const b = el('button', 'choice', `<span class="num">${i + 1}</span><span class="txt">${text}</span><span class="go"></span>`);
        b.style.animationDelay = `${80 + i * 70}ms`;
        b.addEventListener('pointerenter', () => pick(i));
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.addEventListener('click', () => { pick(i, true); confirm(); });
        list.appendChild(b);
        return b;
      });
      list.appendChild(el('div', 'choices-foot', '<span class="key">↑</span><span class="key">↓</span> choose <span class="sep"></span><span class="key">E</span> confirm <span class="sep"></span><span class="key">1</span>–<span class="key">' + answers.length + '</span> pick'));
      mount(list, false);
      sfx('ui-open');
      const pick = (i: number, quiet = false) => {
        const n = (i + rows.length) % rows.length;
        if (n !== sel && !quiet) sfx('ui-move');
        sel = n;
        rows.forEach((r, j) => r.classList.toggle('on', j === sel));
      };
      const confirm = () => {
        if (closed) return;
        closed = true;
        this.modal = undefined;
        sfx('ui-ok');
        rows[sel].classList.add('picked');
        list.classList.add('done');
        window.setTimeout(() => unmount(list, 260), 280);
        this.time.delayedCall(300, () => resolve(sel));
      };
      pick(0, true);
      this.modal = (k) => {
        if (k === 'up') pick(sel - 1);
        else if (k === 'down') pick(sel + 1);
        else if (k === 'ok') confirm();
        else if (k < rows.length) { pick(k); confirm(); }
      };
    });
  }

  /** Shows a written note on paper. Resolves when it is put away. */
  protected note(html: string, sign = ''): Promise<void> {
    return new Promise((resolve) => {
      sfx('letter-open');
      const scrim = mount(el('div', 'scrim note-scrim'));
      const paper = mount(el('div', 'note interactive', `<div class="body">${html}</div>${sign ? `<div class="sign">${sign}</div>` : ''}<div class="close"><span class="key">E</span> Put it away</div>`));
      const close = () => {
        this.modal = undefined;
        sfx('letter-close');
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
    const right = el('div', 'hud-right');
    const journal = el('button', 'pill interactive journal-btn',
      `<img src="${book.url('icon', book.bookIcon)}" alt=""><span>Journal</span><span class="pct"></span><span class="key">J</span><i class="badge"></i>`);
    journal.addEventListener('pointerdown', (e) => e.stopPropagation());
    journal.addEventListener('click', () => this.toggleJournal());
    const menuBtn = el('button', 'pill interactive', '<span class="key">Esc</span> Menu');
    menuBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    menuBtn.addEventListener('click', () => this.toggleMenu());
    right.append(journal, menuBtn);
    hud.appendChild(right);
    mount(hud);
    this.journalBtn = journal;
    this.refreshJournalBtn();
  }

  private refreshJournalBtn(): void {
    const b = this.journalBtn;
    if (b) b.querySelector('.pct')!.textContent = `${Math.round(storyShare() * 100)}%`;
  }

  /** Records a moment of the story in the journal; the HUD button glows when there is a new entry. */
  protected markBeat(id: string): void {
    if (!mark(id)) return;
    this.refreshJournalBtn();
    const b = this.journalBtn;
    if (!b) return;
    b.classList.remove('new');
    void b.offsetWidth;
    b.classList.add('new');
  }

  private toggleJournal(): void {
    if (this.closeJournal) { this.closeJournal(); return; }
    if (this.menuOpen) return;
    this.menuOpen = true;
    this.scene.pause();
    this.journalBtn?.classList.remove('new');
    sfx('book-open');
    const now = currentChapter();
    const ink = (t: string) => t.replace(/“|”/g, '"');
    const chapters = CHAPTERS.map((c) => {
      const st = chapterState(c);
      const [n, total] = chapterShare(c);
      const count = c.soon ? 'Soon' : `${n}/${total}`;
      return `<li class="${st}"><span class="mk"></span><span class="lbl">${c.label}</span><span class="ttl">${c.title}</span><span class="cnt">${count}</span></li>`;
    }).join('');
    const entries = now.beats.filter((b) => done(b.id)).map((b) => `<li>${ink(b.line)}</li>`).join('')
      || `<li class="empty">${now.blurb}</li>`;
    const pct = Math.round(storyShare() * 100);
    const scrim = mount(el('div', 'scrim journal-scrim'));
    const root = mount(el('div', 'journal interactive'));
    root.innerHTML = `
      <div class="jr-book">
        <div class="jr-page left" style="background-image:url(${book.url('page-l', () => book.page('left', 3))})">
          <div class="jr-head">The Story So Far</div>
          <img class="jr-rule" src="${book.url('rule', book.rule)}" alt="">
          <div class="jr-progress"><div class="bar"><i style="width:${pct}%"></i></div><span>${pct}%</span></div>
          <ol class="jr-chapters">${chapters}</ol>
        </div>
        <div class="jr-page right" style="background-image:url(${book.url('page-r', () => book.page('right', 4))})">
          <div class="jr-eyebrow">${now.label}</div>
          <div class="jr-title">${now.title}</div>
          ${this.objective ? `<div class="jr-now"><span class="flag"></span>${this.objective}</div>` : ''}
          <ul class="jr-entries">${entries}</ul>
          <img class="jr-emblem" src="${book.url(`emblem-${now.emblem}`, () => book.emblem(now.emblem))}" alt="">
        </div>
      </div>
      <div class="jr-foot"><span class="key">J</span> close</div>`;
    const close = () => {
      if (this.closeJournal !== close) return;
      this.closeJournal = undefined;
      sfx('book-close');
      unmount(root, 250);
      unmount(scrim, 250);
      this.menuOpen = false;
      if (this.scene.isPaused()) this.scene.resume();
    };
    scrim.addEventListener('click', close);
    root.addEventListener('click', close);
    this.closeJournal = close;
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
          { label: 'Story Mode', note: this.chapterNote, icon: ICON.book, tint: '#56703f', active: true, onSelect: () => this.closeMenu?.() },
          { label: 'Co-op Expeditions', note: 'Play with up to 3 friends · Phase 10', icon: ICON.people, tint: '#3e4a56', locked: true },
          { label: 'Haven', note: 'The social town · Phase 10', icon: ICON.home, tint: '#4f4636', locked: true },
          { label: 'Border War', note: 'Clans fight for territory · Phase 11', icon: ICON.flag, tint: '#5a3a36', locked: true },
        ],
        [
          { label: 'Resume', icon: ICON.play, tint: '#2f3338', onSelect: () => this.closeMenu?.() },
          {
            label: 'Narrator voice', note: narratorVoice() ? 'On · press to turn off' : 'Off · press to turn on', icon: ICON.book, tint: '#4a3f2a',
            onSelect: () => { setNarratorVoice(!narratorVoice()); this.closeMenu?.(); this.time.delayedCall(260, () => this.toggleMenu()); },
          },
          { label: 'Restart prologue', icon: ICON.book, tint: '#2f3338', onSelect: () => { this.closeMenu?.(); music(0, 1, 1); resetFrom('prologue'); this.scene.start('Field', { map: 'morning' }); } },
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

  /**
   * The chapter page: the story book is brought out, its cover opens, a page
   * turns, and the chapter's name is set in gold.
   */
  protected async chapter(id: string, hold = 2600): Promise<void> {
    const c = chapterById(id);
    startChapter(id);
    this.refreshJournalBtn();
    const root = mount(el('div', 'bookscreen'));
    const motes = Array.from({ length: 14 }, (_, i) =>
      `<i style="left:${(i * 37) % 100}%;animation-delay:${-(i * 1.3) % 9}s;animation-duration:${8 + (i % 5)}s"></i>`).join('');
    root.innerHTML = `
      <div class="bk-motes">${motes}</div>
      <div class="bk">
        <div class="bk-half bk-base right" style="background-image:url(${book.url('page-r', () => book.page('right', 4))})">
          <div class="bk-text">
            <div class="bk-label">${c.label}</div>
            <img class="bk-rule" src="${book.url('rule', book.rule)}" alt="">
            <div class="bk-title">${c.title}</div>
            <div class="bk-blurb">${c.blurb}</div>
          </div>
        </div>
        <div class="bk-half bk-leaf">
          <div class="face front" style="background-image:url(${book.url('page-r2', () => book.page('right', 7))})"></div>
          <div class="face back" style="background-image:url(${book.url('page-l', () => book.page('left', 3))})">
            <img class="bk-emblem" src="${book.url(`emblem-${c.emblem}`, () => book.emblem(c.emblem))}" alt="">
          </div>
        </div>
        <div class="bk-half bk-cover">
          <div class="face front" style="background-image:url(${book.url('cover', book.cover)})"></div>
          <div class="face back" style="background-image:url(${book.url('endpaper', book.endpaper)})"></div>
        </div>
      </div>`;
    const bk = root.querySelector<HTMLElement>('.bk')!;
    await this.wait(700);
    sfx('book-open');
    bk.classList.add('open');
    await this.wait(1150);
    sfx('page-turn');
    bk.classList.add('turn');
    await this.wait(900);
    bk.classList.add('lit');
    sfx('gold');
    await this.wait(1100 + hold);
    root.classList.add('out');
    await this.wait(900);
    root.remove();
    await this.wait(200);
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
