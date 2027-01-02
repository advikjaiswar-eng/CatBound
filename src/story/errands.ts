import { clamp, distXZ, type V3 } from '../core/math';
import type { Sim } from '../core/sim';
import type { RegionId, Spawn } from '../data/world';
import { ELITES } from '../data/elites';
import { ENEMIES, strikes, type EnemyDef } from '../data/enemies';
import type { Enemy } from '../enemies/enemy';
import { clearing, route, smoothed, Walker, wayThrough, type P } from '../world/route';
import type { NpcId } from '../data/regions';

/** Work people ask for along the way. Each is a different thing to do with a cat's four feet. */
export type Errand =
  | { do: 'flock'; from: P; n: number; to: P; r: number }
  | { do: 'race'; path: readonly P[]; rival: NpcId; pace: number; /** Never beaten, whatever you do. */ wins?: true }
  | { do: 'flame'; path: readonly P[]; /** The same walk, trying to lose it. */ out?: true }
  | { do: 'walk'; who: NpcId; path: readonly P[] }
  | { do: 'place'; spots: readonly P[]; verb: string; look: PlaceLook; /** One at a time, from here. */ from?: P; take?: string }
  | { do: 'trail'; path: readonly P[]; look: 'silver' | 'boots' | 'paws' | 'blue' }
  | { do: 'knock'; at: P; rounds: readonly (readonly number[])[]; verb: string; on: 'box' | 'tree' | 'rope' | 'hive' | 'drum' }
  | { do: 'catch'; at: P; n: number; look: 'plum' | 'letter' | 'seed' | 'cog' | 'kite'; /** How many times each gets away. */ hops: number }
  | { do: 'still'; spots: readonly P[]; secs: number; kind: 'fluffmite' | 'hushbell' | 'dustbunny' }
  | { do: 'clear'; x: number; z: number; waves: readonly (readonly Spawn[])[]; chief?: { type: EnemyDef['id']; name: string; hp: number; scale: number }; /** Or one of the five old ones, with everything it knows. */ elite?: RegionId; /** Each wave is this much stronger than the last, after the first few. */ steeper?: number };
export type PlaceLook = 'plate' | 'ribbon' | 'shoe' | 'lamp' | 'chair' | 'duck';
export type Say = (id: string, gap?: number) => void;

interface Work { readonly kind: Errand['do']; readonly tally: string; readonly marks: P[]; readonly helm: P | null; readonly prompt: string; /** For the test player: press now. */ readonly due?: boolean; tick(dt: number): boolean; use(): void; /** Finished with. What was put down is still down, and nothing is in anyone's paws. */ over?: boolean; /** How far it has got, in whole numbers, to be picked up again later. Races and fights start afresh. */ keep?(): number[]; resume?(a: readonly number[]): void }
/** Which of them, as one number. */ export const mask = (l: readonly boolean[]) => l.reduce((a, on, i) => (on ? a | (1 << i) : a), 0);
const nearest = (l: readonly P[], p: P) => l.reduce((a, b) => (distXZ(b, p) < distXZ(a, p) ? b : a));
const at3 = (sim: Sim, p: P, up = 0.5): V3 => ({ x: p.x, y: sim.terrain.heightAt(p.x, p.z) + up, z: p.z });
const loud = (sim: Sim) => { const p = sim.player; return p.galloping || p.state === 'attack' || p.state === 'dodge' || p.state === 'slamLand' || p.state === 'cast'; };

