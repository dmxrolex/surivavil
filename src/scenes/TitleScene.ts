import Phaser from 'phaser';
import type { Planet } from '../art/planet';
import { LANDS } from '../data/lands';
import { clearUI, el, mount, unmount } from '../ui/ui';
import { loadSave } from '../game/save';

const CENTER = { x: 320, y: 218 };
const SIDE = { x: 208, y: 186 };
const LAND_MS = 3600;

export class TitleScene extends Phaser.Scene {
  private planet!: Planet;
  private planetImg!: Phaser.GameObjects.Image;
  private logo!: Phaser.GameObjects.Image;
  private sprout!: Phaser.GameObjects.Sprite;
  private subtitle?: HTMLElement;
  private card?: HTMLElement;
  private skipBtn?: HTMLElement;
  private prompt?: HTMLElement;
  private spin = true;
  private phase: 'intro' | 'lands' | 'ready' | 'leaving' = 'intro';
  private landIdx = -1;
  private landTimer?: Phaser.Time.TimerEvent;
  private quick = false;

  constructor() { super('Title'); }

  init(data: { quick?: boolean }): void {
    this.quick = !!data?.quick;
    this.phase = 'intro';
    this.landIdx = -1;
    this.spin = true;
  }

  create(): void {
    clearUI();
    this.cameras.main.setZoom(2).centerOn(320, 180).fadeIn(900, 22, 24, 28);
    this.add.image(0, 0, 'stars').setOrigin(0);
    this.addTwinkles();

    this.planet = this.registry.get('planet');
    this.planet.focus = -1;
    this.planetImg = this.add.image(CENTER.x, CENTER.y, 'planet');

    this.logo = this.add.image(320, 64, 'logo').setAlpha(0);
    const sx = this.logo.x - this.logo.width / 2 + (this.registry.get('logoSproutX') as number);
    this.sprout = this.add.sprite(sx, this.logo.y - this.logo.height / 2 + 2, 'logo-sprout', '0')
      .setOrigin(0.5, 1).setAlpha(0).play('sprout-sway');

    this.tweens.add({ targets: [this.logo, this.sprout], alpha: 1, duration: 900, delay: 300 });
    this.subtitle = mount(el('div', 'subtitle', 'The Last Green'));

    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => this.onPress(e.code));
    this.input.on('pointerdown', () => this.onPress('Click'));

    if (this.quick) {
      this.time.delayedCall(500, () => this.showReady());
    } else {
      this.time.delayedCall(2600, () => this.startLands());
    }
  }

  update(_t: number, dt: number): void {
    if (this.spin) this.planet.rotation += dt * 0.00011;
    this.planet.render();
  }

  private addTwinkles(): void {
    const r = new Phaser.Math.RandomDataGenerator(['titan']);
    for (let i = 0; i < 22; i++) {
      const s = this.add.image(r.between(4, 636), r.between(4, 356), 'twinkle', '0');
      this.time.addEvent({
        delay: r.between(500, 1900), loop: true,
        callback: () => {
          const f = s.frame.name === '0' ? '1' : '0';
          s.setFrame(f);
          s.setAlpha(f === '1' ? 1 : r.pick([0.4, 0.7, 1]));
        },
      });
    }
  }

  private onPress(code: string): void {
    if (this.phase === 'lands') {
      if (code === 'Escape') this.endLands();
      else this.nextLand();
    } else if (this.phase === 'ready') {
      this.begin(code === 'KeyC' && !!loadSave());
    }
  }

  private startLands(): void {
    if (this.phase !== 'intro') return;
    this.phase = 'lands';
    this.tweens.add({ targets: [this.logo, this.sprout], alpha: 0, duration: 500 });
    unmount(this.subtitle);
    this.tweens.add({ targets: this.planetImg, x: SIDE.x, y: SIDE.y, duration: 1200, ease: 'Sine.InOut' });
    this.skipBtn = mount(el('button', 'skip interactive', 'Skip intro'));
    this.skipBtn.addEventListener('click', (e) => { e.stopPropagation(); this.endLands(); });
    this.time.delayedCall(700, () => this.nextLand());
  }

  private nextLand(): void {
    if (this.phase !== 'lands') return;
    this.landTimer?.remove();
    this.landIdx++;
    if (this.landIdx >= LANDS.length) { this.endLands(); return; }
    const land = LANDS[this.landIdx];
    this.planet.focus = this.landIdx;

    // Turn the planet the short way round so the land faces us.
    this.spin = false;
    const target = (land.lon * Math.PI) / 180;
    let delta = target - this.planet.rotation;
    delta = Phaser.Math.Angle.Wrap(delta);
    this.tweens.killTweensOf(this.planet);
    this.tweens.add({ targets: this.planet, rotation: this.planet.rotation + delta, duration: 1100, ease: 'Sine.InOut' });

    unmount(this.card, 300);
    const card = el('div', 'land-card');
    const dots = LANDS.map((_, i) => `<span class="${i === this.landIdx ? 'on' : ''}"></span>`).join('');
    card.innerHTML = `
      <div class="eyebrow">The Eight Lands · ${this.landIdx + 1} of ${LANDS.length}</div>
      <h2>${land.name}</h2>
      <div class="epithet">${land.epithet}</div>
      <p>${land.line}</p>
      <div class="chips">
        <span class="chip"><span class="swatch" style="background:${land.ramp[1]}"></span>${land.crystal}</span>
        <span class="chip">${land.guardian ? 'Guardian · ' + land.guardian : 'Home of Jonas'}</span>
      </div>
      <div class="dots">${dots}</div>`;
    card.classList.add('lift');
    this.card = mount(card);
    this.landTimer = this.time.delayedCall(LAND_MS, () => this.nextLand());
  }

  private endLands(): void {
    if (this.phase !== 'lands') return;
    this.landTimer?.remove();
    unmount(this.card, 300);
    unmount(this.skipBtn, 300);
    this.planet.focus = -1;
    this.tweens.killTweensOf(this.planet);
    this.spin = true;
    this.tweens.add({ targets: this.planetImg, x: CENTER.x, y: CENTER.y, duration: 1100, ease: 'Sine.InOut' });
    this.tweens.add({ targets: [this.logo, this.sprout], alpha: 1, duration: 700, delay: 400 });
    this.time.delayedCall(500, () => { this.subtitle = mount(el('div', 'subtitle', 'The Last Green')); });
    this.time.delayedCall(1100, () => this.showReady());
  }

  private showReady(): void {
    this.phase = 'ready';
    const save = loadSave();
    const more = save ? `<br><span style="font-size:.85em;color:var(--muted)">or <span class="key">C</span> to continue in Green Hollow, day ${save.day}</span>` : '';
    this.prompt = mount(el('div', 'prompt pulse', `Press <span class="key">any key</span> to begin the story${more}`));
  }

  private begin(cont = false): void {
    this.phase = 'leaving';
    unmount(this.prompt);
    unmount(this.subtitle);
    this.cameras.main.fadeOut(900, 11, 12, 14);
    this.cameras.main.once('camerafadeoutcomplete', () => (cont ? this.scene.start('Homestead') : this.scene.start('Field', { map: 'morning' })));
  }
}
