import type { CropId, ItemId } from '../art/hollow';

export type { ItemId };

/** What an item is for. Tools are used on the tile in front; seeds are planted. */
export interface ItemDef {
  name: string;
  kind: 'tool' | 'seed' | 'crop' | 'material';
  /** How many fit in one slot. Tools never stack. */
  stack: number;
  /** For seeds: what grows. */
  grows?: CropId;
}

export const ITEMS: Record<ItemId, ItemDef> = {
  axe: { name: 'Axe', kind: 'tool', stack: 1 },
  pickaxe: { name: 'Pickaxe', kind: 'tool', stack: 1 },
  hoe: { name: 'Hoe', kind: 'tool', stack: 1 },
  can: { name: 'Watering can', kind: 'tool', stack: 1 },
  wood: { name: 'Wood', kind: 'material', stack: 99 },
  stone: { name: 'Stone', kind: 'material', stack: 99 },
  ore: { name: 'Copper ore', kind: 'material', stack: 99 },
  'turnip-seeds': { name: 'Turnip seeds', kind: 'seed', stack: 99, grows: 'turnip' },
  'potato-seeds': { name: 'Potato seeds', kind: 'seed', stack: 99, grows: 'potato' },
  turnip: { name: 'Turnip', kind: 'crop', stack: 99 },
  potato: { name: 'Potato', kind: 'crop', stack: 99 },
};

/** Watered days a crop needs to reach each stage: sprout, young, ready. */
export const GROWTH: Record<CropId, [number, number, number]> = {
  turnip: [1, 2, 4],
  potato: [1, 3, 6],
};

export type Slot = { id: ItemId; n: number } | null;

export const SLOTS = 24;
export const HOTBAR = 8;
/** Water the can holds when full. */
export const CAN_SIZE = 12;

/** A backpack of slots. The first HOTBAR slots are the hotbar. */
export class Inventory {
  slots: Slot[];
  constructor(slots?: Slot[]) {
    this.slots = Array.from({ length: SLOTS }, (_, i) => slots?.[i] ?? null);
  }

  count(id: ItemId): number {
    return this.slots.reduce((sum, s) => sum + (s?.id === id ? s.n : 0), 0);
  }

  /** Adds items, filling stacks first. Returns how many did not fit. */
  add(id: ItemId, n: number): number {
    const max = ITEMS[id].stack;
    for (const s of this.slots) {
      if (!n) break;
      if (s?.id === id && s.n < max) { const k = Math.min(n, max - s.n); s.n += k; n -= k; }
    }
    for (let i = 0; i < this.slots.length && n; i++) {
      if (this.slots[i]) continue;
      const k = Math.min(n, max);
      this.slots[i] = { id, n: k };
      n -= k;
    }
    return n;
  }

  /** Takes one from a slot; empties it when the stack runs out. */
  takeOne(i: number): void {
    const s = this.slots[i];
    if (!s) return;
    if (--s.n <= 0) this.slots[i] = null;
  }

  swap(a: number, b: number): void {
    if (a === b) return;
    const sa = this.slots[a], sb = this.slots[b];
    // The same item merges into one stack where it fits.
    if (sa && sb && sa.id === sb.id && ITEMS[sa.id].stack > 1) {
      const k = Math.min(sa.n, ITEMS[sb.id].stack - sb.n);
      sb.n += k; sa.n -= k;
      if (!sa.n) this.slots[a] = null;
      return;
    }
    this.slots[a] = sb;
    this.slots[b] = sa;
  }
}