export interface Sheep extends P { vx: number; vz: number; yaw: number; safe: boolean; speed: number; bolt: number }
/** Sheep go wherever you are not. */
export class Flock implements Work {
  readonly kind = 'flock'; prompt = ''; readonly sheep: Sheep[];
  constructor(private readonly sim: Sim, readonly d: Extract<Errand, { do: 'flock' }>, private readonly say: Say) {
    this.sheep = Array.from({ length: d.n }, (_, i) => { const a = i * 2.4, r = 1.2 + i * 1.1, c = clearing(sim.terrain, { x: d.from.x + Math.sin(a) * r, z: d.from.z + Math.cos(a) * r }); return { ...c, vx: 0, vz: 0, yaw: a, safe: false, speed: 0, bolt: 0 }; }); say('start', 1);
  }
  over = false; keep() { return [mask(this.sheep.map((s) => s.safe))]; }
  resume([m = 0]: readonly number[]) { const t = this.d.to; this.sheep.forEach((s, i) => { if (m & (1 << i)) { const a = i * 2.4; Object.assign(s, { x: t.x + Math.sin(a) * this.d.r * 0.45, z: t.z + Math.cos(a) * this.d.r * 0.45, safe: true }); } }); }
  private get out() { return this.sheep.filter((s) => !s.safe); }
  get tally() { return `${this.d.n - this.out.length} of ${this.d.n}`; }
  get marks() { const o = this.out, p = this.sim.player.pos; return !o.length ? [] : distXZ(nearest(o, p), p) < 9 ? [{ ...this.d.to }] : o.map((s) => ({ x: s.x, z: s.z })); }
  /** Round the far side of the one that is furthest from home. */
  get helm() {
    const o = this.out; if (!o.length) return null; const t = this.d.to, p = this.sim.player.pos, s = o.reduce((a, b) => (distXZ(b, p) < distXZ(a, p) - 2 ? b : a)), l = distXZ(s, t) || 1, ux = (s.x - t.x) / l, uz = (s.z - t.z) / l, dx = p.x - s.x, dz = p.z - s.z, m = Math.hypot(dx, dz) || 1, behind = (dx * ux + dz * uz) / m;
    if (behind > 0.8) return { x: s.x + ux * 1.4, z: s.z + uz * 1.4 }; if (behind > 0) return { x: s.x + ux * 5, z: s.z + uz * 5 };
    const side = Math.sign(dx * uz - dz * ux) || 1; return { x: s.x + uz * side * 7 + ux * 2, z: s.z - ux * side * 7 + uz * 2 };
  }
  use() {}
  tick(dt: number) {
    const p = this.sim.player, t = this.sim.terrain, o = this.out, cx = o.reduce((a, s) => a + s.x, 0) / (o.length || 1), cz = o.reduce((a, s) => a + s.z, 0) / (o.length || 1), fright = loud(this.sim) ? 7.5 : 5;
    for (const s of this.sheep) {
      let ax = 0, az = 0; const dx = s.x - p.pos.x, dz = s.z - p.pos.z, d = Math.hypot(dx, dz) || 1, home = distXZ(s, this.d.to);
      if (!s.safe && home < this.d.r) { s.safe = true; this.sim.emit({ type: 'baa', pos: at3(this.sim, s) }); this.say(this.out.length ? `in${this.d.n - this.out.length}` : 'all', 0); }
      if (s.safe) { if (home > this.d.r * 0.55) { ax = ((this.d.to.x - s.x) / home) * 7; az = ((this.d.to.z - s.z) / home) * 7; } }
      else {
        if (d < fright) { const k = (fright - d) / fright; ax += (dx / d) * 34 * k; az += (dz / d) * 34 * k; if (s.bolt <= 0 && d < 3) { s.bolt = 4 + Math.abs(s.x % 3); this.sim.emit({ type: 'baa', pos: at3(this.sim, s) }); } }
        const g = Math.hypot(cx - s.x, cz - s.z); if (g > 3.5) { ax += ((cx - s.x) / g) * 3; az += ((cz - s.z) / g) * 3; }
        // They know the way, once somebody has reminded them.
        if (d < fright && home < 14) { ax += ((this.d.to.x - s.x) / home) * 7; az += ((this.d.to.z - s.z) / home) * 7; }
      }
      for (const q of this.sheep) if (q !== s) { const e = Math.hypot(s.x - q.x, s.z - q.z); if (e < 1.25 && e > 1e-3) { ax += ((s.x - q.x) / e) * 14 * (1.25 - e); az += ((s.z - q.z) / e) * 14 * (1.25 - e); } }
      s.bolt = Math.max(0, s.bolt - dt); s.vx += ax * dt; s.vz += az * dt; const drag = Math.exp(-2.6 * dt); s.vx *= drag; s.vz *= drag; const v = Math.hypot(s.vx, s.vz), top = 7.4; if (v > top) { s.vx *= top / v; s.vz *= top / v; }
      s.x += s.vx * dt; s.z += s.vz * dt; t.resolveCircle(s, 0.45); const r = Math.hypot(s.x, s.z); if (r > 70) { s.x *= 70 / r; s.z *= 70 / r; }
      if (distXZ(s, this.d.to) > 62) { Object.assign(s, clearing(t, this.d.from), { vx: 0, vz: 0 }); }
      s.speed = Math.min(v, top); if (v > 0.4) s.yaw = Math.atan2(s.vx, s.vz);
    }
    return !this.out.length;
  }
}

