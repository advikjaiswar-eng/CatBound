import type { Sim } from '../core/sim';
import type { NpcSpot, SpotDef } from '../data/regions';
import type { RegionId } from '../data/world';
import { CAMPS } from '../data/world';
import { clearing, furnish, type P } from '../world/route';
import { beginErrand, Clear, Flock, ground, inTheWay, LASTS, ringWaves, Race, settled, type Errand, type ErrandWork } from './errands';
import { begin, type Mission, type Task } from './missions';
import { finished, QUEST, QUESTS, type Look, type Part, type Quest } from './quests';
import { gateTowards } from './ride';
import type { Who } from './script';
import type { StoryState } from './state';

const OLD: readonly string[] = ['herd', 'carry', 'lead', 'bells', 'seek'] satisfies Task['do'][];
interface Deps { s: StoryState; sim: Sim; bark: (who: Who, text: string) => void; earn: (n: number) => void; save: () => void; title: (big: string, small: string) => void; npcs: () => readonly NpcSpot[]; /** Where somebody lives, whether they are in or not. */ home: (id: string) => P | undefined }
/** Worth doing twice. */
const AGAIN = new Set<string>(['race', 'flock', 'herd', 'carry', 'catch', 'seek', 'flame']);
const bit = (key: string) => key.replace(':', '.');
const part = (j: { part: Extract<Part, { do: 'task' }> }): readonly string[] => j.part.away ?? [];
export const clock = (t: number) => (t >= 60 ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : `${t.toFixed(1)} s`);
/** Runs whatever favours have been promised. One piece of work at a time, and always the one being followed if it is here. */
export class Side {
  work: Mission | ErrandWork | null = null; /** Something more pressing is going on. */ paused = false; /** Whose work it is. */ job: { q: Quest; part: Extract<Part, { do: 'task' }> } | null = null; private key = ''; private readonly said = new Map<string, number>(); private readonly places = new Map<string, P>();
  /** Everything finished that can still be seen here, by whose it was. */ private readonly kept = new Map<string, Mission | ErrandWork>(); /** Just finished. It is not cleared away while anybody is standing there. */ late: { work: Mission | ErrandWork; at: P; away: readonly string[] } | null = null; private sig = '';
  constructor(private readonly d: Deps) {}
  get open(): Quest[] { const s = this.d.s; return QUESTS.filter((q) => s.quests[q.id] !== undefined && !finished(s, q.id)); }
  part(q: Quest): Part | null { return q.parts[this.d.s.quests[q.id] ?? -1] ?? null; }
  get tracked(): Quest | null { const t = this.d.s.track; return t && QUEST[t] && this.d.s.quests[t] !== undefined && !finished(this.d.s, t) ? QUEST[t]! : null; }
  /** Not asked yet, and could be. */
  offers(r: RegionId = this.d.s.region): Quest[] { const s = this.d.s; return QUESTS.filter((q) => q.at === r && s.quests[q.id] === undefined && q.when(s)); }
  offerOf(id: string) { return this.offers().find((q) => q.by === id) ?? null; }
  /** Somebody who is waiting to hear how it went. */
  wordFor(id: string): { q: Quest; part: Extract<Part, { do: 'talk' }> } | null { for (const q of this.open) { const p = this.part(q); if (p?.do === 'talk' && p.who === id && p.at === this.d.s.region) return { q, part: p }; } return null; }

