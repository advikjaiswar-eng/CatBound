import { angleDelta, approachAngle, clamp, Rng, v3, yawOf, type V3 } from '../core/math';
import { Body } from './body';
import type { Mood } from './director';
import { Feet } from './feet';
import { KEEPER, ringAt, type Answer, type Blow, type Name } from './keeper';
import { mix, onBlade, REST, sample, set, toPost, type Pose, type Track } from './pose';
import { Keeper } from './snuffer';
import { BLOCK, DEAD, DEFLECT, dodgeTrack, HURT, JUMP, LIGHT, PARRY, READY, RUN, WICK, type Swing } from './wick';

export { Keeper };

export type Act = 'attack' | 'parry' | 'dodge' | 'jump';
export interface Cmd { /** Where to go, in the world, up to 1 long. */ x: number; z: number; press: readonly Act[]; /** Frames ago a parry was really pressed, for a player whose screen runs behind. */ ago?: number }
/** `sharp` and `clean` are both parries: the first is the last few frames before contact, the second only just in time. */
export type Ruling = 'sharp' | 'clean' | 'guard' | 'hit' | 'dodged' | 'jumped';
export { parried } from './wick';
export type DuelEvent =
  | { type: 'swing'; n: number } | { type: 'cut'; at: V3; damage: number; n: number; heavy: boolean }
  | { type: 'parry' } | { type: 'miss' } | { type: 'dodge' } | { type: 'jump' } | { type: 'land' } | { type: 'step'; who: 'wick' | 'keeper'; run: boolean }
  /** What one of his blows came to. `early` is frames between the press and the blow, or null if there was no press. */
  | { type: 'blow'; ruling: Ruling; early: number | null; at: V3; n: number; /** It ends the whole string, and leaves him open. */ last: boolean; many: boolean; attack: Name; damage: number; answer: Answer; ring: boolean; /** Sparks it took with it. */ stole: number }
  | { type: 'late'; by: number } | { type: 'wind'; attack: Name; /** Straight out of the last move. */ on: boolean } | { type: 'heave'; attack: Name; n: number } | { type: 'floor'; at: V3; attack: Name }
  | { type: 'ring'; at: V3 } | { type: 'leap' } | { type: 'mood'; mood: Mood } | { type: 'scrape'; at: V3; hard: boolean }
  | { type: 'reel' } | { type: 'dead' } | { type: 'won' } | { type: 'begin' };

const A = v3(), B = v3(), tmp: Pose = { ...REST };
/** Fills in a pose for a part of a frame. */
export type Posed = (out: Pose, f: number) => unknown;
const ARENA = 9;

type WickState = 'move' | 'attack' | 'parry' | 'deflect' | 'block' | 'dodge' | 'jump' | 'hurt' | 'dead';
export class Wick extends Body {
  readonly feet = new Feet({ side: 0.1, stride: [0.9, 2.15], ground: [0.6, 0.34], lift: 0.17, reach: 0.44, top: WICK.run, quick: 5 });
  state: WickState = 'move'; /** Frames into it. */ f = 0;
  move: Swing = LIGHT[0]!; n = 0; private next = 0; private track: Track[] = PARRY[0]!; private done = false;
  /** The newest press, and how long ago. */ held: Act | null = null; age = 0;
  /** Which side the blade goes to next. */ side: 0 | 1 = 0; tier = 0; private missed = -999; get missedAt() { return this.missed; } /** The frame the sword really came up for the newest parry. A press that starts nothing never moves this. */ raised = -999; /** How long ago the newest parry press really was. */ private ago = 0; private guarded = -999; private judged = true; sparks = 0;
  /** Health that comes back if nothing else lands. */ frayed = 0; private frayT = 0;
  lock = true; private dx = 0; private dz = 0; private pushX = 0; private pushZ = 0; private goal = 0; /** What is left of the step into this swing. */ private reach = 0;
  constructor() { super(READY); this.hp = WICK.hp; }

  reset(x: number, z: number, yaw: number) { this.place(x, z, yaw); this.state = 'move'; this.f = 0; this.hp = WICK.hp; this.frayed = 0; this.held = null; this.tier = 0; this.missed = this.raised = this.guarded = -999; this.sparks = 0; this.next = 0; this.pushX = this.pushZ = 0; this.judged = true; }

