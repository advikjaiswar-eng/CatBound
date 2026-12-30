import { angleDelta, approachAngle, clamp, Rng, v3, yawOf, type V3 } from '../core/math';
import { Feet } from './feet';
import { ATTACKS, DOWN, KEEPER, REEL, STAND, type Attack, type Blow } from './keeper';
import { CHANNELS, mix, onBlade, REST, sample, set, toPost, type Pose, type Track } from './pose';
import { BLOCK, DEAD, DEFLECT, dodgeTrack, HURT, LIGHT, PARRY, READY, RUN, WICK, type Swing } from './wick';

export type Act = 'attack' | 'parry' | 'dodge';
export interface Cmd { /** Where to go, in the world, up to 1 long. */ x: number; z: number; press: readonly Act[] }
export type Ruling = 'perfect' | 'guard' | 'hit' | 'dodged';
export type DuelEvent =
  | { type: 'swing'; n: number } | { type: 'cut'; at: V3; damage: number; n: number; heavy: boolean }
  | { type: 'parry' } | { type: 'miss' } | { type: 'dodge' } | { type: 'step'; who: 'wick' | 'keeper'; run: boolean }
  /** What one of his blows came to. `early` is frames between the press and the blow, or null if there was no press. */
  | { type: 'blow'; ruling: Ruling; early: number | null; at: V3; n: number; last: boolean; attack: Attack['name']; damage: number }
  | { type: 'late'; by: number } | { type: 'wind'; attack: Attack['name'] } | { type: 'heave'; attack: Attack['name']; n: number } | { type: 'floor'; at: V3 }
  | { type: 'reel' } | { type: 'dead' } | { type: 'won' } | { type: 'begin' };

const A = v3(), B = v3(), tmp: Pose = { ...REST };
const ARENA = 9;

abstract class Body {
  x = 0; z = 0; yaw = 0; px = 0; pz = 0; pyaw = 0; vx = 0; vz = 0;
  hp = 1; /** Frames this body, and only this body, stands still for a blow. */ stop = 0;
  readonly pose: Pose; readonly was: Pose; protected readonly from: Pose; abstract readonly feet: Feet;
  constructor(readonly home: Pose) { this.pose = { ...home }; this.was = { ...home }; this.from = { ...home }; }
  protected keep() { this.px = this.x; this.pz = this.z; this.pyaw = this.yaw; set(this.was, this.pose); }
  place(x: number, z: number, yaw: number) { this.x = this.px = x; this.z = this.pz = z; this.yaw = this.pyaw = yaw; this.vx = this.vz = 0; this.stop = 0; set(this.pose, this.home); set(this.was, this.home); set(this.from, this.home); this.feet.stand(this, this.home); }
}

type WickState = 'move' | 'attack' | 'parry' | 'deflect' | 'block' | 'dodge' | 'hurt' | 'dead';
export class Wick extends Body {
  readonly feet = new Feet({ side: 0.1, stride: [0.9, 2.15], ground: [0.6, 0.34], lift: 0.17, reach: 0.44, top: WICK.run, quick: 5 });
  state: WickState = 'move'; /** Frames into it. */ f = 0;
  move: Swing = LIGHT[0]!; n = 0; private next = 0; private track: Track[] = PARRY[0]!; private done = false;
  /** The newest press, and how long ago. */ held: Act | null = null; age = 0;
  /** Which side the blade goes to next. */ side: 0 | 1 = 0; tier = 0; private missed = -999; pressed = -999; private judged = true;
  /** Health that comes back if nothing else lands. */ frayed = 0; private frayT = 0;
  lock = true; private dx = 0; private dz = 0; private pushX = 0; private pushZ = 0; private goal = 0; /** What is left of the step into this swing. */ private reach = 0;
  constructor() { super(READY); this.hp = WICK.hp; }

