# TITAN: The Last Green — Roadmap

> Status: **Phase 1 built** (loading → title → the Eight Lands → lands in Story Mode).
> Rule of this project: **one phase at a time.** Each phase ends with something you can run and look at. We don't jump ahead, and we don't make random tweaks outside the current phase.

---

## 0. Locked decisions

These are settled. We only change them on purpose, by editing this section.

| Topic | Decision |
|---|---|
| Platform | **PC first** (Windows, then macOS/Linux). Steam is the target store. |
| Genre | Story-driven top-down action RPG + farming/crafting + online social and clan warfare. |
| Camera | Close top-down (3/4 view). |
| Art | **Classic RPG pixel art**: 640×360 internal resolution; in gameplay the camera sits close (2× zoom, so 320×180 world pixels on screen). 16 px tiles. Characters are **pixel puppets** (`src/art/puppet.ts`, `src/art/cast.ts`): each is a few rounded 3D shapes on a small skeleton, posed and then drawn straight into pixels from a 3/4 top-down camera (about 44 px tall, head about a third of the height, different body types per character). The pixel-art rules are applied when drawing: one light from the upper left and above, 4 hue-shifted tones per material picked from the real surface angle (no pillow shading), lone pixels cleaned into clusters, inner lines where parts overlap, selective outlines, flat ground shadow. Faces are hand-placed pixel stamps pinned to the head. Any pose and any of 4 facings comes from the same model, so walk cycles and cosmetics need no hand-drawn frames. Portraits use the same rules (shading follows the 3D form, hair drawn as clumps or curls). Preview puppets at `/tools/puppets.html` and portraits at `/tools/gallery.html` in dev. Every asset gets a small life animation (sway, flicker, blink, breathe). |
| Colour rules | **No gradients. No neon.** Flat, muted, earthy palettes; shading is done with 2–4 flat tones per material. Fire and lightning use burnt orange, dark red and slate. They never glow. |
| UI style | Clean, iPhone-like: rounded cards and pills, generous spacing, one clean sans-serif font (Inter), calm motion. UI is drawn sharp at screen resolution on top of the pixel world. |
| Dialogue | **Classic RPG conversation box**: pixel-art stone frame with brass corner brackets, a large 100×100 portrait bust (shown at 2×) that talks and blinks, a name plate, and a pixel font (Pixelify Sans) with a flat drop shadow. The camera pans to whoever is speaking. |
| Tech | **TypeScript + Phaser 4** (2D WebGL engine, *not* three.js) + Vite. Desktop build is wrapped with **Electron** for Steam (Phase 9). Online server: **Node.js + Colyseus** (authoritative rooms) + PostgreSQL (Phase 9+). |
| Tone | **Hard.** The loss stays raw: no softening of the prologue, injuries, grief or death. |
| Monetization | Free-to-play friendly with **paid power allowed**: paid currency, battle pass, characters with stat perks, stronger weapons and upgrades. See section 5. |
| Build order | **Story mode first**, then the online layers on top of the same world. |

