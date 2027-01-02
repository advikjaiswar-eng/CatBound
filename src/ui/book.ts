import { codeName, keyName, type Action } from '../data/bindings';
import { local, VIEW } from '../core/view';
import { ABOUT, FOLK, FOLK_IDS, type FolkId } from '../data/folk';
import { placeOf, type NpcId } from '../data/regions';
import { REGION_IDS, type RegionId } from '../data/world';
import { finished, keepsakes, QUESTS, type Quest } from '../story/quests';
import { NAMES, STEPS } from '../story/script';
import { clock } from '../story/side';
import { earned, FEAT, FEATS, hang, MAIN, met, part, PARTS, SHELVES, type Feat, type Shelf, whole } from '../story/feats';
import { FURTHER } from '../data/enemies';
import { lampsOf } from '../story/pace';
import { barredBy, BRANCHES, flames, LIVES, MAKER_IDS, MAKERS, type Maker, priceOf, UPGRADE_IDS, UPGRADES, type Branch, type StoryState, type UpgradeId, won } from '../story/state';
import { ELITES } from '../data/elites';
import type { Bench, Story } from '../story/story';
import type { Input } from '../input/input';
import type { SaveData } from '../save/save';
import { CLOUD, face, ICON, KEEP_ART, lamp, PLACE_ART, PRIZE_ART, UP_ART } from './art';
import { COMMAND_ICON, PETAL, SPELL_ICON, WEAPON_ICON } from './icons';
import { campsIn, centreOf, drawPins, drawSheet, mapped, nameOf, SHEET, spotOn } from './sheet';
import { fill, hop, land, type Spot, shownAt, slide, spot, stamp, toss } from './motion';
import { look, type Look, news } from '../story/news';
import { ONCE, READ, shown, value } from './stats';

export type Page = 'map' | 'journal' | 'craft' | 'people';
export const PAGES: readonly (readonly [Page | 'bag', string, Action | null])[] = [['map', 'Map', 'map'], ['journal', 'Journal', 'journal'], ['craft', 'Upgrades', 'craft'], ['people', 'People', null], ['bag', 'Weapons', 'loadout']];
/** An advancement borrows its picture from somewhere else in the book. */
export const artOf = (a: string) => { const [k, v = ''] = a.split(':') as [string, string?], from = (o: object) => (o as Record<string, string>)[v] ?? ''; return k === 'lamp' ? lamp(v === 'none' ? null : v as 'blaze' | 'ember') : k === 'face' ? face(v) : k === 'petal' ? PETAL : from(k === 'place' ? PLACE_ART : k === 'up' ? UP_ART : k === 'keep' ? KEEP_ART : k === 'prize' ? PRIZE_ART : k === 'weapon' ? WEAPON_ICON : k === 'spell' ? SPELL_ICON : k === 'command' ? COMMAND_ICON : ICON); };
const SHELF_ART: Record<Shelf, string> = { road: 'lamp:blaze', kind: 'art:heart', make: 'art:craft', scrap: 'art:bag', nose: 'art:map' };
/** Which promise is being followed. The same pin as on the map. */
const TACK = '<svg class="tack" viewBox="-19 -44 38 48" aria-hidden="true"><path d="M0 0C-18-19-14-41 0-41S18-19 0 0Z" fill="#2fd0b8" stroke="#24163a" stroke-width="4" stroke-linejoin="round"/><circle cy="-25" r="6" fill="#fff"/></svg>';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** The top of every page: where you are, what you have, and the way out. */
export const top = (on: Page | 'bag', save: SaveData, touch: boolean, petals: number | null, /** Upgrades that can be paid for now. */ ready = 0, /** Something learned or found, not yet looked at. */ fresh = false) => `<header class="top"><nav class="tabs" role="tablist">${PAGES.map(([id, name, key]) => `<button role="tab" aria-selected="${id === on}" class="t-${id} ${id === on ? 'on' : ''}" data-page="${id}">${ICON[id]}<b>${name}</b>${id === 'craft' && ready ? `<i class="ready" title="Ready to be made">${ready}</i>` : ''}${id === 'bag' && fresh ? '<i class="ready" title="Something new">1</i>' : ''}${touch || !key ? '' : `<kbd>${codeName(save.bindings[key].kb)}</kbd>`}</button>`).join('')}</nav><div class="ends">${petals === null ? '' : `<span class="purse" title="Moon petals">${PETAL}<b>${petals}</b></span>`}<button class="main" id="resume">${ICON.shut}<b>Close</b></button></div></header>`;
interface Deps { root: HTMLElement; story: () => Story | null; save: SaveData; input: Input; close: () => void; bag: () => void; sound: () => void; kept: () => void }
const SAYS: Partial<Record<NpcId, string>> = { tansy: 'Knits. Notices.', marrow: 'A smith with very little to say.', pip: 'Always first to find anything.', quince: 'Jam, mostly.', moss: 'Old moth. Mends what cannot be hammered.', bristle: 'Runs the harbour by shouting at it.', dov: 'Counts crates.', ros: 'Waits on the quay.' };
/** Somebody whose bench Wick has sat at, or at least seen. */
const knows = (s: StoryState, m: Maker, here: Bench | null = null) => m === here || met(s, m) || UPGRADE_IDS.some((u) => UPGRADES[u].by === m && s.upgrades[u]);
const WHAT: Record<Branch, string> = { blade: 'Hit harder', coat: 'Stay alive', magic: 'Better spells', dust: 'Help Flicker', paws: 'Move and carry', pantry: 'Eat well, last longer', charms: 'Small useful things' };
const after = (u: UpgradeId): UpgradeId | null => ('after' in UPGRADES[u] ? (UPGRADES[u] as { after: UpgradeId }).after : null);
/** Things that grow out of one another, left to right, and then whatever stands by itself. */
const laid = (all: UpgradeId[]): { lines: (UpgradeId | null)[][]; loose: UpgradeId[] } => { const out: (UpgradeId | null)[][] = [], kin = (u: UpgradeId) => !!after(u) || all.some((q) => after(q) === u); const grow = (u: UpgradeId, line: (UpgradeId | null)[]) => { line.push(u); all.filter((q) => after(q) === u).forEach((q, i) => { if (!i) grow(q, line); else { const next = Array.from({ length: line.indexOf(u) + 1 }, () => null) as (UpgradeId | null)[]; out.push(next); grow(q, next); } }); }; for (const u of all) if (!after(u) && kin(u)) { const line: (UpgradeId | null)[] = [], k = out.length; grow(u, line); out.splice(k, 0, line); } return { lines: out, loose: all.filter((u) => !kin(u)) }; };
/** The makers by where they live, with those who get about first. */
const HOMES: readonly (RegionId | null)[] = [null, ...REGION_IDS];
const LEVELS = UPGRADE_IDS.reduce((n, u) => n + UPGRADES[u].max, 0);
/** Somewhere Wick has been where this person is standing. */
const findOf = (st: Story, id: string): RegionId | null => [st.region, ...st.reached].find((r) => (id === 'hob' ? st.carted : [...placeOf(r).npcs, ...FOLK[r]].some((n) => n.id === id && (!n.when || n.when(st.s))))) ?? null;

