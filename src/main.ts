import Phaser from 'phaser';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-500.css';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { StoryScene } from './scenes/StoryScene';
import { FieldScene } from './scenes/FieldScene';
import { HomesteadScene } from './scenes/HomesteadScene';

// The world renders at 640x360 and is scaled up with crisp pixels.
// The UI is real HTML on top, so text and rounded cards stay sharp.
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 640,
  height: 360,
  pixelArt: true,
  backgroundColor: '#16181c',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, StoryScene, FieldScene, HomesteadScene],
});

if (import.meta.env.DEV) (window as unknown as { __titan: Phaser.Game }).__titan = game;
