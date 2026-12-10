/**
 * All game sound goes through here. Scenes ask for sounds by meaning
 * ("a step on wood", "Ob sighs"), never by file, so recordings can be
 * swapped without touching the story.
 *
 * Recorded effects live in public/sfx (public-domain recordings, built by
 * tools/build_sfx.py). Talking is a soft, pitched babble made on the fly,
 * different for each person, so lines feel spoken without voice acting.
 */
import type { Speaker } from '../story/StoryBase';

export type Ambient = 'none' | 'mine' | 'tunnel' | 'wind' | 'ruin' | 'hearth' | 'workshop' | 'meadow' | 'night';
export type Sfx = 'rumble' | 'paper' | 'pick' | 'select' | 'climb' | 'thud' | 'page' | 'pickup' | 'pot'
  | 'letter-open' | 'letter-close' | 'objective'
  | 'chop' | 'fell' | 'dig' | 'water' | 'break' | 'harvest' | 'swing' | 'bump'
  | 'ui-move' | 'ui-ok' | 'ui-open' | 'ui-next' | 'book-open' | 'book-close' | 'page-turn' | 'gold'
  | 'stone-set' | 'engine-wake' | 'set-down' | 'box-open';
export type Surface = 'dirt' | 'wood' | 'stone';
export type Reaction = 'hm' | 'sigh' | 'gasp' | 'laugh' | 'effort' | 'breath' | 'cough';

const FILES = [
  'step-dirt-1', 'step-dirt-2', 'step-dirt-3', 'step-dirt-4', 'step-wood-1', 'step-wood-2', 'step-wood-3', 'step-wood-4',
  'step-stone-1', 'step-stone-2', 'step-stone-3', 'step-stone-4', 'ladder-1', 'ladder-2', 'ladder-3', 'ladder-4',
  'pick-1', 'pick-2', 'pick-3', 'rumble', 'crack', 'hm-low', 'hm-think', 'hm-high', 'sigh', 'breath', 'gasp', 'laugh',
  'effort-1', 'effort-2', 'paper-1', 'paper-2', 'page', 'pickup', 'pot', 'thud', 'click', 'letter-open', 'letter-close', 'paper-handle', 'amb-cave', 'amb-wind', 'amb-fire', 'theme',
  'chop', 'dig-1', 'dig-2', 'dig-3', 'water', 'amb-meadow', 'amb-night',
  'stone-tap', 'latch', 'bowl', 'gem', 'engine-wake', 'amb-engine', 'shimmer',
  'cough-1', 'cough-2', 'cough-3', 'cough-4',
  'book-open', 'book-close', 'book-place', 'page-2', 'page-3', 'ui-wood', 'ui-confirm', 'ui-swish', 'ui-warm',
] as const;
type File = (typeof FILES)[number];

