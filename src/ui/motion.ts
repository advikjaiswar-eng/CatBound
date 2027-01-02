import { VIEW } from '../core/view';

/** Where something is on the glass: its middle, and how wide. */
export interface Spot { x: number; y: number; w: number }
/** Things that move on a page, set down once. Nothing here ever holds up a press: the page has already changed, and this only shows how. */
export const MOTION = { /** Something has locked into place. */ lock: (_hard: boolean) => {} };
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const OUT = 'cubic-bezier(.2, .8, .3, 1)';

export const spot = (e: Element): Spot => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: VIEW.turned ? b.height : b.width }; };
/** From one place to another as the page sees it, which may be turned on its side and may be drawn larger than it says. */
export const across = (from: Spot, to: Spot, turned = false, zoom = 1) => { const x = (from.x - to.x) / zoom, y = (from.y - to.y) / zoom; return { x: turned ? y : x, y: turned ? -x : y, k: from.w / (to.w || 1) }; };
/** Rattling, less and less, and it ends exactly where it belongs. */
export const rattle = (n = 7, deg = 13, px = 4): Keyframe[] => [...Array.from({ length: n }, (_, i) => { const k = (i % 2 ? -1 : 1) * (1 - i / n); return { transform: `translateX(${(px * k).toFixed(2)}px) rotate(${(deg * k).toFixed(2)}deg)` }; }), { transform: 'none' }];
const zoomOf = (e: Element) => { const p = e.closest<HTMLElement>('.kit'); return p?.offsetWidth ? spot(p).w / p.offsetWidth : 1; };
/** The last of it: a knock, and a ring that opens out of the slot. */
const shut = (e: Element, slot: Element | null, hard: boolean) => { e.animate([{ scale: 1.22 }, { scale: 0.88, offset: 0.45 }, { scale: 1 }], 200); slot?.animate([{ outline: '5px solid #fff', outlineOffset: '-2px' }, { outline: '2px solid transparent', outlineOffset: '12px' }], { duration: 300, easing: 'ease-out' }); MOTION.lock(hard); };