export class Book {
  page: Page = 'map'; bench: Bench | null = null; private at: RegionId = 'meadow'; /** What part of the sheet is being looked at: middle, and how wide. */ private eye = { x: 900, y: 530, w: 1800 }; private moved = 0; private seen: Story | null = null;
  /** What is picked out on each page. */ private smith: Maker | null = null; private pick: UpgradeId = 'edge'; private who = 'tansy'; private keep = '';
  constructor(private readonly d: Deps) {}
  show(page: Page, bench: Bench | null = null, /** Just finished, and not looked at yet. */ made: UpgradeId | null = null) {
    const st = this.d.story(); if (!st) return; this.page = page; this.bench = bench === 'map' ? null : bench; if (st !== this.seen) { this.seen = st; this.at = st.region; this.find(); }
    if (page === 'map') { this.at = st.region; this.find(); } if (this.bench) this.smith = this.bench as Maker; else if (page === 'craft') this.smith = made ? UPGRADES[made].by : null;
    if (page === 'craft') { if (made) this.pick = made; else this.pick = this.best(st); } this.bought = made ?? ''; this.draw(); this.bought = ''; if (page === 'journal') this.centre(); if (made) this.hammered(made);
  }
  /** Something worth showing first: what can be had now, or else what is nearest. */
  private best(st: Story): UpgradeId { const mine = UPGRADE_IDS.filter((u) => (this.smith ? UPGRADES[u].by === this.smith : knows(st.s, UPGRADES[u].by))); return mine.find((u) => !barredBy(st.s, u, st.keepsakes)) ?? mine.find((u) => barredBy(st.s, u, st.keepsakes) === 'Not enough petals') ?? mine[0] ?? 'edge'; }
  private find() { const st = this.d.story()!, p = spotOn(st.region, st.hero), c = centreOf(st.region); this.eye = { x: (p.x + c.x) / 2, y: (p.y + c.y) / 2, w: VIEW.w < 700 ? 400 : 760 }; }