Why Phaser and not a heavier engine: it is built for exactly this kind of 2D pixel game, it runs on PC through Electron, and *Vampire Survivors* was originally built on Phaser before moving engines in its 1.6 update ([Phaser news](https://phaser.io/news/2024/02/vampire-survivors-space-54)). Our UI can be real HTML/CSS, which is how we get the clean, rounded iPhone-style interface without fighting the engine.

---

## 1. The cast (renamed)

The old-time setting gets old-world names: short, strong and easy to remember.

| Old name | New name | Who they are |
|---|---|---|
| Kevin | **Torin Ashvale** | Protagonist. Miner and toolmaker. Lost his first family in the Collapse. |
| Kevin's first wife | **Hanna Ashvale** | Died in the Collapse. Appears in memory fragments. |
| Kevin's children | **Elin** (daughter, 9) and **Jory** (son, 6) | Died in the Collapse. Elin's drawings and Jory's carved toy are key memory items. |
| OB | **Obren "Ob" Marrow** | Geologist. Loud, loyal and funny. The friend who stays true. |
| Leon | **Leoric Venn** | Engineer. Brilliant and proud. **Mid-game betrayal**: he joins the faction that wants to harness the crystals. |
| Maria | **Liora** | Medic. Arrives bleeding with her son. Becomes Torin's second wife. |
| Maria's son | **Teo** | 7 years old. Scared of Torin at first, then copies him at the workbench. |
| Old visitor | **Edrin Hale** | Former supplier to Gorr's project. Carries a secret guilt. |
| Edrin's son | **Calder Hale** | Missing. His trail runs through all seven lands. |
| Gorr | **Gorrath Vey** ("Gorr") | The scientist. Built the Sevenfold Engine to cure his daughter's lungs. |
| Gorr's daughter | **Yara Vey** | Survived. Can sense the crystals. |

### The ten playable characters (8 men, 2 women)

| # | Name | Role | Perk (paid/unlockable, stacks with gear) |
|---|---|---|---|
| 1 | **Torin** | Miner | Free. No perk. |
| 2 | **Obren** | Geologist | Rare ore glows nearby; +10% mining yield |
| 3 | **Leoric** | Engineer | Gadget cooldowns −15% |
| 4 | **Calder** | Ranger | +12% move speed |
| 5 | **Rurik** | Ironclad | +15% max HP; heavy weapons recover 10% faster |
| 6 | **Soren** | Marksman | Bow and crossbow damage +12% |
| 7 | **Ivek** | Duelist | Attack speed +10%; critical hit chance +5% |
| 8 | **Haldor** | Warden | Takes 10% less damage; stronger block |
| 9 | **Liora** | Medic | Healing +20%; heals nearby allies in co-op |
| 10 | **Yara** | Resonant | Elemental damage +15%; can see buried crystal chests |

In **story mode** you are always Torin, because the story is his. Other characters change your look and perk in co-op, Haven, expeditions and Border War. Story-wise they are survivors you meet and recruit.

---

## 2. What the research says

We looked at games that are doing well right now in this space, to borrow what works.

- **Territory control keeps guild players coming back.** In *Albion Online*, guild territory has a daily "prime time" window when it can be attacked, attackers plant a siege banner, defences have upgradable layers, and castles score season points every few hours. Contest never fully stops, so holding land takes daily effort ([Guild Order: territory management](https://guildorder.com/games/albion/wiki/territory-management), [seasons and territory warfare](https://guildorder.com/games/albion/wiki/seasons-and-territory-warfare)). **We take:** daily attack windows, banners, defence layers and season scoring.
- **Battle passes need a real free track.** Common practice is a free track plus a premium track that is the best value in the game ([Google Play guidance](https://goo.gle/3htI67y)). A thin free track drives free players away, which hollows out the game and eventually drives payers away too ([battle pass design guide](https://abratabia.com/game-economy/battle-pass-design.php)). *Battlefield 2042* gives 30 of 100 tiers to everyone ([EA](https://www.ea.com/games/battlefield/battlefield-2042/game-overview/economy-of-battlefield)). **We take:** free track about 30% of reward value; premium includes some paid currency back.
- **Two currencies, one exchange rate.** Soft currency comes from play; hard currency is scarce and mostly bought. The most important number is the exchange rate between *player time* and money ([Unity economy guide](https://unity.com/resources/game-economy-design-guide)). **We take:** Marks (free) and Seedstones (paid), both described in section 5, with every price checked in "minutes of play".
- **Our genre mix is uncommon.** The search found pixel farming games with co-op (e.g. *Territory: Farming and Warfare* on [Steam](https://store.steampowered.com/app/1455910/Territory_Farming_and_Warfare/)) and territory games with no farming, but nothing that combines a hard story, farming and clan territory war. That gap is our pitch.
- **Multiplayer in our stack is proven.** Authoritative servers for 2D games are a standard pattern: the server runs the real game state and clients only send inputs ([Godot dedicated server guide](https://gsb.supercraft.host/blog/godot-multiplayer-dedicated-server-backend/), same idea we'll use with Colyseus).

---

## 3. Story spine (short version)

Detailed chapter scripts get written at the start of each story phase.

1. **Prologue: The Last Three Days.** Torin, Obren and Leoric are underground when Gorr's Sevenfold Engine explodes. Three days later they climb out. Torin's village is ash. Nothing is left of Hanna, Elin and Jory to bury.
2. **Chapter 1: A Year of Silence.** They make a homestead in Verdant Hollow. This is the tutorial: farm, chop, mine, craft and cook. Obren and Leoric leave to investigate.
3. **Chapter 2: The Visitor.** Edrin explains the crystals and the creeping borders. Torin refuses. While cutting logs he finds Liora and Teo, both bleeding.
4. **Chapter 3: A New Home.** Slow trust, shared meals, Teo's bed and the memory box. Marriage happens off-screen; Teo is adopted. Torin never forgets his first family.
5. **Chapter 4: The Border.** Mining far from home, Torin sees Dustreach has eaten a kilometre of forest in months. He agrees to Edrin's plan.
6. **Chapters 5–11: The Seven Lands.** One land per chapter, in a flexible order after the first. Each land has its people, its problem, a piece of Gorr's journal, and a guardian. Each guardian is a fragment of Gorr; every guardian you defeat makes the remaining ones stronger.
   - **Midpoint betrayal:** Leoric returns working with the Kindled, a faction that wants to harness the crystals.
   - **Edrin's guilt:** he sold Gorr the rare materials and pushed him to run the engine early.
   - **Yara revealed:** Gorr's daughter is alive.
   - **Moral choice at each guardian:** fully stabilise the crystal (safer world, that land suffers) or leave it partly alive (the land thrives, more risk later). These choices shape the ending.
7. **Finale: The Sevenfold Silence.** All seven fragments merge into the last guardian. The borders stop. The lands stay different, but stop eating each other.
8. **Epilogue.** Torin, Liora and Teo plant a tree like the one by Torin's first home.

### Side content that keeps it long

| System | Lifetime |
|---|---|
| Handcrafted side stories (8–12 per land) | One-time, high quality |
| Character arcs (5–6 stages per NPC; they move in, open shops, teach recipes) | Medium |
| Memory fragments (Hanna, Elin, Jory) and Gorr's 70 journal pages | Long collectibles |
| Calder's trail across all seven lands | Long thread |
| Bounty and request boards | Endless, light |
| World events: sandstorms reveal ruins, blood eclipses, frost migrations, guardian echoes | Recurring |
| **Border creep**: lands slowly spread in the world; you push them back with purifier posts and replanting | Endless; the base of Border War |

Target: about 40 hours of main story and about 100 hours with side content. After that, the game is endless through online play.

---

## 4. Multiplayer and social

Built **after** story mode works, on the same world and systems.

### Layers (in build order)

1. **Co-op story (2–4 players).** The host plays Torin; friends join as recruited survivors.
2. **Homestead visits.** Visit friends' farms, leave gifts, help water crops, show off decor.
3. **Haven (social hub town).** Meet, trade, use shops, take group bounties, show cosmetics.
4. **Clans.** Up to 30 members, with roles (Chief, Officer, Member), a clan hall, clan bank and clan level.
5. **Border War (clan territory).** The main online endgame. See below.
6. **Seasons.** About 8 weeks each, with a battle pass, a season map reset for Border War, and season rewards.

### Border War: how clans fight for land

- Each season the **Reclaimed Lands** map is split into about 120 territories on the edges of the seven lands.
- A clan **claims** a territory by clearing its corrupted nest and building a **Purifier Outpost**.
- A held territory **produces resources** every hour: regional materials, Marks, and sometimes small amounts of Seedstones from rare nodes.
- **Daily attack window:** each territory can be attacked only in its owning clan's chosen 1-hour window. Attackers plant a **Siege Banner** in the first 15 minutes; defenders must break it.
- **Defences** have 3 layers that clans upgrade: palisade, towers, and a ward that blocks siege tools.
- **Border creep fights everyone:** every night the seven lands push into unprotected territory, so clans must keep their land healthy, not just win fights.
- **Season points** every 6 hours per territory held; land closer to a guardian's heart is worth more.
- **Season end:** top clans get titles, banners and exclusive cosmetics, and the map resets.
- **Power gap control:** match brackets by clan power score, and a soft cap on stat bonuses inside siege fights. Big spenders still win more often, but small clans still have land worth fighting for. That keeps the war populated, which is what paying players need.

---

## 5. Economy and monetization

### Currencies

| Currency | Type | Earned from | Spent on |
|---|---|---|---|
| **Marks** (TM) | Free | Quests, selling goods, bounties, chests, territory income | Basic weapons, potions, upgrades, home building, some characters |
| **Seedstones** | Paid (premium) | Buying with real money; **small amounts** from fixed world chests, battle pass, season rewards, rare territory nodes | Premium characters, premium weapons, power-ups, cosmetics, battle pass, speed-ups |

### What you can buy

- **Characters** with perks (section 1). Each can be bought with Seedstones; some can also be earned slowly with Marks or story progress.
- **Weapons**: premium weapon lines with higher damage or special effects (for example *Storm Brand*: +18% damage, chain lightning).
- **Character upgrades**: perk levels 1–5.
- **Power-ups**: timed boosts like +25% damage for 30 minutes, XP boosts, gathering boosts. Limited in Border War sieges by the soft cap.
- **Cosmetics**: outfits, weapon skins, pets, house decor, emotes, banners and clan crests.
- **Battle pass ("Wayfarer's Pass")**: 50 tiers per season. Free track about 30% of value; premium track includes cosmetics, power-ups, a seasonal weapon and paid currency back (about 80% of its price).
- **Convenience**: extra inventory, extra home slots, faster crafting.

### Fixed world chests (not random)

- Chests sit at **fixed places on the map, the same for every player**, and refill on a timer (daily, weekly or seasonal).
- **Their contents are fixed and shown before opening**: Marks, materials and sometimes a few Seedstones.
- *Crystal Chests* are hidden in hard places (puzzles, boss lairs, dangerous border zones). These are the ones with Seedstones.
- Because contents aren't random and aren't bought with money, they are not loot boxes. This avoids legal trouble in countries that restrict paid random loot (for example Belgium).

### Economy guardrails

- Every price is written down in **minutes of play** before it's put in the game.
- The main story can be finished without paying.
- An economy spreadsheet (Phase 7) tracks Marks and Seedstones earned and spent per hour.

---

## 6. Roadmap: phases

Each phase lists what gets built and what "done" means. Tick boxes as we go.

### Phase 0: Foundations ✅
- [x] Repo, TypeScript, Vite, Phaser 4
- [x] Locked decisions, cast names, roadmap (this file)
- [x] Art rules in code: muted palettes, pixel-sprite helper, sharp DOM UI layer

### Phase 1: Boot, title and the Eight Lands ✅ ← *we are here*
- [x] Loading screen with a deliberate pace: a pixel sapling grows as it loads, a rounded progress bar, lore lines
- [x] Title: pixel planet Titan rotating, "TITAN" pixel logo, "The Last Green" subtitle
- [x] The Eight Lands intro: the planet turns to each land and highlights it, with a name card (skippable)
- [x] Lands directly in Story Mode: Prologue chapter card and the opening mine scene (Torin, Obren and Leoric animated, flickering lanterns, the Collapse quake, "Three days later")
- [x] Mode switcher on Esc: Story (active); Co-op, Haven and Border War shown as locked
- [x] Classic dialogue box with talking/blinking portraits for Torin, Obren and Leoric; camera follows the speaker
- [x] Characters redrawn with bigger heads and readable faces; close 2× gameplay camera
- **Done when:** you run `npm run dev` and see the whole sequence without errors.

### Phase 2: Prologue playable
- [x] Player movement (WASD or arrows, 8-way movement with 4 facings), 6-frame walk cycle drawn from the puppet, camera follow, collision with props and people
- [x] First playable beat: walk Torin over to Obren and press Space to talk
- [x] Tile map system (16 px): maps written as character grids, baked into one texture each. 3/4 walls show faces and tops, floors blend along ragged edges, light falls off in flat bands from lamps, collision comes from the tiles. Maps: the collapsed tunnel with the vent shaft, the burnt village, Torin's home
- [x] Interaction (E): inspect objects, read notes on paper, pick things up, talk to people; a bobbing marker on things worth a look
- [x] Dialogue box system (portraits, typewriter, choices in a rounded list; choices are saved as story flags)
- [x] Scripted cutscenes: camera pans, characters walking on paths, climbing the ladder, fades and captions
- [x] The ruined home scene and the jump to "One year later" (then the Chapter One card)
- [x] Ambient sound and music hooks (`ambient()` and `sfx()`; for now made with Web Audio noise and tones)
- **Done when:** you can play the full prologue from the mine to the ruined home. Done.

### Phase 3: Chapter 1, the life loop
- [ ] Homestead map in Verdant Hollow
- [ ] Inventory and hotbar (rounded iOS-like UI)
- [ ] Tools: axe, pickaxe, hoe, watering can
- [ ] Farming: till, plant, water, grow stages, harvest
- [ ] Chopping and mining with resource nodes that respawn
- [ ] Crafting bench and recipes; cooking
- [ ] Day and night cycle; sleep; calendar
- [ ] Save and load (local)
- [ ] Obren and Leoric leave (story beat)
- **Done when:** you can live one in-game week on the homestead and save.

### Phase 4: Combat and the first expedition
- [ ] Attack, heavy attack, dodge with invulnerability frames, HP, potions
- [ ] 3 enemies with readable attack animations (Dune Skitter, Border Wolf, Ash Leech)
- [ ] Weapon system: Iron Sword, Spear and Bow with damage, speed, range and stagger
- [ ] One small boss at the forest edge
- [ ] Death and respawn at home (the game is hard: you lose carried Marks, which you can recover)
- **Done when:** a full "leave home, fight, loot, come back, upgrade" loop is fun.

### Phase 5: Chapters 2–3, Edrin, Liora and Teo
- [ ] NPC system: schedules, relationship hearts, gifts
- [ ] Quest system: journal, objectives, rewards
- [ ] Edrin's visit; finding Liora and Teo; the trust arc events
- [ ] Home upgrade stages 1–2
- [ ] Memory fragment collectibles (first 3)
- **Done when:** chapters 2–3 are playable start to finish.

### Phase 6: Chapter 4 and the first land, Dustreach
- [ ] World map travel and the border creep visual
- [ ] Dustreach: tileset, 6 enemies, a village, shops, 8 side stories
- [ ] The Buried Maw guardian fight and the first moral choice
- [ ] Gorr's journal pages and the guardian-strength system
- **Done when:** the first land is fully playable.

### Phase 7: Economy v1 and the character roster
- [ ] Marks economy, shops, prices in minutes-of-play, economy spreadsheet
- [ ] Character select for non-story modes; the 10 characters with perks and sprites
- [ ] Weapons tiers and upgrades 1–5; potions; armour (light, medium, heavy); 2 accessory slots
- [ ] Fixed world chests (wood, iron, crystal) with timers
- **Done when:** the economy can be tested with real play-time numbers.

### Phase 8: The remaining six lands
One milestone per land: Cinderdeep, Redwake, Ashen Veil, Frostglass, Thornwild, Stormreach. Leoric's betrayal and Yara's reveal happen along the way. Then the finale and epilogue.
- **Done when:** the story can be finished.

### Phase 9: Going online and Steam
- [ ] Electron desktop build (Windows first), Steam integration (Steamworks)
- [ ] Account system, cloud saves, PostgreSQL
- [ ] Colyseus game server, deployed
- **Done when:** a Steam build logs in and syncs a save.

### Phase 10: Co-op and Haven
- [ ] Co-op story (2–4 players), homestead visits, gifts
- [ ] Haven hub town: chat, emotes, trading, group bounties
- **Done when:** four friends can play an expedition together.

### Phase 11: Clans and Border War
- [ ] Clans: create, join, roles, hall, bank
- [ ] Border War map, claiming, outposts, daily attack windows, siege banners, defences
- [ ] Season scoring and season reset
- **Done when:** two clans can fight a full siege on a test server.

### Phase 12: Monetization
- [ ] Seedstones and the store (Steam microtransactions)
- [ ] Premium characters, weapons, power-ups and cosmetics
- [ ] Wayfarer's Pass (battle pass)
- [ ] Purchase receipts, refunds and fraud checks
- **Done when:** a test purchase grants items end to end.

### Phase 13: Live operations
- [ ] Seasonal events, rotating world events, new cosmetics each season
- [ ] Analytics: retention, economy flow, spending
- [ ] Anti-cheat basics for online modes
- **Done when:** the game ships Season 1.

---

## 7. How we work

- One phase at a time, in order. A phase isn't "done" until its **Done when** line is true.
- Each step is committed so we can always go back.
- New ideas go into a **Parking lot** (below) instead of being built straight away.

### Parking lot
- Pets and farm animal breeding
- Fishing
- Photo mode
- Clan alliances
- Controller support
