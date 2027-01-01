import { shown } from './warn';
import { angleDelta, approachAngle, clamp, smooth, v3, yawOf } from '../core/math';
import { Body } from './body';
import { Director, type Mood } from './director';
import type { Duel, Held, Ruling, Wick } from './duel';
import { Feet } from './feet';
import { DOWN, FEINT, KEEPER, MILD, MOVES, paced, QUIET, REEL, STAND, type Blow, type Move, type Name } from './keeper';
import type { SpellId } from '../data/spells';
import { CHANNELS, mix, onBlade, REST, sample, set, type Pose, type Track } from './pose';
import { EFFECT } from './powers';
import { TALE } from './tale';
import { parried, WICK } from './wick';

const A = v3(), tmp: Pose = { ...REST };
/** Metres a second for each thing he does between strings: towards you, and round you. */
const PACE: Record<Mood, { on: number; round: number; frames: readonly [number, number] }> = {
  walk: { on: 1.9, round: 0.1, frames: [40, 80] }, circle: { on: 0, round: 1.35, frames: [40, 84] }, drag: { on: 0.75, round: 0.95, frames: [56, 96] }, still: { on: 0, round: 0, frames: [34, 74] }, feint: { on: 0.9, round: 0, frames: [FEINT.total, FEINT.total] },
};

export class Keeper extends Body {
  readonly feet = new Feet({ side: 0.17, stride: [1.25, 1.9], ground: [0.64, 0.56], lift: 0.12, reach: 0.62, top: 3.4, quick: 7 });
  state: 'stalk' | 'attack' | 'reel' | 'held' | 'down' | /** The story has him. */ 'scene' = 'stalk'; f = 0; private track: Track[] = REEL.keys[0]!;
  attack: Move = MOVES.Knock; readonly mind = new Director(); /** This move ends the string, and leaves him open. */ final = false; /** Moves still to come after this one. */ left = 0;
  mood: Mood = 'circle'; moodF = 0; private moodFor = 40; /** Frames of quiet left. */ wait = 40; private round = 1;
  private landed = 0; private heaved = 0; private floor = false; private leave = -1; /** The frame a blow first touched, while it waits for a slow screen. */ private hung = -1;
  /** Cuts taken outside an opening, lately. */ greed = 0; private greedT = 0; /** Frames he keeps the pole between you after he has had to answer. */ private wary = 0;
  /** How far the picture is behind the fight while he is held by a blow. */ lag = 0; /** Frames he takes to come out of his last pose. */ private ease = 1; private over = 0;
  /** Knocks to the chest that play on top of whatever he is doing. */ joltL = 0; joltT = 0; kick = 0;
  private caught: Partial<Pose> = {}; private catchK = 0; private slid = false; /** Burnt but not yet harmed. It heals if he is left alone. */ scorch = 0; scorchT = 0;
  /** Wax on his coat, in frames left, and the Sparks that went into it. */ marked = 0; wax = 0; /** Frames he goes on burning. */ burn = 0; /** Frames he is slow with cold. */ chill = 0; /** He will freeze as soon as he stops. */ cold = false; why: Held = 'ice'; private heldFor = 0; /** Extra frames this time he is thrown off. */ private linger = 0;
  /** Set to loop one attack. */ only: Name | null = null; still = false;
  /** The first meeting, in the story. */ mild = false; /** Times he has won tonight. */ won = 0; get soft() { return this.mild ? MILD.soft : 1; } /** What his bar is measured against. */ get full() { return this.mild ? MILD.hp : KEEPER.hp; }
  constructor() { super(STAND); this.hp = KEEPER.hp; this.slow = KEEPER.slow; this.mind.reset(); }
  get standing() { return this.state !== 'down'; }
  /** Nothing of his is coming, and he cannot stop you. */
  get open() { return this.state === 'reel' || this.state === 'held' || this.state === 'scene' || (this.state === 'attack' && this.final && this.landed >= this.attack.blows.length); }
  reset(x: number, z: number, yaw: number) { this.place(x, z, yaw); this.marked = this.wax = this.burn = this.chill = this.heldFor = this.linger = 0; this.cold = false; this.state = 'stalk'; this.f = 0; this.hp = this.mild ? Math.max(TALE.at + 1, MILD.hp - MILD.tires * this.won) : this.full; this.slow = this.mild ? MILD.slow : KEEPER.slow; this.mind.few = this.mild ? MILD.moves : null; this.mind.long = this.mild ? MILD.string : 4; this.mind.reset(); this.wait = 50; this.mood = 'still'; this.moodF = 0; this.moodFor = 50; this.catchK = this.scorch = this.scorchT = this.greed = this.greedT = this.wary = this.left = 0; this.final = false; this.leave = this.hung = -1; this.lag = this.joltL = this.joltT = this.kick = 0; }

