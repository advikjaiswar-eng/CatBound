import { REGION_IDS, type RegionId } from '../data/world';

/** A private note of how long things take a real person. It has its own place on this device, apart from the save, and nothing here ever sends it anywhere. */
const KEY = 'whiskerbound.playlog', AWAY = 45, KEEP = 40;
export interface Tally { /** Seconds. */ t: number; n: number; deaths: number }
export interface Stop { when: string; chapter: number; place: string; step: string; quest: string; doing: string; x: number; z: number; mins: number }
export interface LogData { v: 1; /** By how far the story has got, 1 to 5. */ chapters: Record<string, Tally>; /** By where the time was spent. */ places: Record<string, number>; steps: Record<string, number>; quests: Record<string, Tally & { done: boolean }>; fights: Record<string, Tally & { won: number }>; /** What sort of time it was. */ kinds: Record<string, number>; idle: number; stops: Stop[] }
export interface Now { region: RegionId; /** What it is called. */ place: string; reached: readonly RegionId[]; step: string; quest: string | null; done: readonly string[]; /** Whoever is being fought, or nobody. */ fight: string | null; alive: boolean; kind: 'walking' | 'talking' | 'fighting' | 'watching' | 'reading'; x: number; z: number }

const fresh = (): LogData => ({ v: 1, chapters: {}, places: {}, steps: {}, quests: {}, fights: {}, kinds: {}, idle: 0, stops: [] });
const obj = (v: unknown) => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {}), num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 60) : '');
export function parseLog(raw: string | null): LogData {
  const out = fresh(); let d: Record<string, unknown>; try { d = obj(JSON.parse(raw ?? '')); } catch { return out; } if (d.v !== 1) return out;
  const flat = (k: 'places' | 'steps' | 'kinds') => { for (const [q, n] of Object.entries(obj(d[k])).slice(0, 300)) out[k][q] = num(n); }; flat('places'); flat('steps'); flat('kinds'); out.idle = num(d.idle);
  const tally = (v: unknown) => { const o = obj(v); return { t: num(o.t), n: num(o.n), deaths: num(o.deaths) }; };
  for (const [q, v] of Object.entries(obj(d.chapters)).slice(0, 20)) out.chapters[q] = tally(v);
  for (const [q, v] of Object.entries(obj(d.quests)).slice(0, 200)) out.quests[q] = { ...tally(v), done: obj(v).done === true };
  for (const [q, v] of Object.entries(obj(d.fights)).slice(0, 300)) out.fights[q] = { ...tally(v), won: num(obj(v).won) };
  if (Array.isArray(d.stops)) out.stops = d.stops.slice(-KEEP).map((v) => { const o = obj(v); return { when: text(o.when), chapter: num(o.chapter), place: text(o.place), step: text(o.step), quest: text(o.quest), doing: text(o.doing), x: Number(o.x) || 0, z: Number(o.z) || 0, mins: num(o.mins) }; });
  return out;
}
const mins = (s: number) => (s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);

