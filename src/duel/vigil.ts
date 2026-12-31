import { angleDelta, clamp, lerp, smooth, v3, yawOf, type V3 } from '../core/math';
import { LANTERN } from './court';
import type { Act, Cmd, Duel } from './duel';
import type { Loose } from './ending';
import type { Shot } from './entrance';
import { STAND } from './keeper';
import { onBlade, track, type Pose } from './pose';
import { along, type Row } from './summit';
import { READY } from './wick';

export type Light = 'blaze' | 'ember';
/** Frames, at sixty a second. `hold` is how long the flame takes from nothing to full, a little over 14 seconds. */
export const VIGIL = {
  still: 236, drop: 44, land: 66, come: 318, arrive: 150, sit: 176, sat: 262, near: 1.35, hold: 864, sink: 2600, grace: 16, touch: 34, bye: 360, says: 58, run: 118, look: 250, shut: 300, black: 60, away: 18,
  word: 13, comma: 16, dots: 36, rest: 44,
} as const;
/** What he says, and how full the flame is when he says it. Nobody explains any of it. */
export const LINES = [[0.25, 'Every night, I came up here.'], [0.5, 'I thought, if it stays dark... he can sleep.'], [0.75, 'You were such a small light.'], [1, 'Goodnight, Wick.']] as const;

const AZ = Math.atan2(LANTERN.x, LANTERN.z), U = { x: Math.sin(AZ), z: Math.cos(AZ) };
/** The way everything here is measured: `r` metres from the middle of the court towards the lamp, `l` metres to the left of that. */
export const spot = (r: number, l: number, y = 0): V3 => ({ x: U.x * r + U.z * l, y, z: U.z * r - U.x * l });
/** A dish of oil on a stand at the edge of the stone. What burns in it runs up a cord to the lamp. */
export const DISH = { r: 8.78, l: 0, y: 0.6, yaw: AZ } as const;
const PAW = spot(DISH.r - 0.15, 0.1, DISH.y + 0.03), HERE = spot(8.33, -0.02), SEAT = { ...spot(8.22, 0.74), yaw: AZ - 0.72 }, START = spot(3.5, 0.45), FROM = spot(5.9, 1.55);
const bend = (r: number, l: number, y: number) => { const p = spot(r, l, y); return [p.x, p.y, p.z] as const; };