  /** Frames of this opening still to come. */
  get remains() { return this.state === 'reel' ? REEL.total + this.linger - this.f : this.state === 'held' ? this.heldFor - this.f : this.open ? this.attack.total - this.f : 0; }
  /** Health, gone. Everything that hurts him comes through here. */
  private harm(d: Duel, n: number) { const T = d.tale; if (T?.phase === 'blind') n = this.hp; else if (T?.spare(d, this.hp - n)) { this.hp = Math.min(this.hp, Math.max(TALE.at, this.hp - n)); return; } this.hp -= n; this.scorchT = 0; this.scorch = Math.min(this.scorch, Math.max(0, this.hp)); if (this.hp <= 0) { this.hp = 0; this.marked = this.burn = 0; if (this.state === 'scene' && (d.ending || d.vigil)) return; this.enter('down', DOWN); this.stop = 8; d.over('won'); } }
  /** A cut. `sure`: how much of it gets in whatever he is doing. Returns what it was worth, and how much of it got past the pole. */
  struck(d: Duel, by: Wick, full: number, how: { sure: number; heavy: boolean; rude: number; stop: number }) {
    const open = this.open, behind = Math.abs(angleDelta(this.yaw, yawOf(by.x - this.x, by.z - this.z))) > KEEPER.behind, share = open || behind ? 1 : Math.max(how.sure, this.state === 'stalk' || this.wary > 0 ? KEEPER.braced : KEEPER.guarded), crack = this.state === 'held' && this.why === 'ice' && how.heavy;
    const damage = Math.round(full * share * (crack ? EFFECT.frost.shatter : 1) * 10) / 10; if (!open) { this.greed += how.rude; this.greedT = 0; }
    this.stop = Math.max(this.stop, how.stop); const a = angleDelta(this.yaw, by.yaw), q = open || share === 1 ? 1 : 0.45, big = full > 14; this.joltL += Math.cos(a) * (big ? 0.24 : 0.13) * q; this.joltT += (by.n === 1 ? -1 : 1) * (big ? 0.1 : 0.2) * q;
    this.harm(d, damage); d.tale?.hurry(d); if (crack && this.state === 'held') this.thaw(d, true); return { damage, share };
  }
  /** Magic. The pole does not stop it, and it does not make him angry. */
  singe(d: Duel, by: SpellId | 'burn' | 'storm', damage: number) { const big = damage > 12; if (by !== 'burn') { this.joltL -= big ? 0.26 : 0.08; this.stop = Math.max(this.stop, big ? 3 : 0); } d.emit({ type: 'singe', by, at: { x: this.x, y: this.y + 1.2, z: this.z }, damage }); this.harm(d, damage); }
  shocked(d: Duel) { const w = d.wick; d.emit({ type: 'zap', from: { x: w.x, y: 4.6, z: w.z }, to: { x: this.x, y: this.y + 1.3, z: this.z } }); this.singe(d, 'thunder', EFFECT.thunder.damage); }
  /** Cold. He slows down now, and freezes the next time he is not in the middle of something. */
  chilled(d: Duel) { if (!this.standing || this.state === 'scene') return; this.chill = EFFECT.frost.chill; if (this.state === 'stalk') this.hold(d, 'ice', EFFECT.frost.freeze); else this.cold = true; }
  /** Stopped where he is, whatever he was doing. */
  hold(d: Duel, why: Held, frames: number) { if (!this.standing || this.state === 'scene') return; const p = { ...this.pose }; this.why = why; this.heldFor = frames; this.final = false; this.left = this.greed = 0; this.leave = this.hung = -1; this.catchK = 0; this.enter('held', why === 'ice' ? [{ f: 1, e: (k) => k, p }] : REEL.keys[why === 'dust' ? 0 : 1]!); d.emit({ type: 'held', why, frames }); }
  private thaw(d: Duel, shattered: boolean) { d.emit({ type: 'free', why: this.why, shattered, at: { x: this.x, y: 1.2, z: this.z } }); this.rest(d); }
  /** A pawful of wax. The next sharp parry sets it off. */
  waxed(d: Duel, sparks: number) { this.marked = WICK.mark.lasts; this.wax = sparks; d.emit({ type: 'waxed', at: { x: this.x, y: 1.2, z: this.z }, sparks }); }
  pop(d: Duel) { const damage = Math.round(this.scorch + WICK.mark.worth * this.wax); this.marked = this.wax = this.scorch = 0; this.joltL -= 0.4; d.emit({ type: 'pop', at: { x: this.x, y: 1.25, z: this.z }, damage }); this.harm(d, damage); }
  private enter(s: Keeper['state'], t: Track[], from = this.pose, ease = 1) { set(this.from, from); this.state = s; this.f = 0; this.track = t; this.lag = 0; this.ease = ease; this.over = 0; }

