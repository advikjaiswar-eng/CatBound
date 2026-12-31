import { clamp, damp, lerp, Rng, smooth } from '../core/math';
import type { Intent } from '../player/player';

/** Where the boat is tied up, where Wick steps off the quay, and how far it is to the foot of the mountain. */
export const MOOR = { x: 11, z: 34.4 }, STEP_OFF = { x: 10.4, z: 30 }, FAR = { x: 12, z: 268 };
/** Seconds: getting in, coming alongside the rock, going dark, and being washed back to the last buoy. */
const T = { board: 2.2, land: 5.4, dark: 1.3, wash: 2 };
const ROW = 3.5, DRIFT = 0.75, WIDE = 15, REACH = 26, SIDE = 1.02;
/** One boat takes this long to fold, to put down, and to watch. */
export const FOLD = { make: 4.6, set: 1.3, watch: 3.6 };
/** How far across things happen, 0 to 1. Between `hush` and `storm` nothing is allowed to interrupt. */
const AT = { knock: 0.5, under: 0.585, hush: 0.455, storm: 0.675 };
/** Knock, knock... knock. */
export const KNOCKS = [0, 0.62, 2.35];
export const HULL = 5;
/** The last buoy passed is where a sunk boat comes back up. */
export const BUOYS = [{ x: 9, z: 36 }, { x: 18, z: 106 }, { x: 5, z: 187 }] as const;

export type Sign = 'stroke' | 'knock' | 'fold' | 'afloat' | 'under' | 'aground' | 'swing' | 'smash' | 'whack' | 'sunk-foe' | 'scrape' | 'bite' | 'pull' | 'wave' | 'ride' | 'swamp' | 'gust' | 'wash' | 'rear' | 'find';
export interface Rock { x: number; z: number; r: number; seed: number; /** Where the clear water is in this row. */ way: number }
export interface Junk { x: number; z: number; kind: 'barrel' | 'crate'; /** Seconds since it was broken, or -1. */ gone: number }
export type SeaKind = 'fluffmite' | 'kettleback';
/** Something that has learnt to float. It keeps pace with the boat, so where it is is measured from there. */
export interface Swimmer { kind: SeaKind; side: 1 | -1; x: number; z: number; y: number; hp: number; state: 'swim' | 'rear' | 'leap' | 'thrown' | 'sink'; t: number; hurt: number; leaps: number }
export interface Roller { z: number; met: boolean; age: number }

/** Rocks in rows with one clear way through each. The ways are never far apart, so nobody has to guess. */
const ROCKS: readonly Rock[] = (() => {
  const g = new Rng(23), out: Rock[] = [], row = (z: number, gap: number, keep: number) => { for (let x = -15; x <= 15; x += 5) if (Math.abs(x - gap) > 4 && g.next() < keep) out.push({ x: MOOR.x + x + (g.next() - 0.5) * 1.6, z: z + (g.next() - 0.5) * 3.4, r: 1 + g.next() * 0.95, seed: g.next() * 99, way: MOOR.x + gap }); };
  ([[72, -4], [81, 3], [90, 6], [99, -1]] as const).forEach(([z, gap]) => row(z, gap, 0.86)); ([[126, -5], [135, 2]] as const).forEach(([z, gap]) => row(z, gap, 0.5));
  ([[203, 5], [214, -3], [225, 4], [235, 0]] as const).forEach(([z, gap]) => row(z, gap, 0.7)); return out;
})();
const JUNK = ([[-4, 77, 'barrel'], [4, 86, 'crate'], [5, 95, 'barrel'], [0, 114, 'barrel'], [-4, 121, 'crate'], [3, 131, 'barrel'], [-2, 209, 'barrel'], [2, 220, 'crate'], [2, 230, 'barrel']] as const);
/** Who turns up, and where. */
const FOES: readonly [number, SeaKind, 1 | -1][] = [[0.31, 'fluffmite', 1], [0.345, 'fluffmite', -1], [0.385, 'kettleback', 1], [0.735, 'fluffmite', -1], [0.745, 'fluffmite', 1], [0.83, 'kettleback', -1]];
const ROLLERS = [0.695, 0.775, 0.86], GUSTS: readonly [number, 1 | -1][] = [[0.725, 1], [0.8, -1], [0.885, 1]];
export const GUST = { warn: 1.2, blow: 2.8 };