/** Which numbers put this body's hand on a place in the world. */
const reach = (at: { x: number; z: number; yaw: number }, to: V3, px: number, py: number, pz: number) => { const dx = to.x - at.x, dz = to.z - at.z, s = Math.sin(at.yaw), c = Math.cos(at.yaw), x = c * dx - s * dz - px, z = s * dx + c * dz - pz; return { a: Math.atan2(x, z), r: Math.hypot(x, z), y: to.y - py }; };
const on = (() => { const h = reach({ ...HERE, yaw: AZ }, PAW, 0, -0.02, 0); return { la: h.a, lr: h.r, ly: h.y }; })();
const CALM: Partial<Pose> = { ...READY, two: 0, twist: 0, hy: 0, ga: -0.9, gy: 0.36, gr: 0.33, be: -0.4, ba: -0.2, la: 0.75, ly: 0.36, lr: 0.28 };
/** He looks where he likes, but his paw stays where it is. */
const CAT = {
  after: { ...CALM, hx: -0.2, ear: 0.1 }, see: { ...CALM, hx: -0.16, ear: -0.2 }, paw: { ...CALM, py: -0.02, lean: 0.12, hx: 0.12, ear: -0.1, ...on }, him: { ...CALM, py: -0.02, lean: 0.06, hx: -0.08, hy: 0.85, ear: 0.2, ...on }, up: { ...CALM, py: 0, lean: -0.06, hx: -0.5, ear: -0.5 }, set: { ...CALM, py: -0.02, lean: 0.16, hx: -0.2, ...on },
};
const SIT: Partial<Pose> = { ...STAND, py: -0.68, pz: -0.04, lean: 0.26, twist: 0, tip: 0, hx: 0.34, hy: 0, ga: -0.5, gy: 1.02, gr: 0.42, ba: 0, be: 1.5, la: 0.5, ly: 0.98, lr: 0.42, two: 0, flx: 0.2, flz: 0.56, frx: -0.16, frz: 0.5 };
const OVER = (() => { const p = { ...PAW, y: PAW.y + 0.075 }, h = reach(SEAT, p, 0, SIT.py!, SIT.pz!); return { ga: h.a, gr: h.r, gy: h.y }; })();
/** Which way his head turns to look at the cat. */ const AT_HIM = clamp(angleDelta(SEAT.yaw, yawOf(HERE.x - SEAT.x, HERE.z - SEAT.z)), -1.2, 1.2);
const HIM = {
  /** Struck, and he does not fall. The pole slides out of his hand by itself. */
  still: track(STAND, [{ f: 12, p: { ...STAND, pz: -0.14, py: 0, lean: -0.24, twist: 0, hx: 0.3, hy: 0, ga: -0.8, gy: 1.05, gr: 0.44, be: 0.5, ba: -0.3, la: 1.0, ly: 1.05, lr: 0.42, frz: -0.34 } }, { f: 44, e: 'io', p: { pz: -0.04, lean: 0.16, hx: 0.24, ga: -0.55, gy: 0.86, gr: 0.34, be: 1.1, la: 0.55, ly: 0.84, lr: 0.32 } }, { f: 110, e: 'io', p: { lean: 0.24, hx: 0.5, tip: 0.05 } }, { f: 180, e: 'io', p: { hx: 0.3, tip: 0, lean: 0.2 } }]),
  come: { ...STAND, py: -0.03, lean: 0.3, twist: 0, hx: 0.16, hy: 0, ga: -0.5, gy: 0.82, gr: 0.28, ba: 0, be: 1.5, la: 0.5, ly: 0.82, lr: 0.28, two: 0 } as Pose,
  /** One hand on the stand, a rest halfway, and then all the way down. */
  sit: track(STAND, [{ f: 26, e: 'io', p: { ...STAND, py: -0.04, lean: 0.3, twist: 0, hx: 0.3, hy: 0, ga: OVER.ga, gy: 0.86, gr: OVER.gr, ba: 0, be: 1.5, la: 0.5, ly: 0.8, lr: 0.3, two: 0, flx: 0.2, flz: 0.3, frx: -0.16, frz: 0.24 } }, { f: 58, e: 'io', p: { py: -0.34, lean: 0.52, hx: 0.2, gy: 0.98 } }, { f: 70, e: 'io', p: { py: -0.36 } }, { f: 104, e: 'in', p: { ...SIT, lean: 0.42, ga: OVER.ga } }, { f: 140, e: 'io', p: SIT }]),
  idle: SIT, over: { ...SIT, ...OVER, lean: 0.3, hx: 0.3, hy: AT_HIM * 0.4 }, bow: { ...SIT, ...OVER, lean: 0.36, hx: 0.52, hy: 0.1 }, look: { ...SIT, ...OVER, lean: 0.22, hx: 0.12, hy: AT_HIM },
  /** The player has let go, and for a moment he thinks it is over. */ hope: { ...SIT, lean: 0.1, hx: -0.08, hy: AT_HIM * 0.7, ga: -0.35, gy: 1.06, gr: 0.4 }, bye: { ...SIT, lean: 0.24, hx: 0.16, hy: AT_HIM * 0.9 }, lamp: { ...SIT, lean: 0, hx: -0.42, hy: 0.6 }, last: { ...SIT, lean: 0.34, hx: 0.56, hy: 0.1 },
};
const to = (p: Partial<Pose>, f: number) => track(STAND, [{ f, e: 'io', p }]), cat = (p: Partial<Pose>, f: number) => track(READY, [{ f, e: 'io', p: { ...READY, ...p } }]);

const row = (f: number, [r, l, y]: readonly [number, number, number], [ar, al, ay]: readonly [number, number, number], fov: number): Row => [f, ...bend(r, l, y), ...bend(ar, al, ay), fov];
/** One slow move for each part of it, and no cuts. */
const SHOTS = {
  come: [row(0, [1.5, -1.3, 0.95], [8.4, 0.5, 1.75], 46), row(150, [2.7, -1.5, 0.9], [8.3, 0.55, 1.2], 42), row(VIGIL.come, [5.3, -1.35, 0.85], [8.4, 0.35, 0.72], 38)],
  /** Not on a clock: this one follows the flame. */
  hold: [row(0, [6.5, 0.5, 1.35], [8.8, 0.2, 0.75], 44), row(9, [7.4, 2.35, 1.25], [8.6, 0.3, 0.72], 44), row(16, [8.6, 2.6, 1.1], [8.45, 0.32, 0.76], 44), row(23, [9.5, 1.85, 1.02], [8.42, 0.32, 0.86], 47), row(60, [9.8, 1.5, 1.0], [8.4, 0.31, 0.86], 45), row(100, [9.95, 1.2, 1.0], [8.4, 0.32, 0.88], 43)],
  up: [row(0, [9.95, 1.2, 1.0], [8.4, 0.32, 0.88], 43), row(205, [9.85, 1.35, 1.0], [8.32, 0.42, 0.92], 41), row(275, [8.5, 2.5, 1.12], [9.2, 0.4, 1.1], 42), row(335, [6.3, 1.4, 1.1], [13, 0.2, 2.4], 48), row(400, [5.3, -0.4, 1.02], [15, 0.1, 3.1], 51), row(520, [4.9, -1.15, 0.95], [16, 0.1, 3.5], 52), row(960, [4.6, -1.0, 0.95], [16, 0.1, 3.6], 52)],
};
const Q: number[] = [], A = v3();

