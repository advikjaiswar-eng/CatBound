import { angleDelta, clamp, lerp, smooth, type V3 } from '../core/math';
import { Ash } from './ash';
import { LANTERN } from './court';
import type { Act, Cmd, Duel } from './duel';
import { PLACE, type Loose } from './ending';
import type { Shot } from './entrance';
import { DOWN } from './keeper';
import { track, type Pose } from './pose';
import { along, type Row } from './summit';
import { READY } from './wick';

export type Light = 'blaze' | 'ember';
/** Frames, at sixty a second. `hold` is how long the flame takes from nothing to full. */
export const VIGIL = { wake: 200, near: 1.35, hold: 480, sink: 2000, grace: 16, touch: 34, pause: 46, run: 190, look: 230, shut: 210, away: 18, swell: [0.3, 0.62] } as const;

const AZ = Math.atan2(LANTERN.x, LANTERN.z), U = { x: Math.sin(AZ), z: Math.cos(AZ) };
/** The way everything here is measured: `r` metres from the middle of the court towards the lamp, `l` metres to the left of that. */
export const spot = (r: number, l: number, y = 0): V3 => ({ x: U.x * r + U.z * l, y, z: U.z * r - U.x * l });
/** A dish of oil on a stand at the edge of the stone. What burns in it runs up a cord to the lamp. */
export const DISH = { r: 8.78, l: 0, y: 0.6, yaw: AZ } as const;
const PAW = spot(DISH.r - 0.15, 0.1, DISH.y + 0.03), HERE = spot(8.33, -0.02), /** Where the ending leaves him. */ ALONE = { x: -0.1, z: -0.35 };

/** Which numbers put his paw on a place in the world. */
const on = (() => { const dx = PAW.x - HERE.x, dz = PAW.z - HERE.z, s = Math.sin(AZ), c = Math.cos(AZ), x = c * dx - s * dz, z = s * dx + c * dz; return { la: Math.atan2(x, z), lr: Math.hypot(x, z), ly: PAW.y + 0.02 }; })();
const CALM: Partial<Pose> = { ...READY, two: 0, twist: 0, hy: 0, ga: -0.9, gy: 0.36, gr: 0.33, be: -0.4, ba: -0.2, la: 0.75, ly: 0.36, lr: 0.28 };
/** He looks where he likes, but his paw stays where it is. */
const CAT = {
  paw: { ...CALM, py: -0.02, lean: 0.12, hx: 0.12, ear: -0.1, ...on }, back: { ...CALM, py: -0.02, lean: 0.02, hx: -0.04, hy: 0.7, ear: 0.4, ...on }, warm: { ...CALM, py: -0.02, lean: 0.06, hx: -0.06, ear: -0.4, ...on }, up: { ...CALM, py: 0, lean: -0.06, hx: -0.5, ear: -0.5 }, set: { ...CALM, py: -0.02, lean: 0.16, hx: -0.2, ...on },
};
const SAD: Partial<Pose> = { ...READY, two: 0, twist: 0, hy: 0, ga: -0.55, gy: 0.44, gr: 0.36, ba: 0, be: -0.62, lean: 0.14, hx: 0.44, ear: 0.6, la: 0.4, ly: 0.3, lr: 0.26, eye: 0.14 };
/** A breath, his eyes open, and he looks up at a lamp with nothing in it. */
const WAKE = track(READY, [{ f: 1, p: SAD }, { f: 54, e: 'io', p: { hx: 0.4, eye: 0.6 } }, { f: 110, e: 'io', p: { ...CALM, eye: 1, hx: -0.34, ear: 0.1 } }, { f: 176, e: 'io', p: { hx: -0.14, ear: -0.1 } }]);
const cat = (p: Partial<Pose>, f: number) => track(READY, [{ f, e: 'io', p: { ...READY, ...p } }]);

