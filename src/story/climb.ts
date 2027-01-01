import { clamp, damp, smooth } from '../core/math';
import type { Intent } from '../player/player';
import { KNOCKS } from './crossing';

/** Everything here is flat: `u` metres to the right along the face as you look at it, `v` metres above the sea. The view wraps it round the mountain. */
export type Hold = 'rock' | 'wax' | 'loose';
export interface Wall { u0: number; u1: number; v0: number; v1: number; kind: Hold }
/** Something to stand on. With `w` it is a flight of steps from `v` up to `w`. */
export interface Ledge { u0: number; u1: number; v: number; w?: number; /** Sheltered, and where a fall ends. */ rest?: boolean }
const W = (u0: number, u1: number, v0: number, v1: number, kind: Hold = 'rock'): Wall => ({ u0, u1, v0, v1, kind });

/** The way up. Rests are about fifteen metres apart; each stretch adds one new kind of trouble to the last. */
export const LEDGES: readonly Ledge[] = [
  { u0: -3.4, u1: 2.2, v: 1, rest: true }, { u0: 2.2, u1: 9.4, v: 1, w: 6 }, { u0: 9.4, u1: 13, v: 6 },
  { u0: 5.6, u1: 12.8, v: 15 }, { u0: -0.6, u1: 3.2, v: 15 },
  { u0: -4.4, u1: 2.8, v: 25, rest: true },
  { u0: 1.6, u1: 7, v: 41, rest: true },
  { u0: 0, u1: 6.2, v: 56, rest: true },
  { u0: -6.6, u1: -1.4, v: 71, rest: true },
  { u0: -1.8, u1: 3, v: 88, rest: true },
  { u0: -1.2, u1: 3.8, v: 105, rest: true }, { u0: -8, u1: -1.2, v: 110, w: 105 },
];
export const WALLS: readonly Wall[] = [
  // 1. Learn to climb, then to jump.
  W(9.8, 12.6, 6, 15), W(0, 2.8, 15, 25),
  // 2. The wind.
  W(-4, -1.4, 25, 32), W(-4, 5.2, 31, 33.4), W(3, 5.6, 33.4, 41),
  // 3. Wax: it lets go of you slowly.
  W(2, 4.8, 41, 47.6, 'wax'), W(1.6, 4.8, 49, 56),
  // 4. Things come down.
  W(0.4, 5.4, 56, 66), W(-5.2, -2.4, 64, 71, 'loose'),
  // 5. Both at once, and higher.
  W(-6, -3.4, 71, 79.6), W(-1, 1.8, 78, 88, 'loose'), W(-1, 1.8, 83.4, 85.2),
  // 6. The last of it.
  W(0, 2.8, 88, 95), W(-3.8, 2.8, 93.4, 95.6), W(-3.8, -1.2, 95.6, 99), W(0.4, 3.4, 98, 105, 'wax'),
];
/** Between these heights the wind blows this often, this hard, and which way: 0 takes turns. */
const WINDS = [{ v0: 25.5, v1: 41, every: 4.4, push: 2.9, dir: 0 }, { v0: 56.5, v1: 71, every: 6.4, push: 2.6, dir: 0 }, { v0: 71.5, v1: 105, every: 4.2, push: 3.3, dir: 0 }] as const;
const FALLS = [{ v0: 57, v1: 71, every: 2.9 }, { v0: 88.5, v1: 104, every: 3.6 }] as const;
export const BLOW = { warn: 1.25, blow: 2 }, STONE = { warn: 0.95, speed: 14, from: 11 };
/** Loose holds come in pieces this tall. They shake this long before they go, and grow back in the time it takes to fall. */
export const PIECE = 1.75; const SHAKE = 1.3, GONE = 3.2;
/** Getting over an edge takes this long. */ export const HAUL = 0.85;
/** The one hold that was always going to break, and how long anybody can hang by one paw. */ export const SNAP = { v: 44.6, soon: 0.9, late: 3.2 };
const UP = 1.7, SIDE = 1.65, WALK = 3.6, FALL = 17;