export type VigilPart = 'still' | 'come' | 'walk' | 'near' | 'hold' | 'bye' | 'catch' | 'choose' | 'shut' | 'done';
export type VigilMoment = 'still' | 'drop' | 'cut' | 'sat' | 'spark' | 'touch' | 'breath' | 'sinks' | 'letgo' | 'run' | 'lit' | 'set' | 'over';

/**
 * After the last blow, at the top of the mountain. He sits down, and Wick lights the lamp by keeping a paw on it.
 * Nothing here can be lost and nothing hurries. Like the fight it needs a `Duel` and nothing else.
 */
export class Vigil {
  part: VigilPart = 'still'; f = 0; /** How full the flame is, 0 to 1. */ flame = 0; /** The paw is down and the flame is growing. */ on = false; /** Frames since that last changed. */ since = 0; light: Light | null = null; /** What is pointed at, while the player chooses. */ at: Light | null = null; skipped = false; /** The lamp itself. */ lit = false;
  /** Frames of the story it took. */ held = 0; private line = -1; private said = 0; private bent = 0; private eyes = 0; private readonly from: Loose = { x: 0, y: 0, z: 0, tilt: 0, az: 0 }; private touched = false; private away = 0; private toggled = false; /** Presses so short that somebody may not be able to keep one down. */ taps = 0; private going = 0; /** How far the camera is the player's own, now and a tick ago. It is never handed over in one step. */ private mine = 0; private before = 0;
  constructor(d: Duel, /** The fight was won another day. */ again = false) {
    const w = d.wick, k = d.keeper; d.clear(); d.shots.length = 0; k.fixed = true; w.purr = w.veil = 0;
    if (again) { this.come(d); return; } onBlade(A, k, k.pose, 0); k.play(HIM.still, 1); w.play(cat(CAT.after, 70), 1e9); this.tell(d, 'still', 0, k);
  }
  get done() { return this.part === 'done'; }
  /** The bars are away while the player walks. */ get film() { return this.part !== 'walk' && !this.done; }
  get pace() { return this.part === 'still' ? lerp(0.2, 1, smooth(10, 46, this.f)) : 1; }
  /** Which way the ash goes, and how fast: 1 is down. When nobody holds the light, the world is calm. */
  get ash() { return this.part === 'still' ? lerp(1, 0.4, smooth(0, 60, this.f)) : this.part === 'hold' && this.on ? lerp(0.35, 0.9, this.flame) : this.lit ? 0.7 : 0.22; }
  /** 0 to 1. */
  get dark() { const V = VIGIL; return this.done ? 1 : this.part === 'still' ? smooth(V.still - 30, V.still, this.f) : this.part === 'come' ? 1 - smooth(0, 44, this.f) : this.part === 'shut' ? smooth(V.shut - V.black, V.shut, this.f) : 0; }
  /** How far the shutters stand open. They hang half shut until somebody decides. */
  get shutters() { return this.light ? lerp(0.3, this.light === 'blaze' ? 1 : 0.43, smooth(34, 130, this.done ? 999 : this.f)) : 0.3; }
  /** The size of the lamp's own flame. */ get size() { return this.light ? lerp(1.35, this.light === 'blaze' ? 1.8 : 0.95, smooth(40, 140, this.done ? 999 : this.f)) : 1.35; }
  /** How far up the cord the light has run, or -1. */ get running() { return this.part === 'catch' && this.f < VIGIL.run ? this.f / VIGIL.run : -1; }
  asks(d: Duel): 'lamp' | 'hold' | 'choose' | null { return this.part === 'walk' ? this.near(d) ? 'hold' : 'lamp' : this.part === 'hold' && !this.on && this.since > 24 ? 'hold' : this.part === 'choose' && this.f > 30 ? 'choose' : null; }
  near(d: Duel) { return Math.hypot(d.wick.x - HERE.x, d.wick.z - HERE.z) < VIGIL.near; }
  /** What he is saying, how many of its words are out, and whether he is saying it now. */
  get speech(): { text: string; words: number; on: boolean } | null { if (this.line < 0) return null; const text = LINES[this.line]![1], n = this.out(text); return { text, words: n, on: this.said < this.length(text) && (this.on || this.part === 'bye') }; }
  private costs(text: string) { const slow = this.line === LINES.length - 1 ? 1.8 : 1; return text.split(' ').map((w) => (VIGIL.word + (w.endsWith('...') ? VIGIL.dots : w.endsWith(',') ? VIGIL.comma : 0)) * slow); }
  private length(text: string) { return this.costs(text).reduce((a, b) => a + b, 0) + VIGIL.rest * (this.line === LINES.length - 1 ? 2 : 1); }
  private out(text: string) { let at = 0, n = 0; for (const c of this.costs(text)) { if (this.said < at) break; n++; at += c; } return n; }
  private tell(d: Duel, what: VigilMoment, n = 0, at: { x: number; y?: number; z: number } = spot(DISH.r, 0, DISH.y)) { d.emit({ type: 'vigil', what, n, at: { x: at.x, y: at.y ?? 0, z: at.z } }); }
  private go(p: VigilPart) { this.part = p; this.f = 0; }