export class PlayLog {
  data: LogData; private still = 0; private was: Now | null = null; private stop: Stop | null = null; private since = 0; private played = 0;
  constructor(private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null, private readonly date: () => Date = () => new Date()) { let raw: string | null = null; try { raw = store?.getItem(KEY) ?? null; } catch { /* no storage: this visit only */ } this.data = parseLog(raw); }
  /** Something was pressed. Time with nobody there is counted apart. */
  touch() { this.still = 0; }
  tick(dt: number, now: Now) {
    const d = this.data, w = this.was, chapter = 1 + Math.max(REGION_IDS.indexOf(now.region), ...now.reached.map((r) => REGION_IDS.indexOf(r)));
    const mark = <T extends Tally>(l: Record<string, T>, k: string, make: () => T) => (l[k] ??= make()), tally = () => ({ t: 0, n: 0, deaths: 0 });
    const c = mark(d.chapters, String(chapter), tally), q = now.quest ? mark(d.quests, now.quest, () => ({ ...tally(), done: false })) : null, f = now.fight ? mark(d.fights, now.fight, () => ({ ...tally(), won: 0 })) : null;
    if (f && w?.fight !== now.fight) f.n++; if (w?.fight && w.fight !== now.fight && now.alive && w.alive) { const o = d.fights[w.fight]; if (o) o.won++; } if (q && w?.quest !== now.quest) q.n++; if (!w) c.n++;
    if (w?.alive && !now.alive) { c.deaths++; if (q) q.deaths++; const o = w.fight ? d.fights[w.fight] : null; if (o) o.deaths++; }
    for (const id of now.done) { const o = d.quests[id]; if (o) o.done = true; }
    this.was = { ...now }; this.still += dt;
    if (this.still > AWAY && now.kind !== 'watching') { d.idle += dt; return; }
    this.played += dt; this.since += dt; c.t += dt; if (q) q.t += dt; if (f) f.t += dt; const add = (l: Record<string, number>, k: string) => { l[k] = (l[k] ?? 0) + dt; }; add(d.places, now.region); add(d.steps, `${now.region}/${now.step}`); add(d.kinds, now.kind);
    const at: Stop = { when: this.date().toISOString().slice(0, 16).replace('T', ' '), chapter, place: now.place, step: now.step, quest: now.quest ?? '', doing: now.fight ? `fighting ${now.fight}` : now.kind, x: Math.round(now.x), z: Math.round(now.z), mins: Math.round(this.played / 6) / 10 };
    // The last of these is where this visit ended, however it ended.
    if (!this.stop) { this.stop = at; d.stops.push(at); if (d.stops.length > KEEP) d.stops.shift(); } else Object.assign(this.stop, at);
    if (this.since > 10) this.save();
  }
  save() { this.since = 0; try { this.store?.setItem(KEY, JSON.stringify(this.data)); } catch { /* full or blocked: the game matters more */ } }
  clear() { this.data = fresh(); this.was = this.stop = null; this.played = 0; this.save(); }
  /** To be read, or pasted to somebody. */
  get report(): string {
    const d = this.data, list = <T,>(l: Record<string, T>, by: (v: T) => number, row: (k: string, v: T) => string, n = 99) => Object.entries(l).sort((a, b) => by(b[1]) - by(a[1])).slice(0, n).map(([k, v]) => `  ${row(k, v)}`), died = (n: number) => (n ? `, died ${n}` : ''), all = Object.values(d.chapters).reduce((a, c) => a + c.t, 0);
    if (!all) return 'Nothing yet. Play for a while and come back.';
    const part = (name: string, rows: string[]) => (rows.length ? ['', name, ...rows] : []);
    return [`Played: ${mins(all)}${d.idle > 60 ? `, and ${mins(d.idle)} with nobody at the controls` : ''}`, ...part('Chapters', Object.entries(d.chapters).sort(([a], [b]) => Number(a) - Number(b)).map(([k, c]) => `  Chapter ${k}: ${mins(c.t)}${died(c.deaths)}`)),
      ...part('What the time went on', list(d.kinds, (v) => v, (k, v) => `${k}: ${mins(v)}, ${Math.round((100 * v) / all)}%`)), ...part('Quests', list(d.quests, (v) => v.t, (k, v) => `${k}: ${mins(v.t)}${died(v.deaths)}${v.done ? '' : ', not finished'}`)),
      ...part('Fights', list(d.fights, (v) => v.t, (k, v) => `${k}: ${mins(v.t)}, fought ${v.n}, won ${v.won}${died(v.deaths)}`)), ...part('Main story, longest first', list(d.steps, (v) => v, (k, v) => `${k}: ${mins(v)}`, 25)),
      ...part('Where each visit stopped', [...d.stops].reverse().map((s) => `  ${s.when}: chapter ${s.chapter}, ${s.place} (${s.x}, ${s.z}), ${s.step}${s.quest ? `, doing ${s.quest}` : ''}, ${s.doing}, after ${s.mins} min`))].join('\n');
  }
}