export type ClimbSign = 'step' | 'reach' | 'jump' | 'land' | 'grab' | 'slip' | 'fell' | 'gust' | 'trickle' | 'stone' | 'struck' | 'crumble' | 'rest' | 'knock' | 'haul' | 'snap' | 'saved';
export interface Falling { u: number; v: number; t: number; hit: boolean }

/** Climbing Saltwhisker Mount. Falling costs a few seconds and never more than one stretch. It never touches the screen. */
export class Climb {
  u = -1.4; v = 1; pu = -1.4; pv = 1; vu = 0; vv = 0; /** Which way Wick faces on a ledge. */ face = 1;
  state: 'stand' | 'climb' | 'air' | 'haul' | 'dangle' | 'fell' | 'top' = 'stand'; t = 0; age = 0; over = false; signs: ClimbSign[] = [];
  /** The last rest, as a place in LEDGES, and all the rests reached. */ rest = 0; readonly seen = new Set<number>();
  /** Holding on with everything. */ brace = false; /** Reaches made, for the animation. */ reach = 0;
  windT = -1; windDir = 1; private calm = 2.5; private winds = 0;
  stones: Falling[] = []; private next = 1.5;
  /** Seconds each piece of each loose wall has been stood on, or minus the seconds until it is back. */ readonly loose = new Map<string, number>();
  private regrab = 0; private from: Wall | null = null; private daze = 0; still = 0; falls = 0; moved = 0;
  /** What he caught hold with after a jump: sideways speed, for the swing. */ swing = 0; /** The hold has broken, once. */ snapped = false; private over_: Ledge | null = null;
  private knockAt = 5; private knockT = -1; private knocked = 0;

  constructor(rest = 0) { this.rest = LEDGES[rest]?.rest ? rest : 0; this.seen.add(this.rest); this.wake(); }
  private wake() { const l = LEDGES[this.rest]!; this.u = this.pu = this.rest ? (l.u0 + l.u1) / 2 : -1.4; this.v = this.pv = l.v; this.vu = this.vv = 0; this.state = 'stand'; this.t = 0; this.windT = -1; this.calm = 2.5; this.stones = []; this.loose.clear(); this.daze = 0; }
  get dark() { return this.state === 'fell' ? smooth(0.35, 0.75, this.t) * (1 - smooth(1.05, 1.5, this.t)) : this.state === 'top' ? smooth(0.2, 1.5, this.t) : 0; }
  get high() { return clamp((this.v - 1) / 104, 0, 1); }
  get resting() { return this.state === 'stand' && !!this.ledge?.rest; }
  /** The edge being climbed over. */ get edge() { return this.state === 'haul' ? this.over_ : null; }
  get steering() { return this.state !== 'fell' && this.state !== 'top'; }
  /** 0 to 1, with the direction in `windDir`. */
  get blowing() { return this.windT < BLOW.warn ? 0 : smooth(BLOW.warn, BLOW.warn + 0.25, this.windT) * (1 - smooth(BLOW.warn + BLOW.blow - 0.35, BLOW.warn + BLOW.blow, this.windT)); }
  get warning() { return this.windT >= 0 && this.windT < BLOW.warn ? smooth(0, 0.5, this.windT) : 0; }
  /** On to the next rest. */
  skip() { const n = LEDGES.findIndex((l, i) => i > this.rest && l.rest); if (n < 0) { this.to('top'); return; } this.rest = n; this.seen.add(n); this.signs.push('rest'); this.wake(); }

