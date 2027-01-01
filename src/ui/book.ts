import { codeName, keyName } from '../data/bindings';
import { local, VIEW } from '../core/view';
import { ABOUT, FOLK, FOLK_IDS, FOLK_NAMES, type FolkId } from '../data/folk';
import { placeOf, type NpcId } from '../data/regions';
import { REGION_IDS, type RegionId } from '../data/world';
import type { Outfit } from '../story/actors';
import { OUTFITS } from '../story/actors';
import { finished, keepsakes, QUESTS, type Quest } from '../story/quests';
import { NAMES, STEPS } from '../story/script';
import { clock } from '../story/side';
import { barredBy, BRANCHES, flames, LIVES, priceOf, UPGRADE_IDS, UPGRADES, type Branch, type StoryState, type UpgradeId } from '../story/state';
import type { Bench, Story } from '../story/story';
import type { Input } from '../input/input';
import type { SaveData } from '../save/save';
import { PETAL } from './icons';
import { campsIn, centreOf, drawPins, drawSheet, nameOf, SHEET, spotOn } from './sheet';

export type Page = 'map' | 'journal' | 'craft' | 'people';
export const PAGES: readonly (readonly [Page | 'bag', string])[] = [['map', 'Map'], ['journal', 'Journal'], ['craft', 'Upgrades'], ['people', 'People'], ['bag', 'Weapons']];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export const tabs = (on: Page | 'bag') => `<nav class="tabs" role="tablist">${PAGES.map(([id, name]) => `<button role="tab" aria-selected="${id === on}" class="${id === on ? 'on' : ''}" data-page="${id}">${name}</button>`).join('')}</nav>`;
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
/** A face for the book, out of the same colours they are made of. */
const face = (id: string, known: boolean) => {
  if (id === 'moss' || id === 'dapple' || id === 'speck' || id === 'flicker' || id === 'button') { const [c, e] = id === 'moss' ? ['#9fae9a', '#5f7f74'] : id === 'dapple' ? ['#e6ccd8', '#94687f'] : ['#dcefe2', '#6fa896']; return `<svg viewBox="0 0 60 60" aria-hidden="true"><g stroke="#2b1d42" stroke-width="2.500" stroke-linejoin="round" stroke-linecap="round" ${known ? '' : 'opacity=".25"'}><path d="M24 18C20 8 12 8 9 4M36 18c4-10 12-10 15-14" fill="none" stroke="${known ? e : '#2b1d42'}" stroke-width="4"/><circle cx="30" cy="34" r="19" fill="${known ? c : '#cbb890'}"/><g fill="#2b1d42" stroke="none"><circle cx="22" cy="33" r="4"/><circle cx="38" cy="33" r="4"/></g></g></svg>`; }
  const o = (OUTFITS as Partial<Record<string, Outfit>>)[id], c = known && o ? hex(o.coat) : '#cbb890', m = known && o ? hex(o.mark) : '#b5a27c', p = known && o ? hex(o.pale) : '#dccba4', k = known && o ? hex(o.cloth) : '#b5a27c';
  return `<svg viewBox="0 0 60 60" aria-hidden="true"><g stroke="#2b1d42" stroke-width="2.500" stroke-linejoin="round" stroke-linecap="round"><path d="M12 60c0-12 36-12 36 0Z" fill="${k}"/><path d="M12 30 11 8l13 9h12l13-9-1 22" fill="${m}"/><ellipse cx="30" cy="32" rx="20" ry="17" fill="${c}"/><ellipse cx="30" cy="40" rx="9" ry="7" fill="${p}" stroke="none"/>${known ? '<g fill="#2b1d42" stroke="none"><ellipse cx="22" cy="31" rx="2.800" ry="3.600"/><ellipse cx="38" cy="31" rx="2.800" ry="3.600"/></g><path d="M27 38h6l-3 3Zm3 3v2" fill="#d8607a"/>' : ''}</g></svg>`;
};
interface Deps { root: HTMLElement; story: () => Story | null; save: SaveData; input: Input; close: () => void; bag: () => void; sound: () => void; kept: () => void }
const MAIN: readonly NpcId[] = ['tansy', 'marrow', 'pip', 'quince', 'moss', 'bristle', 'dov', 'ros'];
const SAYS: Partial<Record<NpcId, string>> = { tansy: 'Knits. Notices.', marrow: 'A smith with very little to say.', pip: 'Always first to find anything.', quince: 'Jam, mostly.', moss: 'Old moth. Mends what cannot be hammered.', bristle: 'Runs the harbour by shouting at it.', dov: 'Counts crates.', ros: 'Waits on the quay.' };
/** When to stop calling somebody new. */
export const met = (s: StoryState, id: string) => s.flags[`met-${id}`] === true || QUESTS.some((q) => q.by === id && s.quests[q.id] !== undefined);