  reset(x: number, z: number, yaw: number) { this.place(x, z, yaw); this.state = 'move'; this.f = 0; this.hp = WICK.hp; this.frayed = 0; this.held = null; this.tier = 0; this.missed = this.pressed = -999; this.next = 0; this.pushX = this.pushZ = 0; this.judged = true; }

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
      case 'dodge': return f >= (a === 'attack' ? WICK.dodge.attack : a === 'parry' ? WICK.dodge.parry : WICK.dodge.total);
      case 'hurt': return f >= (a === 'attack' ? WICK.hurt.total : WICK.hurt.act);
      case 'dead': return false;
    }
  }

  /** Back on his feet, easing out of whatever the last pose was. */
  private walk() { this.state = 'move'; this.f = 0; }
  private enter(s: WickState, t: Track[]) { set(this.from, this.pose); this.state = s; this.f = 0; this.track = t; this.stop = 0; }

  tick(d: Duel, c: Cmd) {
    this.keep();
    for (const a of c.press) { this.held = a; this.age = 0; if (a === 'parry') d.judgePress(); }
    // Being held by a blow never costs a press: anything legal lets go of it at once.
    if (this.held && this.can(this.held)) this.begin(d, this.held, c);
    else if (this.held && ++this.age > WICK.buffer) this.held = null;
    if (this.stop > 0) { this.stop--; return; }
    this.f++;
    const foe = d.keeper, to = yawOf(foe.x - this.x, foe.z - this.z), far = Math.hypot(foe.x - this.x, foe.z - this.z), locked = this.lock && foe.standing, m = Math.hypot(c.x, c.z);
    let mx = 0, mz = 0;
    if (this.state === 'attack' && this.f >= this.move.walk && m > 0.3) this.walk();
    if ((this.state === 'parry' && this.f > WICK.parry.recover || this.state === 'deflect' && this.f > 6 || this.state === 'dodge' && this.f >= WICK.dodge.walk || this.state === 'block' && this.f >= WICK.block.attack) && m > 0.3) this.walk();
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
      case 'parry': this.vx *= 0.5; this.vz *= 0.5; mx = this.vx; mz = this.vz; if (locked) this.yaw = approachAngle(this.yaw, to, 0.3);
        if (!this.judged && this.f > this.window + 1) { this.judged = true; this.missed = d.t; d.emit({ type: 'miss' }); }
        if (this.f >= 26) this.walk(); break;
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
    const foe = d.keeper, to = yawOf(foe.x - this.x, foe.z - this.z), far = Math.hypot(foe.x - this.x, foe.z - this.z), m = Math.hypot(c.x, c.z), was = this.state, wasF = this.f; this.held = null;
    if (a === 'attack') {
      this.n = was === 'attack' ? (this.n + 1) % 3 : was === 'move' && d.t < this.until ? this.next : 0; this.move = LIGHT[this.n]!; this.next = (this.n + 1) % 3; this.done = false; this.reach = this.move.step; this.until = d.t + this.move.total + 8;
      const face = this.lock && foe.standing || far < 3 && Math.abs(angleDelta(this.yaw, to)) < WICK.turnMax ? to : m > 0.3 ? yawOf(c.x, c.z) : this.yaw;
      this.goal = this.yaw + clamp(angleDelta(this.yaw, face), -WICK.turnMax, WICK.turnMax);
      this.enter('attack', this.move.keys); d.emit({ type: 'swing', n: this.n });
    } else if (a === 'parry') {
      // Hammering the button shrinks the window. A proper wait, or a success, opens it again.
      this.tier = d.t - this.missed <= WICK.parry.again + (WICK.parry.recover - this.window) ? Math.min(2, this.tier + 1) : 0;
      this.judged = false; this.side = this.side ? 0 : 1; this.enter('parry', PARRY[this.side]!); d.emit({ type: 'parry' });
    } else {
      const yaw = m > 0.3 ? yawOf(c.x, c.z) : this.yaw + Math.PI, r = angleDelta(this.yaw, yaw); this.dx = Math.sin(yaw); this.dz = Math.cos(yaw);
      if (!this.lock && m > 0.3) this.yaw = yaw; const q = this.lock ? r : 0;
      this.enter('dodge', dodgeTrack(Math.sin(q), Math.cos(q))); d.emit({ type: 'dodge' });
    }
    if (was === 'parry' && wasF <= WICK.parry.recover) this.judged = true;
  }
  /** The combo carries on if the next swing begins before this tick. */ private until = 0;

  private cut(d: Duel) {
    const k = d.keeper; if (!k.standing) return;
    if (!d.crosses(this, this.track, this.f, this.from, WICK.blade, WICK.thick, k.x, k.z, KEEPER.radius, 0.15, KEEPER.height)) return;
    this.done = true; const heavy = this.n === 2; this.stop = WICK.stop_.light; k.struck(d, this, this.move.damage); d.emit({ type: 'cut', at: { ...d.touch }, damage: this.move.damage, n: this.n, heavy });
  }

  /** One of his blows has reached Wick. */
  meet(d: Duel, blow: Blow, n: number, last: boolean, attack: Attack['name']): Ruling {
    const k = d.keeper, front = Math.abs(angleDelta(this.yaw, yawOf(k.x - this.x, k.z - this.z))) <= (WICK.parry.arc / 2) * (Math.PI / 180), early = d.t - this.pressed;
    const say = (ruling: Ruling, damage: number) => { d.emit({ type: 'blow', ruling, early: early <= 45 ? early : null, at: { ...d.touch }, n, last, attack, damage }); return ruling; };
    if (this.safe) return say('dodged', 0);
    // A press made while the sword was still busy counts from when it was pressed, not from when it could be shown.
    const up = this.state === 'parry' || this.held === 'parry', fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
    if (front && up && early <= this.window) {
      this.judged = true; this.tier = 0; this.missed = -999; this.held = null; this.side = n % 2 ? 1 : 0; this.enter('deflect', DEFLECT[this.side]!); this.show(1); onBlade(d.touch, this, this.pose, 0.88); this.stop = WICK.stop_.perfect; this.pushX = fx * 0.05; this.pushZ = fz * 0.05;
      return say('perfect', 0);
    }
    if (front && this.state === 'parry' && this.tier === 0 && early <= WICK.parry.guard) {
      const half = blow.damage / 2; this.judged = true; this.hp -= half; this.frayed += half; this.frayT = 0; this.missed = -999; this.enter('block', BLOCK); this.show(2); this.stop = WICK.stop_.guard; const q = WICK.block.push * 0.28; this.pushX = fx * q; this.pushZ = fz * q;
      if (this.hp <= 0) this.fall(d); return say('guard', half);
    }
    this.judged = true; this.hp -= blow.damage; this.frayed = 0; this.frayT = 0; this.held = null; const q = WICK.hurt.push * 0.28; this.enter('hurt', HURT); this.show(2); this.stop = WICK.stop_.hurt; this.pushX = fx * q; this.pushZ = fz * q;
    if (this.hp <= 0) this.fall(d); return say('hit', blow.damage);
  }
  private fall(d: Duel) { this.hp = 0; this.frayed = 0; this.enter('dead', DEAD); this.stop = 6; d.over('dead'); }
}