/** Rowing out to the mountain. The boat can be sunk and Wick cannot: the sea puts them both back at the last buoy. It never touches the screen, so tests can row it. */
export class Crossing {
  phase: 'board' | 'row' | 'wash' | 'land' | 'dark' = 'board'; /** Seconds in this phase, and in all. */ t = 0; age = 0;
  x = MOOR.x; z = MOOR.z; yaw = 0; vx = 0; vz = 0; px = MOOR.x; pz = MOOR.z; pyaw = 0;
  /** Whole strokes rowed, and how hard, 0 to 1. */ stroke = 0; pull = 0;
  /** Seconds since the player last pushed, and how long they have rowed. */ still = 0; rowed = 0;
  /** What Flicker is doing with the paper, and for how long she has. */ paper: 'none' | 'fold' | 'set' | 'watch' = 'none'; paperT = 0; boats = 0;
  /** Seconds since each of these, or -1. */ heard = -1; under = -1;
  over = false; private knocked = 0; signs: Sign[] = [];
  hull = HULL; /** Seconds since the last knock to the boat. */ hurt = 9; /** Things found in the water. */ found = 0;
  readonly rocks = ROCKS; junk: Junk[] = []; foes: Swimmer[] = []; rollers: Roller[] = [];
  /** The oar as a club: seconds into it or -1, and which side. */ swing = -1; swingSide: 1 | -1 = 1; private struck = false;
  /** One long hard pull. */ burst = 0; private burstCd = 0; private burstX = 0;
  /** Wind across the boat: which way, seconds in, or -1. */ gustT = -1; gustDir = 1;
  /** How many things of each sort have been set going, and how often the boat has gone down since the last buoy. */ private sent = { foe: 0, roller: 0, gust: 0 }; private buoy = 0; private sunk = 0;
  constructor() { this.stock(0); }

  get along() { return clamp((this.z - MOOR.z) / (FAR.z - MOOR.z), 0, 1); }
  /** Black over the picture, 0 to 1. */
  get dark() { return this.phase === 'dark' ? smooth(0, T.dark, this.t) : this.phase === 'wash' ? smooth(0.1, 0.7, this.t) * (1 - smooth(1.2, T.wash, this.t)) : 0; }
  get steering() { return this.phase === 'row'; }
  /** How rough it is, 0 to 1. */
  get storm() { return smooth(AT.storm - 0.02, AT.storm + 0.05, this.along) * (1 - smooth(0.92, 0.98, this.along)); }
  get blowing() { return this.gustT < GUST.warn ? 0 : smooth(GUST.warn, GUST.warn + 0.4, this.gustT) * (1 - smooth(GUST.warn + GUST.blow - 0.5, GUST.warn + GUST.blow, this.gustT)); }
  /** Whether there is anything about that wants an answer. */
  get busy() { return this.foes.some((f) => f.state !== 'sink') || this.rollers.some((r) => !r.met) || this.gustT >= 0 || this.rocks.some((r) => r.z > this.z - 1 && r.z < this.z + 13); }
  /** Straight to the end of it. */
  skip() { if (this.phase !== 'dark') this.to('dark'); }
  private to(p: Crossing['phase']) { this.phase = p; this.t = 0; }
  private stock(from: number) { this.junk = JUNK.filter(([, z]) => z > from).map(([x, z, kind]) => ({ x: MOOR.x + x, z, kind, gone: -1 })); }