  accept(id: string) { const s = this.d.s; if (!QUEST[id] || s.quests[id] !== undefined) return; s.quests[id] = 0; s.track = id; s.going = null; this.d.save(); }
  advance(q: Quest) {
    const s = this.d.s; s.quests[q.id] = (s.quests[q.id] ?? 0) + 1; delete s.bits[`${q.id}.${s.quests[q.id]! - 1}`]; this.drop();
    if (finished(s, q.id)) { this.d.earn(Math.round(q.petals * (1 + 0.08 * s.upgrades.tip))); this.d.title(q.keep, `${q.name}. Kept in the book.`); if (s.track === q.id) s.track = this.open[0]?.id ?? null; } else s.track = q.id; this.d.save();
  }
  /** What finished jobs have left behind them. A table stays laid. */
  get stays(): readonly (Mission | ErrandWork)[] { return [...this.kept.values(), ...(this.paused && this.work ? [this.work] : []), ...(this.late ? [this.late.work] : [])]; }
  private settle(dt: number) {
    const s = this.d.s, live = this.work ? ground((this.more?.part ?? this.job!.part).task) : '', sig = `${live}|${QUESTS.map((q) => s.quests[q.id] ?? '').join()}`;
    if (sig !== this.sig) {
      this.sig = sig; const want = new Map<string, { key: string; task: Errand }>();
      for (const q of QUESTS) q.parts.slice(0, s.quests[q.id] ?? 0).forEach((p, i) => { if (p.do !== 'task' || p.at !== s.region || !LASTS.has(p.task.do)) return; const g = ground(p.task); want.delete(g); want.set(g, { key: `${q.id}.${i}`, task: p.task as Errand }); });
      want.delete(live); if (this.fresh && ![...want.values()].some((w) => w.key === this.fresh)) want.delete(this.freshAt); const keys = new Set([...want.values()].map((w) => w.key));
      for (const [k] of this.kept) if (!keys.has(k) && !(k === this.fresh)) this.kept.delete(k);
      for (const w of want.values()) { if (!this.kept.has(w.key)) this.kept.set(w.key, settled(this.d.sim, w.task)); if (w.key === this.fresh) this.fresh = ''; }
      this.solid = [...want.values()].flatMap((w) => inTheWay(w.task)).map((o) => ({ ...o, on: false })); furnish(this.d.sim.terrain, this.solid);
    }
    for (const w of this.kept.values()) if (w instanceof Flock) w.tick(dt);
    const p = this.d.sim.player.pos, far = (q: P) => Math.hypot(q.x - p.x, q.z - p.z); for (const o of this.solid) if (!o.on && far(o) > o.r) o.on = true;
    const l = this.late; if (l) { if (this.work && (l.away.length || this.work.kind === l.work.kind) || far(l.at) > (l.away.length ? 8 : 16) || l.away.some((id) => { const n = this.d.home(id); return n && far(n) < 7; })) this.late = null; }
  }
  /** Done, but nobody has said so yet. */ private fresh = ''; private freshAt = '';
  /** What not to walk through. Nobody is thrown out of where they are already standing. */ solid: (P & { r: number; on: boolean })[] = [];
  /** Nothing vanishes from under anybody's nose. What lasts is kept, and the rest waits until they have gone. */
  linger(work: Mission, key = '', away: readonly string[] = []) {
    const p = this.d.sim.player.pos; if (LASTS.has(work.kind)) { work.over = true; this.kept.set(key, work as ErrandWork); this.fresh = key; this.freshAt = ground((work as unknown as { d: Errand }).d); this.sig = ''; } else if (['carry', 'lead', 'seek', 'race', 'trail', 'herd'].includes(work.kind)) { work.over = true; this.late = { work: work as ErrandWork, at: { x: p.x, z: p.z }, away }; }
  }
  /** Runs something, and writes down how far it has got. */
  carryOn(work: Mission, key: string, dt: number) {
    const done = work.tick(dt), b = this.d.s.bits; if (done || !work.keep) return done; const a = work.keep(), was = b[key]; if (!was ? a.some((n) => n !== 0) : a.some((n, i) => n !== was[i])) { b[key] = a; this.d.save(); } return false;
  }
  /** Things that have been looked at. They were only looked at. */
  get seen(): (P & { id: string; look: Look['look'] })[] {
    const s = this.d.s; return QUESTS.flatMap((q) => q.parts.flatMap((p, n) => (p.do !== 'look' || p.at !== s.region || s.quests[q.id] === undefined || n > s.quests[q.id]! ? [] : p.spots.flatMap((l, i) => { const id = `${q.id}.${n}.${i}`; return n < s.quests[q.id]! || s.taken.includes(id) ? [{ id, ...this.room(id, l), look: l.look }] : []; }))));
  }
  /** Things to look at. They go where there is room for them. */
  get spots(): (SpotDef & { beats: Look['beats']; q: Quest })[] {
    const s = this.d.s, out = []; for (const q of this.open) { const p = this.part(q); if (p?.do !== 'look' || p.at !== s.region) continue; for (const [i, l] of p.spots.entries()) { const id = `${q.id}.${s.quests[q.id]}.${i}`; if (!s.taken.includes(id)) out.push({ id, ...this.room(id, l), look: l.look, label: l.label, beats: l.beats, q }); } } return out;
  }
  private room(id: string, p: P) { let a = this.places.get(id); if (!a) this.places.set(id, (a = clearing(this.d.sim.terrain, p, 0.8))); return a; }
  looked(id: string, q: Quest) { const s = this.d.s, p = this.part(q); if (!s.taken.includes(id)) s.taken.push(id); if (p?.do === 'look' && p.spots.every((_, i) => s.taken.includes(`${q.id}.${s.quests[q.id]}.${i}`))) this.advance(q); else this.d.save(); }