  /** He does not turn to follow anybody. */ fixed = false; /** Where the story puts him this tick. */ slideX = 0; slideZ = 0; slideYaw = 0; /** It has him really walking. */ strides = false; /** How far off the ground it holds him. */ high = 0;
  play(t: Track[], ease = 10) { this.final = this.cold = false; this.left = this.greed = this.marked = this.burn = this.chill = this.stop = 0; this.leave = this.hung = -1; this.catchK = 0; this.enter('scene', t, this.pose, ease); }
  resume(d: Duel) { if (this.state === 'scene') { this.rest(d); this.wait = 24; } }

  /** The next of his blows, for whoever needs to know when: the frame it lands on, or null. */
  get coming(): Blow | null { return this.state === 'attack' ? this.attack.blows[this.landed] ?? null : null; }
  /** The same, unless he has already made up his mind to do something else first. */
  get telling(): Blow | null { return this.leave >= 0 ? null : this.coming; }
  get due(): number | null { return this.coming?.f ?? null; }

  /** His pose on a frame of this move, eased out of the one before. The pole goes over his head, never through whoever is in front. */
  private posed(out: Pose, f: number) {
    sample(out, this.track, f, this.from); if (f >= this.ease) return out; const k = smooth(0, this.ease, f); mix(out, this.from, out, k); out.be += Math.sin(Math.PI * k) * this.over; return out;
  }