export interface Land { slot?: Element | null; /** Only slides over, without a word. */ soft?: boolean; hard?: boolean; wait?: number }
/** It was there, and now it is here: over in an arc, a rattle, and locked. */
export function land(e: Element | null | undefined, from: Spot | undefined, o: Land = {}) {
  if (!e || !from) return; if (still()) { if (!o.soft) MOTION.lock(!!o.hard); return; }
  const d = across(from, spot(e), VIEW.turned, zoomOf(e)), slot = o.slot ?? null; if (o.soft && Math.hypot(d.x, d.y) < 3) return; slot?.classList.add('landing', ...(o.soft ? [] : ['bare']));
  const at = (k: number, up: number, size: number) => `translate(${(d.x * k).toFixed(1)}px, ${(d.y * k - up).toFixed(1)}px) scale(${size.toFixed(3)})`, far = Math.min(26, Math.hypot(d.x, d.y) * 0.16);
  const a = e.animate(o.soft ? [{ transform: at(1, 0, d.k) }, { transform: 'none' }] : [{ transform: at(1, 0, d.k) }, { transform: at(0.42, far, 1.25 * (1 + d.k) / 2), offset: 0.5 }, { transform: 'translate(0, 0) scale(1.12)' }], { duration: o.soft ? 260 : 340, delay: o.wait ?? 0, easing: OUT, fill: 'backwards' });
  a.onfinish = () => { if (!e.isConnected) return; if (o.soft) { slot?.classList.remove('landing'); return; } e.animate(rattle(), 420).onfinish = () => { slot?.classList.remove('landing', 'bare'); if (e.isConnected) shut(e, slot, !!o.hard); }; };
}
/** Already where it belongs: a rattle, and locked. */
export function stamp(e: Element | null | undefined, o: Land = {}) { if (!e) return; if (still()) { MOTION.lock(!!o.hard); return; } e.animate(rattle(6, 2.5, 4), { duration: 340, delay: o.wait ?? 0 }).onfinish = () => { if (e.isConnected) shut(e, o.slot ?? null, !!o.hard); }; }
/** A small start, for whatever was just pressed or has just changed. */
export const hop = (e: Element | null | undefined, wait = 0) => { if (e && !still()) e.animate([{ translate: '0 0', scale: '1' }, { translate: '0 -7px', scale: '1.1 .96', offset: 0.35 }, { translate: '0 0', scale: '.94 1.07', offset: 0.7 }, { translate: '0 0', scale: '1' }], { duration: 280, delay: wait }); };
/** In from the left, and it catches on its nail. For lines of writing. */
export const slide = (e: Element | null | undefined, wait = 0) => { if (e && !still()) e.animate([{ transform: 'translateX(-46px)', opacity: 0 }, { transform: 'translateX(7px)', opacity: 1, offset: 0.5 }, { transform: 'translateX(-4px)', offset: 0.68 }, { transform: 'translateX(2px)', offset: 0.84 }, { transform: 'none' }], { duration: 460, delay: wait, easing: 'ease-out', fill: 'backwards' }); };
/** A bar that fills from where it was. */
export const fill = (e: Element | null | undefined, from: number, to: number, pseudo?: string) => { if (e && !still() && to > from) e.animate([{ transform: `scaleX(${from})` }, { transform: `scaleX(${to})` }], { duration: 800, delay: 250, easing: OUT, fill: 'backwards', ...(pseudo ? { pseudoElement: pseudo } : {}) }); };
/** Something that goes across the page and is gone: a petal paid, a pin let go. */
export function toss(page: Element | null | undefined, what: Element, from: Spot, to: Spot | null, wait = 0) {
  if (!page || still()) return; const box = document.createElement('i'); box.className = 'tossed'; box.append(what); page.append(box); box.style.width = `${from.w / zoomOf(box)}px`;
  const here = spot(box), z = zoomOf(box), a = across(from, here, VIEW.turned, z), b = to ? across(to, here, VIEW.turned, z) : { x: a.x + 14, y: a.y + 90 };
  box.animate([{ transform: `translate(${a.x}px, ${a.y}px) rotate(0deg)`, opacity: 1 }, ...(to ? [{ transform: `translate(${(a.x + b.x) / 2}px, ${Math.min(a.y, b.y) + 30}px) rotate(130deg) scale(1.3)`, offset: 0.5 }] : []), { transform: `translate(${b.x}px, ${b.y}px) rotate(${to ? 250 : 50}deg)`, opacity: to ? 1 : 0 }], { duration: to ? 420 : 320, delay: wait, easing: to ? 'ease-in-out' : 'ease-in', fill: 'both' }).onfinish = () => box.remove();
}
/** Once it can be seen, and not before. */
export const shownAt = (e: Element, f: () => void) => { const o = new IntersectionObserver((all) => { if (!all.some((q) => q.isIntersecting)) return; o.disconnect(); if (e.isConnected) f(); }, { threshold: 0.6 }); o.observe(e); };
/** Everything with a name, in its slot (`s:`) and at home (`h:`). */
export const lay = (root: Element) => { const out = new Map<string, Spot>(); for (const e of root.querySelectorAll<HTMLElement>('[data-slot], [data-home]')) { const p = e.querySelector('svg'); if (p) out.set(e.dataset.slot ? `s:${e.dataset.slot}` : `h:${e.dataset.home}`, spot(p)); } const row = root.querySelector('[data-slot]')?.parentElement; if (row) out.set('row', spot(row)); return out; };
/** What went where between two looks at the same page: up to a slot, along to another one, or home again. */
export const moves = (was: ReadonlyMap<string, unknown>, now: Iterable<string>): { id: string; how: 'on' | 'over' | 'off' }[] => {
  const on = new Set([...now].filter((k) => k.startsWith('s:'))), out: { id: string; how: 'on' | 'over' | 'off' }[] = [];
  for (const k of on) { const id = k.slice(2); if (was.has(k)) out.push({ id, how: 'over' }); else if (was.has(`h:${id}`)) out.push({ id, how: 'on' }); }
  for (const k of was.keys()) if (k.startsWith('s:') && !on.has(k) && was.has(`h:${k.slice(2)}`)) out.push({ id: k.slice(2), how: 'off' }); return out;
};
export function settle(root: Element, was: Map<string, Spot>) {
  const pic = (sel: string) => { const slot = root.querySelector(sel); return { slot, e: slot?.querySelector('svg') }; };
  const now = lay(root), a = was.get('row'), b = now.get('row'), same = (p?: Spot) => p && a && b && { ...p, x: p.x + b.x - a.x, y: p.y + b.y - a.y }; // The page may have scrolled under them.
  for (const { id, how } of moves(was, now.keys())) { const { slot, e } = pic(how === 'off' ? `[data-home="${id}"]` : `[data-slot="${id}"]`); land(e, how === 'over' ? same(was.get(`s:${id}`)) : was.get(how === 'on' ? `h:${id}` : `s:${id}`), { slot, soft: how !== 'on' }); }
}