  private draw(focus = '') {
    const st = this.d.story()!, s = st.s, root = this.d.root, rolls = '.leaf, .roll', was = [...root.querySelectorAll(rolls)].map((e) => [e.scrollTop, e.scrollLeft] as const), same = root.querySelector('.book')?.getAttribute('data-page') === this.page; root.className = 'on pause';
    const body = this.page === 'map' ? this.map(st) : this.page === 'journal' ? this.journal(st) : this.page === 'craft' ? this.craft(st) : this.people(st);
    root.innerHTML = `<div class="panel book kit ${same || this.bought ? '' : 'fresh'}" data-page="${this.page}" role="dialog" aria-label="${PAGES.find(([p]) => p === this.page)![1]}">${top(this.page, this.d.save, this.d.input.device === 'touch', s.petals, st.affordable, st.fresh)}${body}</div>`;
    const on = (sel: string, fn: (b: HTMLElement) => void) => root.querySelectorAll<HTMLElement>(sel).forEach((b) => { b.onclick = () => { this.d.sound(); fn(b); }; });
    on('#resume', () => this.d.close()); on('.tabs [data-page]', (b) => this.turn(b.dataset.page as Page | 'bag'));
    on('button[data-track]', (b) => { const old = root.querySelector('.tack'), from = old ? spot(old) : null, btn = spot(b); s.track = s.track === b.dataset.track ? null : b.dataset.track!; this.d.kept(); this.draw(`button[data-track="${b.dataset.track}"]`); this.pinned(old, from, btn); });
    on('[data-go]', (b) => { const to = b.dataset.go as RegionId; s.going = s.going === to ? null : to; this.d.kept(); this.draw('[data-go]'); if (s.going) stamp(root.querySelector('[data-go]')); });
    on('[data-at]', (b) => { this.at = b.dataset.at as RegionId; const c = centreOf(this.at); this.eye.x = c.x; this.eye.y = c.y; this.eye.w = Math.min(this.eye.w, 900); this.draw(`[data-at="${this.at}"]`); });
    on('[data-where]', (b) => this.goTo(b.dataset.where as RegionId));
    on('[data-seek]', (b) => { const id = b.dataset.seek!, r = findOf(st, id); if (!r) return; st.seek = id; s.going = r === st.region ? null : r; this.d.kept(); this.goTo(r); });
    on('[data-smith]', (b) => { this.smith = (b.dataset.smith || null) as Maker | null; this.pick = this.best(st); this.draw(`[data-smith="${this.smith ?? ''}"]`); const t = root.querySelector('.trees'); if (t) t.scrollTop = 0; });
    on('[data-pick]', (b) => { this.pick = b.dataset.pick as UpgradeId; this.draw(`[data-pick="${this.pick}"]`); });
    on('[data-who]', (b) => { this.who = b.dataset.who!; this.page = 'people'; this.draw(`[data-who="${this.who}"]`); });
    on('[data-keep]', (b) => { this.keep = b.dataset.keep!; this.draw(`[data-keep="${this.keep}"]`); });
    on('[data-leaf]', (b) => { this.feats = b.dataset.leaf === 'feats'; this.draw(`[data-leaf="${b.dataset.leaf}"]`); });
    on('[data-shelf]', (b) => { this.shelf = b.dataset.shelf as Shelf; this.feat = null; this.draw(`[data-shelf="${this.shelf}"]`); this.centre(); });
    on('[data-feat]', (b) => { this.feat = b.dataset.feat!; this.draw(`[data-feat="${this.feat}"]`); });
    on('[data-buy]', (b) => { if (st.make(b.dataset.buy as UpgradeId)) this.d.close(); else this.draw(); });
    if (this.page === 'map') this.hold(); if (same) root.querySelectorAll(rolls).forEach((e, i) => { e.scrollTop = was[i]?.[0] ?? 0; e.scrollLeft = was[i]?.[1] ?? 0; });
    (focus && root.querySelector<HTMLElement>(focus) || root.querySelector<HTMLElement>('.tabs .on'))?.focus({ preventScroll: true });
    if (this.page === 'journal' && !this.bought) this.fresh(st); if (!focus) return; const hit = root.querySelector(focus); hop(hit?.querySelector('.art, svg, .face')); if (!hit?.closest('.sign, .portrait, .label')) hop(root.querySelector('.about .sign .art, .who .portrait .face, .satchel .label > svg, .place .sign > svg'));
  }
  /** The pin that says which promise is being followed goes from one to the other, and is never in two places. */
  private pinned(old: Element | null, from: Spot | null, btn: Spot) { const root = this.d.root, pin = root.querySelector('.tack'), card = pin?.parentElement ?? null; if (pin) land(pin, from ?? btn, { slot: card }); else if (old && from) toss(root.querySelector('.book'), old, from, null); }
  /** Home from a bench: the petals go in, it rattles on its nail, and the new pip is lit. */
  private hammered(u: UpgradeId) {
    const root = this.d.root, tile = root.querySelector<HTMLElement>(`.trees [data-pick="${u}"]`), art = tile?.querySelector('.art'), roll = root.querySelector<HTMLElement>('.trees'), purse = root.querySelector('.purse svg'), head = root.querySelector('.about .sign .art'); if (!tile || !art || !roll) return;
    const a = roll.getBoundingClientRect(), b = tile.getBoundingClientRect(); roll.scrollTop += VIEW.turned ? a.right - b.right - (a.width - b.width) / 2 : b.top - a.top - (a.height - b.height) / 2;
    if (purse) for (let i = 0; i < 6; i++) toss(root.querySelector('.book'), purse.cloneNode(true) as Element, spot(purse), spot(art), i * 70);
    stamp(art, { slot: art, hard: true, wait: 560 }); hop(head, 900); hop([...tile.querySelectorAll('.pips .on')].at(-1), 1000); hop(root.querySelector('.about .gain .to'), 1100);
  }
  /** How it all stood when the journal was last open. */ private told: Look | null = null; private telling: Story | null = null;
  /** Called as play goes on, so that what happens next counts as news. */
  mind() { const st = this.d.story(); if (st && st !== this.telling) { this.telling = st; this.told = look(st.s); } }
  private fresh(st: Story) {
    this.mind(); const was = this.told!, now = look(st.s), n = news(was, now), root = this.d.root, q = <T extends Element>(s: string) => root.querySelector<T>(s);
    if (this.feats) { n.feats.forEach((f, i) => { const e = q(`.grove [data-feat="${f}"] .art`); if (!e) return; was.feats.add(f); shownAt(e, () => stamp(e, { slot: e, wait: i * 120 })); }); return; }
    root.querySelectorAll('.sums > div > i').forEach((e, i) => fill(e, was.parts[i] ?? 0, now.parts[i] ?? 0, '::after'));
    n.made.forEach((id, i) => slide(q(`[data-deed="${id}"]`), 120 + i * 90)); n.done.forEach((d, i) => { const e = q(`[data-deed="${d.id}"] .steps i:nth-child(${d.n + 1})`); if (e) shownAt(e, () => stamp(e, { slot: e, wait: 300 + i * 160 })); });
    n.kept.forEach((id, i) => { const e = q(`[data-keep="${id}"] svg`); if (e) shownAt(e, () => { const p = spot(e); land(e, { x: p.x, y: p.y - 80, w: p.w * 2.2 }, { slot: e.parentElement, wait: 200 + i * 260 }); }); });
    this.told = { ...now, feats: was.feats };
  }
  private bought = '';
  private goTo(r: RegionId) { this.at = r; this.page = 'map'; const c = centreOf(r); this.eye = { x: c.x, y: c.y, w: VIEW.w < 700 ? 420 : 760 }; this.draw(); }
  /** The journal has two sides to it. */ private feats = false; private shelf: Shelf = 'road'; private feat: string | null = null;
  /** Open at an advancement. */ praise(id: string) { this.feats = true; this.feat = id; this.shelf = FEAT[id]!.shelf; }
  private centre() { const w = this.d.root.querySelector<HTMLElement>('.wood'), n = w?.querySelector<HTMLElement>('.feat.on'); if (!w || !n) return; const a = w.getBoundingClientRect(), b = n.getBoundingClientRect(), k = a.width / (w.offsetWidth || 1) || 1; w.scrollLeft += (b.left + b.width / 2 - a.left - a.width / 2) / k; w.scrollTop += (b.top + b.height / 2 - a.top - a.height / 2) / k; }
  turn(p: Page | 'bag') { if (p === 'bag') { this.d.bag(); return; } this.show(p, this.bench); }