  get window() { return WICK.parry.windows[this.tier]!; }
  get safe() { return this.state === 'dodge' && this.f >= WICK.dodge.safe[0] && this.f <= WICK.dodge.safe[1]; }
  get striking() { return this.state === 'attack' && this.f >= this.move.on[0] && this.f <= this.move.on[1]; }

  /** May this begin right now? */
  can(a: Act): boolean {
    const f = this.f + 1;
    switch (this.state) {
      case 'move': case 'deflect': return true;
      case 'attack': return a === 'attack' ? f >= this.move.next : f < this.move.on[0] || f > this.move.on[1];
      case 'parry': return f > WICK.parry.recover;
      case 'block': return f >= (a === 'attack' ? WICK.block.attack : WICK.block.act);
      case 'dodge': return f >= (a === 'dodge' ? WICK.dodge.total : WICK.dodge[a]);
      case 'jump': return f >= WICK.jump.act;
      case 'hurt': return f >= (a === 'attack' ? WICK.hurt.total : WICK.hurt.act);
      case 'dead': return false;
    }
  }

  /** Back on his feet, easing out of whatever the last pose was. */
  private walk() { this.state = 'move'; this.f = 0; }
  private enter(s: WickState, t: Track[]) { set(this.from, this.pose); this.state = s; this.f = 0; this.track = t; this.stop = 0; }