/** Each person's voice: babble pitch, and how their recorded reactions are pitched. */
const VOICES: Record<Speaker, { base: number; rate: number; hm: File }> = {
  Jonas: { base: 196, rate: 1.0, hm: 'hm-think' },
  Ob: { base: 147, rate: 0.88, hm: 'hm-low' },
  Lauren: { base: 247, rate: 1.12, hm: 'hm-high' },
  Martha: { base: 262, rate: 1.14, hm: 'hm-high' },
  Lily: { base: 330, rate: 1.32, hm: 'hm-high' },
  Sam: { base: 370, rate: 1.42, hm: 'hm-high' },
  Gorr: { base: 165, rate: 0.92, hm: 'hm-low' },
  Yara: { base: 349, rate: 1.36, hm: 'hm-high' },
  Edwin: { base: 175, rate: 0.95, hm: 'hm-think' },
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<string, AudioBuffer>();
let loading: Promise<void> | null = null;
let current: { kind: Ambient; stop: () => void } | null = null;
let wanted: Ambient = 'none';
let muted = false;

function audio(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Fetches and decodes every sound once. Safe to call many times. */
export function loadSounds(): Promise<void> {
  if (loading) return loading;
  const a = audio();
  if (!a) return Promise.resolve();
  loading = Promise.all(FILES.map(async (name) => {
    try {
      const res = await fetch(`sfx/${name}.mp3`);
      const data = await res.arrayBuffer();
      buffers.set(name, await a.decodeAudioData(data));
    } catch { /* a missing sound is not worth stopping the game for */ }
  })).then(() => {
    // An ambience asked for before the files arrived starts now.
    const w = wanted;
    wanted = 'none';
    if (w !== 'none') { current = null; ambient(w); }
    if (wantedMusic) { const m = wantedMusic; wantedMusic = null; music(m.vol, m.rate); }
    void preloadNarration();
  });
  return loading;
}

// Browsers only allow sound after the player touches a key or the screen.
const unlock = () => { void loadSounds(); };
window.addEventListener('pointerdown', unlock, { once: true });
window.addEventListener('keydown', unlock, { once: true });

function play(name: File, opts: { vol?: number; rate?: number; delay?: number; pan?: number } = {}): void {
  const a = audio();
  const buf = buffers.get(name);
  if (!a || !master || !buf) return;
  const src = a.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = opts.rate ?? 1;
  const g = a.createGain();
  g.gain.value = opts.vol ?? 1;
  let node: AudioNode = src.connect(g);
  if (opts.pan && a.createStereoPanner) {
    const p = a.createStereoPanner();
    p.pan.value = opts.pan;
    node = node.connect(p);
  }
  node.connect(master);
  src.start(a.currentTime + (opts.delay ?? 0));
}

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const vary = (spread: number) => 1 + (Math.random() * 2 - 1) * spread;

// ---------------------------------------------------------------- beds

const BEDS: Record<Exclude<Ambient, 'none'>, [File, number][]> = {
  mine: [['amb-cave', 0.35]],
  tunnel: [['amb-cave', 0.7]],
  wind: [['amb-wind', 0.55], ['amb-fire', 0.25]],
  ruin: [['amb-wind', 0.3], ['amb-fire', 0.45]],
  hearth: [['amb-fire', 0.18]],
  // Gorr's workshop: the stove, and the Engine model's clockwork turning softly.
  workshop: [['amb-fire', 0.16], ['amb-engine', 0.3]],
  meadow: [['amb-meadow', 0.5], ['amb-wind', 0.08]],
  night: [['amb-night', 0.45]],
};

/** Starts a looping background bed, fading out the last one. */
export function ambient(kind: Ambient): void {
  if (current?.kind === kind) return;
  current?.stop();
  current = null;
  wanted = kind;
  const a = audio();
  if (!a || !master || kind === 'none') return;
  const layers = BEDS[kind].filter(([f]) => buffers.has(f));
  if (!layers.length) return; // not loaded yet; loadSounds() starts it later
  const nodes = layers.map(([file, vol]) => {
    const src = a.createBufferSource();
    src.buffer = buffers.get(file)!;
    src.loop = true;
    const g = a.createGain();
    g.gain.setValueAtTime(0, a.currentTime);
    g.gain.linearRampToValueAtTime(vol, a.currentTime + 2.5);
    src.connect(g).connect(master!);
    // Start somewhere in the loop so two beds of the same file never line up.
    src.start(0, Math.random() * buffers.get(file)!.duration);
    return { src, g };
  });
  current = {
    kind,
    stop: () => {
      const t = a.currentTime;
      for (const { src, g } of nodes) {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(0, t + 1.8);
        src.stop(t + 2);
      }
    },
  };
}

// ---------------------------------------------------------------- effects

export function sfx(name: Sfx): void {
  switch (name) {
    case 'rumble': play('rumble', { vol: 1 }); play('crack', { vol: 0.7, delay: 0.4 }); break;
    case 'thud': play('thud', { vol: 0.9, rate: 0.8 }); play('crack', { vol: 0.4, rate: 0.9 }); break;
    case 'paper': play(pick(['paper-1', 'paper-2'] as const), { vol: 0.6, rate: vary(0.05) }); break;
    case 'page': play('page', { vol: 0.6 }); break;
    case 'pick': play(pick(['pick-1', 'pick-2', 'pick-3'] as const), { vol: 0.45, rate: vary(0.06) }); break;
    case 'climb': play(pick(['ladder-1', 'ladder-2', 'ladder-3', 'ladder-4'] as const), { vol: 0.55, rate: vary(0.05) }); break;
    case 'pickup': play('pickup', { vol: 0.7, rate: vary(0.05) }); break;
    case 'pot': play('pot', { vol: 0.5 }); break;
    case 'select': play('click', { vol: 0.5, rate: vary(0.04) }); break;
    case 'letter-open': play('letter-open', { vol: 0.8 }); break;
    case 'letter-close': play('letter-close', { vol: 0.7 }); play('paper-handle', { vol: 0.25, delay: 0.25 }); break;
    case 'objective': chime(); break;
    case 'chop': play('chop', { vol: 0.7, rate: vary(0.08) }); break;
    case 'fell': play('crack', { vol: 0.5, rate: 1.3 }); play('thud', { vol: 1, rate: 0.6, delay: 0.5 }); break;
    case 'dig': play(pick(['dig-1', 'dig-2', 'dig-3'] as const), { vol: 0.7, rate: vary(0.06) }); break;
    case 'water': play('water', { vol: 1, rate: vary(0.05) }); break;
    case 'break': play(pick(['pick-1', 'pick-2', 'pick-3'] as const), { vol: 0.6, rate: 0.8 }); play('crack', { vol: 0.35, rate: 1.6 }); break;
    case 'harvest': play(pick(['dig-1', 'dig-2'] as const), { vol: 0.4, rate: 1.3 }); play('pickup', { vol: 0.6, delay: 0.08 }); break;
    case 'swing': play('paper-2', { vol: 0.14, rate: 1.9 }); break;
    case 'bump': play('thud', { vol: 0.35, rate: 1.4 }); break;
    case 'ui-move': play('ui-wood', { vol: 0.5, rate: vary(0.04) }); break;
    case 'ui-ok': play('ui-confirm', { vol: 0.55 }); play('ui-wood', { vol: 0.3, rate: 0.8 }); break;
    case 'ui-open': play('ui-swish', { vol: 0.45 }); break;
    case 'ui-next': play('ui-warm', { vol: 0.3, rate: vary(0.03) }); break;
    // A heavy book set down, its cover lifting, the first leaves falling open.
    case 'book-open': play('book-place', { vol: 0.6, rate: 0.85 }); play('book-open', { vol: 0.8, rate: 0.9, delay: 0.18 }); play('page-3', { vol: 0.35, delay: 0.42 }); break;
    case 'book-close': play('book-close', { vol: 0.75 }); break;
    case 'page-turn': play(pick(['page-2', 'page'] as const), { vol: 0.7, rate: vary(0.05) }); break;
    case 'gold': play('shimmer', { vol: 0.5 }); play('gem', { vol: 0.25, delay: 0.15 }); break;
    // The seventh stone: set down, locked in, and the Engine answers with a long clear ring.
    case 'stone-set':
      play('stone-tap', { vol: 0.75 }); play('latch', { vol: 0.5, delay: 0.09 });
      play('bowl', { vol: 0.85, delay: 0.14 }); play('gem', { vol: 0.45, delay: 0.3 });
      break;
    case 'set-down': play('book-place', { vol: 0.7, rate: 0.8 }); break;
    // Edwin's box: the clasp, and the stone's faint glint inside.
    case 'box-open': play('latch', { vol: 0.45, rate: 1.1 }); play('gem', { vol: 0.35, delay: 0.2 }); play('bowl', { vol: 0.2, rate: 1.5, delay: 0.25 }); break;
    case 'engine-wake': play('engine-wake', { vol: 0.7 }); play('bowl', { vol: 0.35, rate: 0.5, delay: 0.8 }); break;
  }
}

/** A soft two-note bell when the goal changes. */
function chime(): void {
  const a = audio();
  if (!a || !master) return;
  const t = a.currentTime;
  [[659.3, 0], [987.8, 0.13]].forEach(([f, d]) => {
    const o = a.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = a.createGain();
    g.gain.setValueAtTime(0, t + d);
    g.gain.linearRampToValueAtTime(0.07, t + d + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.9);
    o.connect(g).connect(master!);
    o.start(t + d);
    o.stop(t + d + 1);
  });
}

/** One footstep. Quieter for people the player is not controlling. */
export function step(surface: Surface, vol = 1): void {
  const n = 1 + Math.floor(Math.random() * 4);
  play(`step-${surface}-${n}` as File, { vol: (surface === 'stone' ? 0.35 : 0.45) * vol * vary(0.15), rate: vary(0.07) });
}

/** A wordless reaction: a thoughtful hm, a sigh, a short laugh... pitched to the person. */
export function react(who: Speaker, kind: Reaction): void {
  const v = VOICES[who];
  const rate = v.rate * vary(0.02);
  switch (kind) {
    case 'hm': play(v.hm, { vol: 0.8, rate: v.hm === 'hm-think' ? rate : vary(0.02) }); break;
    case 'sigh': play('sigh', { vol: 0.75, rate }); break;
    case 'breath': play('breath', { vol: 0.6, rate }); break;
    case 'gasp': play('gasp', { vol: 0.8, rate }); break;
    case 'laugh': play('laugh', { vol: 0.6, rate }); break;
    case 'effort': play(pick(['effort-1', 'effort-2'] as const), { vol: 0.5, rate }); break;
    case 'cough': cough(who === 'Yara' || who === 'Lily' || who === 'Sam' ? 1 : 0.78); break;
  }
}

let lastCough: File = 'cough-4';

/** One recorded cough, never the same take twice in a row. `rate` lowers it for adults. */
function cough(rate: number, vol = 0.75, delay = 0): void {
  const takes = (['cough-1', 'cough-2', 'cough-3', 'cough-4'] as const).filter((t) => t !== lastCough);
  lastCough = pick(takes);
  play(lastCough, { vol, rate: rate * vary(0.04), delay });
}

/**
 * A child's coughing fit, timed to Yara's coughing frames: a cough, a
 * weaker one, then a thin breath in.
 */
export function coughFit(): void {
  cough(1, 0.8, 0.22);
  cough(1.04, 0.55, 0.66);
  play('breath', { vol: 0.3, rate: 1.45, delay: 1.25 });
}

/**
 * Talking babble: a soft pitched blip on every other letter, its note taken
 * from the letter so the same line always "sounds" the same.
 */
export function voice(who: Speaker, ch: string | undefined, i: number): void {
  if (!ch || i % 2 || !/[a-z]/i.test(ch)) return;
  const a = audio();
  if (!a || !master) return;
  const v = VOICES[who];
  const steps = [0, 2, 4, 5, 7, -3, -5];
  const semi = steps[ch.toLowerCase().charCodeAt(0) % steps.length];
  const t = a.currentTime;
  const f = v.base * Math.pow(2, semi / 12);
  const o1 = a.createOscillator(), o2 = a.createOscillator();
  o1.type = 'triangle'; o2.type = 'sine';
  o1.frequency.setValueAtTime(f, t);
  o1.frequency.linearRampToValueAtTime(f * 0.94, t + 0.07);
  o2.frequency.value = f * 2;
  // A vowel-like colour: a soft band around the second formant.
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 900 + ((ch.charCodeAt(0) * 37) % 700);
  bp.Q.value = 1.2;
  const g = a.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.11, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
  const g2 = a.createGain();
  g2.gain.value = 0.35;
  o1.connect(g);
  o2.connect(g2).connect(g);
  g.connect(bp).connect(master);
  // A little of the dry tone too, so low voices do not vanish on small speakers.
  const dry = a.createGain();
  dry.gain.value = 0.35;
  g.connect(dry).connect(master);
  o1.start(t); o2.start(t);
  o1.stop(t + 0.09); o2.stop(t + 0.09);
}

export function setMuted(m: boolean): void {
  muted = m;
  if (m) { current?.stop(); current = null; }
}

// ---------------------------------------------------------------- music

let song: { src: AudioBufferSourceNode; g: GainNode } | null = null;
let wantedMusic: { vol: number; rate: number } | null = null;

/**
 * The family theme. It plays on the last morning, stops when Jonas leaves,
 * and comes back only at the very end, a little slower. `vol` 0 fades it out.
 */
export function music(vol: number, rate = 1, fade = 2.5): void {
  const a = audio();
  if (!a || !master) return;
  const buf = buffers.get('theme');
  const t = a.currentTime;
  if (song) {
    const old = song;
    song = null;
    old.g.gain.cancelScheduledValues(t);
    old.g.gain.setValueAtTime(old.g.gain.value, t);
    old.g.gain.linearRampToValueAtTime(0, t + fade);
    old.src.stop(t + fade + 0.1);
  }
  if (vol <= 0) { wantedMusic = null; return; }
  if (!buf) { wantedMusic = { vol, rate }; return; }
  const src = a.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.playbackRate.value = rate;
  const g = a.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + fade);
  src.connect(g).connect(master);
  src.start();
  song = { src, g };
}

// ---------------------------------------------------------------- narrator voice

/**
 * The narrator's recorded lines live in public/vo, one file per line, named
 * by a hash of the line's text (built by tools/build_vo.py). A line with no
 * file is simply read in silence.
 */
let narratorOn = localStorage.getItem('titan-narrator') !== 'off';
const narration = new Map<string, Promise<AudioBuffer | null>>(); // by line id

/** FNV-1a over UTF-16 code units; must match line_id() in tools/build_vo.py. */
function voiceId(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

export function narratorVoice(): boolean { return narratorOn; }

export function setNarratorVoice(on: boolean): void {
  narratorOn = on;
  localStorage.setItem('titan-narrator', on ? 'on' : 'off');
}

function loadVoiceFile(id: string): Promise<AudioBuffer | null> {
  let p = narration.get(id);
  if (!p) {
    const a = audio();
    if (!a) return Promise.resolve(null);
    p = fetch(`vo/${id}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((d) => a.decodeAudioData(d))
      .catch(() => { narration.delete(id); return null; }); // a failed fetch may be retried later
    narration.set(id, p);
  }
  return p;
}

/** Fetches and decodes a narrator line ahead of time. Resolves null if there is none. */
export function loadNarration(text: string): Promise<AudioBuffer | null> {
  return loadVoiceFile(voiceId(text));
}

/** Loads every narrator recording in the background (about 2 MB), a few at a time. */
async function preloadNarration(): Promise<void> {
  try {
    const ids = Object.keys(await (await fetch('vo/index.json')).json() as Record<string, string>);
    for (let i = 0; i < ids.length; i += 4) await Promise.all(ids.slice(i, i + 4).map(loadVoiceFile));
  } catch { /* no recordings: the narrator reads in silence */ }
}

/** Plays a loaded narrator line. Returns a stop that fades it out quickly. */
export function playNarration(buf: AudioBuffer): () => void {
  const a = audio();
  if (!a || !master || !narratorOn) return () => {};
  const src = a.createBufferSource();
  src.buffer = buf;
  const g = a.createGain();
  g.gain.value = 1.1;
  src.connect(g).connect(master);
  src.start();
  return () => {
    const t = a.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + 0.15);
    src.stop(t + 0.2);
  };
}