const row = (f: number, [r, l, y]: readonly [number, number, number], [ar, al, ay]: readonly [number, number, number], fov: number): Row => { const p = spot(r, l, y), q = spot(ar, al, ay); return [f, p.x, p.y, p.z, q.x, q.y, q.z, fov]; };
/** One slow move for each part of it, and no cuts. The first begins where the ending's last picture stopped. */
const SHOTS = {
  wake: [[0, 1.2, 5.2, -9.4, 0.8, 1.6, 3.2, 48], row(70, [-7.2, 1.0, 3.6], [3.5, 0.2, 1.5], 48), row(VIGIL.wake, [-4.4, 0.3, 1.9], [6, 0.1, 1.5], 50)] as Row[],
  /** Not on a clock: this one follows the flame, and ends looking back over him at the court, the pole and the coat. */
  hold: [row(0, [6.5, 0.5, 1.35], [8.8, 0.2, 0.75], 44), row(9, [7.4, 2.35, 1.2], [8.6, 0.15, 0.7], 44), row(16, [8.6, 2.6, 1.05], [8.45, 0.12, 0.72], 44), row(23, [9.5, 2.0, 0.98], [8.42, 0.08, 0.74], 44), row(60, [9.9, 1.6, 0.96], [8.4, 0.06, 0.75], 42), row(100, [10.05, 1.25, 0.96], [8.4, 0.05, 0.78], 38)],
  up: [row(0, [10.05, 1.25, 0.96], [8.4, 0.05, 0.78], 38), row(46, [10.0, 1.35, 0.98], [8.4, 0.06, 0.8], 38), row(104, [9.3, 2.5, 1.05], [8.5, 0.1, 0.95], 42), row(156, [7.3, 2.5, 1.08], [9.5, 0.2, 1.35], 47), row(212, [5.8, 1.05, 1.02], [13, 0.1, 2.5], 51), row(280, [5.2, -0.1, 0.98], [15.4, 0.1, 3.2], 52), row(410, [4.9, -0.9, 0.95], [16, 0.1, 3.5], 52), row(860, [4.6, -1.0, 0.95], [16, 0.1, 3.6], 52)],
};
const Q: number[] = [];

export type VigilPart = 'wake' | 'walk' | 'near' | 'hold' | 'catch' | 'choose' | 'shut' | 'ash' | 'done';
export type VigilMoment = 'cut' | 'wake' | 'spark' | 'touch' | 'sinks' | 'swell' | 'full' | 'run' | 'lit' | 'set' | 'over';

/**
 * After the ending, on the mountain. The candles have gone out and Wick is by himself, and he lights the lamp by keeping a paw on it.
 * Nothing here can be lost and nothing hurries. Like the fight it needs a `Duel` and nothing else.
 */