export class Keeper extends Body {
  readonly feet = new Feet({ side: 0.17, stride: [1.25, 1.9], ground: [0.64, 0.56], lift: 0.12, reach: 0.62, top: KEEPER.close, quick: 7 });
  state: 'stalk' | 'attack' | 'reel' | 'down' = 'stalk'; f = 0; private track: Track[] = REEL.keys[0]!;
  attack: Attack = ATTACKS[0]!; readonly past: Attack['name'][] = []; wait = 40; private round = 1; private landed = 0; private heaved = 0; private floor = false;
  /** How far the picture is behind the fight while he is held by a blow. */ lag = 0;
  /** Knocks to the chest that play on top of whatever he is doing. */ joltL = 0; joltT = 0; kick = 0;
  private caught: Partial<Pose> = {}; private catchK = 0; /** Set to loop one attack. */ only: Attack['name'] | null = null; still = false;
  constructor() { super(STAND); this.hp = KEEPER.hp; }
  get standing() { return this.state !== 'down'; }
  reset(x: number, z: number, yaw: number) { this.place(x, z, yaw); this.state = 'stalk'; this.f = 0; this.hp = KEEPER.hp; this.past.length = 0; this.wait = 45; this.catchK = 0; this.lag = this.joltL = this.joltT = this.kick = 0; }