/** Ribbons to run through, and somebody else running. */
export class Race implements Work {
  readonly kind = 'race'; prompt = ''; readonly path: P[]; readonly run: Walker; /** Seconds to go before it starts. */ count = 3.2; on = false; next = 1; won = false; private home = -1; private t = 0; private near = false;
  constructor(private readonly sim: Sim, readonly d: Extract<Errand, { do: 'race' }>, private readonly say: Say) { this.path = d.path.map((p) => clearing(sim.terrain, p, 1.2)); this.run = new Walker(wayThrough(sim.terrain, this.path)); say('start', 1); }
  get tally() { return !this.on ? (this.near ? String(Math.ceil(Math.max(0, this.count - 0.2)) || 'Go') : 'get to the start') : `ribbon ${Math.min(this.next, this.path.length - 1)} of ${this.path.length - 1}`; }
  get marks() { return [{ ...this.path[this.on ? Math.min(this.next, this.path.length - 1) : 0]! }]; }
  get helm() { return this.on ? this.marks[0]! : distXZ(this.path[0]!, this.sim.player.pos) > 2 ? this.path[0]! : null; }
  use() {}
  tick(dt: number) {
    const p = this.sim.player.pos;
    if (!this.on) { this.near = distXZ(this.path[0]!, p) < 3.6; const was = Math.ceil(this.count); this.count = this.near ? this.count - dt : 3.2; if (this.near && Math.ceil(this.count) < was && this.count > 0) this.sim.emit({ type: 'tock', pos: at3(this.sim, p) }); if (this.count <= 0.2) { this.on = true; this.say('go', 0); } return false; }
    this.t += dt; const goal = this.path[this.next]!;
    // How far along the player is, near enough, so that one rival can stay just in front and another can be caught.
    const total = this.run.length, mine = Math.min(1, (this.next - 1 + 1 - Math.min(1, distXZ(goal, p) / Math.max(1, distXZ(goal, this.path[this.next - 1]!)))) / (this.path.length - 1)), lead = this.run.gone / total - mine;
    const v = this.d.wins ? clamp(this.d.pace * (lead * total < 5 ? 1.7 : lead * total > 16 ? 0.45 : 1), 2, 19) : this.d.pace * clamp(1 - lead * 1.1, 0.72, 1.14); this.run.step(v * dt);
    if (this.run.over && this.home < 0) { this.home = this.t; this.say(this.d.wins ? 'first' : 'beat', 0); }
    if (distXZ(goal, p) < 3.4) { this.next++; this.sim.emit({ type: 'found', pos: at3(this.sim, p) }); if (this.next >= this.path.length) { this.won = this.home < 0; if (this.won) this.say('won', 0); return true; } if (this.next === Math.ceil(this.path.length / 2)) this.say('half', 0); }
    return false;
  }
}

/** One small flame, and a great deal of weather. */
export class Flame implements Work {
  readonly kind = 'flame'; prompt = ''; light = 1; stop = 0; readonly path: P[]; /** Where in the gust we are. */ private t = 0; lost = 0; /** 0 to 1: how hard it blows now, and how nearly. */ blow = 0; warn = 0; cupped = false;
  constructor(private readonly sim: Sim, readonly d: Extract<Errand, { do: 'flame' }>, private readonly say: Say) { this.path = d.path.map((p) => clearing(sim.terrain, p)); say('start', 1); }
  over = false; keep() { return [this.stop]; }
  /** The flame does not travel, but the last lamp is still burning. */ resume([n = 0]: readonly number[]) { this.stop = Math.min(n, this.path.length - 1); if (this.stop && this.stop < this.path.length - 1 && !this.d.out) this.light = 0; }
  get tally() { return this.d.out ? `still lit. ${this.stop} of ${this.path.length - 1}` : this.light <= 0 ? 'out. Go back and light it' : `${this.stop} of ${this.path.length - 1}${this.warn > 0 || this.blow > 0 ? '. Stand still!' : ''}`; }
  get marks() { return [{ ...this.path[this.light <= 0 ? this.stop : Math.min(this.stop + 1, this.path.length - 1)]! }]; }
  get helm() { return !this.d.out && this.light > 0 && (this.warn > 0.25 || this.blow > 0.1) ? null : this.marks[0]!; }
  use() {}
  tick(dt: number) {
    const p = this.sim.player, far = this.stop === 0 && distXZ(this.path[0]!, p.pos) > 30; this.t += far ? 0 : dt; const c = this.t % 8.2; this.warn = c > 4.8 && c < 6 ? (c - 4.8) / 1.2 : 0; this.blow = c >= 6 ? Math.sin(((c - 6) / 2.2) * Math.PI) : 0;
    if (c >= 4.8 && c - dt < 4.8) this.sim.emit({ type: 'gust', pos: at3(this.sim, p.pos, 2) });
    const still = p.speedXZ < 0.8; this.cupped = still && this.light > 0;
    if (this.d.out) { this.light = clamp(0.55 + 0.45 * this.blow + 0.25 * (p.galloping ? 1 : 0), 0.4, 1.2); if (this.blow > 0.5) this.say(`wont${this.stop}`, 999); }
    else if (this.light > 0) {
      this.light += ((this.blow > 0 ? (still ? -0.03 : p.galloping ? -1.1 : -0.62) * this.blow : p.galloping ? -0.13 : 0.05)) * dt; this.light = Math.min(1, this.light);
      if (p.state === 'dodge') this.light -= 0.9 * dt; if (p.state === 'hurt') this.light -= 2 * dt;
      if (this.light <= 0) { this.light = 0; this.lost++; this.say('out', 0.5); this.sim.emit({ type: 'puff', pos: at3(this.sim, p.pos, 1) }); }
    }
    if (distXZ(this.marks[0]!, p.pos) < 2.4) {
      if (this.light <= 0) { this.light = 1; this.say('again', 2); this.sim.emit({ type: 'kindled', pos: at3(this.sim, p.pos, 1) }); }
      else { this.stop++; this.light = Math.max(this.light, 1); this.sim.emit({ type: 'kindled', pos: at3(this.sim, p.pos, 1) }); this.say(`p${this.stop}`, 0); if (this.stop >= this.path.length - 1) return true; }
    }
    return false;
  }
}