  tick(d: Duel) {
    this.keep(); const w = d.wick, q = d.quarry, to = yawOf(q.x - this.x, q.z - this.z), far = Math.hypot(q.x - this.x, q.z - this.z); let mx = 0, mz = 0; this.mind.watch(d, far);
    this.joltL *= 0.8; this.joltT *= 0.8; this.kick *= 0.78; if (this.wary > 0) this.wary--; if (this.greed > 0 && ++this.greedT > KEEPER.calm) this.greed = 0; if (++this.scorchT > KEEPER.mend) this.scorch = Math.max(0, this.scorch - KEEPER.heal);
    if (this.marked > 0) this.marked--; if (this.chill > 0) this.chill--; if (this.burn > 0 && this.standing && --this.burn % EFFECT.flame.burn.every === 0) this.singe(d, 'burn', EFFECT.flame.burn.damage);
    // Somebody is having a drink in front of him.
    if (w.state === 'drink' && w.f === 12 && this.state === 'stalk') this.wait = 0;
    // His own clock never stops, so the rhythm is the same however well you do. Only the picture is held, and it catches up.
    this.f++; if (this.stop > 0) { this.stop--; this.lag++; } else if (this.lag > 0) this.lag--;
    const due = this.due; if (due !== null) this.lag = Math.min(this.lag, Math.max(0, due - this.f - 2));
    // Enough is enough. He drops what he was doing, but never once he has shown you it is coming.
    if (this.fed(far) && w.state !== 'dead' && (this.state === 'stalk' || (this.state === 'attack' && !this.open && due !== null && due - this.f > shown(this.coming!.answer)))) this.answer(d, this.state === 'attack');
    if (this.state === 'attack' && this.leave >= 0 && this.f >= this.leave) this.goOn(d, far);
    if (this.state === 'stalk') [mx, mz] = this.quiet(d, w, to, far);
    else if (this.state === 'attack') {
      this.vx = this.vz = 0; const a = this.attack, b = a.blows[this.landed], fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), L = a.leap;
      if (b) {
        if (this.f <= b.f - KEEPER.commit) this.yaw = approachAngle(this.yaw, to, KEEPER.turn);
        // He sets his feet by where you are when he stops turning, and then he is committed to it.
        const go = L ? [L.up, L.down] as const : b.go, spot = b.spacing ?? KEEPER.spacing; if (this.f >= go[0] && this.f <= go[1]) { if (this.f <= b.f - KEEPER.commit) this.goal = L ? clamp(far - spot, -0.6, 7) : clamp(far - spot, -KEEPER.give, b.step); const n = go[1] - this.f + 1, s = clamp(this.goal / n, -0.09, L ? 0.36 : 0.19); this.goal -= s; mx = fx * s; mz = fz * s; }
        if (this.heaved <= this.landed && this.f === b.f - Math.round(6 * this.tempo)) { this.heaved++; d.emit({ type: 'heave', attack: a.name, n: this.landed }); }
      }
      if (L) { const s = (this.f - L.up) / (L.down - L.up); this.y = s > 0 && s < 1 ? L.high * (1 - Math.abs(2 * s ** 0.85 - 1) ** 2.2) : 0; if (this.f === L.up) d.emit({ type: 'leap' }); }
      if (a.name === 'Low Sweep' && this.f > 24 * this.slow && this.f < 50 * this.slow && this.f % 3 === 0) { onBlade(A, this, this.pose, 1.78); d.emit({ type: 'scrape', at: { x: A.x, y: 0.03, z: A.z }, hard: this.f > 35 * this.slow }); }
      if (this.f >= a.total) this.rest(d);
    } else if (this.state === 'reel') { this.vx = this.vz = 0; if (this.f <= 8) { mx = -Math.sin(this.yaw) * 0.045; mz = -Math.cos(this.yaw) * 0.045; } if (this.f >= REEL.total + this.linger) this.rest(d); }
    else if (this.state === 'scene') { mx = this.slideX; mz = this.slideZ; this.slideX = this.slideZ = 0; this.vx = this.vz = 0; if (!this.fixed) this.yaw = approachAngle(this.yaw, to, 0.12); this.yaw += this.slideYaw; this.slideYaw = 0; }
    else { if (this.state === 'held' && this.f >= this.heldFor) this.thaw(d, false); this.vx = this.vz = 0; } if (this.state === 'scene' && this.high > 0) this.y = this.high; else if (this.state !== 'attack') this.y = Math.max(0, this.y - 0.2);
    // Gale Tail drags him back, away from you, and he leans into it.
    const s = d.storm; if (s && this.standing && this.y < 0.05) { const dx = s.x - this.x, dz = s.z - this.z, h = Math.hypot(dx, dz); if (h > 0.2 && h < EFFECT.gale.radius) { mx += (dx / h) * EFFECT.gale.pull; mz += (dz / h) * EFFECT.gale.pull; } }
    this.x += mx; this.z += mz; d.apart(this);
    const gx = this.x - this.px, gz = this.z - this.pz, sp = Math.hypot(gx, gz) * 60;
    if (this.state === 'stalk') {
      const feint = this.mood === 'feint'; if (feint) sample(tmp, FEINT.keys, this.moodF, STAND); else set(tmp, QUIET[this.mood]); const b = Math.sin(d.t * 0.03); tmp.py += b * 0.012; tmp.ly += b * 0.02; if (!feint) tmp.hy = clamp(angleDelta(this.yaw, to) - tmp.twist * 0.8, -0.9, 0.9); const st = Math.sin(this.feet.phase * Math.PI * 2) * clamp(sp, 0, 1); tmp.tip += st * 0.06; if (this.mood !== 'drag') tmp.gy += Math.max(0, st) * 0.1; tmp.py += Math.abs(st) * 0.03;
      mix(this.pose, this.pose, tmp, feint ? 0.4 : 0.1); if (sp > 0.25) this.feet.walk(this, gx, gz, sp); else this.feet.pose(this, STAND);
      if (this.mood === 'drag' && this.moodF > 14 && this.moodF % 9 === 0) { onBlade(A, this, this.pose, 1.78); if (A.y < 0.3) d.emit({ type: 'scrape', at: { x: A.x, y: 0.03, z: A.z }, hard: false }); }
    } else { this.posed(this.pose, Math.max(0, this.state === 'reel' && this.f > 50 ? Math.max(50, this.f - this.linger - this.lag) : this.f - this.lag)); this.stall(); if (this.strides && sp > 0.25) this.feet.walk(this, gx, gz, sp); else this.feet.pose(this, this.pose); }
    if (this.feet.landed) d.emit({ type: 'step', who: 'keeper', run: this.state !== 'stalk' });
    if (this.state === 'attack') this.swing(d);
  }
  private goal = 0;
  /** The weapon stays where the sword stopped it, then lets go. */
  private stall() { if (this.catchK < 0.02) return; for (const c of CHANNELS) { const v = this.caught[c]; if (v !== undefined) this.pose[c] += v * this.catchK; } if (this.stop <= 0) this.catchK *= this.slid ? 0.955 : 0.6; }

  /** Between strings. He is never just waiting. */
  private quiet(d: Duel, w: Wick, to: number, far: number): [number, number] {
    this.yaw = approachAngle(this.yaw, to, this.mood === 'still' ? 0.05 : 0.07); if (this.still) { this.vx *= 0.8; this.vz *= 0.8; return [this.vx, this.vz]; }
    if (++this.moodF >= this.moodFor) this.settle(d, this.mind.mood(far, d.rng));
    const p = PACE[this.mood], away = far > 3.8, s = far < 1.5 ? -1.0 : away ? Math.max(p.on, this.mood === 'still' ? 0 : 2.4) : far > 2.1 ? p.on : 0, q = p.round * this.round * (away ? 0.4 : 1);
    const cold = this.chill > 0 ? EFFECT.frost.slow : 1, go = cold / this.slow, wx = go * (Math.sin(to) * s + Math.cos(to) * q) / 60, wz = go * (Math.cos(to) * s - Math.sin(to) * q) / 60; this.vx += (wx - this.vx) * 0.12; this.vz += (wz - this.vz) * 0.12;
    // Standing a long way off does not buy a rest.
    this.wait -= (1 + 1.5 * this.mind.habit.far) * cold;
    if (this.wait <= 0 && (this.mood !== 'feint' || this.moodF >= FEINT.total - 2) && w.state !== 'dead' && Math.abs(angleDelta(this.yaw, to)) < 0.7) { this.left = this.mind.length(d.rng) - 1; const m = this.mind.pick(this.left ? 'opener' : 'finisher', far, d.rng, this.only); if (m) this.begin(d, m, !this.left || !!this.only, false); }
    return [this.vx, this.vz];
  }
  private settle(d: Duel, m: Mood) { this.mood = m; this.moodF = 0; this.moodFor = Math.round(d.rng.range(...PACE[m].frames)); if (d.rng.next() < 0.4) this.round = -this.round; d.emit({ type: 'mood', mood: m }); }
  private rest(d: Duel) { if (this.cold && this.standing) { this.cold = false; this.hold(d, 'ice', EFFECT.frost.freeze); return; } this.state = 'stalk'; this.f = 0; this.left = 0; this.final = false; this.leave = this.hung = -1; this.wait = Math.round(d.rng.range(QUIET_FOR[0], QUIET_FOR[1]) * this.slow); const w = d.quarry; this.settle(d, this.mind.mood(Math.hypot(w.x - this.x, w.z - this.z), d.rng)); }

  /** After a hit that does not end the string: what now? */
  private goOn(d: Duel, far: number) {
    if (d.wick.state === 'dead') { this.leave = -1; this.final = true; return; }
    if (this.fed(far) && this.answer(d, true)) return;
    this.left--; let m = this.left > 0 ? this.mind.pick('link', far, d.rng) : null; if (!m) { m = this.mind.pick('finisher', far, d.rng); this.left = 0; }
    // Nothing of his reaches, so the string just stops. No opening for having run away.
    if (!m) { this.rest(d); return; } this.begin(d, m, this.left <= 0, true);
  }
  /** Three cuts outside an opening. */
  private fed(far: number) { return this.greed >= KEEPER.greed && !this.still && !this.only && far < MOVES.Swat.range[1]; }
  /** It costs you the string you were in: he starts again from here, so an opening is as far off as it ever was. */
  private answer(d: Duel, on: boolean) { const n = this.mind.answer(); if (!n) return false; this.greed = 0; this.left = Math.max(3, this.mind.length(d.rng)); this.wary = KEEPER.wary; this.begin(d, MOVES[n], false, on); return true; }
  /** How many times as long as written, and the same for the move he is in. His answer to somebody who will not stop swinging is never slowed: that is all it is for. */ slow: number = KEEPER.slow; tempo = 1;
  private begin(d: Duel, which: Move, final: boolean, on: boolean) {
    const m = paced((this.tempo = which.name === 'Swat' ? Math.min(KEEPER.swat, this.slow) : this.slow))[which.name];
    const from = this.pose, wide = Math.abs(from.ba - m.keys[1]!.p.ba); this.attack = m; this.final = final; this.mind.note(m.name);
    this.enter('attack', m.keys, from, on ? 13 : 9); this.over = clamp((wide - 1.6) / 1.4, 0, 1) * 1.1; this.landed = this.heaved = 0; this.goal = 0; this.floor = false; this.leave = this.hung = -1; d.emit({ type: 'wind', attack: m.name, on });
  }
  /** For the tools and the tests: this move, now, on its own. */
  strike(d: Duel, which: Name = 'Knock', final = true) { this.left = 0; this.begin(d, MOVES[which], final, false); }

  /** Has this blow reached him? */
  private reaches(d: Duel, b: Blow): boolean {
    const w = d.wick, T = d.touch; if (!b.part || b.part === 'pole') { const y = b.answer === 'jump' ? 0 : w.y; return d.crosses(this, (o, f) => this.posed(o, f), this.f, KEEPER.blade, KEEPER.thick, w.x, w.z, WICK.radius, 0.05 + y, WICK.height + y); }
    let r = 0.44; if (b.part === 'body') { A.x = this.x + Math.sin(this.yaw) * 0.55; A.z = this.z + Math.cos(this.yaw) * 0.55; A.y = 0.8; if (w.y > 1.3) return false; } else { onBlade(A, this, this.pose, KEEPER.blade[1]); r = b.part === 'cap' ? 0.4 : SLAM; }
    const dx = w.x - A.x, dz = w.z - A.z, h = Math.hypot(dx, dz); if (h > r + WICK.radius) return false; T.x = w.x - (dx / (h || 1)) * Math.min(h, WICK.radius); T.z = w.z - (dz / (h || 1)) * Math.min(h, WICK.radius); T.y = b.part === 'body' ? 0.75 + w.y : b.part === 'cap' ? 0.95 : 0.3; return true;
  }

  private swing(d: Duel) {
    const a = this.attack, i = this.landed, b = a.blows[i], w = d.wick, tail = a.blows.at(-1)!;
    // Into the stone, whoever was or was not under it.
    if (!this.floor && this.f >= tail.f + (tail.part ? 0 : 3) && FLOOR.has(a.name)) { this.floor = true; onBlade(A, this, this.pose, 1.7); d.emit({ type: 'floor', at: { x: A.x, y: 0, z: A.z }, attack: a.name }); if (a.ring) { d.ring = { x: this.x, z: this.z, t: d.t, blow: a.ring, attack: a.name }; d.emit({ type: 'ring', at: { x: this.x, y: 0, z: this.z } }); } }
    if (!b || this.f < b.f) return; const last = i === a.blows.length - 1, end = last && this.final;
    if (this.hung < 0) { if (this.f >= b.f + (b.on ?? 3)) { this.done(d, b, last); return; } if (w.state === 'dead' || !this.reaches(d, b)) { if (this.f === b.f && b.answer === 'parry') w.short(d); return; } this.hung = d.t; }
    // For a player whose screen runs behind, the blow waits a moment to see whether a parry was already on its way.
    if (b.answer === 'parry' && d.t - this.hung < d.grace && w.state !== 'parry' && !w.safe) return;
    const at = this.hung, r: Ruling = w.meet(d, b, i, end, a.blows.length > 1 || !end, a.name, at); if (this.state !== 'attack') return; this.done(d, b, last); if (r === 'dodged' || r === 'jumped') return;
    d.lastHit = r === 'hit' && b.answer === 'parry' ? at : -999;
    if (parried(r)) {
      const plain = { ...this.pose }; this.caught = b.caught; this.slid = end && r === 'clean' && !b.part; this.catchK = 1; this.stall(); this.kick = i % 2 ? -1 : 1; this.joltT += this.kick * 0.18; this.joltL += -0.12;
      // Not stopped, only turned aside: it slides off the blade and comes down next to Wick.
      if (this.slid) this.caught = { ga: this.kick * 0.75, twist: this.kick * 0.22 };
      if (end && r === 'sharp') { this.enter('reel', REEL.keys[i % 2]!, plain); this.linger = w.loosed ? WICK.hold.linger : 0; d.emit({ type: 'reel', broken: w.loosed }); } this.stop = WICK.stop_[r];
    } else this.stop = r === 'hit' ? WICK.stop_.hurt : WICK.stop_.guard;
  }
  /** That blow is over, one way or another. Is it the moment to go on to something else? */
  private done(d: Duel, b: Blow, last: boolean) {
    this.landed++; this.hung = -1; if (this.only) { if (last && !this.final) this.final = true; return; }
    if (last ? !this.final : b.cut && this.left > 0 && d.rng.next() < 0.22) this.leave = b.f + Math.round(KEEPER.follow * this.tempo);
    // Greed has already used up his patience for the rest of this one.
    else if (!last && this.greed >= KEEPER.greed) this.leave = b.f + Math.round(KEEPER.follow * this.tempo);
  }
}
const FLOOR = new Set<Name>(['Knock', 'False Knock', 'Snuff', 'Bell Drop']), SLAM = 1.15;
/** Frames between strings, shortest and longest. */
export const QUIET_FOR: [number, number] = [54, 112];