export class Book {
  page: Page = 'map'; bench: Bench | null = null; private at: RegionId = 'meadow'; /** What part of the sheet is being looked at: middle, and how wide. */ private eye = { x: 900, y: 530, w: 1800 }; private moved = 0; private seen: Story | null = null;
  constructor(private readonly d: Deps) {}
  show(page: Page, bench: Bench | null = null) { const st = this.d.story(); if (!st) return; this.page = page; this.bench = bench === 'map' ? null : bench; if (st !== this.seen) { this.seen = st; this.at = st.region; this.find(); } this.draw(); }
  private find() { const st = this.d.story()!, p = spotOn(st.region, st.hero); this.eye = { x: p.x, y: p.y, w: VIEW.w < 700 ? 620 : 980 }; }

  private draw(focus = '') {
    const st = this.d.story()!, s = st.s, root = this.d.root, top = root.querySelector('.leaf')?.scrollTop ?? 0, same = root.querySelector('.book')?.getAttribute('data-page') === this.page; root.className = 'on pause';
    const body = this.page === 'map' ? this.map(st) : this.page === 'journal' ? this.journal(st) : this.page === 'craft' ? this.craft(st) : this.people(st);
    root.innerHTML = `<div class="panel book" data-page="${this.page}" role="dialog" aria-label="${PAGES.find(([p]) => p === this.page)![1]}"><header>${tabs(this.page)}<div class="row"><span class="purse">${PETAL}<b>${s.petals}</b></span><button class="main" id="resume">Close</button></div></header>${body}</div>`;
    const on = (sel: string, fn: (b: HTMLElement) => void) => root.querySelectorAll<HTMLElement>(sel).forEach((b) => { b.onclick = () => { this.d.sound(); fn(b); }; });
    on('#resume', () => this.d.close()); on('[data-page]:not(.panel)', (b) => this.turn(b.dataset.page as Page | 'bag'));
    on('button[data-track]', (b) => { s.track = s.track === b.dataset.track ? null : b.dataset.track!; this.d.kept(); this.draw(`[data-track="${b.dataset.track}"]`); });
    on('[data-go]', (b) => { const to = b.dataset.go as RegionId; s.going = s.going === to ? null : to; this.d.kept(); this.draw('[data-go]'); });
    on('[data-at]', (b) => { this.at = b.dataset.at as RegionId; const c = centreOf(this.at); this.eye.x = c.x; this.eye.y = c.y; this.eye.w = Math.min(this.eye.w, 900); this.draw(`[data-at="${this.at}"]`); });
    on('[data-where]', (b) => { this.at = b.dataset.where as RegionId; this.page = 'map'; const c = centreOf(this.at); this.eye = { x: c.x, y: c.y, w: VIEW.w < 700 ? 560 : 900 }; this.draw(); });
    on('[data-buy]', (b) => { if (st.buy(b.dataset.buy as UpgradeId)) { this.bought = b.dataset.buy!; } this.draw(`[data-buy="${b.dataset.buy}"]`); this.bought = ''; });
    if (this.page === 'map') this.hold(); const leaf = root.querySelector('.leaf'); if (leaf && same) leaf.scrollTop = top;
    (focus && root.querySelector<HTMLElement>(focus) || root.querySelector<HTMLElement>(`.tabs .on`))?.focus({ preventScroll: true });
  }
  private bought = '';
  turn(p: Page | 'bag') { if (p === 'bag') { this.d.bag(); return; } this.page = p; this.draw(); }

