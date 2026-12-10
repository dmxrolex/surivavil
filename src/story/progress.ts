/**
 * How far the player has come: the chapters of the story, the moments
 * ("beats") inside each, and a line for the journal when each one happens.
 * Saved in the browser so the journal remembers between sessions.
 */

export interface Beat { id: string; line: string }

export interface Chapter {
  id: string;
  /** Small heading on the chapter page: "Chapter One". */
  label: string;
  title: string;
  /** What the journal says about it before any of it is played. */
  blurb: string;
  /** The ink drawing on the facing page. */
  emblem: 'lamp' | 'lantern' | 'sprout' | 'seal';
  beats: Beat[];
  /** Not in the game yet. */
  soon?: boolean;
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'opening', label: 'Before the Story', title: 'The Doctor’s Lamp', emblem: 'lamp',
    blurb: 'Titan, long ago, and one night in Doctor Gorr’s workshop.',
    beats: [
      { id: 'titan', line: 'Titan was green once. Then the dust came up out of the ground.' },
      { id: 'lab', line: 'Doctor Gorr worked through the night on his Engine, while Yara drew green fields.' },
      { id: 'edwin', line: 'Edwin Hale brought the council’s deadline, and a stone too bright to trust.' },
      { id: 'engine', line: 'After Yara’s worst night, Gorr set the stone in the Engine.' },
    ],
  },
  {
    id: 'prologue', label: 'Prologue', title: 'Millbrook', emblem: 'lantern',
    blurb: 'The last morning in the mining village, and the day the ground broke.',
    beats: [
      { id: 'morning', line: 'Breakfast with Martha, Lily and Sam. Jonas promised to be home by supper.' },
      { id: 'mine', line: 'Down in the mine with Ob and Lauren, nine hours into the shift.' },
      { id: 'collapse', line: 'The ground shook from one end of the world to the other. The tunnel fell.' },
      { id: 'climb', line: 'Two hundred rungs up the old vent shaft. Nobody spoke.' },
      { id: 'village', line: 'Millbrook had burned. The square was empty.' },
      { id: 'home', line: 'The house was empty too. Jonas kept Lily’s green ribbon.' },
    ],
  },
  {
    id: 'one', label: 'Chapter One', title: 'A Year of Silence', emblem: 'sprout',
    blurb: 'Green Hollow: the one valley the fire went around.',
    beats: [
      { id: 'hollow', line: 'A year later. Green Hollow, with Ob and Lauren.' },
      { id: 'tilled', line: 'Jonas turned the soil in his corner of the field.' },
      { id: 'planted', line: 'Turnip seeds, one a square. “You can’t kill a turnip.”' },
      { id: 'watered', line: 'Water from the well, every day, same as us.' },
      { id: 'wood', line: 'Wood for the fire.' },
      { id: 'stone', line: 'Stone from the rocks south of the road.' },
      { id: 'night', line: 'The first night in the cabin.' },
      { id: 'harvest', line: 'The first turnips came up. Something still grows.' },
    ],
  },
  {
    id: 'two', label: 'Chapter Two', title: 'The Road South', emblem: 'seal', soon: true,
    blurb: 'Someone should go and see. Coming in a later update.',
    beats: [],
  },
];

interface Saved { chapter: string; beats: string[] }

const KEY = 'titan-progress';

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '') as Saved;
    if (s && Array.isArray(s.beats)) return s;
  } catch { /* nothing saved yet */ }
  return { chapter: 'opening', beats: [] };
}

let state = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ } };

export function chapterById(id: string): Chapter {
  return CHAPTERS.find((c) => c.id === id) ?? CHAPTERS[0];
}

/** The chapter being played now. */
export function currentChapter(): Chapter { return chapterById(state.chapter); }

export function startChapter(id: string): void {
  state.chapter = id;
  save();
}

/** Records that a moment of the story has happened. Returns true the first time. */
export function mark(beat: string): boolean {
  if (state.beats.includes(beat)) return false;
  state.beats.push(beat);
  const ch = CHAPTERS.find((c) => c.beats.some((b) => b.id === beat));
  if (ch) state.chapter = ch.id;
  save();
  return true;
}

export const done = (beat: string): boolean => state.beats.includes(beat);

/** Share of the story that is in the game so far, 0..1. */
export function storyShare(): number {
  const all = CHAPTERS.flatMap((c) => c.beats);
  return all.length ? all.filter((b) => done(b.id)).length / all.length : 0;
}

/** Beats played in a chapter, and how many it has. */
export function chapterShare(c: Chapter): [number, number] {
  return [c.beats.filter((b) => done(b.id)).length, c.beats.length];
}

/** Whether a chapter is finished, being played, or still ahead. */
export function chapterState(c: Chapter): 'done' | 'now' | 'ahead' | 'soon' {
  if (c.soon) return 'soon';
  const [n, total] = chapterShare(c);
  if (c.id === state.chapter) return n === total && total > 0 ? 'done' : 'now';
  if (n === total && total > 0) return 'done';
  const here = CHAPTERS.findIndex((x) => x.id === state.chapter);
  return CHAPTERS.indexOf(c) < here ? 'done' : 'ahead';
}

/** Starting over: the prologue or the whole story from the top. */
export function resetFrom(chapter: string): void {
  const i = CHAPTERS.findIndex((c) => c.id === chapter);
  const keep = new Set(CHAPTERS.slice(0, Math.max(0, i)).flatMap((c) => c.beats.map((b) => b.id)));
  state = { chapter, beats: state.beats.filter((b) => keep.has(b)) };
  save();
}