  tick(d: Duel, c: Cmd) {
    this.keep();
    for (const a of c.press) { if (a === 'parry') { this.ago = c.ago ?? 0; if (d.late(this.ago) <= WICK.parry.late) continue; } this.held = a; this.age = 0; }
    // Being held by a blow never costs a press: anything legal lets go of it at once.
    if (this.held && this.can(this.held)) this.begin(d, this.held, c);
    else if (this.held && ++this.age > WICK.buffer) this.held = null;
    if (this.stop > 0) { this.stop--; return; }
    this.f++;
    const foe = d.keeper, to = yawOf(foe.x - this.x, foe.z - this.z), far = Math.hypot(foe.x - this.x, foe.z - this.z), locked = this.lock && foe.standing, m = Math.hypot(c.x, c.z);
    let mx = 0, mz = 0; if (this.state !== 'jump' && this.y > 0) this.y = Math.max(0, this.y - 0.13);
    if (this.state === 'attack' && this.f >= this.move.walk && m > 0.3) this.walk();
    if ((this.state === 'parry' && this.f > WICK.parry.guard || this.state === 'deflect' && this.f > 6 || this.state === 'dodge' && this.f >= WICK.dodge.walk || this.state === 'jump' && this.f >= WICK.jump.act + 2 || this.state === 'block' && this.f >= WICK.block.attack) && m > 0.3) this.walk();
    switch (this.state) {
      case 'move': {
        const top = (locked ? WICK.walk : WICK.run) / 60, want = m > 0.05 ? top : 0, rate = (m > 0.05 ? top / WICK.gather : top / WICK.stop);
        const wx = c.x * want, wz = c.z * want, ex = wx - this.vx, ez = wz - this.vz, e = Math.hypot(ex, ez), k = e > rate ? rate / e : 1;
        this.vx += ex * k; this.vz += ez * k; mx = this.vx; mz = this.vz;
        if (locked) this.yaw = approachAngle(this.yaw, to, 0.24); else if (m > 0.1) this.yaw = approachAngle(this.yaw, yawOf(c.x, c.z), 0.32);
        break;
      }
      case 'attack': {
        this.vx = this.vz = 0; const a = this.move;
        if (this.f < a.on[0]) {
          this.yaw = approachAngle(this.yaw, this.goal, 0.24);
          // Close the gap with a step, and stop short of standing on their toes.
          const near = Math.abs(angleDelta(this.yaw, to)) < 1.1, gap = Math.min(this.reach, near ? Math.max(0, far - 1.45) : 0.25), left = a.on[0] - this.f, s = Math.min(gap, 0.24 * left) / left; this.reach -= s;
          mx = Math.sin(this.yaw) * s; mz = Math.cos(this.yaw) * s;
        }
        if (this.f >= a.total) this.walk();
        break;
      }
      case 'dodge': { const t = WICK.dodge, s = this.f <= 16 ? (t.far / 16) * 1.45 * (1 - 0.62 * (this.f / 16)) : 0; mx = this.dx * s; mz = this.dz * s; this.vx = this.vz = 0; if (locked) this.yaw = approachAngle(this.yaw, to, 0.12); if (this.f >= t.total) this.walk(); break; }
      case 'jump': {
        const j = WICK.jump, s = (this.f - j.up) / j.air, was = this.y; this.y = s > 0 && s < 1 ? 4 * j.high * s * (1 - s) : 0; if (was > 0 && this.y === 0) d.emit({ type: 'land' });
        if (this.y > 0) { mx = this.dx; mz = this.dz; } this.vx = mx; this.vz = mz; if (locked) this.yaw = approachAngle(this.yaw, to, 0.2); if (this.f >= j.total) this.walk(); break;
      }
      case 'parry': this.vx *= 0.5; this.vz *= 0.5; mx = this.vx; mz = this.vz; if (locked) this.yaw = approachAngle(this.yaw, to, 0.3);
        if (!this.judged && d.t - this.raised > this.window) { this.judged = true; this.missed = d.t; d.emit({ type: 'miss' }); }
        if (this.f >= WICK.parry.total) this.walk(); break;
      case 'deflect': this.vx = this.vz = 0; if (locked) this.yaw = approachAngle(this.yaw, to, 0.2); if (this.f >= 26) this.walk(); break;
      case 'block': this.vx = this.vz = 0; if (this.f >= WICK.block.total) this.walk(); break;
      case 'hurt': this.vx = this.vz = 0; if (this.f >= WICK.hurt.total) this.walk(); break;
      case 'dead': this.vx = this.vz = 0;
    }
    mx += this.pushX; mz += this.pushZ; this.pushX *= 0.72; this.pushZ *= 0.72;
    this.x += mx; this.z += mz; d.apart(this);
    if (this.frayed > 0 && ++this.frayT >= WICK.fray) { const k = Math.min(this.frayed, 0.5); this.frayed -= k; this.hp = Math.min(WICK.hp, this.hp + k); }
    // Feet follow the ground really covered, so walking into a wall does not skate.
    const gx = this.x - this.px, gz = this.z - this.pz, sp = Math.hypot(gx, gz) * 60;
    if (this.state === 'move') {
      const w = clamp(sp / WICK.run, 0, 1), k = locked ? 0.25 * clamp(sp / WICK.walk, 0, 1) : w; mix(tmp, READY, RUN, k);
      const beat = this.feet.phase * Math.PI * 4; tmp.py += Math.cos(beat) * 0.022 * w - 0.01; tmp.twist += Math.sin(this.feet.phase * Math.PI * 2) * 0.12 * w;
      if (sp < 0.5) { const b = Math.sin(d.t * 0.045); tmp.py += b * 0.008; tmp.gy += b * 0.012; tmp.be += b * 0.02; tmp.ly += b * 0.01; }
      else if (locked) { const a = angleDelta(this.yaw, yawOf(gx, gz)); tmp.lean += Math.cos(a) * 0.12 * w; tmp.tip -= Math.sin(a) * 0.14 * w; }
      mix(this.pose, this.pose, tmp, Math.min(0.3, 0.12 + this.f * 0.02));
      if (sp > 0.5) this.feet.walk(this, gx, gz, sp); else this.feet.pose(this, READY);
      if (this.feet.landed && sp > 1.5) d.emit({ type: 'step', who: 'wick', run: sp > 5 });
    } else { sample(this.pose, this.track, this.f, this.from); this.feet.pose(this, this.pose); if (this.feet.landed) d.emit({ type: 'step', who: 'wick', run: false }); }
    if (this.striking && !this.done) this.cut(d);
  }

  /** Jump to the pose the blow belongs to, so that is the one the hit-stop holds. */
  private show(f: number) { this.f = f; sample(this.pose, this.track, f, this.from); }