  private to(s: Climb['state']) { this.state = s; this.t = 0; }
  static floor(l: Ledge, u: number) { return l.w === undefined ? l.v : l.v + (l.w - l.v) * clamp((u - l.u0) / (l.u1 - l.u0), 0, 1); }
  private ledgeAt(u: number, v: number, slack = 0.12): Ledge | null { for (const l of LEDGES) if (u >= l.u0 - 0.1 && u <= l.u1 + 0.1 && Math.abs(Climb.floor(l, u) - v) < slack) return l; return null; }
  get ledge() { return this.ledgeAt(this.u, this.v, 0.3); }
  private key(w: Wall, v: number) { return `${WALLS.indexOf(w)}:${Math.min(Math.ceil((w.v1 - w.v0) / PIECE) - 1, Math.floor((v - w.v0) / PIECE))}`; }
  /** The wall under a point. A piece that has fallen is not there. */
  private wallAt(u: number, v: number, m = 0): Wall | null { let loose: Wall | null = null; for (const w of WALLS) if (u >= w.u0 - m && u <= w.u1 + m && v >= w.v0 - m && v <= w.v1 + m) { if (w.kind !== 'loose') return w; if ((this.loose.get(this.key(w, v)) ?? 0) >= 0) loose = w; } return loose; }

  tick(i: Partial<Intent>, dt: number) {
    this.pu = this.u; this.pv = this.v; this.t += dt; this.age += dt; this.regrab -= dt; this.daze -= dt;
    if (this.state === 'top') { if (this.t > 1.7) this.over = true; return; }
    if (this.state === 'fell') { this.v += this.vv * dt * (this.t < 0.7 ? 1 : 0); this.vv -= FALL * dt; if (this.t >= 0.85 && this.t - dt < 0.85) { const l = LEDGES[this.rest]!; this.u = this.pu = (l.u0 + l.u1) / 2; this.v = this.pv = l.v; this.vu = this.vv = 0; this.stones = []; this.windT = -1; this.loose.clear(); } else if (this.t >= 1.5) this.wake(); return; }
    const mx = clamp(i.moveX ?? 0, -1, 1), mz = clamp(i.moveZ ?? 0, -1, 1); this.still = Math.hypot(mx, mz) > 0.15 ? 0 : this.still + dt; if (!this.still) this.moved += dt;
    this.brace = !!i.braceHeld && this.state !== 'air'; this.weather(dt);
    const wind = this.blowing * this.windDir;
    if (this.state === 'haul') this.haul(); else if (this.state === 'dangle') this.dangle(i, mz); else if (this.state === 'stand') this.stand(i, mx, mz, wind, dt); else if (this.state === 'climb') this.climb(i, mx, mz, wind, dt); else this.fly(mx, wind, dt);
    this.crumble(dt); this.fallStones(dt); this.knocks(dt);
  }

  private stand(i: Partial<Intent>, mx: number, mz: number, wind: number, dt: number) {
    const l = this.ledge; if (!l) { this.to('air'); return; }
    // Out of the wind on the ledges made for resting.
    const blown = l.rest ? 0 : wind * (this.brace ? 0.15 : 2.1), want = this.brace ? 0 : mx * WALK; this.vu += (want - this.vu) * damp(14, dt); if (Math.abs(mx) > 0.2) this.face = Math.sign(mx);
    const was = this.u; this.u += (this.vu + blown) * dt; if (Math.floor(this.u / 0.8) !== Math.floor(was / 0.8) && Math.abs(this.vu) > 1) this.signs.push('step');
    // The bottom of it has nowhere to fall to.
    if (this.rest === 0 && l === LEDGES[0]) this.u = Math.max(l.u0 + 0.3, this.u);
    if (l.v === 110 && this.u < l.u0 + 0.6) { this.to('top'); return; }
    const on = this.ledgeAt(this.u, this.v, 0.45);
    if (on) { this.v = Climb.floor(on, this.u); this.vv = 0; const n = LEDGES.indexOf(on); if (on.rest && n > this.rest) { this.rest = n; this.seen.add(n); this.signs.push('rest'); } } else { this.vv = 0; this.vu += blown; this.to('air'); this.from = null; return; }
    if (i.jumpPressed) { this.vv = 7; this.vu = mx * 4.7; this.from = null; this.regrab = 0.16; this.to('air'); this.signs.push('jump'); return; }
    if (mz > 0.45) { const w = this.wallAt(this.u, this.v + 0.5, 0.25); if (w && w.v1 > this.v + 1) { this.u = clamp(this.u, w.u0, w.u1); this.v += 0.35; this.vu = 0; this.to('climb'); this.signs.push('grab'); } }
  }