  tick(i: Pick<Intent, 'moveX' | 'moveZ'> & Partial<Intent>, dt: number) {
    this.px = this.x; this.pz = this.z; this.pyaw = this.yaw; this.t += dt; this.age += dt; this.hurt += dt; this.burstCd -= dt; this.burst = Math.max(0, this.burst - dt);
    const mx = i.moveX, mz = i.moveZ, row = this.phase === 'row', push = row ? Math.min(1, Math.hypot(mx, mz)) : 0, on = push > 0.12;
    switch (this.phase) {
      case 'board': if (this.t >= T.board) this.to('row'); break;
      case 'row': if (this.z >= FAR.z - 9) { this.to('land'); this.foes = []; this.gustT = -1; this.signs.push('aground'); } break;
      case 'wash': if (this.t >= 0.95 && this.t - dt < 0.95) this.surface(); if (this.t >= T.wash) this.to('row'); return;
      case 'land': if (this.t >= T.land) this.to('dark'); break;
      case 'dark': if (this.t >= T.dark) this.over = true; if (this.over) return; break;
    }
    if (on) { this.still = 0; this.rowed += dt; } else if (row) this.still += dt;

    // Push where you want to go. Pulling back only holds her still: the mountain is the one way there is.
    const back = on && mz < -0.45 * push, near = smooth(FAR.z - REACH, FAR.z - 9, this.z), side = this.x - lerp(MOOR.x, FAR.x, this.along);
    let want = on && !back ? clamp(Math.atan2(mx, Math.max(mz, 0.4 * push)), -SIDE, SIDE) : this.yaw * 0.6;
    // The water leans on her at the edges, and brings her in at the end.
    want = lerp(want, clamp((FAR.x - this.x) / 9, -0.7, 0.7), Math.max(near, this.phase === 'land' ? 1 : 0)); if (Math.abs(side) > WIDE * 0.75) want = lerp(want, -Math.sign(side) * 0.3, smooth(WIDE * 0.75, WIDE, Math.abs(side)));
    this.yaw += (want - this.yaw) * damp(on ? 2.3 : 0.6, dt);
    if (row && i.dodgePressed && this.burstCd <= 0) { this.burst = 0.5; this.burstCd = 1.15; this.burstX = Math.abs(mx) > 0.3 ? Math.sign(mx) : 0; this.signs.push('pull'); }
    const work = back ? 0 : this.burst > 0 ? 1 : push; this.pull += (work - this.pull) * damp(work > this.pull ? 3.4 : 1.6, dt); const was = this.stroke;
    if (this.pull > 0.04) this.stroke += dt * lerp(0.26, 0.5, this.pull) * (this.burst > 0 ? 2.1 : 1); if (row && Math.floor(this.stroke) > Math.floor(was) && this.pull > 0.15) this.signs.push('stroke');
    // She runs on after every stroke.
    const surge = 0.8 + 0.4 * Math.max(0, Math.sin((this.stroke % 1) * Math.PI * 2 - 0.4)), v = ROW * this.pull * surge + (this.burst > 0 ? 4.4 : 0), k = damp(this.burst > 0 ? 6 : 1.9, dt), wind = this.blowing * this.gustDir * 2.5;
    const fx = Math.sin(this.yaw) * v + this.burstX * (this.burst > 0 ? 4.6 : 0) + wind, fz = Math.cos(this.yaw) * v + (this.phase === 'board' ? 0.25 * smooth(1.4, 2.2, this.t) : back ? 0.12 : DRIFT);
    this.vx += (fx - this.vx) * k; this.vz += (fz - this.vz) * k;
    if (this.phase === 'land' || this.phase === 'dark') { const left = Math.max(0, FAR.z - 0.4 - this.z); this.vz = Math.min(this.vz, 0.12 + left * 0.42) * (left > 0.02 ? 1 : 0); this.vx = (FAR.x - this.x) * 0.6; }
    if (this.phase !== 'board' || this.t > 1.4) { this.x += this.vx * dt; this.z = Math.min(FAR.z, this.z + this.vz * dt); }

    // Jammed against the rocks, the backwash lifts her off and round to the clear water.
    if (this.drag > 0) { this.drag -= dt; this.vz = -1.9 * smooth(0, 0.3, this.drag); this.vx = 3.4 * Math.sign(this.dragTo - this.x) * smooth(0, 1.5, Math.abs(this.dragTo - this.x)); }
    if (row) { this.buoys(); this.club(i, dt); this.reef(dt); this.swim(dt); this.weather(dt); }
    for (const j of this.junk) if (j.gone >= 0) j.gone += dt;

    // Halfway, from the rock.
    if (this.heard < 0 && this.along >= AT.knock) this.heard = 0; else if (this.heard >= 0) this.heard += dt;
    while (this.heard >= 0 && this.knocked < KNOCKS.length && this.heard >= KNOCKS[this.knocked]!) { this.knocked++; this.signs.push('knock'); }
    if (this.under < 0 && this.along >= AT.under && this.heard > 3.4) { this.under = 0; this.signs.push('under'); } else if (this.under >= 0) this.under += dt;
    this.fold(dt);
  }