  private come(d: Duel) { const w = d.wick, k = d.keeper, S = VIGIL; w.lock = false; w.place(START.x, START.z, AZ); w.play(cat(CAT.see, 40), 1e9); k.place(FROM.x, FROM.z, yawOf(SEAT.x - FROM.x, SEAT.z - FROM.z)); k.play(track(STAND, [{ f: 1, p: HIM.come }, { f: S.come, e: 'lin', p: { ...HIM.come, hx: 0.24 } }]), 1); this.go('come'); this.tell(d, 'cut'); }
  /** Past all of it, except for the one thing only the player can decide. */
  skip(d: Duel) {
    if (this.part === 'choose' || this.part === 'shut' || this.done) return; const w = d.wick, k = d.keeper; this.skipped = true; this.flame = 1; this.on = false; this.line = -1; k.strides = false; k.slideX = k.slideZ = k.slideYaw = 0; w.lock = false;
    w.place(HERE.x, HERE.z, AZ); w.play(cat(CAT.up, 1), 1e9); k.place(SEAT.x, SEAT.z, SEAT.yaw); k.play(to(HIM.last, 1), 1); this.go('choose'); if (!this.lit) { this.lit = true; this.tell(d, 'lit', 1); } this.tell(d, 'cut');
  }
  choose(d: Duel, l: Light) { if (this.part !== 'choose') return; this.light = this.at = l; d.wick.play(track(READY, [{ f: 26, e: 'io', p: { ...READY, ...CAT.set } }, { f: 90, e: 'io', p: { lean: 0.3, py: -0.08 } }, { f: 140, e: 'io', p: { ...READY, ...CAT.up } }]), 1e9); this.go('shut'); }

