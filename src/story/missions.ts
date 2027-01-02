import { clamp, distXZ } from '../core/math';
import type { Sim } from '../core/sim';
import type { Errand } from './errands';
import { LANTERN } from '../data/world';

type P = { x: number; z: number };
/** Work that a sword is no use for. Each one runs in the simulation, so the tests can play them. */
export type Task =
  | { do: 'herd'; from: P; to: P }
  | { do: 'carry'; from: P; stops: readonly (P & { bark: string })[]; jars: number; /** What is on the stack, one and many. Jars, unless it says. */ what?: readonly [string, string] }
  | { do: 'lead'; kids: readonly P[]; to: P; r: number }
  | { do: 'bells'; bells: readonly P[]; tunes: readonly (readonly number[])[] }
  | { do: 'seek'; kids: readonly (P & { bark: string; who?: 'lark' | 'pip' | 'kitB' | 'kitC' | 'button' })[] };

export interface Mission {
  readonly kind: Task['do'] | Errand['do'];
  /** Added to the goal line. */
  readonly tally: string;
  /** Shown to the player. */
  readonly marks: P[];
  /** Where somebody who already knew the answer would walk. The test player uses it. */
  readonly helm: P | null;
  /** Something the interact button would do here. */
  readonly prompt: string;
  tick(dt: number): boolean;
  use(): void;
  /** Finished with. Nothing is in anyone's paws, and what was put down is still down. */
  over?: boolean;
  /** How far it has got, in whole numbers, to be picked up again later. */
  keep?(): number[];
  resume?(a: readonly number[]): void;
}
type Say = (id: string, gap?: number) => void;

/** Keep a small round thing out of trees, walls and the lantern. */
const keepOut = (sim: Sim, p: P, r: number) => { sim.terrain.resolveCircle(p, r); const d = Math.hypot(p.x - LANTERN.x, p.z - LANTERN.z), min = 1.9 + r; if (d < min && d > 1e-4) { p.x = LANTERN.x + ((p.x - LANTERN.x) / d) * min; p.z = LANTERN.z + ((p.z - LANTERN.z) / d) * min; } };

