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
import { GorrScene } from './scenes/GorrScene';

// The world renders at 640x360 and is scaled up with crisp pixels.
// The UI is real HTML on top, so text and rounded cards stay sharp.
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  // Drawn at 1280x720: the world is painted smooth, characters stay crisp pixel sprites
  // (pixel textures use nearest filtering, see art/pixel.ts). Scenes lay out in 640x360 units.
  width: 1280,
  height: 720,
  antialias: true,
  roundPixels: true,
  backgroundColor: '#16181c',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, StoryScene, FieldScene, HomesteadScene, GorrScene],
});

if (import.meta.env.DEV) (window as unknown as { __titan: Phaser.Game }).__titan = game;