  private buoys() { while (this.buoy < BUOYS.length - 1 && this.z > BUOYS[this.buoy + 1]!.z) { this.buoy++; this.sunk = 0; this.hull = HULL; this.signs.push('find'); } }
  /** Take a knock. Nobody is ever sent back a third time from the same stretch. */
  private knock(sign: Sign) {
    if (this.hurt < 1.1) return; this.hurt = 0; this.signs.push(sign); if (this.sunk < 2 || this.hull > 1) this.hull--;
    if (this.hull <= 0) { this.sunk++; this.to('wash'); this.signs.push('wash'); }
  }
  /** Back at the buoy, bailed out, with everything after it waiting again. */
  private surface() {
    const b = BUOYS[this.buoy]!, k = (b.z - MOOR.z) / (FAR.z - MOOR.z); this.x = this.px = b.x > MOOR.x ? b.x - 4 : b.x + 4; this.z = this.pz = b.z + 0.5; this.vx = this.vz = this.yaw = this.pyaw = 0; this.hull = HULL; this.hurt = 9; this.foes = []; this.rollers = []; this.gustT = this.swing = -1; this.burst = 0;
    this.sent = { foe: FOES.filter(([a]) => a < k).length, roller: ROLLERS.filter((a) => a < k).length, gust: GUSTS.filter(([a]) => a < k).length }; this.stock(b.z);
  }

  /** Swing an oar at whatever is closest. */
  private club(i: Partial<Intent>, dt: number) {
    if (this.swing >= 0) this.swing += dt; if (this.swing > 0.5) this.swing = -1;
    const things = [...this.foes.filter((f) => f.state !== 'sink' && f.state !== 'thrown').map((f) => ({ x: f.x, z: f.z, f, j: null as Junk | null })), ...this.junk.filter((j) => j.gone < 0).map((j) => ({ x: j.x - this.x, z: j.z - this.z, f: null as Swimmer | null, j }))].filter((q) => Math.hypot(q.x, q.z) < 4.5);
    if (i.attackPressed && this.swing < 0) { const n = things.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; this.swing = 0; this.struck = false; this.swingSide = (n ? n.x >= 0 : (i.moveX ?? 0) >= 0) ? 1 : -1; this.signs.push('swing'); }
    if (this.swing < 0.13 || this.struck) return; this.struck = true;
    for (const q of things) {
      if (q.x * this.swingSide < -0.7) continue;
      if (q.j) { q.j.gone = 0; this.found++; this.signs.push('smash'); continue; }
      const f = q.f!; f.hp--; f.hurt = 0; f.t = 0; f.state = f.hp <= 0 ? 'sink' : 'thrown'; this.signs.push(f.hp <= 0 ? 'sunk-foe' : 'whack');
    }
  }

  private pinned = 0; private drag = 0; private dragTo = 0;
  private reef(dt: number) {
    this.pinned = Math.max(0, this.pinned - dt * 0.5);
    for (const r of this.rocks) {
      const dx = this.x - r.x, dz = this.z - r.z, d = Math.hypot(dx, dz) || 1, lim = r.r + 0.95; if (d >= lim) continue;
      const nx = dx / d, nz = dz / d, hit = -(this.vx * nx + this.vz * nz); this.x = r.x + nx * lim; this.z = r.z + nz * lim;
      if (hit > 0) { this.vx += nx * hit * 1.5; this.vz += nz * hit * 1.5; } if (hit > 1.3) this.knock('scrape');
      this.pinned += dt * 1.5; if (this.pinned > 0.9 && this.drag <= 0) { this.pinned = 0; this.drag = 1.7; this.dragTo = r.way; }
    }
  }