/** A ball of yarn that would rather be somewhere else. */
export class Herd implements Mission {
  readonly kind = 'herd'; readonly ball = { x: 0, z: 0, vx: 0, vz: 0, spin: 0, r: 0.62 }; prompt = ''; home = false; private nudged = 0;
  constructor(private readonly sim: Sim, private readonly d: Extract<Task, { do: 'herd' }>, private readonly say: Say) { this.ball.x = d.from.x; this.ball.z = d.from.z; }
  keep() { return [Math.round(this.ball.x), Math.round(this.ball.z)]; }
  resume([x = this.d.from.x, z = this.d.from.z]: readonly number[]) { this.ball.x = x; this.ball.z = z; }
  get tally() { return `${Math.max(0, Math.round(distXZ(this.ball, this.d.to) - 1.6))} m to go`; }
  get marks() { const near = distXZ(this.ball, this.sim.player.pos) < 5; return [near ? { ...this.d.to } : { x: this.ball.x, z: this.ball.z }]; }
  get helm() {
    // Get behind it, then walk through it.
    const b = this.ball, t = this.d.to, l = distXZ(b, t) || 1, ux = (b.x - t.x) / l, uz = (b.z - t.z) / l, p = this.sim.player.pos, dx = p.x - b.x, dz = p.z - b.z, m = Math.hypot(dx, dz) || 1, behind = (dx * ux + dz * uz) / m;
    if (behind > 0.9 && m < 4) return { x: b.x, z: b.z };
    if (behind > -0.2) return { x: b.x + ux * 1.7, z: b.z + uz * 1.7 };
    const s = Math.sign(dx * uz - dz * ux) || 1; return { x: b.x + uz * s * 2.2, z: b.z - ux * s * 2.2 };
  }
  use() {}
  tick(dt: number) {
    const b = this.ball, p = this.sim.player, t = this.sim.terrain, dx = b.x - p.pos.x, dz = b.z - p.pos.z, d = Math.hypot(dx, dz) || 1, touch = b.r + 0.42;
    const swat = p.state === 'attack' && p.stateT > p.move.hitStart && p.stateT < p.move.hitEnd && d < 2.6 && (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / d > 0.4;
    this.nudged = Math.max(0, this.nudged - dt);
    if (d < touch || swat && !this.nudged) {
      const v = swat ? 9 : Math.max(2.4, p.speedXZ * 1.12), nx = dx / d, nz = dz / d, along = b.vx * nx + b.vz * nz;
      if (along < v) { b.vx += nx * (v - along); b.vz += nz * (v - along); if (!this.nudged) this.sim.emit({ type: 'nudge', pos: { x: b.x, y: t.heightAt(b.x, b.z) + 0.5, z: b.z }, force: clamp(v / 9, 0.2, 1) }); this.nudged = 0.3; }
      if (d < touch) { b.x = p.pos.x + nx * touch; b.z = p.pos.z + nz * touch; }
    }
    // It rolls downhill a little, because of course it does.
    const e = 0.7, gx = (t.heightAt(b.x + e, b.z) - t.heightAt(b.x - e, b.z)) / (2 * e), gz = (t.heightAt(b.x, b.z + e) - t.heightAt(b.x, b.z - e)) / (2 * e);
    if (Math.hypot(gx, gz) > 0.12) { b.vx -= gx * 2.6 * dt; b.vz -= gz * 2.6 * dt; }
    const drag = Math.exp(-1.15 * dt); b.vx *= drag; b.vz *= drag; const ox = b.x, oz = b.z;
    b.x += b.vx * dt; b.z += b.vz * dt; const wx = b.x, wz = b.z; keepOut(this.sim, b, b.r);
    const px = b.x - wx, pz = b.z - wz, pl = Math.hypot(px, pz); if (pl > 1e-4) { const n = (b.vx * px + b.vz * pz) / pl; if (n < 0) { b.vx -= (1.5 * n * px) / pl; b.vz -= (1.5 * n * pz) / pl; } }
    b.spin += Math.hypot(b.x - ox, b.z - oz) / b.r;
    if (distXZ(b, this.d.to) > 46) { b.x = this.d.from.x; b.z = this.d.from.z; b.vx = b.vz = 0; this.say('yarn-lost', 1); }
    this.home = distXZ(b, this.d.to) < 1.9; return this.home;
  }
}

/** A stack of jam jars, balanced on a head. */
export class Carry implements Mission {
  readonly kind = 'carry'; prompt = ''; jars: number; stop = 0; /** -1 to 1: how far over the stack is, and which way. */ tip = 0; /** 1 is a jar on the floor. */ wobble = 0; broke = 0;
  private vx = 0; private vz = 0; private tipV = 0; private had: number;
  constructor(private readonly sim: Sim, readonly d: Extract<Task, { do: 'carry' }>, private readonly say: Say) { this.jars = d.jars; this.had = d.jars; }
  over = false; keep() { return [this.stop, this.jars]; }
  resume([stop = 0, jars = 0]: readonly number[]) { this.stop = Math.min(stop, this.d.stops.length); this.jars = this.had = Math.min(jars, this.d.jars - this.stop); }
  get tally() { const [one, many] = this.d.what ?? ['jar', 'jars']; return this.jars ? `${this.jars} ${this.jars === 1 ? one : many} left` : `fetch more ${many}`; }
  get marks() { return [this.jars ? { x: this.d.stops[this.stop]!.x, z: this.d.stops[this.stop]!.z } : { ...this.d.from }]; }
  get helm() { return this.marks[0]!; }
  use() {}
  private drop() { this.jars--; this.broke++; this.wobble = 0.15; const p = this.sim.player.pos; this.sim.emit({ type: 'jar', pos: { x: p.x, y: p.y + 1.2, z: p.z } }); this.say(this.jars ? 'jar-broke' : 'jars-gone', 0.5); }
  tick(dt: number) {
    if (this.stop >= this.d.stops.length) return true;
    const p = this.sim.player, ax = p.vel.x - this.vx, az = p.vel.z - this.vz; this.vx = p.vel.x; this.vz = p.vel.z;
    if (!this.jars) { this.wobble = this.tip = 0; if (distXZ(this.d.from, p.pos) < 3) { this.jars = this.d.jars - this.stop; this.say('jars-more', 0.5); } return false; }
    const side = ax * Math.cos(p.yaw) - az * Math.sin(p.yaw), jolt = Math.hypot(ax, az);
    this.wobble = Math.max(0, this.wobble + jolt * 0.05 + (p.galloping ? 0.95 * dt : 0) - 0.62 * dt * (p.speedXZ < 1 ? 2 : 1));
    this.tipV += (-60 * this.tip - 3.2 * this.tipV) * dt - side * 0.5; this.tip = clamp(this.tip + this.tipV * dt, -1, 1);
    const rough = p.state === 'dodge' || p.state === 'slam' || !p.grounded && Math.abs(p.vel.y) > 5;
    if (this.wobble >= 1 || rough && this.wobble > 0.1 && this.had === this.jars) { this.had = this.jars - 1; this.drop(); }
    if (!rough) this.had = this.jars;
    if (!this.jars) return false;
    const s = this.d.stops[this.stop]!;
    if (distXZ(s, p.pos) < 2.3 && p.speedXZ < 9) { this.jars--; this.stop++; this.had = this.jars; this.wobble *= 0.3; this.sim.emit({ type: 'jarSafe', pos: { x: s.x, y: this.sim.terrain.heightAt(s.x, s.z) + 1, z: s.z } }); this.say(s.bark, 0); }
    return this.stop >= this.d.stops.length;
  }
}

export interface Kid { x: number; z: number; yaw: number; state: 'hidden' | 'follow' | 'safe'; fear: number; speed: number }
/** Three small moths who will follow anyone slow enough. */
export class Lead implements Mission {
  readonly kind = 'lead'; prompt = ''; readonly kids: Kid[];
  constructor(private readonly sim: Sim, private readonly d: Extract<Task, { do: 'lead' }>, private readonly say: Say) { this.kids = d.kids.map((k, i) => ({ x: k.x, z: k.z, yaw: i, state: 'hidden', fear: 0, speed: 0 })); }
  keep() { return [this.kids.reduce((a, k, i) => (k.state === 'hidden' ? a : a | (1 << i)), 0)]; }
  /** Whoever had been found has waited where you are now. */
  resume([m = 0]: readonly number[]) { const p = this.sim.player.pos; this.kids.forEach((k, i) => { if (m & (1 << i)) { k.state = 'follow'; k.x = p.x + Math.sin(i * 2.1) * 1.3; k.z = p.z + Math.cos(i * 2.1) * 1.3; } }); }
  private count(s: Kid['state']) { return this.kids.filter((k) => k.state === s).length; }
  get tally() { const h = this.count('hidden'); return h ? `${3 - h} of 3 found` : `${this.count('safe')} of 3 on the road`; }
  get marks() { const h = this.kids.filter((k) => k.state === 'hidden'), back = this.kids.filter((k) => k.state === 'follow' && distXZ(k, this.sim.player.pos) > 13); return (h.length ? h : back.length ? back : [this.d.to]).map((k) => ({ x: k.x, z: k.z })); }
  get helm() { const p = this.sim.player.pos; return this.marks.reduce((a, b) => (distXZ(b, p) < distXZ(a, p) ? b : a)); }
  use() {}
  tick(dt: number) {
    const p = this.sim.player, loud = p.galloping || p.state === 'attack' || p.state === 'dodge' || p.state === 'slamLand' || p.state === 'cast'; let lead: P = p.pos;
    for (const k of this.kids) {
      k.speed = 0; const d = distXZ(k, p.pos);
      if (k.state === 'safe') continue;
      if (loud && d < 9 && k.fear <= 0.6) { if (k.state === 'follow') this.say('kids-scared', 7); k.fear = 2; this.sim.emit({ type: 'squeak', pos: { x: k.x, y: p.pos.y + 0.4, z: k.z } }); }
      k.fear = Math.max(0, k.fear - dt);
      if (k.state === 'hidden') { if (d < 2.6 && !k.fear) { k.state = 'follow'; this.sim.emit({ type: 'found', pos: { x: k.x, y: p.pos.y + 0.4, z: k.z } }); this.say(`kid${3 - this.count('hidden')}`, 0); } continue; }
      const gap = distXZ(k, lead), want = lead === p.pos ? 1.5 : 1.05;
      if (!k.fear && gap > want && d < 13) {
        const v = Math.min(6.6, 2 + (gap - want) * 3.2), nx = (lead.x - k.x) / gap, nz = (lead.z - k.z) / gap; k.x += nx * v * dt; k.z += nz * v * dt; k.yaw = Math.atan2(nx, nz); k.speed = v; keepOut(this.sim, k, 0.25);
      }
      lead = k;
      if (this.count('hidden') === 0 && distXZ(k, this.d.to) < this.d.r) { k.state = 'safe'; this.sim.emit({ type: 'found', pos: { x: k.x, y: p.pos.y + 0.4, z: k.z } }); }
    }
    return this.count('safe') === this.kids.length;
  }
}

/** So the four can be told apart, by name and by eye. Each also has its number on its beam. */
export const BELLS = [{ name: 'red', color: 0xd9534a }, { name: 'yellow', color: 0xf0bd42 }, { name: 'green', color: 0x4fae6e }, { name: 'blue', color: 0x4b84d6 }] as const;

/** Four bells and somebody humming. The order is on the screen, so it is a tune to play and not one to remember. */
export class Bells implements Mission {
  readonly kind = 'bells'; readonly swing: number[]; round = 0; /** How much of this call has been rung. */ at = 0; phase: 'wait' | 'show' | 'play' | 'done' = 'wait';
  /** The bell being hummed, or -1. */ hum = -1;
  private t = 0; private lost = false; readonly mid: P;
  constructor(private readonly sim: Sim, private readonly d: Extract<Task, { do: 'bells' }>, private readonly say: Say) { const b = d.bells; this.swing = b.map(() => 0); this.mid = { x: b.reduce((a, q) => a + q.x, 0) / b.length, z: b.reduce((a, q) => a + q.z, 0) / b.length }; }
  keep() { return [this.round]; }
  resume([n = 0]: readonly number[]) { this.round = Math.min(n, this.d.tunes.length); if (this.round === this.d.tunes.length) this.phase = 'done'; }
  get tune() { return this.d.tunes[Math.min(this.round, this.d.tunes.length - 1)]!; }
  get tally() { return `call ${Math.min(this.round + 1, this.d.tunes.length)} of ${this.d.tunes.length}`; }
  private get far() { return distXZ(this.mid, this.sim.player.pos) > 13; }
  /** The bell that glows: always in the first call, and later after a mistake or a long think. */
  get hint() { return this.phase === 'play' && (this.round === 0 || this.lost || this.t > 6) ? this.tune[this.at]! : -1; }
  get marks() { return this.far || this.round === 0 && this.phase !== 'play' && this.phase !== 'done' ? [this.mid] : this.hint >= 0 ? [{ ...this.d.bells[this.hint]! }] : []; }
  get helm() { return this.far ? this.mid : this.phase === 'play' ? this.d.bells[this.tune[this.at]!]! : null; }
  /** The bell in reach. */
  get near() { let best = -1, d = 1.9; this.d.bells.forEach((b, i) => { const q = distXZ(b, this.sim.player.pos); if (q < d) { d = q; best = i; } }); return best; }
  get prompt() { return (this.phase === 'play' || this.phase === 'show') && this.near >= 0 ? `Ring the ${BELLS[this.near]!.name} bell` : ''; }
  private ring(i: number) { this.swing[i] = 1; const b = this.d.bells[i]!; this.sim.emit({ type: 'bell', index: i, pos: { x: b.x, y: this.sim.terrain.heightAt(b.x, b.z) + 1.5, z: b.z } }); }
  use() {
    const i = this.near;
    // One press too many at the end of a call is not a mistake in the next. After that, nobody has to wait for the humming.
    if (this.phase === 'done' || this.phase === 'wait' || i < 0) return; if (this.phase === 'show') { this.phase = 'play'; this.hum = -1; }
    this.ring(i); this.t = 0;
    // A wrong bell costs nothing. The right one glows until it is rung.
    if (i !== this.tune[this.at]) { this.lost = true; this.say('bells-wrong', 4); return; }
    this.lost = false; if (++this.at < this.tune.length) return;
    this.round++; const done = this.round >= this.d.tunes.length; this.phase = done ? 'done' : 'wait'; if (!done) this.at = 0; this.say(done ? 'bells-done' : `bells-${this.round}`, 0);
  }
  tick(dt: number) {
    for (let i = 0; i < this.swing.length; i++) this.swing[i] = Math.max(0, this.swing[i]! - dt * 0.7);
    this.t += dt;
    if (this.phase === 'done') return this.t > 1.6;
    if (this.phase === 'play') return false;
    if (this.far) { this.t = 0; this.phase = 'wait'; this.hum = -1; return false; }
    if (this.phase === 'wait') { if (this.t > 1.5) { this.phase = 'show'; this.t = 0; } return false; }
    const k = Math.floor(this.t / 0.8); if (k >= this.tune.length) { this.phase = 'play'; this.hum = -1; this.t = 0; } else if (k !== this.hum) { this.hum = k; this.ring(this.tune[k]!); }
    return false;
  }
}

/** Hide and seek. Nobody is as well hidden as they think. */
export class Seek implements Mission {
  readonly kind = 'seek'; prompt = ''; readonly found: boolean[]; /** Time since each was found. */ readonly out: number[]; giggle = -1; giggleT = 0; private quiet = 2; private slow = 0;
  constructor(private readonly sim: Sim, readonly d: Extract<Task, { do: 'seek' }>, private readonly say: Say) { this.found = d.kids.map(() => false); this.out = d.kids.map(() => 0); }
  keep() { return [this.found.reduce((a, on, i) => (on ? a | (1 << i) : a), 0)]; }
  resume([m = 0]: readonly number[]) { this.found.forEach((_, i) => { if (m & (1 << i)) { this.found[i] = true; this.out[i] = 9; } }); }
  get tally() { return `${this.found.filter(Boolean).length} of ${this.found.length} found`; }
  private get left() { return this.d.kids.filter((_, i) => !this.found[i]); }
  /** Pointed out only when the looking has stopped being fun. */
  get marks() { return this.slow > 40 ? this.left.map((k) => ({ x: k.x, z: k.z })) : []; }
  get helm() { const p = this.sim.player.pos, l = this.left; return l.length ? l.reduce((a, b) => (distXZ(b, p) < distXZ(a, p) ? b : a)) : null; }
  use() {}
  tick(dt: number) {
    const p = this.sim.player.pos; this.slow += dt; this.giggleT = Math.max(0, this.giggleT - dt); this.quiet -= dt;
    this.found.forEach((f, i) => { if (f) this.out[i]! += dt; });
    if (this.quiet < 0) { const l = this.left; if (l.length) { const k = l.reduce((a, b) => (distXZ(b, p) < distXZ(a, p) ? b : a)); this.giggle = this.d.kids.indexOf(k); this.giggleT = 1; this.sim.emit({ type: 'giggle', pos: { x: k.x, y: this.sim.terrain.heightAt(k.x, k.z) + 0.6, z: k.z } }); } this.quiet = 3.4; }
    this.d.kids.forEach((k, i) => { if (this.found[i] || distXZ(k, p) > 2.4) return; this.found[i] = true; this.slow = 0; this.quiet = 2.6; this.sim.emit({ type: 'found', pos: { x: k.x, y: p.y + 0.6, z: k.z } }); this.say(k.bark, 0); });
    return this.found.every(Boolean) && Math.min(...this.out) > 1.5;
  }
}

export const begin = (sim: Sim, d: Task, say: Say): Herd | Carry | Lead | Bells | Seek => {
  switch (d.do) { case 'herd': return new Herd(sim, d, say); case 'carry': return new Carry(sim, d, say); case 'lead': return new Lead(sim, d, say); case 'bells': return new Bells(sim, d, say); case 'seek': return new Seek(sim, d, say); }
};