  private begin(d: Duel, a: Act, c: Cmd) {
    const foe = d.keeper, to = yawOf(foe.x - this.x, foe.z - this.z), far = Math.hypot(foe.x - this.x, foe.z - this.z), m = Math.hypot(c.x, c.z), was = this.state; this.held = null;
    if (a === 'attack') {
      this.n = was === 'attack' ? (this.n + 1) % 3 : was === 'move' && d.t < this.until ? this.next : 0; this.move = LIGHT[this.n]!; this.next = (this.n + 1) % 3; this.done = false; this.reach = this.move.step; this.until = d.t + this.move.total + 8;
      const face = this.lock && foe.standing || far < 3 && Math.abs(angleDelta(this.yaw, to)) < WICK.turnMax ? to : m > 0.3 ? yawOf(c.x, c.z) : this.yaw;
      this.goal = this.yaw + clamp(angleDelta(this.yaw, face), -WICK.turnMax, WICK.turnMax);
      this.enter('attack', this.move.keys); d.emit({ type: 'swing', n: this.n });
    } else if (a === 'parry') {
      // Trying again soon after a miss shrinks the window. A proper wait, or a success, opens it again.
      this.tier = d.t - this.missed <= WICK.parry.again ? Math.min(2, this.tier + 1) : 0; this.raised = d.t - this.ago;
      this.judged = false; this.side = this.side ? 0 : 1; this.enter('parry', PARRY[this.side]!); d.emit({ type: 'parry' });
    } else if (a === 'jump') {
      const v = WICK.jump.drift / 60; this.dx = c.x * v; this.dz = c.z * v; this.enter('jump', JUMP); d.emit({ type: 'jump' });
    } else {
      const yaw = m > 0.3 ? yawOf(c.x, c.z) : this.yaw + Math.PI, r = angleDelta(this.yaw, yaw); this.dx = Math.sin(yaw); this.dz = Math.cos(yaw);
      if (!this.lock && m > 0.3) this.yaw = yaw; const q = this.lock ? r : 0;
      this.enter('dodge', dodgeTrack(Math.sin(q), Math.cos(q))); d.emit({ type: 'dodge' });
    }
  }
  /** The combo carries on if the next swing begins before this tick. */ private until = 0;

  private cut(d: Duel) {
    const k = d.keeper; if (!k.standing) return;
    if (!d.crosses(this, (o, f) => sample(o, this.track, f, this.from), this.f, WICK.blade, WICK.thick, k.x, k.z, KEEPER.radius, 0.15 + k.y, KEEPER.height + k.y)) return;
    this.done = true; const heavy = this.n === 2; this.stop = WICK.stop_.light; const at = { ...d.touch }, damage = k.struck(d, this, this.move.damage); d.emit({ type: 'cut', at, damage, n: this.n, heavy });
  }

  /** One of his blows has reached Wick. `at` is the frame it touched, which is before now only for a player whose screen runs behind. */
  meet(d: Duel, blow: Blow, n: number, last: boolean, many: boolean, attack: Name, at = d.t, ring = false): Ruling {
    const k = d.keeper, front = Math.abs(angleDelta(this.yaw, yawOf(k.x - this.x, k.z - this.z))) <= (WICK.parry.arc / 2) * (Math.PI / 180), early = at - this.raised, up = this.state === 'parry' && early >= 0;
    let stole = 0; const say = (ruling: Ruling, damage: number) => { d.emit({ type: 'blow', ruling, early: early >= 0 && early <= 45 ? early : null, at: { ...d.touch }, n, last, many, attack, damage, answer: blow.answer, ring, stole }); return ruling; };
    if (blow.answer === 'jump' ? this.y >= WICK.jump.clear : this.safe) return say(blow.answer === 'jump' ? 'jumped' : 'dodged', 0);
    // Only a sword that is up can turn a blow, counted from the frame it came up. A press still waiting its turn is worth nothing.
    const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
    if (front && up && blow.answer === 'parry' && early <= this.window) {
      this.judged = true; this.tier = 0; this.missed = -999; this.held = null; this.side = n % 2 ? 1 : 0; this.enter('deflect', DEFLECT[this.side]!); this.show(1); onBlade(d.touch, this, this.pose, 0.88); const how = early <= WICK.parry.sharp ? 'sharp' : 'clean', [spark, scorch] = WICK.earn[how];
      this.stop = WICK.stop_[how]; const back = 0.05 + (blow.shove ?? 0) * 0.28; this.pushX = fx * back; this.pushZ = fz * back; this.sparks = Math.min(WICK.sparks, this.sparks + spark); k.scorch = Math.min(k.hp, k.scorch + scorch); k.scorchT = 0;
      return say(how, 0);
    }
    if (front && up && blow.answer === 'parry' && this.tier === 0 && this.raised - this.guarded > WICK.parry.again && early <= WICK.parry.guard) {
      const half = blow.damage / 2; this.judged = true; this.hp -= half; this.frayed += half; this.frayT = 0; this.missed = -999; /* Not a miss, so the window stays as it was. But there is no second Guard to hide behind. */ this.guarded = d.t; this.enter('block', BLOCK); this.show(2); this.stop = WICK.stop_.guard; const q = (WICK.block.push + (blow.shove ?? 0)) * 0.28; this.pushX = fx * q; this.pushZ = fz * q;
      if (this.hp <= 0) this.fall(d); return say('guard', half);
    }
    if (this.state === 'parry') this.missed = d.t; this.judged = true; this.hp -= blow.damage; this.frayed = 0; this.frayT = 0; this.held = null; if (blow.steals) { stole = this.sparks; this.sparks = 0; }
    const q = WICK.hurt.push * 0.28; this.enter('hurt', HURT); this.show(2); this.stop = WICK.stop_.hurt; this.pushX = fx * q; this.pushZ = fz * q;
    if (this.hp <= 0) this.fall(d); return say('hit', blow.damage);
  }
  private fall(d: Duel) { this.hp = 0; this.frayed = 0; this.enter('dead', DEAD); this.stop = 6; d.over('dead'); }
}