  private haul() { const l = this.over_!; this.vu = 0; this.v = Climb.floor(l, this.u); this.vv = 0; if (this.t >= HAUL) { this.to('stand'); this.signs.push('land'); } }
  /** Nobody falls here. It only feels as if somebody might. */
  private dangle(i: Partial<Intent>, mz: number) { this.vu = this.vv = 0; if (this.t > SNAP.late || this.t > SNAP.soon && (mz > 0.3 || i.jumpPressed)) { this.to('climb'); this.signs.push('saved'); } }

  private climb(i: Partial<Intent>, mx: number, mz: number, wind: number, dt: number) {
    const w = this.wallAt(this.u, this.v, 0.06); if (!w) { this.loose_(); return; }
    const hold = this.brace, wax = w.kind === 'wax', tug = wind * this.push;
    let du = hold ? 0 : mx * SIDE, dv = hold ? 0 : mz * (mz > 0 ? (wax ? 2.15 : w.kind === 'loose' ? 2.4 : UP) : 2.8); if (wax && !hold) dv -= 0.75;
    // Climbing into it is slow. Climbing without holding on is a mistake.
    // Arms pull, then reach. Nobody goes up a rock at one speed.
    { const f = this.reach % 1, soft = w.kind === 'loose' ? 0.3 : 0.76, pull = 1 - soft / 2 + soft * Math.sin(Math.PI * f) ** 2; du *= pull; dv *= pull; }
    if (wind && !hold) { du = du * 0.45 + tug; dv = dv * 0.5 - 0.5 * Math.abs(wind); }
    if (i.jumpPressed) { const aside = Math.abs(mx) > 0.35; this.vu = aside ? Math.sign(mx) * 4.7 : 0; this.vv = aside ? 4.4 + Math.max(0, mz) : 7.2; this.from = w; this.regrab = 0.24; this.to('air'); this.signs.push('jump'); return; }
    const go = (u: number, v: number) => this.wallAt(u, v, 0.02), nu = this.u + du * dt, nv = this.v + dv * dt; this.vu = du; this.vv = dv;
    if (go(nu, nv)) { this.u = nu; this.v = nv; } else if (go(this.u, nv)) { if (Math.abs(tug) > 1.2 && !hold && Math.sign(du) === Math.sign(tug)) { this.vu = tug * 1.1; this.vv = 0.6; this.u = nu; this.from = w; this.regrab = 0.5; this.to('air'); this.signs.push('slip'); return; } this.v = nv; } else if (go(nu, this.v)) this.u = nu;
    const at = this.reach; this.reach += Math.hypot(du, Math.max(dv, dv * 0.6)) * dt * 1.15 * (hold ? 0 : 1); if (Math.floor(at) !== Math.floor(this.reach)) this.signs.push('reach');
    // Over the edge of a ledge, or back down on to one.
    for (const l of LEDGES) if (this.u >= l.u0 - 0.35 && this.u <= l.u1 + 0.35) { const f = Climb.floor(l, clamp(this.u, l.u0, l.u1)); if (mz > 0.2 && this.v > f - 0.42 && this.v < f + 0.2 || mz < -0.2 && Math.abs(this.v - f) < 0.12) { this.u = clamp(this.u, l.u0 + 0.05, l.u1 - 0.05); this.v = Climb.floor(l, this.u); this.vu = this.vv = 0; if (mz > 0) { this.over_ = l; this.to('haul'); this.signs.push('haul'); } else { this.to('stand'); this.signs.push('land'); } return; } }
    if (!this.snapped && this.pv < SNAP.v && this.v >= SNAP.v) { this.snapped = true; this.windT = -1; this.calm = 5; this.to('dangle'); this.signs.push('snap'); }
  }
  private loose_() { this.vu = 0; this.vv = 0; this.from = null; this.regrab = 0.4; this.to('air'); this.signs.push('slip'); }