/** Keeping somebody company. They know the way, or think they do. */
export class Walk implements Work {
  readonly kind = 'walk'; prompt = ''; readonly run: Walker; private readonly at: number[]; private said = 0; pause = 1.2; speed = 0; private lonely = 0;
  constructor(private readonly sim: Sim, readonly d: Extract<Errand, { do: 'walk' }>, private readonly say: Say) {
    const stops = d.path.map((p) => clearing(sim.terrain, p)), way = wayThrough(sim.terrain, stops); this.run = new Walker(way);
    // How far along each stop is.
    let l = 0, k = 0; this.at = []; for (let i = 0; i < way.length; i++) { if (i) l += Math.hypot(way[i]!.x - way[i - 1]!.x, way[i]!.z - way[i - 1]!.z); while (k < stops.length && distXZ(way[i]!, stops[k]!) < 0.9) { this.at.push(l); k++; } } while (this.at.length < stops.length) this.at.push(l);
  }
  keep() { return [this.said]; }
  resume([n = 0]: readonly number[]) { if (n > 0 && n <= this.at.length) { this.said = n; this.run.step(this.at[n - 1]!); } }
  get tally() { return distXZ(this.run, this.sim.player.pos) > 7 ? 'you have left them behind' : ''; }
  get marks() { return [{ x: this.run.x, z: this.run.z }]; }
  get helm() { const r = this.run; return distXZ(r, this.sim.player.pos) > 2.6 ? { x: r.x - Math.sin(r.yaw) * 1.5, z: r.z - Math.cos(r.yaw) * 1.5 } : null; }
  use() {}
  tick(dt: number) {
    const d = distXZ(this.run, this.sim.player.pos); this.speed = 0; this.pause = Math.max(0, this.pause - dt);
    if (this.said < this.at.length && this.run.gone >= this.at[this.said]! - 0.05) { if (d > 6.5) return false; this.say(`p${this.said}`, 0); this.said++; this.pause = this.said === this.at.length ? 2.8 : 3.4; }
    if (this.pause > 0) return false; if (this.said >= this.at.length) return true;
    if (d > 7) { this.lonely += dt; if (this.lonely > 4) { this.lonely = 0; this.say('wait', 9); } return false; } this.lonely = 0;
    this.speed = d > 4.5 ? 1.5 : 2.5; this.run.step(Math.min(this.speed * dt, Math.max(0, this.at[this.said]! - this.run.gone) + 1e-4)); return false;
  }
}

/** A job with a right place for everything. */
export class Place implements Work {
  readonly kind = 'place'; readonly spots: P[]; readonly done: boolean[]; holding: boolean; readonly from: P | null; /** For the view. */ last = -1;
  constructor(private readonly sim: Sim, readonly d: Extract<Errand, { do: 'place' }>, private readonly say: Say) { this.spots = d.look === 'plate' || d.look === 'chair' ? d.spots.map((p) => ({ ...p })) : d.spots.map((p) => clearing(sim.terrain, p, 0.6)); this.done = d.spots.map(() => false); this.from = d.from ? { ...d.from } : null; this.holding = !d.from; say('start', 1); }
  over = false; keep() { return [mask(this.done), this.holding ? 1 : 0]; }
  resume([m = 0, h = 0]: readonly number[]) { this.done.forEach((_, i) => { this.done[i] = !!(m & (1 << i)); }); this.holding = !this.from || h > 0; }
  private get n() { return this.done.filter(Boolean).length; }
  get tally() { return `${this.n} of ${this.spots.length}`; }
  get marks() { return this.holding ? this.spots.filter((_, i) => !this.done[i]).slice(0, 6).map((p) => ({ ...p })) : this.from && this.n < this.spots.length ? [{ ...this.from }] : []; }
  get helm() { const m = this.marks; return m.length ? nearest(m, this.sim.player.pos) : null; }
  private get near() { let b = -1, d = 2.3; this.spots.forEach((s, i) => { const q = distXZ(s, this.sim.player.pos); if (!this.done[i] && q < d) { d = q; b = i; } }); return b; }
  get prompt() { return !this.holding ? (this.from && this.n < this.spots.length && distXZ(this.from, this.sim.player.pos) < 2.4 ? this.d.take ?? 'Take one' : '') : this.near >= 0 ? this.d.verb : ''; }
  use() {
    if (!this.holding) { if (this.prompt) { this.holding = true; this.sim.emit({ type: 'jarSafe', pos: at3(this.sim, this.from!) }); } return; }
    const i = this.near; if (i < 0) return; this.done[i] = true; this.last = i; this.holding = !this.from; this.sim.emit({ type: this.d.look === 'lamp' ? 'kindled' : this.d.look === 'shoe' ? 'nailed' : 'jarSafe', pos: at3(this.sim, this.spots[i]!, 1) }); this.say(`p${this.n}`, 0);
  }
  private t = 0;
  tick(dt: number) { if (!this.done.every(Boolean)) return false; this.t += dt; return this.t > 0.9; }
}