/** Two fighters and a floor. No drawing, no clock but its own, and the same result every time for the same presses. */
export class Duel {
  t = 0; readonly wick = new Wick(); readonly keeper = new Keeper(); readonly events: DuelEvent[] = []; readonly touch = v3(); rng: Rng;
  /** How many frames a blow waits for a parry from a player whose screen runs behind. 0 for everybody else. */ grace = 0;
  lastHit = -999; slipped = -999; /** Frames since somebody lost, or -1. */ ended = -1; result: 'dead' | 'won' | null = null; began = 0;
  constructor(seed = 1) { this.rng = new Rng(seed); this.begin(); }
  emit(e: DuelEvent) { this.events.push(e); }
  begin() { this.ended = -1; this.result = null; this.began = this.t; this.lastHit = -999; this.ring = null; this.wick.reset(0, -2.6, 0); this.keeper.reset(0, 1.6, Math.PI); this.emit({ type: 'begin' }); }
  over(r: 'dead' | 'won') { if (this.result) return; this.result = r; this.ended = 0; this.emit({ type: r }); }
  tick(c: Cmd) { this.t++; if (this.ended >= 0) this.ended++; this.wick.tick(this, c); this.keeper.tick(this); this.wave(); }
  /** Frames since a blow that this press was meant for, or a big number. */
  late(ago: number) { const by = this.t - ago - this.lastHit; if (by <= 0 || by > 12) return 999; this.emit({ type: 'late', by }); this.lastHit = -999; return by; }

  /** Did the weapon, on its way from the last frame to this one, go through this body? */
  crosses(b: Body, posed: Posed, f: number, part: readonly [number, number], thick: number, x: number, z: number, r: number, lo: number, hi: number): boolean {
    for (let i = 1; i <= 6; i++) {
      const k = i / 6, at = { x: b.px + (b.x - b.px) * k, z: b.pz + (b.z - b.pz) * k, y: b.oy + (b.y - b.oy) * k, yaw: b.pyaw + (b.yaw - b.pyaw) * k }; posed(tmp, f - 1 + k); onBlade(A, at, tmp, part[0]); onBlade(B, at, tmp, part[1]);
      if (toPost(A, B, x, z, lo, hi) <= r + thick) {
        let best = 1e9; for (let q = 0; q <= 10; q++) { const e = q / 10, ax = A.x + (B.x - A.x) * e, ay = A.y + (B.y - A.y) * e, az = A.z + (B.z - A.z) * e, h = Math.hypot(ax - x, az - z); if (h < best) { best = h; const o = Math.min(1, r / (h || 1)); this.touch.x = x + (ax - x) * o; this.touch.y = clamp(ay, lo + 0.15, hi); this.touch.z = z + (az - z) * o; } }
        return true;
      }
    }
    return false;
  }