  struck(d: Duel, by: Wick, damage: number) {
    this.hp -= damage; this.stop = Math.max(this.stop, WICK.stop_.light); const a = angleDelta(this.yaw, by.yaw); this.joltL += Math.cos(a) * (damage > 14 ? 0.24 : 0.13); this.joltT += (by.n === 1 ? -1 : 1) * (damage > 14 ? 0.1 : 0.2);
    if (this.hp <= 0) { this.hp = 0; this.enter('down', DOWN); this.stop = 8; d.over('won'); }
  }
  private enter(s: Keeper['state'], t: Track[], from = this.pose) { set(this.from, from); this.state = s; this.f = 0; this.track = t; this.lag = 0; }

  /** The next frame one of his blows can land, or null. */
  get due(): number | null { return this.state === 'attack' ? this.attack.blows[this.landed]?.f ?? null : null; }

  tick(d: Duel) {
    this.keep(); const w = d.wick, to = yawOf(w.x - this.x, w.z - this.z), far = Math.hypot(w.x - this.x, w.z - this.z); let mx = 0, mz = 0;
    this.joltL *= 0.8; this.joltT *= 0.8; this.kick *= 0.78;
    // His own clock never stops, so the rhythm is the same however well you do. Only the picture is held, and it catches up.
    this.f++;
    if (this.stop > 0) { this.stop--; this.lag++; } else if (this.lag > 0) this.lag = Math.max(0, this.lag - KEEPER.catchUp);
    if (this.due !== null) this.lag = Math.min(this.lag, Math.max(0, this.due - this.f - 2));
    if (this.state === 'stalk') {
      this.yaw = approachAngle(this.yaw, to, 0.07); const s = far > 3.5 ? KEEPER.close : far < 1.7 ? -KEEPER.back : 0;
      // Round, never straight at you unless you are a long way off.
      const q = Math.abs(s) > 0 ? 0.25 : 1, sx = Math.cos(to) * this.round, sz = -Math.sin(to) * this.round;
      const wx = (Math.sin(to) * s + sx * KEEPER.stalk * q) / 60, wz = (Math.cos(to) * s + sz * KEEPER.stalk * q) / 60;
      if (this.still) { this.vx *= 0.8; this.vz *= 0.8; } else { this.vx += (wx - this.vx) * 0.12; this.vz += (wz - this.vz) * 0.12; } mx = this.vx; mz = this.vz;
      if (--this.wait <= 0 && far < KEEPER.range && w.state !== 'dead' && Math.abs(angleDelta(this.yaw, to)) < 0.7 && !this.still) this.strike(d);
    } else if (this.state === 'attack') {
      this.vx = this.vz = 0; const a = this.attack, b = a.blows[this.landed];
      if (b) {
        if (this.f <= b.f - KEEPER.commit) this.yaw = approachAngle(this.yaw, to, KEEPER.turn);
        // He sets his feet by where you are when he stops turning, and then he is committed to it.
        if (this.f >= b.go[0] && this.f <= b.go[1]) { if (this.f <= b.f - KEEPER.commit) this.goal = clamp(far - KEEPER.spacing, -KEEPER.give, b.step); const left = b.go[1] - this.f + 1, s = clamp(this.goal / left, -0.09, 0.17); this.goal -= s; mx = Math.sin(this.yaw) * s; mz = Math.cos(this.yaw) * s; }
        if (this.heaved <= this.landed && this.f === b.f - 6) { this.heaved++; d.emit({ type: 'heave', attack: a.name, n: this.landed }); }
      }
      if (this.f >= a.total) this.rest(d);
    } else if (this.state === 'reel') { this.vx = this.vz = 0; if (this.f <= 8) { mx = -Math.sin(this.yaw) * 0.045; mz = -Math.cos(this.yaw) * 0.045; } if (this.f >= REEL.total) this.rest(d); }
    else { this.vx = this.vz = 0; }
    this.x += mx; this.z += mz; d.apart(this);
    const gx = this.x - this.px, gz = this.z - this.pz, sp = Math.hypot(gx, gz) * 60;
    if (this.state === 'stalk') {
      set(tmp, STAND); const b = Math.sin(d.t * 0.03); tmp.py += b * 0.012; tmp.ly += b * 0.02; tmp.hy = clamp(angleDelta(this.yaw, to), -0.8, 0.8); const st = Math.sin(this.feet.phase * Math.PI * 2) * clamp(sp, 0, 1); tmp.tip = st * 0.06; tmp.gy += Math.max(0, st) * 0.1; tmp.py += Math.abs(st) * 0.03;
      mix(this.pose, this.pose, tmp, 0.16); if (sp > 0.25) this.feet.walk(this, gx, gz, sp); else this.feet.pose(this, STAND);
    } else { sample(this.pose, this.track, Math.max(0, this.f - this.lag), this.from); this.stall(); this.feet.pose(this, this.pose); }
    if (this.feet.landed) d.emit({ type: 'step', who: 'keeper', run: this.state !== 'stalk' });
    if (this.state === 'attack') this.swing(d);
  }
  private goal = 0;
  /** The weapon stays where the sword stopped it, then lets go. */
  private stall() { if (this.catchK < 0.02) return; for (const c of CHANNELS) { const v = this.caught[c]; if (v !== undefined) this.pose[c] += v * this.catchK; } if (this.stop <= 0) this.catchK *= 0.6; }