/** Marks on the ground. Only the next few can be seen. */
export class Trail implements Work {
  readonly kind = 'trail'; prompt = ''; readonly path: P[]; /** The way between them, for the prints. */ readonly legs: P[][]; next = 0; private slow = 0;
  constructor(private readonly sim: Sim, readonly d: Extract<Errand, { do: 'trail' }>, private readonly say: Say) { this.path = d.path.map((p) => clearing(sim.terrain, p)); this.legs = this.path.map((p, i) => (i ? smoothed([this.path[i - 1]!, ...(route(sim.terrain, this.path[i - 1]!, p) ?? []), p]) : [p])); say('start', 1); }
  keep() { return [this.next]; }
  resume([n = 0]: readonly number[]) { this.next = Math.min(n, this.path.length - 1); }
  get tally() { return this.next ? `${this.next} of ${this.path.length}` : ''; }
  /** Pointed out at the start, and again when somebody has clearly lost it. */
  get marks() { return this.next === 0 || this.slow > 22 ? [{ ...this.path[Math.min(this.next, this.path.length - 1)]! }] : []; }
  get helm() { return this.path[Math.min(this.next, this.path.length - 1)]!; }
  use() {}
  tick(dt: number) {
    this.slow += dt; if (distXZ(this.path[this.next]!, this.sim.player.pos) > 2.6) return false;
    this.sim.emit({ type: 'found', pos: at3(this.sim, this.path[this.next]!, 0.3) }); this.say(`p${this.next}`, 0); this.next++; this.slow = 0; return this.next >= this.path.length;
  }
}

/** A rhythm to listen to and give back. */
export class Knock implements Work {
  readonly kind = 'knock'; readonly at: P; round = 0; phase: 'wait' | 'show' | 'play' | 'done' = 'wait'; /** How many have been heard or given. */ beat = 0; /** Just struck. */ hit = 0; private t = 0; private start = 0; private wrong = 0;
  constructor(private readonly sim: Sim, readonly d: Extract<Errand, { do: 'knock' }>, private readonly say: Say) { this.at = clearing(sim.terrain, d.at); say('start', 1); }
  over = false; keep() { return [this.round]; }
  resume([n = 0]: readonly number[]) { this.round = Math.min(n, this.d.rounds.length); if (this.round === this.d.rounds.length) this.phase = 'done'; }
  get beats() { return this.d.rounds[Math.min(this.round, this.d.rounds.length - 1)]!; }
  private get near() { return distXZ(this.at, this.sim.player.pos) < 3.4; }
  get tally() { return this.phase === 'show' ? 'listen' : this.phase === 'play' ? 'your turn' : `${this.round} of ${this.d.rounds.length}`; }
  get marks() { return this.near ? [] : [{ ...this.at }]; }
  get helm() { return this.near ? null : this.at; }
  get prompt() { return this.phase === 'play' && this.near ? this.d.verb : ''; }
  /** When each one should land, and how near is near enough. It gets kinder. */
  private get slack() { return 0.24 + 0.06 * Math.min(4, this.wrong); }
  get due() { return this.phase === 'play' && (this.beat === 0 || this.t - this.start >= this.beats[this.beat]! - 0.02); }
  /** 0 to 1 as the next one comes up, for the picture. */
  get coming() { if (this.phase !== 'play' || !this.beat) return 0; const a = this.beats[this.beat - 1]!, b = this.beats[this.beat]!; return clamp((this.t - this.start - a) / Math.max(0.05, b - a), 0, 1); }
  private strike() { this.hit = 1; this.sim.emit({ type: 'rap', pos: at3(this.sim, this.at, 0.8), on: this.d.on }); }
  private fail() { this.wrong++; this.phase = 'wait'; this.t = 0; this.beat = 0; this.say('wrong', 5); }
  use() {
    if (!this.prompt) return; this.strike();
    if (this.beat === 0) { this.start = this.t; this.beat = 1; } else if (Math.abs(this.t - this.start - this.beats[this.beat]!) < this.slack) this.beat++; else { this.fail(); return; }
    if (this.beat >= this.beats.length) { this.round++; this.beat = 0; this.t = 0; this.wrong = 0; this.phase = this.round >= this.d.rounds.length ? 'done' : 'wait'; this.say(`p${this.round}`, 0); }
  }
  tick(dt: number) {
    this.hit = Math.max(0, this.hit - dt * 4); this.t += dt;
    if (this.phase === 'done') return this.t > 1.8;
    if (!this.near) { this.phase = 'wait'; this.t = this.beat = 0; return false; }
    if (this.phase === 'wait') { if (this.t > 1.6) { this.phase = 'show'; this.t = this.beat = 0; } return false; }
    if (this.phase === 'show') { if (this.beat < this.beats.length) { if (this.t >= this.beats[this.beat]!) { this.strike(); this.beat++; } } else if (this.t > this.beats[this.beats.length - 1]! + 0.7) { this.phase = 'play'; this.t = this.beat = 0; } return false; }
    if (this.beat && this.t - this.start > this.beats[this.beat]! + this.slack + 0.1) this.fail();
    return false;
  }
}