  // --- map ---
  private sheet = ''; private sheetOf: unknown = null;
  private map(st: Story) {
    const r = this.at, s = st.s, on = st.reached.includes(r), here = r === st.region; if (this.sheetOf !== st) { this.sheetOf = st; } this.sheet = drawSheet(st);
    const l = s.lanterns[r], open = st.side.open.filter((q) => st.side.part(q)?.at === r), asks = on ? st.side.offers(r).length : 0, camps = campsIn(r), done = l?.now === 'blaze' ? camps.length : camps.filter((c) => s.camps[r].includes(c.id)).length, folk = new Set(FOLK[r].map((n) => n.id as string));
    const light = !l ? (on ? 'The lantern is dark.' : '') : l.now === 'blaze' ? 'The lantern burns bright.' : 'The lantern burns low.';
    const way = here ? '<p>You are here.</p>' : !on ? '<p>Follow the road to find it.</p>' : `<button class="main" data-go="${r}">${s.going === r ? 'Stop showing the road' : 'Show me the road'}</button><p class="note">${s.going === r ? 'Follow the green marker on foot.' : 'You walk there, gate by gate.'}${st.carted ? ' Or ride with Hob. His cart waits by the road.' : ''}</p>`;
    return `<div class="atlas"><div class="sheet" id="sheet" aria-label="Map. Drag to move, scroll to zoom."><svg id="map" preserveAspectRatio="xMidYMid slice"><g>${this.sheet}</g><g id="marks">${drawPins(st)}</g></svg><div class="zoom"><button id="in" aria-label="Closer">+</button><button id="out" aria-label="Further">−</button><button id="me" aria-label="Find me">Me</button></div></div>
      <aside class="leaf"><div class="chips">${REGION_IDS.map((q, i) => `<button data-at="${q}" class="${q === r ? 'on' : ''}" aria-pressed="${q === r}">${st.reached.includes(q) ? nameOf(q) : `Chapter ${i + 1}`}</button>`).join('')}</div>
      <h3>${on ? nameOf(r) : 'Not walked yet'}</h3>${on ? `<p>${light} ${done < camps.length ? `${camps.length - done} ${camps.length - done === 1 ? 'nest' : 'nests'} of trouble left.` : 'The roads are clear.'}</p>` : ''}${way}
      ${asks ? `<p class="ask">${asks === 1 ? 'Somebody here has' : `${asks} people here have`} a favour to ask.</p>` : ''}${open.length ? `<h4>Promised here</h4>${open.map((q) => this.line(st, q)).join('')}` : ''}${on && folk.size ? `<h4>People</h4><p>${[[...folk].filter((f) => met(s, f)).map((f) => FOLK_NAMES[f as FolkId]).join(', '), ((n) => (n ? `${n} you have not met.` : ''))([...folk].filter((f) => !met(s, f)).length)].filter(Boolean).join('. ')}</p>` : ''}</aside></div>`;
  }
  private line(st: Story, q: Quest) { const p = st.side.part(q), on = st.s.track === q.id; return `<button class="promise ${on ? 'on' : ''}" data-track="${q.id}" aria-pressed="${on}"><b>${esc(q.name)}</b><small>${esc(p?.goal ?? '')}</small><i>${on ? 'Following' : 'Follow'}</i></button>`; }
  /** Dragging, pinching, scrolling and the three small buttons. */
  private hold() {
    const box = this.d.root.querySelector<HTMLElement>('#sheet')!, svg = box.querySelector<SVGSVGElement>('#map')!, marks = svg.querySelector<SVGGElement>('#marks')!, size = () => (VIEW.turned ? { w: box.offsetWidth, h: box.offsetHeight } : { w: box.clientWidth, h: box.clientHeight }), e = this.eye;
    const look = () => { const b = size(), ratio = b.h / (b.w || 1); e.w = Math.min(Math.max(e.w, 260), Math.max(SHEET.w, SHEET.h / ratio)); const h = e.w * ratio, mx = Math.min(e.w / 2, SHEET.w / 2), my = Math.min(h / 2, SHEET.h / 2); e.x = Math.min(SHEET.w - mx, Math.max(mx, e.x)); e.y = Math.min(SHEET.h - my, Math.max(my, e.y)); svg.setAttribute('viewBox', `${e.x - e.w / 2} ${e.y - h / 2} ${e.w} ${h}`); const k = (e.w / (b.w || 1)) * (VIEW.w < 700 ? 0.95 : 1.05); marks.style.setProperty('--k', String(Math.max(0.55, k))); };
    const zoom = (f: number, px?: number, py?: number) => { const b = size(), r = this.corner(box), fx = px === undefined ? 0 : (px - r.x) / b.w - 0.5, fy = py === undefined ? 0 : (py - r.y) / b.h - 0.5, was = e.w; e.w *= f; const now = Math.min(Math.max(e.w, 260), Math.max(SHEET.w, (SHEET.h * b.w) / b.h)); e.w = now; e.x += fx * (was - now); e.y += fy * (was - now) * (b.h / b.w); look(); };
    const down = new Map<number, { x: number; y: number }>(); let gap = 0;
    svg.onpointerdown = (q) => { svg.setPointerCapture(q.pointerId); down.set(q.pointerId, local(q)); this.moved = 0; gap = 0; };
    svg.onpointermove = (q) => {
      const a = down.get(q.pointerId); if (!a) return; const b = local(q), k = e.w / (size().w || 1); down.set(q.pointerId, b); this.moved += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
      if (down.size === 1) { e.x -= (b.x - a.x) * k; e.y -= (b.y - a.y) * k; look(); return; }
      const [u, v] = [...down.values()] as [{ x: number; y: number }, { x: number; y: number }], d = Math.hypot(u.x - v.x, u.y - v.y); if (gap) zoom(gap / d, (u.x + v.x) / 2, (u.y + v.y) / 2); gap = d;
    };
    svg.onpointerup = svg.onpointercancel = (q) => { const p = local(q); down.delete(q.pointerId); gap = 0; if (q.type === 'pointerup' && this.moved < 9) this.tap(p, box); };
    box.onwheel = (q) => { q.preventDefault(); const p = local(q); zoom(Math.exp(Math.max(-60, Math.min(60, q.deltaY)) * 0.004), p.x, p.y); };
    const b = (id: string, fn: () => void) => { box.querySelector<HTMLElement>(id)!.onclick = () => { this.d.sound(); fn(); }; }; b('#in', () => zoom(0.7)); b('#out', () => zoom(1.43)); b('#me', () => { this.at = this.d.story()!.region; this.find(); this.draw('#me'); }); look(); requestAnimationFrame(look);
  }
  private corner(el: HTMLElement) { const r = el.getBoundingClientRect(); return VIEW.turned ? { x: r.top, y: VIEW.h - r.right } : { x: r.left, y: r.top }; }
  /** The nearest thing to a finger, which is never very exact. */
  private tap(p: { x: number; y: number }, box: HTMLElement) {
    const r = this.corner(box), w = box.offsetWidth, h = box.offsetHeight, e = this.eye, x = e.x + ((p.x - r.x) / w - 0.5) * e.w, y = e.y + ((p.y - r.y) / h - 0.5) * e.w * (h / w), k = e.w / w; let best: SVGGElement | null = null, d = 30 * k;
    box.querySelectorAll<SVGGElement>('.mark').forEach((m) => { const t = /translate\(([-\d.]+) ([-\d.]+)/.exec(m.getAttribute('transform') ?? ''); if (!t) return; const q = Math.hypot(Number(t[1]) - x, Number(t[2]) - 16 * k - y); if (q < d) { d = q; best = m; } });
    const hit = best as SVGGElement | null, st = this.d.story()!; if (hit?.dataset.track) { this.d.sound(); st.s.track = hit.dataset.track; this.at = st.side.whereIs(QUESTS.find((q) => q.id === hit.dataset.track)!); this.d.kept(); this.draw(); return; }
    const near = hit?.dataset.region as RegionId | undefined ?? REGION_IDS.map((q) => ({ q, d: Math.hypot(centreOf(q).x - x, centreOf(q).y - y) })).filter((q) => q.d < 165).sort((a, b) => a.d - b.d)[0]?.q; if (near) { this.d.sound(); this.at = near; this.draw(); }
  }

  // --- journal ---
  private journal(st: Story) {
    const s = st.s, open = st.side.open, done = keepsakes(s), asks = st.reached.map((r) => ({ r, n: st.side.offers(r).length })).filter((q) => q.n), i = REGION_IDS.indexOf(st.region), best = Object.entries(s.best), goal = st.step.do === 'free' && i < 4 && !st.reached.includes(REGION_IDS[i + 1]!) ? st.goal : st.goal;
    return `<div class="leaf diary"><section><h3>The road</h3><div class="main-line"><b>Chapter ${i + 1}: ${placeOf(st.region).name}</b><p>${esc(goal)}</p></div>
      <div class="walked">${REGION_IDS.map((r) => { const n = STEPS[r].length, k = Math.min(n - 1, s.step[r]), l = s.lanterns[r]; return `<div title="${nameOf(r)}"><i style="--k:${st.reached.includes(r) ? Math.max(0.06, k / (n - 1)) : 0}" class="${l?.now ?? ''}"></i><small>${st.reached.includes(r) ? nameOf(r) : '. . .'}</small></div>`; }).join('')}</div>
      <h3>Promised <em>${open.length}</em></h3>${open.length ? open.map((q) => `<div class="deed ${s.track === q.id ? 'on' : ''}">${face(q.by, true)}<div><b>${esc(q.name)}</b><p>${esc(q.about)}</p><p class="next">${esc(st.side.part(q)?.goal ?? '')}</p><div class="steps">${q.parts.map((_, n) => `<i class="${n < (s.quests[q.id] ?? 0) ? 'on' : ''}"></i>`).join('')}</div></div><div class="col"><button data-track="${q.id}">${s.track === q.id ? 'Following' : 'Follow'}</button><button data-where="${st.side.whereIs(q)}">On the map</button></div></div>`).join('') : '<p>Nothing just now. Look for three dots over somebody\'s head.</p>'}
      ${asks.length ? `<h3>Somebody would like a word</h3><div class="row wrap">${asks.map((q) => `<button data-where="${q.r}">${nameOf(q.r)}: ${q.n}</button>`).join('')}</div>` : ''}</section>
      <section><h3>Keepsakes <em>${done.length} of ${QUESTS.length}</em></h3><p class="note">People trust you with better work when they see these.</p><div class="shelf">${QUESTS.map((q) => { const on = finished(s, q.id) || s.kept.includes(q.id); return `<div class="${on ? 'on' : ''}" ${on ? '' : 'aria-hidden="true"'}><b>${on ? esc(q.keep) : ''}</b><small>${on ? esc(q.name) : ''}</small></div>`; }).join('')}</div>
      ${best.length ? `<h3>Bests</h3><dl class="bests">${best.map(([k, v]) => { const [id, n] = k.split('.'), q = QUESTS.find((o) => o.id === id); return `<dt>${k === 'ring' ? 'Marrow\'s ring' : esc(q?.parts[Number(n)]?.goal ?? q?.name ?? k)}</dt><dd>${k === 'ring' ? `${v} waves` : clock(v)}</dd>`; }).join('')}</dl>` : ''}
      <h3>So far</h3><dl class="bests"><dt>${LIVES[s.life] || 'First life'}</dt><dd>${flames(s, 'blaze')} bright, ${flames(s, 'ember')} low</dd><dt>People met</dt><dd>${[...FOLK_IDS, ...MAIN].filter((f) => met(s, f)).length} of ${FOLK_IDS.length + MAIN.length}</dd></dl></section></div>`;
  }

  // --- upgrades ---
  private craft(st: Story) {
    const s = st.s, n = st.keepsakes, by = this.bench; const where: Record<'marrow' | 'moss' | 'hob', string> = { marrow: 'Marrow', moss: 'Moss', hob: 'Hob' };
    const card = (u: UpgradeId) => { const d = UPGRADES[u], k = s.upgrades[u], no = barredBy(s, u, n), full = k >= d.max, can = by === d.by, price = priceOf(s, u), after = 'after' in d ? d.after : ''; return `<div class="craft ${full ? 'full' : ''} ${k ? 'had' : ''} ${after ? 'child' : ''} ${this.bought === u ? 'new' : ''}"><div class="what"><b>${d.name}</b><small>${d.effect}${d.max > 1 ? ' each time' : ''}</small></div><div class="pips">${Array.from({ length: d.max }, (_, i) => `<i class="${i < k ? 'on' : ''}"></i>`).join('')}</div>${full ? '<span class="done">Done</span>' : can ? `<button data-buy="${u}" ${no ? 'disabled' : ''}>${no && no !== 'Not enough petals' ? no : `${PETAL}${price}`}</button>` : `<span class="cost">${no && no !== 'Not enough petals' ? no : `${PETAL}${price}`}</span>`}</div>`; };
    return `<div class="leaf bench"><p class="lead">${by ? `${where[by as 'marrow']} can do anything here with a button. ${n} ${n === 1 ? 'keepsake' : 'keepsakes'} on your belt.` : 'Talk to Marrow, Moss or Hob to have any of this done. Petals come from fights, favours and things you find.'}</p><div class="branches">${(Object.keys(BRANCHES) as Branch[]).map((b) => { const all = UPGRADE_IDS.filter((u) => UPGRADES[u].branch === b); return `<section class="${by && !all.some((u) => UPGRADES[u].by === by) ? 'dim' : ''}"><h3>${BRANCHES[b].name}<small>${BRANCHES[b].by}</small></h3>${all.map(card).join('')}</section>`; }).join('')}</div></div>`;
  }

  // --- people ---
  private people(st: Story) {
    const s = st.s, all: [string, string, RegionId | null][] = [...MAIN.map((id): [string, string, RegionId | null] => [id, SAYS[id] ?? '', REGION_IDS.find((r) => placeOf(r).npcs.some((n) => n.id === id)) ?? null]), ...FOLK_IDS.map((id): [string, string, RegionId | null] => [id, ABOUT[id], REGION_IDS.find((r) => FOLK[r].some((n) => n.id === id)) ?? null])], count = all.filter(([id]) => met(s, id)).length;
    return `<div class="leaf"><h3>People <em>${count} met</em></h3><div class="faces">${all.map(([id, about, r]) => { const on = met(s, id), mine = QUESTS.filter((q) => q.by === id), won = mine.filter((q) => finished(s, q.id) || s.kept.includes(q.id)).length; return `<div class="${on ? 'on' : ''}">${face(id, on)}<div><b>${on ? NAMES[id as NpcId] : 'Not met'}</b><p>${on ? about : r && st.reached.includes(r) ? `Somewhere in ${nameOf(r)}.` : ''}</p>${on && mine.length ? `<small>${won === mine.length ? 'All favours done' : `${won} of ${mine.length} favours done`}</small>` : on && id === 'hob' ? '<small>Takes you anywhere you have been</small>' : ''}</div></div>`; }).join('')}</div></div>`;
  }
  /** Which buttons open which page, for the foot of the pause menu. */
  keys() { const b = this.d.save.bindings; return `${codeName(b.map.kb)}, ${codeName(b.journal.kb)}, ${codeName(b.craft.kb)}, ${keyName(b, 'loadout', 'kb')}`; }
}