  // --- map ---
  private map(st: Story) {
    const r = this.at, s = st.s, on = st.reached.includes(r), here = r === st.region, k = REGION_IDS.indexOf(r), l = s.lanterns[r], open = st.side.open.filter((q) => st.side.part(q)?.at === r), asks = on ? st.side.offers(r).length : 0, camps = campsIn(r), done = l?.now === 'blaze' ? camps.length : camps.filter((c) => s.camps[r].includes(c.id)).length, folk = [...new Set([...placeOf(r).npcs.filter((n) => !n.when || n.when(s)).map((n) => n.id as string), ...FOLK[r].map((n) => n.id as string)])], ink = on ? Math.round(mapped(st, r) * 100) : 0;
    const tile = (art: string, big: string | number, small: string) => `<div class="stat">${art}<b>${big}</b><small>${small}</small></div>`;
    const way = here ? '<p class="here">You are here</p>' : !on ? '<p class="here">Nobody has been there yet</p>' : `<button class="main wide" data-go="${r}">${ICON.foot}${s.going === r ? 'Stop showing the road' : 'Show me the road'}</button><p class="small">${s.going === r ? 'Follow the green marker on foot.' : st.carted ? 'On foot, or ride with Hob.' : 'On foot, gate by gate.'}</p>`;
    return `<div class="atlas"><div class="sheet" id="sheet" aria-label="Map. Drag to move, scroll to zoom."><svg id="map" preserveAspectRatio="xMidYMid slice" shape-rendering="geometricPrecision" text-rendering="geometricPrecision"><g>${drawSheet(st)}</g><g id="marks">${drawPins(st)}</g></svg><div class="zoom"><button id="in" aria-label="Closer">+</button><button id="out" aria-label="Further">−</button><button id="me" aria-label="Find me">Me</button></div></div>
      <div class="chips">${REGION_IDS.map((q, i) => { const o = st.reached.includes(q); return `<button data-at="${q}" class="${q === r ? 'on' : ''} ${o ? '' : 'veil'}" aria-pressed="${q === r}" aria-label="${o ? nameOf(q) : `Chapter ${i + 1}, not found yet`}">${o ? PLACE_ART[q] : CLOUD}<i>${o ? i + 1 : '?'}</i></button>`; }).join('')}</div>
      <aside class="leaf place p-${on ? r : 'veil'}"><div class="sign">${on ? PLACE_ART[r] : CLOUD}<div><small>Chapter ${k + 1}</small><h3>${on ? nameOf(r) : 'Under cloud'}</h3></div></div>
      ${on ? `<div class="stats">${tile(lamp(l?.now ?? null), !l ? 'Dark' : l.now === 'blaze' ? 'Bright' : 'Low', 'Lantern')}${tile(done < camps.length ? ICON.nest : ICON.tick, `${done}/${camps.length}`, 'Nests cleared')}${tile(ICON.ask, asks, asks === 1 ? 'Favour' : 'Favours')}</div><div class="inked"><i style="--k:${ink / 100}"></i><b>${ink}% mapped</b></div>` : ''}${way}
      ${open.length ? `<h4>Promised here</h4>${open.map((q) => this.line(st, q)).join('')}` : ''}${on && folk.length ? `<h4>Who lives here</h4><div class="heads">${folk.map((id) => `<button data-who="${id}" data-turn="people" title="${met(s, id) ? NAMES[id as NpcId] : 'Not met'}">${face(id, met(s, id))}</button>`).join('')}</div>` : ''}</aside></div>`;
  }
  private line(st: Story, q: Quest) { const p = st.side.part(q), on = st.s.track === q.id; return `<button class="promise ${on ? 'on' : ''}" data-track="${q.id}" aria-pressed="${on}">${on ? TACK : ''}${face(q.by)}<b>${esc(q.name)}</b><small>${esc(p?.goal ?? '')}</small><i>${on ? 'Following' : 'Follow'}</i></button>`; }
  /** Dragging, pinching, scrolling and the three small buttons. */
  private hold() {
    const box = this.d.root.querySelector<HTMLElement>('#sheet')!, svg = box.querySelector<SVGSVGElement>('#map')!, marks = svg.querySelector<SVGGElement>('#marks')!, size = () => (VIEW.turned ? { w: box.offsetWidth, h: box.offsetHeight } : { w: box.clientWidth, h: box.clientHeight }), e = this.eye;
    const look = () => { const b = size(), ratio = b.h / (b.w || 1); e.w = Math.min(Math.max(e.w, 260), Math.max(SHEET.w, SHEET.h / ratio)); const h = e.w * ratio, mx = Math.min(e.w / 2, SHEET.w / 2), my = Math.min(h / 2, SHEET.h / 2); e.x = Math.min(SHEET.w - mx, Math.max(mx, e.x)); e.y = Math.min(SHEET.h - my, Math.max(my, e.y)); svg.setAttribute('viewBox', `${e.x - e.w / 2} ${e.y - h / 2} ${e.w} ${h}`); const k = (e.w / (b.w || 1)) * (VIEW.w < 700 ? 0.95 : 1.05); marks.style.setProperty('--k', String(Math.max(0.5, k))); svg.style.setProperty('--n', String(Math.min(1.5, Math.max(0.62, k * 1.05)))); };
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
    if (this.feats) return this.grove(st);
    const s = st.s, open = st.side.open, done = keepsakes(s), asks = st.reached.map((r) => ({ r, n: st.side.offers(r).length })).filter((q) => q.n), i = REGION_IDS.indexOf(st.region), best = Object.entries(s.best), got = (q: Quest) => finished(s, q.id) || s.kept.includes(q.id), held = QUESTS.find((q) => q.id === this.keep && got(q)) ?? done[done.length - 1] ?? null;
    return `<div class="leaf diary">${this.sum(st)}<section class="board"><div class="main-line"><div class="medal">${PLACE_ART[st.region]}</div><div><small>The road, chapter ${i + 1}</small><h3>${placeOf(st.region).name}</h3><p>${esc(st.goal)}</p></div></div>
      <div class="walked">${REGION_IDS.map((r) => { const n = STEPS[r].length, k = Math.min(n - 1, s.step[r]), l = s.lanterns[r], on = st.reached.includes(r); return `<div class="${r === st.region ? 'now' : ''} ${on ? '' : 'veil'}">${on ? lamp(l?.now ?? null) : CLOUD}<i style="--k:${on ? Math.max(0.06, k / (n - 1)) : 0}"></i><small>${on ? nameOf(r) : '?'}</small></div>`; }).join('')}</div>
      <h3 class="title">Promises <em>${open.length}</em></h3><div class="notes">${open.length ? open.map((q) => `<article class="deed ${s.track === q.id ? 'on' : ''}" data-deed="${q.id}">${s.track === q.id ? TACK : ''}${face(q.by)}<div><h4>${esc(q.name)}</h4>${q.from ? `<small class="since">Goes on from ${esc(QUESTS.find((o) => o.id === q.from)!.name)}</small>` : ''}<p>${esc(q.about)}</p></div><p class="next">${ICON.foot}<b>${esc(st.side.part(q)?.goal ?? '')}</b></p><div class="steps">${q.parts.map((_, n) => `<i class="${n < (s.quests[q.id] ?? 0) ? 'on' : ''}"></i>`).join('')}<em>${PETAL}${q.petals}</em></div><div class="col"><button data-track="${q.id}">${s.track === q.id ? 'Following' : 'Follow'}</button><button data-where="${st.side.whereIs(q)}">On the map</button></div></article>`).join('') : '<p class="empty">Nothing promised. Look for three dots over somebody\'s head.</p>'}</div>
      ${asks.length ? `<h3 class="title">Somebody wants a word</h3><div class="row wrap">${asks.map((q) => `<button class="call" data-where="${q.r}">${PLACE_ART[q.r]}<b>${nameOf(q.r)}</b><i>${q.n}</i></button>`).join('')}</div>` : ''}</section>
      <section class="satchel"><h3 class="title">Keepsakes <em>${done.length} of ${QUESTS.length}</em></h3><div class="shelf">${QUESTS.map((q) => (got(q) ? `<button class="on ${held === q ? 'held' : ''}" data-keep="${q.id}" aria-label="${esc(q.keep)}">${KEEP_ART[q.id] ?? ''}</button>` : `<span>${KEEP_ART[q.id] ?? ''}</span>`)).join('')}</div><div class="label">${held ? `${KEEP_ART[held.id] ?? ''}<div><b>${esc(held.keep)}</b><small>From ${NAMES[held.by]}. ${esc(held.name)}.</small></div>` : `${ICON.lock}<div><b>Do somebody a favour</b><small>They give you a keepsake. Keepsakes open better upgrades.</small></div>`}</div>
      <h3 class="title">From the big ones <em>${REGION_IDS.filter((r) => won(s, r)).length} of 5</em></h3><div class="prizes">${REGION_IDS.map((r) => (won(s, r) ? `<div class="on">${PRIZE_ART[r]}<p><b>${esc(ELITES[r].prize.name)}</b><small>${esc(ELITES[r].prize.does)}</small></p></div>` : `<div><i>?</i><p><b>${st.reached.includes(r) ? `Something in ${nameOf(r)}` : '?'}</b><small>${st.reached.includes(r) ? 'It is not always there.' : 'Somewhere else.'}</small></p></div>`)).join('')}</div>
      <div class="cups"><div>${ICON.heart}<b>${LIVES[s.life] || 'First life'}</b></div><div>${lamp('blaze')}<b>${flames(s, 'blaze')} bright</b></div><div>${lamp('ember')}<b>${flames(s, 'ember')} low</b></div><div>${ICON.people}<b>${[...FOLK_IDS, ...MAIN].filter((f) => met(s, f)).length} met</b></div></div>
      ${best.length ? `<h3 class="title">Bests</h3><div class="bests">${best.map(([k, v]) => { const [id, n] = k.split('.'), q = QUESTS.find((o) => o.id === id); return `<div>${ICON.cup}<span>${k === 'ring' ? 'Marrow\'s ring' : esc(q?.parts[Number(n)]?.goal ?? q?.name ?? k)}</span><b>${k === 'ring' ? `${v} waves` : clock(v)}</b></div>`; }).join('')}</div>` : ''}</section></div>`;
  }