export interface Loose extends P { y: number; vx: number; vz: number; hops: number; rest: number; got: number; spin: number }
/** Things that would rather not be picked up. Each gets away a few times and then gives in. */
export class Catch implements Work {
  readonly kind = 'catch'; prompt = ''; readonly things: Loose[]; private readonly mid: P;
  constructor(private readonly sim: Sim, readonly d: Extract<Errand, { do: 'catch' }>, private readonly say: Say) { this.mid = clearing(sim.terrain, d.at); this.things = Array.from({ length: d.n }, (_, i) => { const a = i * 2.4 + 0.5, r = d.n === 1 ? 0 : 2.5 + i * 1.5; return { ...clearing(sim.terrain, { x: this.mid.x + Math.sin(a) * r, z: this.mid.z + Math.cos(a) * r }), y: 0, vx: 0, vz: 0, hops: d.hops, rest: 1 + i * 0.3, got: -1, spin: i }; }); say('start', 1); }
  keep() { return [mask(this.things.map((q) => q.got >= 0))]; }
  resume([m = 0]: readonly number[]) { this.things.forEach((q, i) => { if (m & (1 << i)) q.got = 9; }); }
  private get left() { return this.things.filter((q) => q.got < 0); }
  get tally() { return `${this.d.n - this.left.length} of ${this.d.n}`; }
  get marks() { const p = this.sim.player.pos; return this.left.filter((q) => this.d.n === 1 || distXZ(q, p) > 5).slice(0, 6).map((q) => ({ x: q.x, z: q.z })); }
  get helm() { const l = this.left; return l.length ? nearest(l, this.sim.player.pos) : null; }
  use() {}
  tick(dt: number) {
    const p = this.sim.player.pos;
    for (const q of this.things) {
      if (q.got >= 0) { q.got += dt; continue; } const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1, v = Math.hypot(q.vx, q.vz); q.rest -= dt;
      if (d < 3.6 && q.hops > 0 && q.rest <= 0) {
        // Away from whoever is coming, and a bit to one side, but never off the edge of anything.
        q.hops--; q.rest = 0.9; const back = distXZ(q, this.mid) > 17, a = back ? Math.atan2(this.mid.x - q.x, this.mid.z - q.z) : Math.atan2(dx, dz) + (q.hops % 2 ? 0.7 : -0.7), s = this.d.look === 'kite' ? 15 : 9 + q.hops; q.vx = Math.sin(a) * s; q.vz = Math.cos(a) * s; this.sim.emit({ type: 'flit', pos: at3(this.sim, q), look: this.d.look }); if (q.hops === 0) this.say('tired', 30);
      }
      else if (d < 1.45 && q.hops <= 0 && q.rest < 0.55) { q.got = 0; this.sim.emit({ type: 'found', pos: at3(this.sim, q) }); this.say(`p${this.d.n - this.left.length}`, 0); continue; }
      const drag = Math.exp(-1.9 * dt); q.vx *= drag; q.vz *= drag; q.x += q.vx * dt; q.z += q.vz * dt; q.spin += v * dt * 2; const was = { x: q.x, z: q.z }; this.sim.terrain.resolveCircle(q, 0.3); if (Math.hypot(was.x - q.x, was.z - q.z) > 1e-3) { q.vx *= 0.4; q.vz *= 0.4; }
      const low = this.sim.sea - 0.2; if (this.sim.terrain.heightAt(q.x, q.z) < low) { const b = distXZ(q, this.mid) || 1; q.vx = ((this.mid.x - q.x) / b) * 6; q.vz = ((this.mid.z - q.z) / b) * 6; }
      q.y = Math.min(1, v / 7) * (this.d.look === 'plum' || this.d.look === 'cog' ? 0.25 : this.d.look === 'kite' ? 2.2 : 1.1);
    }
    return this.things.every((q) => q.got > 0.7);
  }
}