  /** The wave a heavy landing sends through the stone. It has to be jumped. */
  ring: { x: number; z: number; t: number; blow: Blow; attack: Name } | null = null;
  /** Frames until it reaches Wick where he stands now. */
  get ringDue() { const r = this.ring; if (!r) return null; const far = Math.hypot(this.wick.x - r.x, this.wick.z - r.z); let k = this.t - r.t; while (ringAt(k) < far && k < 99) k++; return k - (this.t - r.t); }
  private wave() {
    const r = this.ring; if (!r) return; const k = this.t - r.t, w = this.wick, far = Math.hypot(w.x - r.x, w.z - r.z); if (ringAt(k) > ARENA * 2) { this.ring = null; return; } if (k < 1 || ringAt(k) < far) return;
    this.ring = null; if (w.state === 'dead') return; this.touch.x = w.x; this.touch.y = 0.12; this.touch.z = w.z; if (w.meet(this, r.blow, 1, true, true, r.attack, this.t, true) === 'hit') this.lastHit = -999;
  }

  /** Bodies do not share a spot, and nobody leaves the ring. */
  apart(b: Body) {
    const o = b === this.wick ? this.keeper : this.wick; if (Math.abs(o.y - b.y) < 1) this.part(b, o); const r = Math.hypot(b.x, b.z), edge = ARENA - 0.5; if (r > edge) { b.x *= edge / r; b.z *= edge / r; }
  }
  private part(b: Body, o: Body) {
    const dx = b.x - o.x, dz = b.z - o.z, h = Math.hypot(dx, dz) || 1e-3, need = 0.92; if (h < need) { b.x = o.x + (dx / h) * need; b.z = o.z + (dz / h) * need; }
  }
}

/**
 * Real time in, whole ticks out. A press is given to the tick it happened in, by its own timestamp, so the same thumb gets
 * the same parry at 30, 60 or 144 frames a second.
 */
export class Beat {
  private ticks = 0; private offset: number | null = null; private readonly queue: { t: number; a: Act; ago: number; /** The same moment on the game's clock, once it has come. */ g?: number }[] = [];
  /** How far into the next tick we are, for drawing. */ alpha = 0;
  /** 1 is full speed. */ speed = 1; private game = 0; private last = 0;
  /** Milliseconds a parry is moved by. Above 0 it counts as pressed earlier than it was, for a screen that runs behind. Below 0, later. */ lead = 0;
  constructor(private readonly step: (press: Act[], ago: number) => void) {}
  /** How long a blow has to wait for such a press, in frames. */ get grace() { return Math.ceil((Math.max(0, this.lead) * 60 * this.speed) / 1000); }
  press(a: Act, ms: number) { const early = a === 'parry' ? this.lead : 0; this.queue.push({ t: ms - Math.min(0, early), a, ago: Math.max(0, early) }); this.queue.sort((p, q) => p.t - q.t); }
  clear() { this.queue.length = 0; }
  /** Forget the time that has gone by, after a pause. */
  rest() { this.offset = null; this.queue.length = 0; }
  advance(ms: number) {
    if (this.offset === null) { this.offset = ms; this.last = ms; }
    // After a long stall, carry on from now instead of rushing to catch up.
    const real = Math.min(ms - this.last, 100), from = this.game, start = ms - real; this.game += real * this.speed; this.last = ms;
    const T = 1000 / 60, at = (t: number) => from + Math.max(0, t - start) * this.speed;
    for (const q of this.queue) if (q.g === undefined && q.t <= ms) q.g = at(q.t);
    while ((this.ticks + 1) * T <= this.game + 1e-6) {
      this.ticks++; const end = this.ticks * T + 1e-6, now: Act[] = []; let ago = 0;
      while (this.queue.length && this.queue[0]!.g !== undefined && this.queue[0]!.g <= end) { const q = this.queue.shift()!; now.push(q.a); if (q.a === 'parry' && q.ago) ago = Math.max(0, this.ticks - Math.ceil((q.g! - q.ago * this.speed) / T - 1e-6)); }
      this.step(now, ago);
    }
    this.alpha = clamp((this.game - this.ticks * T) / T, 0, 1);
  }
}