export class Vigil {
  part: VigilPart = 'wake'; f = 0; /** How full the flame is, 0 to 1. */ flame = 0; /** The paw is down and the flame is growing. */ on = false; /** Frames since that last changed. */ since = 0; light: Light | null = null; /** What is pointed at, while the player chooses. */ at: Light | null = null; skipped = false; /** The lamp itself. */ lit = false;
  /** Only what he wore is still here. */ readonly gone = true; /** Frames of the story it took. */ held = 0; private bent = 0; private bend = 0; private wasBent = 0; private touched = false; private away = 0; private toggled = false; /** Presses so short that somebody may not be able to keep one down. */ taps = 0; private swells = 0; private going = 0; /** How far the camera is the player's own, now and a tick ago. It is never handed over in one step. */ private mine = 0; private before = 0;
  /** What the light brings. */ fallen: Ash | null = null;
  constructor(d: Duel, /** The fight was won another day. */ private readonly again = false, /** And the lamp lit, with its shutters set. */ set: Light | null = null) {
    const w = d.wick, k = d.keeper; d.clear(); d.shots.length = 0; k.fixed = true; w.purr = w.veil = 0; w.lock = false; if (again) { w.place(ALONE.x, ALONE.z, 0); k.place(PLACE.him.x, PLACE.him.z, Math.PI); k.play(DOWN, 1); } w.play(WAKE, 1e9); if (set) { this.flame = 1; this.lit = true; this.light = this.at = set; w.place(HERE.x, HERE.z, AZ); w.play(cat(CAT.up, 1), 1e9); this.fall(d); } this.tell(d, again ? 'cut' : 'wake', 0, w);
  }
  get done() { return this.part === 'done'; }
  /** The bars are away while the player walks. */ get film() { return this.part !== 'walk' && !this.done; }
  readonly pace = 1;
  /** Which way the ash goes, and how fast: 1 is down. When nobody holds the light, the world is calm. */
  get ash() { return this.fallen ? 0.55 : this.part === 'hold' && this.on ? lerp(0.35, 0.9, this.flame) : this.lit ? 0.7 : 0.3; }
  /** 0 to 1. The ending leaves it nearly black, and it lifts from there. */
  get dark() { return this.done ? 1 : this.fallen ? Math.max(this.fallen.dark, this.again ? 1 - smooth(5, 70, this.fallen.f) : 0) : this.part === 'wake' ? (this.again ? 1 : 0.86) * (1 - smooth(10, 120, this.f)) : 0; }
  /** How far the shutters stand open. Shut, or the low sun behind the bars looks like a flame. They swing half open when the lamp takes, and hang there until somebody decides. */
  get shutters() { return this.light ? lerp(0.3, this.light === 'blaze' ? 1 : 0.43, smooth(34, 130, this.fallen ? 999 : this.f)) : !this.lit ? 0 : this.part === 'catch' ? 0.3 * smooth(0, 80, this.f - VIGIL.run) : 0.3; }
  /** The size of the lamp's own flame. */ get size() { return this.light ? lerp(1.35, this.light === 'blaze' ? 1.8 : 0.95, smooth(40, 140, this.fallen ? 999 : this.f)) : 1.35; }
  /** How far up the cord the light has run, or -1. */ get running() { const V = VIGIL, f = this.f - V.pause; return this.part === 'catch' && f >= 0 && this.f < V.run ? f / (V.run - V.pause) : -1; }
  asks(d: Duel): 'lamp' | 'hold' | 'choose' | null { return this.part === 'walk' ? this.near(d) ? 'hold' : 'lamp' : this.part === 'hold' && !this.on && this.since > 24 ? 'hold' : this.part === 'choose' && this.f > 30 ? 'choose' : null; }
  near(d: Duel) { return Math.hypot(d.wick.x - HERE.x, d.wick.z - HERE.z) < VIGIL.near; }
  private tell(d: Duel, what: VigilMoment, n = 0, at: { x: number; y?: number; z: number } = spot(DISH.r, 0, DISH.y)) { d.emit({ type: 'vigil', what, n, at: { x: at.x, y: at.y ?? 0, z: at.z } }); }
  private go(p: VigilPart) { this.part = p; this.f = 0; }
  /** Past all of it, except for the one thing only the player can decide. */
  skip(d: Duel) {
    if (this.fallen) { this.fallen.skip(d); return; } if (this.part === 'choose' || this.part === 'shut' || this.done) return; const w = d.wick; this.skipped = true; this.flame = 1; this.on = false; w.lock = false;
    w.place(HERE.x, HERE.z, AZ); w.play(cat(CAT.up, 1), 1e9); this.go('choose'); if (!this.lit) { this.lit = true; this.tell(d, 'lit', 1); } this.tell(d, 'cut');
  }
  private fall(d: Duel) { this.go('ash'); this.fallen = new Ash(d, d.past, this.light!); }
  choose(d: Duel, l: Light) { if (this.part !== 'choose') return; this.light = this.at = l; d.wick.play(track(READY, [{ f: 26, e: 'io', p: { ...READY, ...CAT.set } }, { f: 90, e: 'io', p: { lean: 0.3, py: -0.08 } }, { f: 140, e: 'io', p: { ...READY, ...CAT.up } }]), 1e9); this.go('shut'); }