/** Something that is not doing any harm. Stand near it, and do not either. */
export class Still implements Work {
  readonly kind = 'still'; prompt = ''; readonly spots: P[]; readonly heard: number[]; /** Curled up, after a fright. */ readonly fear: number[]; private hum = 0;
  constructor(private readonly sim: Sim, readonly d: Extract<Errand, { do: 'still' }>, private readonly say: Say) { this.spots = d.spots.map((p) => clearing(sim.terrain, p)); this.heard = d.spots.map(() => 0); this.fear = d.spots.map(() => 0); say('start', 1); }
  keep() { return [mask(this.heard.map((h) => h >= 1))]; }
  resume([m = 0]: readonly number[]) { this.heard.forEach((_, i) => { if (m & (1 << i)) this.heard[i] = 1; }); }
  get tally() { return `${this.heard.filter((h) => h >= 1).length} of ${this.spots.length}`; }
  get marks() { return this.spots.filter((_, i) => this.heard[i]! < 1).map((p) => ({ ...p })); }
  get helm() { const m = this.marks, p = this.sim.player.pos; if (!m.length) return null; const t = nearest(m, p); return distXZ(t, p) < 3 ? null : t; }
  use() {}
  tick(dt: number) {
    const p = this.sim.player; this.hum -= dt;
    this.spots.forEach((s, i) => {
      const d = distXZ(s, p.pos); this.fear[i] = Math.max(0, this.fear[i]! - dt); if (this.heard[i]! >= 1) return;
      if (d < 9 && loud(this.sim) && !this.fear[i]) { this.fear[i] = 2.5; this.heard[i] = 0; this.sim.emit({ type: 'squeak', pos: at3(this.sim, s) }); this.say('scared', 6); return; }
      if (d < 14 && !this.fear[i] && this.hum < 0) { this.hum = 1.5; this.sim.emit({ type: 'hum', pos: at3(this.sim, s) }); }
      if (d < 3.6 && !this.fear[i] && p.speedXZ < 0.5) { this.heard[i] = Math.min(1, this.heard[i]! + dt / this.d.secs); if (this.heard[i]! >= 1) { this.sim.emit({ type: 'found', pos: at3(this.sim, s) }); this.say(`p${this.heard.filter((h) => h >= 1).length}`, 0); } }
    });
    return this.heard.every((h) => h >= 1);
  }
}

/** The one thing a sword is for. */
export class Clear implements Work {
  readonly kind = 'clear'; prompt = ''; wave = -1; chief: Enemy | null = null; private foes: Enemy[] = []; private t = 0;
  constructor(private readonly sim: Sim, readonly d: Extract<Errand, { do: 'clear' }>, private readonly say: Say) {}
  get tally() { return this.wave < 0 ? '' : `${Math.max(0, this.foes.filter((e) => this.up(e)).length)} left`; }
  get marks() { return this.wave < 0 ? [{ x: this.d.x, z: this.d.z }] : []; }
  get helm() { return this.wave < 0 || distXZ(this.d, this.sim.player.pos) > 16 ? { x: this.d.x, z: this.d.z } : null; }
  use() {}
  private up(e: Enemy) { return e.active && e.state !== 'dead' && e.camp < 0; }
  /** Nothing left behind when somebody walks away from it. */
  leave() { for (const e of this.foes) if (this.up(e)) e.active = false; this.foes = []; this.chief = null; this.wave = -1; }
  tick(dt: number) {
    const sim = this.sim, p = sim.player; this.t += dt; if (!p.alive) { if (this.wave >= 0) { this.leave(); this.say('lost', 2); } return false; }
    if (this.wave < 0) { if (distXZ(this.d, p.pos) < 13) { this.say('start', 1); this.next(); } return false; }
    if (distXZ(this.d, p.pos) > 48) { this.leave(); return false; }
    if (this.foes.some((e) => this.up(e)) || this.t < 0.6) return false;
    if (this.wave < this.d.waves.length - 1) { this.say(`w${this.wave + 1}`, 0); this.next(); return false; } return true;
  }
  private next() {
    this.wave++; this.t = 0; this.foes = []; const c = this.d.chief;
    for (const s of this.d.waves[this.wave]!) { const at = clearing(this.sim.terrain, { x: this.d.x + s.x, z: this.d.z + s.z }), e = this.sim.spawn({ type: s.type, ...at }, 0, 0, -1, true); if (e) { const k = 1 + (this.d.steeper ?? 0) * Math.max(0, this.wave - 5); if (k > 1) { e.def = { ...strikes(e.def, (a) => ({ ...a, damage: Math.round(a.damage * (1 + (k - 1) * 0.5)) })), hp: Math.round(e.def.hp * k) }; e.hp = e.def.hp; } this.foes.push(e); this.sim.emit({ type: 'enemySpawn', pos: { ...e.pos } }); } }
    const old = this.d.elite; if (old && this.wave === this.d.waves.length - 1) { const at = clearing(this.sim.terrain, this.d, 1.6), e = this.sim.spawn({ type: ELITES[old].def.id, ...at }, 0, 0, -1, true); if (e) { e.become(ELITES[old].def); this.chief = e; this.foes.push(e); this.sim.emit({ type: 'enemySpawn', pos: { ...e.pos } }); } }
    if (c && this.wave === this.d.waves.length - 1) { const at = clearing(this.sim.terrain, this.d), e = this.sim.spawn({ type: c.type, ...at }, 0, 0, -1, true), q = ENEMIES[c.type]; if (e) { e.become({ ...q, name: c.name, hp: c.hp, scale: (q.scale ?? 1) * c.scale, radius: q.radius * Math.sqrt(c.scale), height: q.height * c.scale, poise: q.poise * 1.6, elite: true }); this.chief = e; this.foes.push(e); this.sim.emit({ type: 'enemySpawn', pos: { ...e.pos } }); } }
  }
}

