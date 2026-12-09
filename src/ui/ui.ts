import './style.css';

const root = () => document.getElementById('ui')!;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
}

/** Adds a node to the UI layer, fading it in. */
export function mount<T extends HTMLElement>(node: T, fadeIn = true): T {
  if (fadeIn) node.classList.add('fade', 'hidden');
  root().appendChild(node);
  if (fadeIn) requestAnimationFrame(() => requestAnimationFrame(() => node.classList.remove('hidden', 'lift')));
  return node;
}

export function unmount(node: HTMLElement | null | undefined, ms = 420): void {
  if (!node) return;
  node.classList.add('fade', 'hidden');
  window.setTimeout(() => node.remove(), ms);
}

export function clearUI(): void {
  root().innerHTML = '';
}

export const ICON = {
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4.5h9a4 4 0 0 1 4 4V20H9a4 4 0 0 1-4-4z"/><path d="M5 16a4 4 0 0 1 4-4h9"/></svg>',
  people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9.5" r="2.4"/><path d="M15.5 14.4A4.5 4.5 0 0 1 21 19"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-6.5 8 6.5V20H4z"/><path d="M10 20v-5h4v5"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 5h11l-2.5 4L17 13H6"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
};

export interface MenuRow {
  label: string;
  note?: string;
  icon: string;
  tint: string;
  active?: boolean;
  locked?: boolean;
  onSelect?: () => void;
}

/** iOS-style grouped list in a rounded sheet. Returns a close function. */
export function sheet(title: string, sub: string, groups: MenuRow[][], onClose: () => void): () => void {
  const scrim = el('div', 'scrim');
  const box = el('div', 'sheet');
  box.appendChild(el('h3', '', title));
  box.appendChild(el('div', 'sub', sub));
  for (const g of groups) {
    const grp = el('div', 'group');
    for (const r of g) {
      const row = el('button', 'row' + (r.locked ? ' locked' : ''));
      row.innerHTML =
        `<span class="icon" style="background:${r.tint}">${r.icon}</span>` +
        `<span class="label">${r.label}${r.note ? `<small>${r.note}</small>` : ''}</span>` +
        `<span class="trail">${r.active ? ICON.check : r.locked ? ICON.lock : ''}</span>`;
      if (!r.locked && r.onSelect) row.addEventListener('click', () => r.onSelect!());
      grp.appendChild(row);
    }
    box.appendChild(grp);
  }
  scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
  mount(scrim);
  mount(box);
  let open = true;
  function close() {
    if (!open) return;
    open = false;
    unmount(scrim, 250);
    unmount(box, 250);
    onClose();
  }
  return close;
}