  tick(d: Duel, c: Cmd): Cmd {
    const f = ++this.f, w = d.wick, S = VIGIL, none: Cmd = { ...c, x: 0, z: 0, press: [], hold: [] }, KEYS: readonly Act[] = ['attack', 'heavy', 'parry', 'jump', 'dodge'], pressed = c.press.some((a) => KEYS.includes(a)), kept = !!c.hold?.some((a) => KEYS.includes(a));
    if (pressed && d.tapHold) this.toggled = !this.toggled; const down = d.tapHold ? this.toggled : kept; this.since++; this.before = this.mine; this.mine = clamp(this.mine + (this.part === 'walk' ? 1 / 30 : this.part === 'wake' ? (f > S.wake - 90 ? 1 / 90 : 0) : -1 / 64), 0, 1);
    // The camera follows the flame on a spring, so it never starts or stops all at once.
    this.wasBent = this.bent; if (this.touched) { this.bend += (0.23 + 0.77 * this.flame - this.bent) * 0.0014 - this.bend * 0.078; this.bent = clamp(this.bent + this.bend, 0, 1); }
    // Left alone, the flame sinks, wherever he is. It never quite goes out.
    if (this.part === 'walk' || (this.part === 'hold' && !this.on && this.since > S.grace)) this.flame = Math.max(this.touched ? 0.03 : 0, this.flame - 1 / S.sink);
    switch (this.part) {
      case 'wake': if (f > 64) w.face(w.yaw + angleDelta(w.yaw, AZ) * 0.05); if (f >= S.wake) { w.stand(); this.toggled = false; this.go('walk'); } return none;
      case 'walk': if (this.near(d) && down) { this.go('near'); this.going = 0; return none; } if (!this.near(d)) this.toggled = false; return { ...c, press: [], hold: [] };
      case 'near': {
        const dx = HERE.x - w.x, dz = HERE.z - w.z, h = Math.hypot(dx, dz); if (h > 0.06 && this.going++ < 90) { const v = Math.min(0.6, 0.1 + h * 1.4) / h; return { ...none, x: dx * v, z: dz * v }; }
        w.slide(HERE.x, HERE.z, w.yaw); w.play(cat(CAT.paw, 40), 1e9); this.on = down; this.since = 0; this.go('hold'); this.tell(d, 'spark'); return none;
      }
      case 'hold': {
        w.face(w.yaw + angleDelta(w.yaw, AZ) * 0.2); this.touched = true; if (down !== this.on) { if (!down) { if (this.since < 14) this.taps++; else this.taps = 0; } this.on = down; this.since = 0; this.tell(d, down ? 'spark' : 'sinks', Math.round(this.flame * 100)); }
        if (this.on) {
          this.held++; this.away = 0; this.flame = Math.min(1, this.flame + 1 / S.hold); if (this.since === S.touch) { this.tell(d, 'touch', this.swells); w.play(cat(this.flame > 0.5 ? CAT.warm : CAT.paw, 50), 1e9); }
          if (this.swells < S.swell.length && this.flame >= S.swell[this.swells]!) { this.tell(d, 'swell', ++this.swells); if (this.swells === 2) w.play(cat(CAT.warm, 90), 1e9); } if (this.flame >= 1) { this.go('catch'); this.on = false; this.tell(d, 'full'); } return none;
        }
        // He looks back at what is left on the stone.
        if (this.since === 30) w.play(cat(CAT.back, 70), 1e9);
        // Nobody is keeping him here.
        this.away = Math.hypot(c.x, c.z) > 0.5 ? this.away + 1 : 0; if (this.away > S.away) { this.away = 0; w.stand(); this.go('walk'); } return none;
      }
      case 'catch': if (f === S.pause) { this.tell(d, 'run'); w.play(cat(CAT.up, 90), 1e9); } if (f === S.run) { this.lit = true; this.tell(d, 'lit', 0, { ...LANTERN, y: 4 }); } if (f >= S.run + S.look) this.go('choose'); return none;
      case 'choose': {
        // Nothing is chosen until the player has pointed at one, so a finger still down from before cannot decide it.
        const x = c.side ?? 0; if (x < -0.45) this.at = 'blaze'; else if (x > 0.45) this.at = 'ember'; if (f > 30 && pressed && this.at) this.choose(d, this.at); return none;
      }
      case 'shut': if (f === 34) this.tell(d, 'set', this.light === 'blaze' ? 1 : 0, { ...LANTERN, y: 3 }); if (f >= S.shut) this.fall(d); return none;
      case 'ash': { const q = this.fallen!.tick(d, c); if (this.fallen!.done) { this.go('done'); this.tell(d, 'over'); } return q; }
      default: return none;
    }
  }
  /** It still stands in the stone where he left it. */
  pole(o: Loose): boolean { const P = PLACE.pole; o.x = P.x; o.y = P.y; o.z = P.z; o.tilt = P.tilt; o.az = P.az; return true; }

  shot(o: Shot, part: number) {
    if (this.fallen) { this.fallen.shot(o, part); return; }
    const f = this.f - 1 + part, e = lerp(this.wasBent, this.bent, part) * 100, S = VIGIL, put = (rows: readonly Row[], at: number, own = 0) => { along(rows, at, Q); [o.x, o.y, o.z, o.ax, o.ay, o.az, o.fov] = Q as [number, number, number, number, number, number, number]; o.own = own; }, own = smooth(0, 1, lerp(this.before, this.mine, part)), first = this.part === 'walk' && f < 30 && !this.touched;
    if (this.part === 'wake' || first) put(SHOTS.wake, first ? S.wake : f, own); else if (this.part === 'walk' || this.part === 'near' || this.part === 'hold') put(SHOTS.hold, e, own);
    else put(SHOTS.up, this.part === 'catch' ? f : this.part === 'choose' && !this.skipped ? S.run + S.look + Math.min(f, 200) : 860);
    // The camera was a little behind the flame. It catches up.
    if (this.part === 'catch' && f < 90) { const B = Q.slice(), s = smooth(0, 90, f); along(SHOTS.hold, e, Q); [o.x, o.y, o.z, o.ax, o.ay, o.az, o.fov] = Q.map((v, i) => lerp(v, B[i]!, s)) as [number, number, number, number, number, number, number]; }
  }
}