  tick(d: Duel, c: Cmd): Cmd {
    const f = ++this.f, w = d.wick, k = d.keeper, S = VIGIL, none: Cmd = { ...c, x: 0, z: 0, press: [], hold: [] }, KEYS: readonly Act[] = ['attack', 'heavy', 'parry', 'jump', 'dodge'], pressed = c.press.some((a) => KEYS.includes(a)), kept = !!c.hold?.some((a) => KEYS.includes(a));
    if (pressed && d.tapHold) this.toggled = !this.toggled; const down = d.tapHold ? this.toggled : kept; this.since++; this.before = this.mine; this.mine = clamp(this.mine + (this.part === 'walk' ? 1 / 30 : -1 / 64), 0, 1); if (this.touched) this.bent += clamp((0.23 + 0.77 * this.flame - this.bent) * 0.03, -0.0024, 0.0024);
    // Left alone, the flame sinks, wherever he is. It never quite goes out.
    if (this.part === 'walk' || (this.part === 'hold' && !this.on && this.since > S.grace)) this.flame = Math.max(this.touched ? 0.03 : 0, this.flame - 1 / S.sink);
    switch (this.part) {
      case 'still':
        k.slideX = k.slideZ = 0; if (f === S.drop) { onBlade(A, k, k.pose, 0); Object.assign(this.from, { x: A.x, y: A.y, z: A.z, tilt: Math.PI / 2 - k.pose.be, az: k.yaw + k.pose.ba }); } if (f === S.land) this.tell(d, 'drop', 0, this.from); if (f >= S.still) this.come(d); return none;
      case 'come': {
        k.strides = f <= S.arrive + 4; if (f <= S.arrive) { const e = (q: number) => { const s = q / S.arrive; return lerp(s, 1 - (1 - s) ** 2, 0.7); }, g = e(f) - e(f - 1); k.slideX = (SEAT.x - FROM.x) * g; k.slideZ = (SEAT.z - FROM.z) * g; }
        if (f > S.arrive - 34 && f <= S.sit) k.slideYaw = angleDelta(k.yaw, SEAT.yaw) / Math.max(1, S.sit - f + 1); if (f === S.sit - 20) k.play(HIM.sit, 1); if (f === S.sit + 84) this.tell(d, 'sat', 0, k);
        if (f >= S.come) { w.stand(); this.toggled = false; this.go('walk'); } return none;
      }
      case 'walk':
        if (this.near(d) && down) { this.go('near'); this.going = 0; return none; } if (!this.near(d)) this.toggled = false; return { ...c, press: [], hold: [] };
      case 'near': {
        const go = this.approach(w); if (go && this.going++ < 90) return { ...none, ...go }; w.slide(HERE.x, HERE.z, w.yaw); w.play(cat(CAT.paw, 22), 1e9); this.on = down; this.since = 0; this.eyes = 1; this.go('hold'); this.tell(d, 'spark'); return none;
      }
      case 'hold': {
        w.face(w.yaw + angleDelta(w.yaw, AZ) * 0.2); this.touched = true; if (down !== this.on) { if (!down) { if (this.since < 14) this.taps++; else this.taps = 0; } this.on = down; this.since = 0; this.tell(d, down ? 'spark' : 'sinks', Math.round(this.flame * 100)); }
        if (this.on) { this.held++; this.away = 0; this.flame = Math.min(1, this.flame + 1 / S.hold); this.speak(d); if (this.since === S.touch) { this.tell(d, 'touch'); w.play(cat(CAT.paw, 40), 1e9); } this.mind(d, this.flame >= 1 ? 9 : this.since < S.touch ? this.eyes : this.said > 0 && this.line === 1 ? 3 : this.line === 2 ? 4 : 2); if (this.flame >= 1) { this.go('bye'); this.on = false; this.tell(d, 'letgo'); k.play(to(HIM.bye, 70)); w.play(cat(CAT.him, 60), 1e9); } return none; }
        if (this.since === 30) { this.mind(d, 5); w.play(cat(CAT.him, 60), 1e9); }
        // Nobody is keeping him here.
        this.away = Math.hypot(c.x, c.z) > 0.5 ? this.away + 1 : 0; if (this.away > S.away) { this.away = 0; w.stand(); this.go('walk'); } return none;
      }
      case 'bye': if (f === S.says) { this.line = LINES.length - 1; this.said = 0; this.tell(d, 'breath', this.line, k); } if (f > S.says) this.said++; if (f === 236) { k.play(to(HIM.lamp, 80)); w.play(cat(CAT.up, 90), 1e9); } if (f >= S.bye) { this.go('catch'); this.line = -1; this.tell(d, 'run'); } return none;
      case 'catch': if (f === S.run) { this.lit = true; this.tell(d, 'lit', 0, { ...LANTERN, y: 4 }); } if (f === S.run + 150) k.play(to(HIM.last, 110)); if (f >= S.run + S.look) this.go('choose'); return none;
      case 'choose': {
        // Nothing is chosen until the player has pointed at one, so a finger still down from before cannot decide it.
        const x = c.side ?? 0; if (x < -0.45) this.at = 'blaze'; else if (x > 0.45) this.at = 'ember'; if (f > 30 && pressed && this.at) this.choose(d, this.at); return none;
      }
      case 'shut': if (f === 34) this.tell(d, 'set', this.light === 'blaze' ? 1 : 0, { ...LANTERN, y: 3 }); if (f >= S.shut) { this.go('done'); this.tell(d, 'over'); } return none;
      default: return none;
    }
  }
  /** A line begins when the flame is full enough for it, and only goes on while the light is held. It never starts again. */
  private speak(d: Duel) {
    if (this.line >= 0 && this.said < this.length(LINES[this.line]![1])) { this.said++; return; } const n = this.line + 1; if (n < LINES.length - 1 && this.flame >= LINES[n]![0]) { this.line = n; this.said = 1; this.tell(d, 'breath', n, d.keeper); }
  }
  /** Where he is looking, and where his hand is. Each only once until it changes. */
  private mind(d: Duel, n: number) { if (this.eyes === n || n === 9) return; this.eyes = n; const p = { 2: HIM.over, 3: HIM.bow, 4: HIM.look, 5: HIM.hope }[n]; if (p) d.keeper.play(to(p, n === 5 ? 80 : 62)); }
  /** To the dish, and round him if he is in the way. Null when he is there. */
  private approach(w: Duel['wick']): { x: number; z: number } | null {
    const l = (w.x - HERE.x) * U.z - (w.z - HERE.z) * U.x, r = (w.x - HERE.x) * U.x + (w.z - HERE.z) * U.z, by = l > 0.3 && r > -0.95 ? spot(7.15, l > 0.9 ? l * 0.6 : -0.05) : HERE, dx = by.x - w.x, dz = by.z - w.z, h = Math.hypot(dx, dz); if (by === HERE && h < 0.06) return null; const v = by === HERE ? Math.min(0.6, 0.1 + h * 1.4) : 0.6; return { x: (dx / (h || 1)) * v, z: (dz / (h || 1)) * v };
  }