/** What each of them counts for when a wave is being put together. */
const PRICE: readonly (readonly [EnemyDef['id'], number, number])[] = [['fluffmite', 1, 0], ['dartmoth', 1.4, 1], ['dustbunny', 1.6, 2], ['fizzbug', 1.3, 3], ['snagmole', 1.8, 4], ['puffspitter', 2, 3], ['hushbell', 2.4, 6], ['kettleback', 3.4, 5], ['knitwitch', 3.6, 8], ['silkblade', 5, 9]];
/** Marrow's ring: thirty waves, each worth a little more trouble than the last. Different every time. */
export function ringWaves(rng: { next(): number }): Spawn[][] {
  return Array.from({ length: 30 }, (_, w) => { let left = 3 + w * 1.15; const out: Spawn[] = [], can = PRICE.filter(([, , from]) => w >= from); while (out.length < 9) { const fit = can.filter(([, c]) => c <= left + 0.2); if (!fit.length) break; const [type, c] = fit[Math.min(fit.length - 1, Math.floor(rng.next() ** (w % 3 === 2 ? 0.45 : 1) * fit.length))]!; if (type === 'hushbell' && out.some((q) => q.type === 'hushbell')) { left -= 0.5; continue; } left -= c; const a = rng.next() * Math.PI * 2, r = 5 + rng.next() * 3.5; out.push({ type, x: Math.sin(a) * r, z: Math.cos(a) * r }); } return out; });
}

export type ErrandWork = Flock | Race | Flame | Walk | Place | Trail | Knock | Catch | Still | Clear;
export const beginErrand = (sim: Sim, d: Errand, say: Say): ErrandWork => {
  switch (d.do) { case 'flock': return new Flock(sim, d, say); case 'race': return new Race(sim, d, say); case 'flame': return new Flame(sim, d, say); case 'walk': return new Walk(sim, d, say); case 'place': return new Place(sim, d, say); case 'trail': return new Trail(sim, d, say); case 'knock': return new Knock(sim, d, say); case 'catch': return new Catch(sim, d, say); case 'still': return new Still(sim, d, say); case 'clear': return new Clear(sim, d, say); }
};

/** What is still there when a job has been done: a table that was laid, a lamp that was lit. Everything else was carried off, caught, or walked home. */
export const LASTS = new Set<string>(['place', 'flock', 'flame', 'knock'] satisfies Errand['do'][]);
/** Two jobs at the same spot leave one thing there between them. */
export const ground = (d: { do: string }) => { const e = d as Errand, p = e.do === 'place' ? e.spots[0]! : e.do === 'flock' ? e.to : e.do === 'flame' ? e.path[0]! : e.do === 'knock' ? e.at : null; return p ? `${d.do} ${p.x} ${p.z}` : ''; };
/** A job as it was left by whoever finished it. */
export const settled = (sim: Sim, d: Errand): ErrandWork => {
  const made = beginErrand(sim, d, () => {}), w: Work = made; w.resume?.(d.do === 'place' ? [(1 << d.spots.length) - 1, 0] : d.do === 'flock' ? [(1 << d.n) - 1] : d.do === 'flame' ? [d.path.length - 1] : d.do === 'knock' ? [d.rounds.length] : []); w.over = true; return made;
};
/** Nobody walks through the furniture: how far to keep from each bit of it. */
export const inTheWay = (d: Errand): (P & { r: number })[] => {
  if (d.do === 'knock') return [{ ...d.at, r: 0.75 }]; if (d.do !== 'place' || d.look === 'duck' || d.look === 'ribbon') return [];
  if (d.look !== 'plate') return d.spots.map((p) => ({ ...p, r: d.look === 'chair' ? 0.7 : 0.55 })); const n = d.spots.length; return [{ x: d.spots.reduce((a, p) => a + p.x, 0) / n, z: d.spots.reduce((a, p) => a + p.z, 0) / n, r: 2.2 }];
};