  private rest(d: Duel) { this.state = 'stalk'; this.f = 0; this.round = d.rng.next() < 0.5 ? 1 : -1; this.wait = d.rng.next() < KEEPER.hurry ? 6 : Math.round(d.rng.range(KEEPER.wait[0], KEEPER.wait[1])); }

  strike(d: Duel, which?: Attack['name']) {
    const p = this.past, twice = p.length > 1 && p.at(-1) === p.at(-2) ? p.at(-1) : null, list = ATTACKS.filter((a) => (which ?? this.only) ? a.name === (which ?? this.only) : a.name !== twice);
    this.attack = d.rng.pick(list); p.push(this.attack.name); if (p.length > 8) p.shift(); this.enter('attack', this.attack.keys); this.landed = this.heaved = 0; this.goal = 0; this.floor = false; d.emit({ type: 'wind', attack: this.attack.name });
  }

  private swing(d: Duel) {
    const a = this.attack, b = a.blows[this.landed], w = d.wick; if (a.name === 'Knock' && !this.floor && this.f >= 37) { this.floor = true; onBlade(A, this, this.pose, 1.7); d.emit({ type: 'floor', at: { x: A.x, y: 0, z: A.z } }); }
    if (!b || this.f < b.f) return;
    if (this.f >= b.f + a.on) { this.landed++; return; }
    if (w.state === 'dead' || !d.crosses(this, this.track, this.f, this.from, KEEPER.blade, KEEPER.thick, w.x, w.z, WICK.radius, 0.05, WICK.height)) return;
    const n = this.landed, last = n === a.blows.length - 1, r = w.meet(d, b, n, last, a.name); if (r === 'dodged') { d.slipped = d.t; this.landed++; return; }
    this.landed++; d.lastHit = r === 'hit' ? d.t : -999;
    if (r === 'perfect') { const plain = { ...this.pose }; this.caught = b.caught; this.catchK = 1; this.stall(); this.kick = n % 2 ? -1 : 1; this.joltT += this.kick * 0.18; this.joltL += -0.12; if (last) { this.enter('reel', REEL.keys[n % 2]!, plain); d.emit({ type: 'reel' }); } this.stop = WICK.stop_.perfect; }
    else this.stop = r === 'hit' ? WICK.stop_.hurt : WICK.stop_.guard;
  }
}