  private swim(dt: number) {
    while (this.sent.foe < FOES.length && this.along >= FOES[this.sent.foe]![0]) { const [, kind, side] = FOES[this.sent.foe++]!; this.foes.push({ kind, side, x: side * 13, z: 9, y: 0, hp: kind === 'kettleback' ? 2 : 1, state: 'swim', t: 0, hurt: 9, leaps: 0 }); }
    // They will not go where it is quiet.
    const quiet = this.along > AT.hush && this.along < AT.storm;
    for (const f of this.foes) {
      f.t += dt; f.hurt += dt; const big = f.kind === 'kettleback';
      if ((quiet || f.leaps > 3) && f.state === 'swim') { f.state = 'sink'; f.t = 0; }
      switch (f.state) {
        case 'swim': { const tx = f.side * 2.7, tz = 0.3, dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), s = Math.min(d, (big ? 3.4 : 4.6) * dt); if (d > 0.05) { f.x += (dx / d) * s; f.z += (dz / d) * s; } f.y = 0; if (d < 0.1 && f.t > 0.7) { f.state = 'rear'; f.t = 0; this.signs.push('rear'); } break; }
        case 'rear': f.y = 0.35 * smooth(0, 0.4, f.t); if (f.t > (big ? 1.15 : 0.9)) { f.state = 'leap'; f.t = 0; f.leaps++; } break;
        case 'leap': { const k = f.t / 0.46; f.x = lerp(f.side * 2.7, -f.side * 2.7, k); f.y = 0.35 + 1.5 * Math.sin(Math.PI * Math.min(1, k)); if (k >= 0.5 && k - dt / 0.46 < 0.5 && this.burst <= 0) { this.vx -= f.side * 2.2; this.knock('bite'); } if (k >= 1) { f.side = f.side > 0 ? -1 : 1; f.state = 'swim'; f.t = -0.6; f.y = 0; } break; }
        case 'thrown': f.x += f.side * 6 * dt * (1 - f.t / 0.9); f.y = 0.9 * Math.sin(Math.PI * Math.min(1, f.t / 0.5)); if (f.t > 0.9) { f.state = 'swim'; f.t = 0; f.y = 0; } break;
        case 'sink': f.x += f.side * 5 * dt * Math.max(0, 1 - f.t); f.z -= this.vz * dt; f.y = f.t < 0.5 ? 1.1 * Math.sin(Math.PI * f.t * 2) : -1.6 * (f.t - 0.5); break;
      }
    }
    this.foes = this.foes.filter((f) => f.state !== 'sink' || f.t < 1.5);
  }

  private weather(dt: number) {
    while (this.sent.roller < ROLLERS.length && this.along >= ROLLERS[this.sent.roller]!) { this.sent.roller++; this.rollers.push({ z: this.z + 34, met: false, age: 0 }); this.signs.push('wave'); }
    for (const r of this.rollers) {
      r.age += dt; r.z -= 6.2 * dt; if (r.met || r.z > this.z + 1) continue; r.met = true;
      // Bow first and pulling, she climbs it. Any other way, it comes in over the side.
      if (Math.abs(this.yaw) < 0.42 && this.pull > 0.4) this.signs.push('ride'); else { this.vz = -4.4; this.knock('swamp'); }
    }
    this.rollers = this.rollers.filter((r) => r.z > this.z - 26);
    if (this.gustT < 0 && this.sent.gust < GUSTS.length && this.along >= GUSTS[this.sent.gust]![0]) { this.gustDir = GUSTS[this.sent.gust++]![1]; this.gustT = 0; this.signs.push('gust'); }
    if (this.gustT >= 0) { this.gustT += dt; if (this.gustT > GUST.warn + GUST.blow) this.gustT = -1; }
  }

  /** One boat early on. After that, another for every time the player stops to look. She stops when she hears it, and never starts one while there is trouble. */
  private fold(dt: number) {
    const hush = this.heard >= 0 && this.heard < 7; this.paperT += dt;
    switch (this.paper) {
      case 'none': if (!hush && this.phase === 'row' && this.along < 0.93 && (this.boats === 0 ? this.age > 2.6 : this.still > 3 && !this.busy)) { this.paper = 'fold'; this.paperT = 0; this.signs.push('fold'); } break;
      case 'fold': if (hush) this.paperT -= dt; else if (this.paperT >= FOLD.make) { this.paper = 'set'; this.paperT = 0; } break;
      case 'set': if (this.paperT >= FOLD.set) { this.paper = 'watch'; this.paperT = 0; this.boats++; this.signs.push('afloat'); } break;
      case 'watch': if (this.paperT >= FOLD.watch) { this.paper = 'none'; this.paperT = 0; } break;
    }
  }
}
