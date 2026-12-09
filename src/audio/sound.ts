/**
 * Sound hooks. Scenes call `ambient()` and `sfx()` by name; for now the sounds
 * are made on the fly with Web Audio (filtered noise and soft tones) so the
 * game has a bed of sound before any recorded audio exists. Swapping in real
 * files later only touches this module.
 */
export type Ambient = 'none' | 'mine' | 'tunnel' | 'wind' | 'ruin';
export type Sfx = 'rumble' | 'paper' | 'pick' | 'select' | 'climb' | 'thud';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let current: { kind: Ambient; stop: () => void } | null = null;
let muted = false;

function audio(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noiseBuffer(a: AudioContext, seconds: number, brown: boolean): AudioBuffer {
  const buf = a.createBuffer(1, a.sampleRate * seconds, a.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return buf;
}

/** Starts a looping background bed, crossfading from the last one. */
export function ambient(kind: Ambient): void {
  if (current?.kind === kind) return;
  current?.stop();
  current = null;
  const a = audio();
  if (!a || !master || kind === 'none') return;
  const src = a.createBufferSource();
  src.buffer = noiseBuffer(a, 4, true);
  src.loop = true;
  const filter = a.createBiquadFilter();
  const gain = a.createGain();
  const settings: Record<Exclude<Ambient, 'none'>, [BiquadFilterType, number, number]> = {
    mine: ['lowpass', 320, 0.22],
    tunnel: ['lowpass', 180, 0.3],
    wind: ['bandpass', 520, 0.16],
    ruin: ['bandpass', 380, 0.12],
  };
  const [type, freq, vol] = settings[kind];
  filter.type = type;
  filter.frequency.value = freq;
  // Wind breathes: a slow wobble on the filter.
  const lfo = a.createOscillator();
  const lfoGain = a.createGain();
  lfo.frequency.value = kind === 'wind' || kind === 'ruin' ? 0.13 : 0.05;
  lfoGain.gain.value = freq * 0.35;
  lfo.connect(lfoGain).connect(filter.frequency);
  src.connect(filter).connect(gain).connect(master);
  gain.gain.setValueAtTime(0, a.currentTime);
  gain.gain.linearRampToValueAtTime(vol, a.currentTime + 2);
  src.start();
  lfo.start();
  current = {
    kind,
    stop: () => {
      const t = a.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + 1.5);
      src.stop(t + 1.6);
      lfo.stop(t + 1.6);
    },
  };
}

/** One-shot effects. */
export function sfx(name: Sfx): void {
  const a = audio();
  if (!a || !master) return;
  const t = a.currentTime;
  const out = a.createGain();
  out.connect(master);
  const burst = (dur: number, freq: number, vol: number, type: BiquadFilterType = 'lowpass') => {
    const src = a.createBufferSource();
    src.buffer = noiseBuffer(a, dur, type === 'lowpass');
    const f = a.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t);
  };
  const tone = (freq: number, dur: number, vol: number) => {
    const o = a.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur);
  };
  switch (name) {
    case 'rumble': burst(3.2, 90, 0.9); break;
    case 'thud': burst(0.5, 140, 0.7); break;
    case 'paper': burst(0.25, 2600, 0.12, 'highpass'); break;
    case 'pick': burst(0.12, 1800, 0.25, 'bandpass'); tone(880, 0.15, 0.04); break;
    case 'climb': burst(0.18, 900, 0.18, 'bandpass'); break;
    case 'select': tone(660, 0.09, 0.05); break;
  }
}

export function setMuted(m: boolean): void {
  muted = m;
  if (m) { current?.stop(); current = null; }
}