  /** How much of everything there is, and the way to the other side of the page. */
  private sum(st: Story) {
    const s = st.s, n = whole(s); return `<header class="sum"><div class="much"><b>${n}%</b><small>of the whole story so far</small></div><div class="sums">${PARTS.map((p) => `<div style="--w:${p.weight};--k:${part(s, p).toFixed(3)}" title="${p.name}: ${Math.floor(part(s, p) * 100)}%"><i></i><small>${p.name}</small></div>`).join('')}</div><div class="sides" role="group"><button data-leaf="todo" class="${this.feats ? '' : 'on'}" aria-pressed="${!this.feats}">${ICON.journal}<b>Promises</b></button><button data-leaf="feats" class="${this.feats ? 'on' : ''}" aria-pressed="${this.feats}">${ICON.cup}<b>Advancements</b><em>${s.feats.filter((f) => FEAT[f]).length}/${FEATS.length}</em></button></div></header>`;
  }
  /** Advancements, and what each one grew out of. */
  private grove(st: Story) {
    const s = st.s, all = hang(this.shelf), got = (f: Feat) => earned(s, f), near = (f: Feat) => !f.from || got(FEAT[f.from]!), W = Math.max(...all.map((q) => q.x)) + 1, H = Math.max(...all.map((q) => q.y)) + 1;
    /* A place nobody has stepped into yet has no name here either. */ const veiled = (f: Feat) => { const r = f.id === 'climb' ? 'harbour' : f.art.startsWith('place:') ? f.art.slice(6) as RegionId : null; return !got(f) && (!!f.hidden || !!r && !st.reached.includes(r)); };
    const pick = all.find((q) => q.f.id === this.feat)?.f ?? all.find((q) => !got(q.f) && near(q.f) && !veiled(q.f))?.f ?? all[0]!.f; this.feat = pick.id;
    const line = all.filter((q) => q.f.from).map((q) => { const a = all.find((o) => o.f.id === q.f.from)!, x = a.x * 100 + 50, y = a.y * 100 + 50, X = q.x * 100 + 50, Y = q.y * 100 + 50, m = X - 50; return { on: got(q.f), d: `M${x} ${y}H${m}V${Y}H${X}` }; }).sort((a, b) => Number(a.on) - Number(b.on));
    const tile = ({ f, x, y }: { f: Feat; x: number; y: number }) => { const g = got(f), dark = veiled(f), [n, of] = f.at(s); return `<button class="feat ${f.rank ?? ''} ${g ? 'got' : near(f) ? 'near' : 'far'} ${f === pick ? 'on' : ''}" data-feat="${f.id}" aria-pressed="${f === pick}" style="--x:${x};--y:${y}" aria-label="${dark ? 'A secret' : esc(f.name)}${g ? ', done' : ''}"><span class="art">${dark ? '<b>?</b>' : artOf(f.art)}${!g && !dark && of > 1 && n ? `<u style="--k:${Math.min(1, n / of)}"></u>` : ''}</span><b>${dark ? '?' : esc(f.name)}</b></button>`; };
    const g = got(pick), dark = veiled(pick), [n, of] = pick.at(s), kind = pick.rank === 'crown' ? 'The end of a branch' : pick.rank === 'long' ? 'A long one' : pick.hidden ? 'A secret' : 'Advancement';
    return `<div class="leaf diary grove">${this.sum(st)}<nav class="shelves">${(Object.keys(SHELVES) as Shelf[]).map((k) => { const q = FEATS.filter((f) => f.shelf === k), c = q.filter(got).length; return `<button data-shelf="${k}" class="s-${k} ${k === this.shelf ? 'on' : ''}" aria-pressed="${k === this.shelf}">${artOf(SHELF_ART[k])}<b>${SHELVES[k].name}</b><small>${c} of ${q.length}</small></button>`; }).join('')}</nav>
      <div class="roll wood s-${this.shelf}"><p class="motto">${esc(SHELVES[this.shelf].about)}</p><div class="canvas" style="--W:${W};--H:${H}"><svg viewBox="0 0 ${W * 100} ${H * 100}" preserveAspectRatio="none">${line.map((l) => `<path class="under" d="${l.d}"/><path class="${l.on ? 'on' : ''}" d="${l.d}"/>`).join('')}</svg>${all.map(tile).join('')}</div></div>
      <div class="plaque ${g ? 'got' : ''} ${pick.rank ?? ''}"><span class="art">${dark ? '<b>?</b>' : artOf(pick.art)}</span><div><small>${g ? 'Done' : kind}</small><h3>${dark ? 'Something nobody has told you about' : esc(pick.name)}</h3><p>${dark ? 'Keep going. It will make itself known' : esc(pick.how)}.</p></div>${g ? `<i class="seal">${ICON.tick}</i>` : dark || of === 1 ? '' : `<div class="tally" style="--k:${Math.min(1, n / of)}"><i></i><b>${Math.min(n, of)} of ${of}</b></div>`}</div></div>`;
  }