  // --- for the fun of it ---
  /** Something being done again, or Marrow's ring. */ private more: { q: Quest | null; part: Extract<Part, { do: 'task' }>; t: number; top: number } | null = null;
  get playing() { return !!this.more; }
  /** Work that is worth doing twice, once it has been done for somebody. */
  again(id: string): { q: Quest; i: number }[] { const s = this.d.s; return QUESTS.flatMap((q) => (q.by !== id || !finished(s, q.id) ? [] : q.parts.flatMap((p, i) => (p.do === 'task' && p.at === s.region && AGAIN.has(p.task.do) ? [{ q, i }] : [])))).slice(0, 3); }
  repeat(id: string, i: number) { const q = QUEST[id], p = q?.parts[i]; if (p?.do !== 'task') return; this.drop(); this.more = { q: q!, part: { ...p, words: {} }, t: 0, top: 0 }; }
  /** Somewhere nobody lives any more. */
  ring() {
    const sim = this.d.sim, p = sim.player.pos, c = CAMPS.filter((_, i) => sim.campDone[i]).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; if (!c) return false;
    this.drop(); this.more = { q: null, t: 0, top: 0, part: { do: 'task', at: this.d.s.region, goal: `Marrow's ring, at ${c.name}`, words: { start: ['marrow', 'In you go. I\'ll count.'], w5: ['marrow', 'Good. Shoulders down.'], w10: ['marrow', 'Ten. I\'ve seen soldiers stop at six.'], w20: ['marrow', 'I\'ve run out of numbers I like.'] }, task: { do: 'clear', x: c.x, z: c.z, waves: ringWaves(sim.rng), steeper: 0.09 } } }; return true;
  }
  private encore(dt: number) {
    const m = this.more!, s = this.d.s; if (!this.work) { const say = (id: string, gap = 0) => { const w = m.part.words[id]; if (w && !gap) this.d.bark(w[0], w[1]); else if (w && id === 'start') this.d.bark(w[0], w[1]); }; this.work = OLD.includes(m.part.task.do) ? begin(this.d.sim, m.part.task as Task, say) : beginErrand(this.d.sim, m.part.task as Errand, say); }
    const w = this.work, done = w.tick(dt);
    if (!m.q) { const c = w as Clear; if (c.wave > m.top) { this.d.earn(1 + Math.ceil(m.top / 3)); m.top = c.wave; } if (!done && (c.wave >= 0 || m.top === 0 && !m.t)) { m.t = c.wave >= 0 ? 1 : 0; return; } const n = done ? 30 : m.top, was = s.best.ring ?? 0; this.stop(); if (n > was) { s.best.ring = n; this.d.earn(Math.min(30, (n - was) * 2)); } this.d.title(n ? `${n} ${n === 1 ? 'wave' : 'waves'}` : 'Out at the first', n > was ? 'Your best so far.' : `Your best is ${was}.`); this.d.save(); return; }
    if (!(w instanceof Race) || w.on) m.t += dt; if (!done) return; const key = `${m.q.id}.${m.q.parts.findIndex((p) => p.do === 'task' && p.task === m.part.task)}`, was = s.best[key], better = was === undefined || m.t < was, name = m.q.name; this.stop(); this.linger(w, key);
    if (better) s.best[key] = Math.round(m.t * 10) / 10; this.d.earn(better ? 4 : 2); this.d.title(clock(m.t), `${name}. ${better ? was === undefined ? 'The time to beat.' : `${clock(was - m.t)} quicker than before.` : `Your best is ${clock(was)}.`}`); this.d.save();
  }
  /** Had enough. */ stop() { this.more = null; this.drop(); }