/** Two fighters and a floor. No drawing, no clock but its own, and the same result every time for the same presses. */
export class Duel {
  t = 0; readonly wick = new Wick(); readonly keeper = new Keeper(); readonly events: DuelEvent[] = []; readonly touch = v3(); rng: Rng;
  lastHit = -999; slipped = -999; /** Frames since somebody lost, or -1. */ ended = -1; result: 'dead' | 'won' | null = null; began = 0;
  constructor(seed = 1) { this.rng = new Rng(seed); this.begin(); }
  emit(e: DuelEvent) { this.events.push(e); }
  begin() { this.ended = -1; this.result = null; this.began = this.t; this.lastHit = -999; this.wick.reset(0, -2.6, 0); this.keeper.reset(0, 1.6, Math.PI); this.emit({ type: 'begin' }); }
  over(r: 'dead' | 'won') { if (this.result) return; this.result = r; this.ended = 0; this.emit({ type: r }); }
  tick(c: Cmd) { this.t++; if (this.ended >= 0) this.ended++; this.wick.tick(this, c); this.keeper.tick(this); }
  judgePress() { this.wick.pressed = this.t; if (this.t - this.lastHit <= 12) { this.emit({ type: 'late', by: this.t - this.lastHit }); this.lastHit = -999; } }

  /** Did the weapon, on its way from the last frame to this one, go through this body? */
  crosses(b: Body & Pick<Body, 'px' | 'pz' | 'pyaw'>, t: Track[], f: number, from: Pose, part: readonly [number, number], thick: number, x: number, z: number, r: number, lo: number, hi: number): boolean {
    for (let i = 1; i <= 6; i++) {
      const k = i / 6, at = { x: b.px + (b.x - b.px) * k, z: b.pz + (b.z - b.pz) * k, yaw: b.pyaw + (b.yaw - b.pyaw) * k }; sample(tmp, t, f - 1 + k, from); onBlade(A, at, tmp, part[0]); onBlade(B, at, tmp, part[1]);
      if (toPost(A, B, x, z, lo, hi) <= r + thick) {
        let best = 1e9; for (let q = 0; q <= 10; q++) { const e = q / 10, ax = A.x + (B.x - A.x) * e, ay = A.y + (B.y - A.y) * e, az = A.z + (B.z - A.z) * e, h = Math.hypot(ax - x, az - z); if (h < best) { best = h; const o = Math.min(1, r / (h || 1)); this.touch.x = x + (ax - x) * o; this.touch.y = clamp(ay, 0.2, hi); this.touch.z = z + (az - z) * o; } }
        return true;
      }
    }
    return false;
  }

  /** Bodies do not share a spot, and nobody leaves the ring. */
  apart(b: Body) {
    const o = b === this.wick ? this.keeper : this.wick, dx = b.x - o.x, dz = b.z - o.z, h = Math.hypot(dx, dz) || 1e-3, need = 0.92; if (h < need) { b.x = o.x + (dx / h) * need; b.z = o.z + (dz / h) * need; }
    const r = Math.hypot(b.x, b.z), edge = ARENA - 0.5; if (r > edge) { b.x *= edge / r; b.z *= edge / r; }
  }
}

/**
 * Real time in, whole ticks out. A press is given to the tick it happened in, by its own timestamp, so the same thumb gets
 * the same parry at 30, 60 or 144 frames a second.
 */
export class Beat {
  private ticks = 0; private offset: number | null = null; private readonly queue: { t: number; a: Act }[] = [];
  /** How far into the next tick we are, for drawing. */ alpha = 0;
  /** 1 is full speed. */ speed = 1; private game = 0; private last = 0;
  constructor(private readonly step: (press: Act[]) => void) {}
  press(a: Act, ms: number) { this.queue.push({ t: ms, a }); }
  clear() { this.queue.length = 0; }
  /** Forget the time that has gone by, after a pause. */
  rest() { this.offset = null; this.queue.length = 0; }
  advance(ms: number) {
    if (this.offset === null) { this.offset = ms; this.last = ms; }
    // After a long stall, carry on from now instead of rushing to catch up.
    const real = Math.min(ms - this.last, 100), from = this.game, start = ms - real; this.game += real * this.speed; this.last = ms;
    const T = 1000 / 60, at = (t: number) => from + Math.max(0, t - start) * this.speed;
    while ((this.ticks + 1) * T <= this.game + 1e-6) { this.ticks++; const end = this.ticks * T + 1e-6, now: Act[] = []; while (this.queue.length && at(this.queue[0]!.t) <= end) now.push(this.queue.shift()!.a); this.step(now); }
    this.alpha = clamp((this.game - this.ticks * T) / T, 0, 1);
  }
}
