import Phaser from 'phaser';
import { BUILD_STEPS, buildLoadingAssets } from '../art/build';
import { clearUI, el, mount, unmount } from '../ui/ui';

const LORE = [
  'Titan once held eleven billion people. In the end, the air could not hold them.',
  'Doctor Gorr spent thirty years making seven stones that could heal a planet.',
  'Seven lands were born in a single breath. Only one stayed green.',
  'The borders move a little every night.',
];

/** Minimum time on the loading screen, so it feels calm and deliberate. */
const MIN_MS = 4600;

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  create(): void {
    clearUI();
    buildLoadingAssets(this);
    this.cameras.main.setZoom(2).centerOn(320, 180).fadeIn(600, 22, 24, 28);

    this.add.image(0, 0, 'stars').setOrigin(0);
    this.add.image(0, 290, 'horizon').setOrigin(0);
    const sprout = this.add.sprite(320, 158, 'sapling', '0').setOrigin(0.5);

    const box = el('div', 'loading');
    box.innerHTML = `<div class="progress"><div></div></div>
      <div class="meta"><span class="step">Waking up</span><span class="pct">0%</span></div>
      <div class="lore fade">${LORE[0]}</div>`;
    mount(box);
    const bar = box.querySelector<HTMLDivElement>('.progress > div')!;
    const pct = box.querySelector<HTMLSpanElement>('.pct')!;
    const stepLabel = box.querySelector<HTMLSpanElement>('.step')!;
    const lore = box.querySelector<HTMLDivElement>('.lore')!;

    let loreIdx = 0;
    this.time.addEvent({
      delay: 2300, loop: true, callback: () => {
        lore.classList.add('hidden');
        this.time.delayedCall(420, () => {
          loreIdx = (loreIdx + 1) % LORE.length;
          lore.textContent = LORE[loreIdx];
          lore.classList.remove('hidden');
        });
      },
    });

    let sway = 0;
    this.time.addEvent({ delay: 650, loop: true, callback: () => { sway ^= 1; } });

    const start = this.time.now;
    let done = 0;
    let shown = 0;
    let finished = false;
    const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();

    // Build one step per short pause so the bar and the sapling can animate between steps.
    const runStep = () => {
      if (done >= BUILD_STEPS.length) return;
      const [label, fn] = BUILD_STEPS[done];
      stepLabel.textContent = label;
      this.time.delayedCall(60, () => {
        fn(this);
        done++;
        this.time.delayedCall(140, runStep);
      });
    };
    fontsReady.then(() => runStep());

    this.events.on('update', () => {
      const work = done / BUILD_STEPS.length;
      const time = Math.min(1, (this.time.now - start) / MIN_MS);
      const target = Math.min(work, time);
      shown += (target - shown) * 0.08;
      if (target >= 1 && shown > 0.995) shown = 1;
      bar.style.width = `${(shown * 100).toFixed(1)}%`;
      pct.textContent = `${Math.floor(shown * 100)}%`;
      const stage = Math.min(4, Math.floor(shown * 5));
      sprout.setFrame(String(stage * 2 + (stage > 0 ? sway : 0)));

      if (shown >= 1 && !finished) {
        finished = true;
        stepLabel.textContent = 'Ready';
        this.time.delayedCall(700, () => {
          unmount(box);
          this.cameras.main.fadeOut(700, 22, 24, 28);
          this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Title'));
        });
      }
    });
  }
}
