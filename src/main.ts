import Phaser from 'phaser';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-500.css';
import '@fontsource/nunito/latin-500.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/lora/latin-400-italic.css';
import '@fontsource/lora/latin-500-italic.css';
import '@fontsource/lora/latin-600.css';
import '@fontsource/lora/latin-600-italic.css';
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cinzel/latin-700.css';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { StoryScene } from './scenes/StoryScene';
import { FieldScene } from './scenes/FieldScene';
import { HomesteadScene } from './scenes/HomesteadScene';
import { GorrScene } from './scenes/GorrScene';

// The world is pixel art drawn at 1280x720 (scenes lay out in 640x360 units).
// The UI is real HTML on top, so text and rounded cards stay sharp.
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1280,
  height: 720,
  antialias: true,
  roundPixels: true,
  backgroundColor: '#16181c',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, StoryScene, FieldScene, HomesteadScene, GorrScene],
});

keepRunning(game);

/**
 * The game keeps going when the window loses focus or the tab is hidden:
 * music, the day clock and scripted scenes do not freeze behind your back.
 * Phaser would pause its loop, and browsers stop animation frames in hidden
 * tabs, so while hidden a timer steps the game instead.
 */
function keepRunning(g: Phaser.Game): void {
  // Phaser hooks these up when its loop starts; replaced here, it never pauses or slows on blur.
  const quiet = g as unknown as { onHidden: () => void; onVisible: () => void; onBlur: () => void };
  quiet.onHidden = () => {};
  quiet.onVisible = () => {};
  quiet.onBlur = () => {};

  let stop: (() => void) | null = null;
  const tick = () => { if (document.hidden) g.loop.step(performance.now()); };
  const start = () => {
    if (stop) return;
    // A worker's timer keeps a steady beat in a background tab; the page's own timers get slowed down.
    try {
      const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33);'], { type: 'text/javascript' }));
      const w = new Worker(url);
      w.onmessage = tick;
      stop = () => { w.terminate(); URL.revokeObjectURL(url); };
    } catch {
      const id = window.setInterval(tick, 33);
      stop = () => window.clearInterval(id);
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) start();
    else { stop?.(); stop = null; g.loop.resetDelta(); }
  });
}

if (import.meta.env.DEV) (window as unknown as { __titan: Phaser.Game }).__titan = game;