  // --- upgrades ---
  private craft(st: Story) {
    const s = st.s, n = st.keepsakes, m = this.smith, ready = (q: Maker) => (knows(s, q, this.bench) ? UPGRADE_IDS.filter((u) => UPGRADES[u].by === q && !barredBy(s, u, n)).length : 0), levels = (q: Maker | null) => UPGRADE_IDS.reduce((k, u) => k + (!q || UPGRADES[u].by === q ? s.upgrades[u] : 0), 0);
    const tile = (u: UpgradeId, link = '') => {
      const D = UPGRADES[u], k = s.upgrades[u], known = knows(s, D.by, this.bench), no = barredBy(s, u, n), full = k >= D.max, shut = !known || !!no && !full && no !== 'Not enough petals';
      return `<button class="up b-${D.branch} ${known ? '' : 'dim'} ${k ? 'had' : ''} ${full ? 'full' : ''} ${shut ? 'shut' : ''} ${no || !known ? '' : 'can'} ${link} ${this.pick === u ? 'on' : ''} ${this.bought === u ? 'new' : ''}" data-pick="${u}" aria-pressed="${this.pick === u}" ${known ? '' : 'aria-label="Not found yet"'}><span class="art">${UP_ART[u]}${!known ? '' : shut ? `<i class="lock">${ICON.lock}</i>` : full ? `<i class="lock">${ICON.tick}</i>` : ''}${!m && known ? `<i class="by">${face(D.by)}</i>` : ''}</span><span class="pips">${Array.from({ length: D.max }, (_, i) => `<i class="${i < k ? 'on' : ''}"></i>`).join('')}</span><b>${known ? READ[u].label : '?'}</b></button>`;
    };
    const part = (b: Branch) => {
      const all = UPGRADE_IDS.filter((u) => UPGRADES[u].branch === b && (!m || UPGRADES[u].by === m)); if (!all.length) return ''; const { lines, loose } = m ? laid(all) : { lines: [], loose: all }, got = all.filter((u) => s.upgrades[u]).length;
      return `<section class="b-${b}"><h3 class="title">${BRANCHES[b].name}<em>${WHAT[b]}</em><i>${got}/${all.length}</i></h3>${lines.length ? `<div class="tree">${lines.map((line, j) => line.map((u, d) => (u ? `<div class="cell" style="grid-row:${j + 1};grid-column:${d + 1};--up:${Math.max(1, [...lines.slice(0, j)].reverse().findIndex((q) => q[d - 1] === after(u)) + 1)}">${tile(u, d ? (line[d - 1] ? 'next' : 'turn') : '')}</div>` : '')).join('')).join('')}</div>` : ''}${loose.length ? `<div class="loose">${loose.map((u) => tile(u)).join('')}</div>` : ''}</section>`;
    };
    const known = m ? knows(s, m, this.bench) : true, made = levels(m), of = m ? UPGRADE_IDS.reduce((k, u) => k + (UPGRADES[u].by === m ? UPGRADES[u].max : 0), 0) : LEVELS, home = m ? MAKERS[m].home : null, shy = home && !st.reached.includes(home);
    const head = m ? `<div class="maker ${home && !shy ? `p-${home}` : 'p-veil'}">${face(m, known)}<div><small>${known ? `${MAKERS[m].where[0]!.toUpperCase()}${MAKERS[m].where.slice(1)}${home ? `, ${nameOf(home)}` : ''}` : shy ? 'Further down the road' : home ? `Somewhere in ${nameOf(home)}` : 'Not met yet'}</small><h3>${known ? NAMES[m] : '?'}</h3><p>${known ? SAYS[m as NpcId] ?? ABOUT[m as FolkId] ?? '' : 'Say hello first. Then you can see what they make.'}</p></div>` : `<div class="maker all">${ICON.craft}<div><small>${MAKER_IDS.filter((q) => knows(s, q, this.bench)).length} of ${MAKER_IDS.length} makers met</small><h3>Everything there is to make</h3><p>Each one is made by somebody, at their own bench. Go and sit with them.</p>${lampsOf(s) ? `<p class="foes">${lampsOf(s)} ${lampsOf(s) === 1 ? 'lantern' : 'lanterns'} lit. Enemies hit ${Math.round(100 * FURTHER * lampsOf(s))}% harder, and know more moves.</p>` : ''}</div>`;
    return `<div class="shop"><div class="roll smiths"><button data-smith="" class="all ${m ? '' : 'on'}" aria-pressed="${!m}">${ICON.craft}<b>All</b><small>${levels(null)} of ${LEVELS}</small></button>${HOMES.map((h) => `<h4>${!h ? 'All over' : st.reached.includes(h) ? nameOf(h) : '?'}</h4>${MAKER_IDS.filter((q) => MAKERS[q].home === h).map((q) => { const k = knows(s, q, this.bench), r = ready(q); return `<button data-smith="${q}" class="${q === m ? 'on' : ''} ${k ? '' : 'dim'}" aria-pressed="${q === m}">${face(q, k)}<b>${k ? NAMES[q] : '?'}</b><small>${k ? MAKERS[q].does : 'Not met'}</small>${r ? `<i title="Ready to buy">${r}</i>` : ''}</button>`; }).join('')}`).join('')}</div>
      <div class="roll trees">${head}<div class="tally"><i style="--k:${made / of}"></i><b>${made} of ${of}</b></div></div>${(Object.keys(BRANCHES) as Branch[]).map(part).join('')}</div>${this.about(st)}</div>`;
  }
  /** One upgrade, close to: what it does now, what it will do, what it takes, and who to ask. */
  private about(st: Story) {
    const s = st.s, u = this.pick, D = UPGRADES[u], R = READ[u], who = { name: NAMES[D.by], where: MAKERS[D.by].where }, home = MAKERS[D.by].home;
    if (!knows(s, D.by, this.bench)) return `<aside class="leaf about dim b-${D.branch}"><div class="sign"><span class="art">${UP_ART[u]}</span><div><small>${BRANCHES[D.branch].name}</small><h3>Not found yet</h3></div></div><p class="why">${D.by === 'moss' ? 'Someone makes this where a lantern burns low.' : !home ? 'Somebody on the road makes this.' : st.reached.includes(home) ? `Somebody in ${nameOf(home)} makes this.` : 'Somebody further down the road makes this.'}</p>${home && st.reached.includes(home) ? `<button class="main wide" data-where="${home}">${ICON.foot}Look on the map</button>` : ''}</aside>`;
    const k = s.upgrades[u], full = k >= D.max, n = st.keepsakes, price = priceOf(s, u), no = barredBy(s, u, n), now = value(s, u, k), next = value(s, u, Math.min(D.max, k + 1)), last = value(s, u, D.max), none = value(s, u, 0), can = this.bench === D.by, from = after(u), done = this.bought === u;
    const lo = Math.min(none, last), hi = Math.max(none, last), bar = (v: number) => (ONCE.has(u) ? v : 0.16 + 0.84 * ((R.less ? hi - v : v - lo) / (hi - lo || 1)));
    const need = (ok: boolean, text: string) => `<li class="${ok ? 'ok' : 'no'}">${ok ? ICON.tick : ICON.cross}<span>${text}</span></li>`, where = findOf(st, D.by);
    const was = done ? value(s, u, k - 1) : now, is = done ? now : next;
    return `<aside class="leaf about b-${D.branch} ${done ? 'made' : ''}"><div class="sign"><span class="art">${UP_ART[u]}</span><div><small>${full ? 'As good as it gets' : `${done ? 'Now level' : 'Level'} ${k} of ${D.max}`}</small><h3>${R.label}</h3></div></div><p class="why">${R.why}</p>
      <div class="gain ${full && !done ? 'solo' : ''}"><div><small>${done ? 'Before' : 'Now'}</small><b>${shown(u, was)}</b></div>${full && !done ? '' : `<svg viewBox="0 0 40 24" aria-hidden="true"><path d="M3 8h20V2l14 10-14 10v-6H3Z" fill="#8be36b" stroke="#24163a" stroke-width="2.600" stroke-linejoin="round"/></svg><div class="to"><small>${done ? 'Now' : 'After'}</small><b>${shown(u, is)}</b></div>`}</div>
      <div class="meter"><i class="b" style="--k:${bar(full && !done ? now : is)}"></i><i class="a" style="--k:${bar(was)}"></i></div>
      ${full && !done ? '<p class="here">Nothing left to add</p>' : done ? `<button class="main wide" data-pick="${this.best(st)}">What next?</button>` : `<ul class="needs">${need(s.petals >= price, `<b>${price}</b> petals <em>you have ${s.petals}</em>`)}${from ? need(!!s.upgrades[from], `${READ[from].label} first`) : ''}${D.need ? need(n >= D.need, `<b>${D.need}</b> ${D.need === 1 ? 'keepsake' : 'keepsakes'} <em>you have ${n}</em>`) : ''}</ul>${can ? `<button class="main wide" data-buy="${u}" ${no ? 'disabled' : ''}>${no ? (no === 'Not enough petals' ? `${price - s.petals} petals short` : 'Not yet') : `Make it <span>${PETAL}${price}</span>`}</button>${no ? '' : `<p class="small">${who.name} does the work at ${who.where}. You sit and watch.</p>`}` : where ? `<button class="main wide" data-seek="${D.by}">${ICON.foot}Take me to ${who.name}</button><div class="ask-who">${face(D.by)}<p>Only ${who.name} can make this. Find ${who.where}, then sit and watch.</p></div>` : `<p class="here">${D.by === 'moss' ? 'Moss comes where a lantern burns low' : `${who.name} is not anywhere you can walk to yet`}</p>`}`}</aside>`;
  }