  drop() { if (this.work instanceof Clear) this.work.leave(); this.work = null; this.job = null; this.key = ''; }
  /** Returns the work that has just been finished, so that somebody can say something about it. */
  tick(dt: number, free: boolean) { const done = this.turn(dt, free); this.settle(dt); return done; }
  private turn(dt: number, free: boolean): { q: Quest; part: Extract<Part, { do: 'task' }> } | null {
    // Put down for now, not thrown away. Fights and races do start again.
    this.paused = !free; if (!free) { if (this.more) { this.more = null; this.drop(); } else if (this.work instanceof Clear || this.work instanceof Race) this.drop(); return null; }
    if (this.more) { this.encore(dt); return null; }
    const s = this.d.s, here = (q: Quest | null) => { const p = q && this.part(q); return p?.do === 'task' && p.at === s.region ? p : null; }, mine = this.tracked && this.part(this.tracked), who = mine?.do === 'talk' && mine.at === s.region ? mine.who : null,
      // Nobody goes off to hide while they are the one being looked for.
      q = here(this.tracked) ? this.tracked : this.open.find((o) => { const t = here(o); return t && !(who && t.away?.includes(who)); }) ?? null, p = q && here(q);
    if (!q || !p) { if (this.work) this.drop(); return null; }
    const key = `${q.id}:${s.quests[q.id]}`; if (key !== this.key) { this.drop(); this.key = key; this.job = { q, part: p }; const say = (id: string, gap = 0) => this.say(q, p, id, gap); this.work = OLD.includes(p.task.do) ? begin(this.d.sim, p.task as Task, say) : beginErrand(this.d.sim, p.task as Errand, say); const was = s.bits[bit(key)]; if (was) (this.work as Mission).resume?.(was); }
    if (!this.carryOn(this.work!, bit(key), dt)) return null; const done = this.job!, w = this.work!; this.drop(); this.linger(w, bit(key), part(done)); return done;
  }
  private say(q: Quest, p: Extract<Part, { do: 'task' }>, id: string, gap: number) { const w = p.words[id]; if (!w) return; const k = `${q.id}:${id}`, t = this.d.sim.time, last = this.said.get(k); if (last !== undefined && t - last < gap) return; this.said.set(k, t); this.d.bark(w[0], w[1]); }

  /** One line for the corner of the screen. */
  get goal(): { name: string; text: string } | null {
    if (this.more) { const w = this.work, c = w instanceof Clear ? w : null, t = c ? (c.wave < 0 ? '' : `wave ${c.wave + 1}, ${c.tally}`) : w?.tally ?? ''; return { name: this.more.q ? `${this.more.q.name}, again` : 'Practice', text: t ? `${this.more.part.goal}: ${t}` : this.more.part.goal }; }
    const q = this.tracked ?? this.job?.q; if (!q) return null; const p = this.part(q); if (!p) return null; let more = '';
    if (this.job?.q === q && this.work) more = this.work.tally; else if (p.do === 'look' && p.spots.length > 1) more = `${p.spots.length - this.spots.filter((x) => x.q === q).length} of ${p.spots.length}`;
    return { name: q.name, text: more ? `${p.goal}: ${more}` : p.goal };
  }
  get marks(): P[] {
    const q = this.tracked; if (this.work && (!q || !this.job || this.job.q === q)) return this.work.marks; const p = q && this.part(q); if (!q || !p) return []; const s = this.d.s;
    if (p.at !== s.region) { const g = gateTowards(s.region, p.at); return [{ x: g.x, z: g.z }]; }
    if (p.do === 'talk') { const n = this.d.npcs().find((o) => o.id === p.who) ?? this.d.home(p.who); return n ? [{ x: n.x, z: n.z }] : []; } return p.do === 'look' ? this.spots.filter((x) => x.q === q).map((x) => ({ x: x.x, z: x.z })) : [];
  }
  /** Where a favour stands, for the map. */
  whereIs(q: Quest): RegionId { return this.part(q)?.at ?? q.at; }
}
