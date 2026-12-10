# TITAN: The Last Green

A story-driven, top-down pixel-art action RPG for PC, with farming, crafting and (later) clans and territory war.

- **Plan and decisions:** [ROADMAP.md](ROADMAP.md). Read this first.
- **Current build:** Phase 2 (the whole prologue is playable: the last morning at home, the mine, the tunnel, the burned village, the ruined house).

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
| W A S D / arrow keys | Walk (when Jonas is yours to move) |
| Space / Enter / click | Continue dialogue |
| E (or Space) | Talk, or inspect something optional, when close to it (things Jonas recognises he notices on his own) |
| Up / Down, then E | Pick an answer when you have a choice |
| Esc | Skip the Eight Lands intro; open the Modes menu in Story Mode |

While you walk, the card at the top left says what to do next. A green pin marks the place (an arrow at the screen edge when it is out of view), the small green arrow over a head is Jonas, and the minimap is at the top right.

## Sound

Footsteps, reactions, paper, the ladder and the ambient beds are real recordings (CC0, from Freesound and Kenney's RPG Audio), cut and levelled by `tools/build_sfx.py` into `public/sfx`. Talking is a soft synthesized babble. The family theme is "Catmint" by Kistol (CC0, OpenGameArt). To rebuild the sounds you need Python 3 with numpy, and ffmpeg:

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
  data/lands.ts      the Eight Lands
  scenes/            Boot (loading), Title (Eight Lands), Story
  ui/                sharp HTML UI on top: rounded, iPhone-style cards
```