  /** Where the pole is once it has left his hand: it drops, and rolls round its own light end until it stops. */
  pole(o: Loose, part: number): boolean {
    const S = VIGIL, f = this.part === 'still' ? this.f - 1 + part : 999; if (f < S.drop) return false; const a = this.from, s = clamp((f - S.drop) / (S.land - S.drop), 0, 1), hop = f > S.land ? Math.abs(Math.sin((f - S.land) * 0.19)) * 0.1 * Math.exp(-(f - S.land) / 12) : 0, n = clamp((f - S.land) / 150, 0, 1), e = 1 - (1 - n) ** 2.4;
    o.x = a.x; o.z = a.z; o.y = lerp(a.y, 0.05, s * s); o.tilt = lerp(a.tilt, 1.49, s * s) - hop; o.az = a.az + 0.25 * s + 1.75 * e; o.roll = 15 * e; return true;
  }

  shot(o: Shot, part: number, d: Duel) {
    const f = this.f - 1 + part, k = d.keeper, put = (rows: readonly Row[], at: number, own = 0) => { along(rows, at, Q); [o.x, o.y, o.z, o.ax, o.ay, o.az, o.fov] = Q as [number, number, number, number, number, number, number]; o.own = own; }, e = this.bent, own = smooth(0, 1, lerp(this.before, this.mine, part));
    if (this.part === 'still') {
      // Low, from the side the pole will roll to. Then down to where it stops.
      const w = d.wick, ux = k.x - w.x, uz = k.z - w.z, h = Math.hypot(ux, uz) || 1, a = Math.atan2(ux / h, uz / h), go = smooth(0, VIGIL.still, f), q = a + 1.35 - go * 0.35, R = 3.4 - 0.2 * go, x = k.x + Math.sin(q) * R, z = k.z + Math.cos(q) * R, far = Math.hypot(x, z), m = far > 8.3 ? 8.3 / far : 1; o.x = x * m; o.z = z * m; o.y = lerp(0.8, 0.42, go); o.ax = k.x; o.az = k.z; o.ay = lerp(1.25, 1.06, go); o.fov = lerp(46, 45, go); o.own = 0;
    } else if (this.part === 'come') put(SHOTS.come, f, 0);
    else if (this.part === 'walk') { put(f < 30 && !this.touched ? SHOTS.come : SHOTS.hold, f < 30 && !this.touched ? VIGIL.come : e * 100, own); }
    else if (this.part === 'near' || this.part === 'hold') put(SHOTS.hold, e * 100, own);
    else put(SHOTS.up, this.part === 'bye' ? f : this.part === 'catch' ? VIGIL.bye + f : this.part === 'choose' && !this.skipped ? VIGIL.bye + VIGIL.run + VIGIL.look + Math.min(f, 200) : 950);
    // The camera was a little behind the flame. It catches up.
    if (this.part === 'bye' && f < 90) { const B = Q.slice(), s = smooth(0, 90, f); along(SHOTS.hold, e * 100, Q); [o.x, o.y, o.z, o.ax, o.ay, o.az, o.fov] = Q.map((v, i) => lerp(v, B[i]!, s)) as [number, number, number, number, number, number, number]; }
  }
}
