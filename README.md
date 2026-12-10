# TITAN: The Last Green

A story-driven, top-down pixel-art action RPG for PC, with farming, crafting and (later) clans and territory war.

- **Plan and decisions:** [ROADMAP.md](ROADMAP.md). Read this first.
- **Current build:** Phase 3 has started. The story opens with Doctor Gorr: Titan's fall, then one night in his workshop with his daughter Yara and Edwin Hale. Then the whole prologue is playable (the last morning at home, the mine, the tunnel, the burned village, the ruined house), and Chapter One opens in Green Hollow: a field to till, plant, water and harvest, trees and rocks that grow back, day and night, sleep, and saving.

## Run it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

To look at the characters up close while the dev server runs: http://localhost:5173/tools/puppets.html (every pose and facing) and http://localhost:5173/tools/gallery.html (portraits).

## Controls (so far)

| Key | Action |
|---|---|
| Any key / click | Next land, begin story |
| C (on the title) | Continue in Green Hollow, if you have a save |
| W A S D / arrow keys | Walk (when Jonas is yours to move) |
| Space / Enter / click | Continue dialogue |
| E (or Space) | Talk, or inspect something optional, when close to it (things Jonas recognises he notices on his own) |
| Up / Down, then E | Pick an answer when you have a choice |
| Esc | Skip the Eight Lands intro; open the Modes menu in Story Mode |

In Green Hollow (Chapter One):

| Key | Action |
|---|---|
| 1 to 8, mouse wheel | Pick a hotbar slot |
| Space / left click | Use what is in hand on the tile marked in front of Jonas (the mouse aims when it is close) |
| E | Talk, sleep, fill the can at the well; with nothing close, the same as Space |
| Tab or I | Open the pack (click two slots to swap them) |

The hoe tills grass or bare earth, seeds go in tilled soil, and the can waters it (fill it at the well). Watered crops grow one stage a night; ripe ones come up with Space whatever you hold. The axe fells a tree in three swings (a stump, then a sapling, then a tree again after five days), and the pickaxe breaks a rock in three (they come back after four days; the ones with orange flecks hold copper ore). A day runs from 6 am to 2 am, about fourteen minutes. The game saves when Jonas sleeps.

While you walk, the card at the top left says what to do next. A green pin marks the place (an arrow at the screen edge when it is out of view), the small green arrow over a head is Jonas, and the minimap is at the top right.

## Sound

Footsteps, reactions, paper, the ladder, chopping, digging, watering and the ambient beds (wind, fire, a summer meadow, night crickets) are real recordings (CC0, from Freesound and Kenney's RPG Audio), cut and levelled by `tools/build_sfx.py` into `public/sfx`. Talking is a soft synthesized babble. The narrator is voiced with the open Kokoro-82M model (Apache-2.0, voice `bm_george`): `tools/build_vo.py <model_dir>` reads every narrator line in the scenes and writes `public/vo/<hash>.mp3`, skipping lines already voiced, so after changing or adding narration you re-run it once. The family theme is "Catmint" by Kistol (CC0, OpenGameArt). To rebuild the sounds you need Python 3 with numpy, and ffmpeg:

```bash
python3 tools/build_sfx.py
```

## How the code is laid out

```
src/
  main.ts            game setup (640x360 pixel world, scaled crisp)
  art/               every sprite is drawn in code from flat palettes
    palette.ts       colour rules: muted, flat, no gradients, no neon
    pixel.ts         pixel buffer + texture helpers
    characters.ts    layered character bodies (reused by all 10 characters and cosmetics)
    planet.ts        the rotating pixel planet Titan
    mine.ts          the prologue mine
    props.ts, logo.ts
    hollow.ts        Green Hollow: trees, rocks, soil, crops, item icons
  data/lands.ts      the Eight Lands
  game/              items, the pack, and the Green Hollow save (localStorage)
  story/             StoryBase (dialogue, walking, guides), the maps
  scenes/            Boot (loading), Title (Eight Lands), Story (mine), Field (prologue maps), Homestead (Chapter One), Gorr (the opening)
  ui/                sharp HTML UI on top: rounded, iPhone-style cards
```
