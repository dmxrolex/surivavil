import type { CropId } from '../art/hollow';
import type { Slot } from './items';
import { CAN_SIZE, Inventory } from './items';

/** One worked tile of the field. */
export interface Plot {
  wet: boolean;
  crop?: { id: CropId; days: number };
  /** Days in a row with nothing planted; bare soil goes back to grass. */
  idle?: number;
}

/** Everything about life in Green Hollow that is kept between sessions. */
export interface HollowSave {
  version: 1;
  day: number;
  inv: Slot[];
  sel: number;
  water: number;
  /** Key "col,row" → plot. */
  farm: Record<string, Plot>;
  /** Per tree (by index on the map): the day it was cut, or null while standing. */
  trees: (number | null)[];
  /** Per rock: the day it was broken, or null while whole. */
  rocks: (number | null)[];
  /** Tutorial step; see HomesteadScene. */
  tut: number;
  /** Small story flags for Chapter One. */
  flags: Record<string, boolean>;
}

const KEY = 'titan-hollow';

export function newSave(): HollowSave {
  const inv = new Inventory();
  inv.add('hoe', 1);
  inv.add('turnip-seeds', 9);
  inv.add('can', 1);
  inv.add('axe', 1);
  inv.add('pickaxe', 1);
  inv.add('potato-seeds', 4);
  return { version: 1, day: 1, inv: inv.slots, sel: 0, water: CAN_SIZE, farm: {}, trees: [], rocks: [], tut: 0, flags: {} };
}

export function loadSave(): HollowSave | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as HollowSave;
    return s?.version === 1 ? s : null;
  } catch {
    return null;
  }
}

export function writeSave(s: HollowSave): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: play on without saving */ }
}

export function clearSave(): void {
  try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ }
}