  private fly(mx: number, wind: number, dt: number) {
    this.vu += (mx * 2.6 + wind * 4.5) * dt; this.vv -= FALL * dt; this.u += this.vu * dt; this.v += this.vv * dt;
    if (this.vv <= 0) for (const l of LEDGES) if (this.u > l.u0 - 0.22 && this.u < l.u1 + 0.22) { const u = clamp(this.u, l.u0 + 0.04, l.u1 - 0.04), f = Climb.floor(l, u); if (this.pv >= f - 0.05 && this.v <= f + 0.02) { this.u = u; this.v = f; this.vu *= 0.3; this.vv = 0; this.to('stand'); this.signs.push('land'); return; } }
    if (this.regrab <= 0 && this.vv < 3.6) { const w = this.wallAt(this.u, this.v, 0.36); if (w && (w !== this.from || this.vv < -1.5 || this.t > 0.5)) { this.u = clamp(this.u, w.u0 + 0.05, w.u1 - 0.05); this.v = clamp(this.v, w.v0 + 0.05, w.v1 - 0.05); this.swing = this.vu; this.vu = this.vv = 0; this.to('climb'); this.signs.push('grab'); return; } }
    if (this.v < LEDGES[this.rest]!.v - 2.5 || this.t > 1.9) { this.falls++; this.to('fell'); this.signs.push('fell'); }
  }

  private push = 0;
  private weather(dt: number) {
    const z = WINDS.find((q) => this.v > q.v0 && this.v < q.v1);
    if (this.windT >= 0) { this.windT += dt; if (this.windT > BLOW.warn + BLOW.blow) { this.windT = -1; this.calm = z?.every ?? 4; } return; }
    if (!z || this.resting) return; this.calm -= dt; if (this.calm > 0) return;
    this.push = z.push; this.windDir = this.winds++ % 2 ? -1 : 1; this.windT = 0; this.signs.push('gust');
  }
  private fallStones(dt: number) {
    const z = FALLS.find((q) => this.v > q.v0 && this.v < q.v1);
    if (z && !this.resting && (this.next -= dt) < 0) { this.next = z.every; this.stones.push({ u: this.u + (this.stones.length % 2 ? 0.5 : -0.2), v: this.v + STONE.from, t: 0, hit: false }); this.signs.push('trickle'); }
    for (const s of this.stones) {
      s.t += dt; if (s.t < STONE.warn) { s.v += this.v - this.pv; continue; } const was = s.v; s.v -= STONE.speed * dt; if (was > this.v + 6 && s.v <= this.v + 6) this.signs.push('stone');
      if (!s.hit && Math.abs(s.u - this.u) < 0.72 && s.v < this.v + 1.3 && was > this.v - 0.1) { s.hit = true; this.signs.push('struck'); if (this.state !== 'stand') { this.vu = (this.u >= s.u ? 1 : -1) * 0.8; this.vv = -1; this.from = null; this.regrab = 0.42; this.to('air'); } }
    }
    this.stones = this.stones.filter((s) => s.v > this.v - 24);
  }
  private crumble(dt: number) {
    // Holding on through a gust does not cost you the hold: two rules that cannot both be obeyed would only be cruel.
    if (this.brace && this.windT >= 0) return;
    const w = this.state === 'climb' ? this.wallAt(this.u, this.v, 0.06) : null, on = w?.kind === 'loose' ? this.key(w, this.v) : ''; if (on && !this.loose.has(on)) this.loose.set(on, 0);
    for (const [k, t] of this.loose) if (t >= 0) { this.loose.set(k, t + dt); if (t + dt >= SHAKE) { this.loose.set(k, -GONE); this.signs.push('crumble'); } } else if (t + dt >= 0) this.loose.delete(k); else this.loose.set(k, t + dt);
  }
  /** Louder the higher Wick is. */
  private knocks(dt: number) {
    if (this.knockT < 0) { if ((this.knockAt -= dt) < 0 && this.windT < 0) { this.knockT = 0; this.knocked = 0; } return; }
    this.knockT += dt; while (this.knocked < KNOCKS.length && this.knockT >= KNOCKS[this.knocked]!) { this.knocked++; this.signs.push('knock'); }
    if (this.knocked >= KNOCKS.length) { this.knockT = -1; this.knockAt = 17 - 8 * this.high; }
  }
}