  // --- people ---
  private people(st: Story) {
    const s = st.s, all: [string, string, RegionId | null][] = [...MAIN.map((id): [string, string, RegionId | null] => [id, SAYS[id] ?? '', REGION_IDS.find((r) => placeOf(r).npcs.some((n) => n.id === id)) ?? null]), ...FOLK_IDS.map((id): [string, string, RegionId | null] => [id, ABOUT[id as FolkId], REGION_IDS.find((r) => FOLK[r].some((n) => n.id === id)) ?? null])], count = all.filter(([id]) => met(s, id)).length, wants = new Set(st.reached.flatMap((r) => st.side.offers(r).map((q) => q.by as string)));
    if (!all.some(([id]) => id === this.who)) this.who = 'tansy'; const [id, about] = all.find(([q]) => q === this.who)!, on = met(s, id), mine = QUESTS.filter((q) => q.by === id), r = findOf(st, id), won = (q: Quest) => finished(s, q.id) || s.kept.includes(q.id);
    return `<div class="cast"><div class="roll"><h3 class="title">People <em>${count} of ${all.length} met</em></h3><div class="faces">${all.map(([q, , home]) => { const k = met(s, q), f = QUESTS.filter((o) => o.by === q); return `<button class="${k ? 'on' : ''} ${q === id ? 'held' : ''} p-${k && home ? home : 'veil'}" data-who="${q}" aria-pressed="${q === id}">${face(q, k)}<b>${k ? NAMES[q as NpcId] : '?'}</b>${k && f.length ? `<span class="hearts">${f.map((o) => `<i class="${won(o) ? 'on' : ''}"></i>`).join('')}</span>` : ''}${wants.has(q) ? `<em>${ICON.ask}</em>` : ''}</button>`; }).join('')}</div></div>
      <aside class="leaf who p-${on && r ? r : 'veil'}"><div class="portrait">${face(id, on)}</div><h3>${on ? NAMES[id as NpcId] : 'Not met yet'}</h3><p class="why">${on ? about : r ? `Somewhere in ${nameOf(r)}.` : 'Further down the road.'}</p>${on && id === 'hob' ? '<p class="small">Drives you to places on your map, and one further.</p>' : ''}
      ${on && mine.length ? `<h4>Favours</h4>${mine.map((q) => { const k = won(q), going = !k && s.quests[q.id] !== undefined; return `<div class="favour ${k ? 'ok' : ''}">${k ? KEEP_ART[q.id] ?? '' : going ? ICON.foot : wants.has(id) ? ICON.ask : ICON.lock}<div><b>${k || going ? esc(q.name) : wants.has(id) ? 'Wants a word' : 'Later'}</b><small>${k ? esc(q.keep) : going ? esc(st.side.part(q)?.goal ?? '') : ''}</small></div></div>`; }).join('')}` : ''}${r ? `<button class="main wide" ${on ? `data-seek="${id}"` : `data-where="${r}"`}>${ICON.foot}${on ? 'Find them' : 'On the map'}</button>` : ''}</aside></div>`;
  }
  /** Which buttons open which page, for the foot of the pause menu. */
  keys() { const b = this.d.save.bindings; return `${codeName(b.map.kb)}, ${codeName(b.journal.kb)}, ${codeName(b.craft.kb)}, ${keyName(b, 'loadout', 'kb')}`; }
}
