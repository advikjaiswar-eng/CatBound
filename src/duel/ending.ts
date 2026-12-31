import { angleDelta, clamp, lerp, smooth, v3, type V3 } from '../core/math';
import { WEAPON_IDS, type WeaponId } from '../data/weapons';
import { ARMS } from './arms';
import type { Act, Cmd, Duel } from './duel';
import type { Shot } from './entrance';
import { DOWN, STAND } from './keeper';
import { onBlade, toWorld, track } from './pose';
import { READY } from './wick';

/** Frames, at sixty a second. A part with an `auto` waits for the player, but not for ever. */
export const END = {
  fell: 150, rise: 124, blow: 46, meet: 38, break: 168, mercy: 168, kneel: 84, ring: 64, struck: 24, rest: [60, 104, 150], walk: 110, near: 1.55, moth: 236, letgo: 700, gone: 34, away: 118, flight: 900,
  knocks: [84, 104], ask: 168, still: 760, out: 14, step: 8, last: 190, lights: 16, reach: 1.4,
} as const;
/** What he says on the mountain, and nowhere else: one line for each ring of his bell, and the last with the moth on his hand. Nobody explains any of it. */
export const LINES = ['Every night, I came up here.', 'I thought, if it stays dark... he can sleep.', 'You were such a small light.', 'Goodnight, Wick.'] as const;
/** Frames: for the bell to sound first, for a word, and for the silences after a comma, after dots, and after the line. */
export const SAYS = { bell: 26, word: 13, comma: 16, dots: 36, rest: 44, bye: 150, slow: 1.8 } as const;
const costs = (n: number) => LINES[n]!.split(' ').map((w) => (SAYS.word + (w.endsWith('...') ? SAYS.dots : w.endsWith(',') ? SAYS.comma : 0)) * (n === 3 ? SAYS.slow : 1)), lasts = (n: number) => costs(n).reduce((a, b) => a + b, SAYS.rest * (n === 3 ? 2 : 1));
/** Where he makes his last stand, where Wick does, and where the pole ends up in the stone. */
export const PLACE = { him: { x: 0, z: 0.9 }, wick: { x: 0.15, z: -2.7 }, pole: { x: -1.05, z: -0.1, y: 1.0, tilt: 0.17, az: -1.9 } } as const;

const KNEE = DOWN.at(-1)!.p;
/** Up on the pole, hand over hand, and then over his head with it. He is very tired. */
const RISE = track(KNEE, [
  { f: 1, p: { ...KNEE } }, { f: 26, e: 'io', p: { hx: 0.1, lean: 0.6 } }, { f: 58, e: 'io', p: { py: -0.12, lean: 0.42, ga: -0.4, gy: 1.3, be: 1.5, ba: 0, two: 0.8, flz: 0.18, frz: -0.24, frx: -0.2, flx: 0.18 } }, { f: 70, e: 'io', p: { py: -0.18, tip: 0.1 } },
  { f: 104, e: 'io', p: { py: 0.04, lean: -0.24, tip: 0, hx: 0.24, ga: -0.15, gy: 1.98, gr: 0.34, be: 1.95, two: 1 } }, { f: END.rise, e: 'io', p: { lean: -0.28, gy: 2.02 } },
]);
const COMES = track(STAND, [{ f: 12, e: 'io', p: { lean: -0.2, be: 1.7, two: 1, ga: -0.1, gy: 2.0, gr: 0.4 } }, { f: END.blow, e: 'in', p: { py: -0.1, lean: 0.34, hx: 0.05, gy: 1.42, gr: 0.6, be: 0.08 } }]);
/** Struck out of his hands. */
const OPEN = track(STAND, [
  { f: 5, p: { pz: -0.2, py: 0.02, lean: -0.42, hx: 0.3, ga: -1.0, gy: 1.9, gr: 0.6, two: 0, la: 1.0, ly: 1.75, lr: 0.6, frz: -0.42, flz: 0.1 } }, { f: 40, e: 'io', p: { lean: -0.3, gy: 1.7, ly: 1.5 } }, { f: 100, e: 'io', p: { pz: 0, lean: 0.12, hx: 0.3, ga: -0.7, gy: 0.9, gr: 0.36, la: 0.6, ly: 0.86, lr: 0.34 } },
]);
/** An inch from the cat's face, and he cannot. He stands it on the stone and takes his hand away. */
const MERCY = track(STAND, [
  { f: 6, p: { lean: 0.36, gy: 1.42, gr: 0.6, be: 0.1, two: 1, hx: 0.12 } }, { f: 54, e: 'io', p: { hx: 0.4, gy: 1.4 } }, { f: 92, e: 'io', p: { lean: 0.12, hx: 0.34, ga: -0.85, gy: 1.2, gr: 0.62, ba: 0, be: 1.5, two: 0 } }, { f: 104, e: 'in', p: { gy: 1.06 } }, { f: 120, e: 'io', p: {} }, { f: 156, e: 'io', p: { ga: -0.7, gy: 0.9, gr: 0.34, hx: 0.42 } },
]);
const SUNK = { py: -0.6, lean: 0.2, twist: 0, tip: 0, hx: 0.24, hy: 0, ga: -0.5, gy: 0.84, gr: 0.36, ba: 0, be: 1.5, la: 0.45, ly: 0.86, lr: 0.36, two: 0, flx: 0.2, flz: 0.16, frx: -0.2, frz: -0.46 };
const KNEEL = track(STAND, [{ f: 34, e: 'in', p: SUNK }, { f: 40, p: { py: -0.64, lean: 0.32 } }, { f: END.kneel, e: 'io', p: SUNK }]);
/** Each ring lifts his head a little further. */
const HEAR = [0.05, -0.1, -0.28].map((hx, n) => track(STAND, [{ f: 12, p: { ...SUNK, hx: 0.24 - n * 0.14 } }, { f: 60, e: 'io', p: { hx, lean: 0.16 - n * 0.06 } }]));
const OFFER = track(STAND, [{ f: 60, e: 'io', p: { ...SUNK, hx: -0.42, lean: 0.02 } }, { f: 130, e: 'io', p: { la: 0.12, ly: 1.52, lr: 0.56, hx: -0.2 } }, { f: END.moth - 30, e: 'io', p: { hx: 0.12, lean: 0.1 } }]);
const CAT = {
  watch: track(READY, [{ f: 20, e: 'io', p: { ...READY, ear: -0.3 } }, { f: 92, e: 'io', p: { hx: -0.3, py: -0.1, ear: 0.5 } }, { f: END.rise, e: 'io', p: { lean: 0.02, hx: -0.34, py: -0.13 } }]),
  shut: track(READY, [{ f: 8, p: { ...READY, py: -0.16, lean: -0.12, hx: 0.1, ear: 0.9, eye: 0.14 } }, { f: 60, e: 'io', p: { eye: 0.14 } }, { f: 84, e: 'io', p: { eye: 1, hx: -0.34, ear: 0.2, py: -0.06 } }, { f: 140, e: 'io', p: { ...READY, two: 0, ga: -0.9, gy: 0.36, be: -0.4, ba: -0.2, hx: -0.2 } }]),
  see: track(READY, [{ f: 40, e: 'io', p: { ...READY, two: 0, ga: -0.9, gy: 0.36, be: -0.4, ba: -0.2, twist: 0, hy: 0, hx: -0.5, lean: -0.04 } }, { f: 150, e: 'io', p: { hx: -0.2 } }]),
  up: track(READY, [{ f: 60, e: 'io', p: { ...READY, two: 0, ga: -0.9, gy: 0.36, be: -0.4, ba: -0.2, twist: 0, hy: 0, hx: -0.62, lean: -0.1, ear: -0.4 } }]),
};
/** Reaching up to the bell. How far along each weapon it is touched, how steeply that is held, and how thick it is there. */
const TOUCH: Record<WeaponId, readonly [along: number, up: number, thick: number]> = { sword: [1.3, 1.12, 0], hammer: [1.12, 1.2, 0.17], staff: [1.24, 1.15, 0.06], claws: [0.5, 0.9, 0] };
/** The place on the bell's near side that is struck, and the spot to stand on for it: facing the bell, with him just past it. */
export const BELL = (() => { const P = PLACE.pole, d = 1.36, s = Math.sin(P.tilt) * d; return { x: P.x + Math.sin(P.az) * s, y: P.y + Math.cos(P.tilt) * d, z: P.z + Math.cos(P.az) * s - 0.13 }; })();
const TAP = Object.fromEntries(WEAPON_IDS.map((id) => {
  const [along, up, thick] = TOUCH[id], hit = { ...READY, py: 0.05, pz: 0.05, lean: 0.06, twist: 0.1, hx: -0.5, hy: 0, ga: -0.32, gy: 0.98, gr: 0.36, ba: 0.06, be: up, edge: 0.7, two: 0, la: 0.75, ly: 0.5, lr: 0.3, flx: 0.12, flz: 0.14, frx: -0.12, frz: -0.1 }, at = onBlade(v3(), { x: 0, z: 0, yaw: 0 }, hit, along), hop = Math.max(0, BELL.y - at.y);
  const keys = track(READY, [{ f: 13, e: 'io', p: { ...hit, py: -0.1, lean: -0.06, twist: -0.2, ga: -0.6, gy: 0.86, gr: 0.3, be: up + 0.75 } }, { f: END.struck + 1, e: 'in', p: { ...hit, lift: hop > 0.15 ? 1 : 0 } }, { f: END.struck + 6, p: { be: up + 0.16, gy: 0.94 } }, { f: END.struck + 14, e: 'io', p: { lift: 0, py: 0, be: up + 0.3, hx: -0.55 } }, { f: END.ring, e: 'io', p: { ...ARMS[id].ready, two: 0, twist: 0, hy: 0, be: -0.2, ba: -0.2, ga: -0.9, gy: 0.4, hx: -0.4, lift: 0 } }]);
  return [id, { keys, hop, x: BELL.x - at.x, z: BELL.z - at.z - thick }];
})) as Record<WeaponId, { keys: ReturnType<typeof track>; hop: number; x: number; z: number }>;
/** Where he stands to ring it with this in his hand. */
export const spot = (id: WeaponId): { x: number; z: number } => TAP[id];
const SAD = { ...READY, two: 0, twist: 0, hy: 0, ga: -0.55, gy: 0.44, gr: 0.36, ba: 0, be: -0.62, lean: 0.14, hx: 0.36, ear: 0.6, la: 0.4, ly: 0.3, lr: 0.26 }, beat = (f: number) => [{ f: f - 9, e: 'io' as const, p: { gy: 0.62, hx: 0.3 } }, { f, e: 'in' as const, p: { gy: 0.44, hx: 0.38 } }];
const LONE = track(READY, [{ f: 1, p: SAD }, ...END.knocks.flatMap(beat), { f: 132, e: 'io', p: { gy: 0.62, hx: 0.42, eye: 0.6 } }]), ONCE = track(SAD, [{ f: 12, e: 'in', p: { ...SAD, eye: 0.6 } }, { f: 70, e: 'io', p: { eye: 0.14 } }, { f: 120, e: 'io', p: { hx: 0.44 } }]);

export type Part = 'fell' | 'rise' | 'blow' | 'break' | 'mercy' | 'kneel' | 'bell' | 'moth' | 'away' | 'flight' | 'alone' | 'last' | 'done';
/** What it tells whoever draws it and plays it. `cut`: both of them are somewhere else now. */
export type Moment = 'fell' | 'cut' | 'gather' | 'break' | 'mercy' | 'stuck' | 'knees' | 'bell' | 'moth' | 'lands' | 'gone' | 'light' | 'far' | 'knock' | 'out' | 'over' | /** The player let him go. */ 'letgo' | /** The cat by himself. */ 'dusk' | /** The last knock, or the wait for it is over. */ 'last';
type Six = readonly [number, number, number, number, number, number];
const move = (o: Shot, k: number, a: Six, b: Six, fov: number, fov2 = fov) => { const e = clamp(k, 0, 1); o.x = lerp(a[0], b[0], e); o.y = lerp(a[1], b[1], e); o.z = lerp(a[2], b[2], e); o.ax = lerp(a[3], b[3], e); o.ay = lerp(a[4], b[4], e); o.az = lerp(a[5], b[5], e); o.fov = lerp(fov, fov2, e); o.own = 0; };
const io = (a: number, b: number, f: number) => smooth(a, b, f), A = v3(), B = v3();

/** Up out of the court in wide turns, and then away over the lantern to where the sun has gone. */
const WAY = Math.atan2(7.3, 17.8), TURNS = 18.9;
export const way = (at: number, out: V3): V3 => {
  const s = Math.max(0, at);
  const a = 0.3 + s * TURNS, r = 0.4 + 5.4 * smooth(0, 0.22, s), q = smooth(0.58, 0.86, s), g = Math.max(0, s - 0.55) * 170; out.x = lerp(Math.sin(a) * r, Math.sin(WAY) * g, q); out.z = lerp(0.6 + Math.cos(a) * r, 0.6 + Math.cos(WAY) * g, q); out.y = 1.9 + 21 * s ** 1.25 + 5 * q; return out;
};
/** The lights that have come loose from the candles: how far along each one hangs, and how far off to the side. */
export const LIGHTS = Array.from({ length: END.lights }, (_, i) => ({ s: 0.085 + i * 0.043, x: Math.sin(i * 1.9 + 0.4) * 1.7, y: Math.cos(i * 1.35) * 1.05 }));
/** `x` to the right of the way and `y` above it, as somebody flying along it sees them. */
export const beside = (s: number, x: number, y: number, out: V3): V3 => { way(s, out); way(s + 0.004, B); const dx = B.x - out.x, dz = B.z - out.z, h = Math.hypot(dx, dz) || 1; out.x -= (dz / h) * x; out.z += (dx / h) * x; out.y += y; return out; };

export interface Loose { x: number; y: number; z: number; tilt: number; az: number; /** Turned round its own length. */ roll?: number }

/**
 * How he dies, from chapters 9 and 10 of docs/story/CHAPTERS.md: neither of them wants to fight, Wick rings his bell, and one moth comes
 * and carries him away. Nobody says a word. Like the entrance it needs a `Duel` and nothing else, and runs on the fight's own ticks.
 */
export class Ending {
  part: Part = 'fell'; f = 0; /** Times the bell has been rung. */ rung = 0; private quiet = 0; private hush = 0; private line = -1; private said = 0; private hit = -999; /** Frames of walking to the spot. 0 is not walking. */ private going = 0; /** Lights caught. */ readonly caught: boolean[] = LIGHTS.map(() => false); /** The player struck the last blow aside, or let it come. */ parried = false; /** The third knock was given. */ answered = false; skipped = false; /** The blade is up for the last blow. It can go up at any time, and he comes down on it. */ private guard = false;
  /** Where the moth has been steered, off its way. */ ox = 0; oy = 0; private pox = 0; private poy = 0; private vx = 0; private vy = 0; private at: V3 = v3(); private readonly from: Loose = { x: 0, y: 0, z: 0, tilt: 0, az: 0 }; private readonly side: { x: number; z: number; ux: number; uz: number; kx: number; kz: number };
  constructor(d: Duel) {
    const w = d.wick, k = d.keeper, dx = k.x - w.x, dz = k.z - w.z, h = Math.hypot(dx, dz) || 1, q = (k.x * -dz + k.z * dx) > 0 ? -1 : 1; d.clear(); k.fixed = true; k.play(DOWN, 1);
    this.side = { x: (-dz / h) * q, z: (dx / h) * q, ux: dx / h, uz: dz / h, kx: k.x, kz: k.z }; this.tell(d, 'fell', 0, k);
  }
  get done() { return this.part === 'done'; }
  /** The player is moving the moth and not the cat. */ get flying() { return this.part === 'flight'; }
  /** He is not there any more. Only what he wore. */ get gone() { return (this.part === 'away' && this.f >= END.gone) || this.after; } private get after() { return this.part === 'flight' || this.part === 'alone' || this.part === 'last' || this.done; }
  /** The bars at the top and the bottom are away while the player walks. */ get film() { return this.part !== 'bell' && !this.done; }
  /** How fast time goes. */
  get pace() { const f = this.f; return this.part === 'fell' ? lerp(0.22, 1, io(10, 40, f)) : this.part === 'blow' ? this.guard ? 1 : 0.3 : this.part === 'break' ? f < 9 ? 0.16 : lerp(0.35, 1, io(9, 40, f)) : 1; }
  /** Which way the ash goes, and how fast: 1 is down. */
  get ash() { return this.part === 'bell' ? [1, 0.12, -1.2, -3][this.rung]! : this.part === 'moth' || this.part === 'away' ? -3 : this.part === 'flight' ? -4 : this.after ? 0.5 : 1; }
  /** 0 to 1. */
  get dark() { return this.done ? 0.86 : this.part === 'last' ? 0.86 * io(96, END.last, this.f) : this.part === 'alone' ? 1 - io(0, 34, this.f) : this.part === 'flight' ? io(END.flight - 34, END.flight, this.f) : this.part === 'rise' ? 1 - io(0, 16, this.f) : this.part === 'fell' ? io(END.fell - 16, END.fell, this.f) : 0; }
  /** What he is saying, how many of its words are out, and whether he is saying it now. */
  get speech(): { text: string; words: number; on: boolean } | null { if (this.line < 0) return null; let at = 0, n = 0; for (const c of costs(this.line)) { if (this.said <= at) break; n++; at += c; } return { text: LINES[this.line]!, words: n, on: this.said > 0 && this.said < lasts(this.line) && (this.part === 'bell' || this.part === 'moth') }; }
  /** What the player can do now, if it is anything. */
  asks(d: Duel): 'parry' | 'walk' | 'ring' | 'letgo' | 'steer' | 'knock' | null {
    const f = this.f; return this.part === 'blow' ? this.guard ? null : 'parry' : this.part === 'bell' ? this.rung > 2 || this.quiet > 0 || this.going > 0 || d.wick.state === 'scene' ? null : this.near(d) ? 'ring' : 'walk' : this.part === 'moth' ? f > END.moth && !this.speech?.on ? 'letgo' : null : this.part === 'flight' ? f < 260 ? 'steer' : null : this.part === 'alone' ? f > END.ask ? 'knock' : null : null;
  }
  near(d: Duel) { return Math.hypot(d.wick.x - PLACE.pole.x, d.wick.z - PLACE.pole.z) < END.near; }
  private tell(d: Duel, what: Moment, n = 0, at: { x: number; y?: number; z: number } = PLACE.him) { d.emit({ type: 'end', what, n, at: { x: at.x, y: at.y ?? 0, z: at.z } }); }
  private go(p: Part) { this.part = p; this.f = 0; }
  /** Straight to the last of it. */
  skip(d: Duel) { if (this.done) return; const w = d.wick, k = d.keeper; this.skipped = true; k.fixed = true; k.place(PLACE.him.x, PLACE.him.z, Math.PI); k.play(KNEEL, 1); w.place(-0.1, -0.35, 0); w.play(ONCE, 1e9); this.at = this.hand(d); this.go('done'); this.tell(d, 'cut'); this.tell(d, 'over'); }
  private hand(d: Duel): V3 { const k = d.keeper, p = k.pose; return toWorld(v3(), k, p.px + Math.sin(p.la) * p.lr, p.py + p.ly + 0.1, p.pz + Math.cos(p.la) * p.lr); }

  tick(d: Duel, c: Cmd): Cmd {
    const f = ++this.f, w = d.wick, k = d.keeper, none: Cmd = { ...c, x: 0, z: 0, press: [], hold: [] }, hit = c.press.some((a: Act) => a === 'attack' || a === 'heavy'), any = hit || c.press.some((a) => a === 'parry' || a === 'jump' || a === 'dodge'); this.pox = this.ox; this.poy = this.oy; if (this.line >= 0) this.said++;
    switch (this.part) {
      case 'fell': if (f >= END.fell) { w.lock = true; w.place(PLACE.wick.x, PLACE.wick.z, 0); k.place(PLACE.him.x, PLACE.him.z, Math.PI); k.play(RISE, 1); w.play(CAT.watch, 1e9); this.go('rise'); this.tell(d, 'cut'); } /* He backs away from what he has done. */ if (f > 16 && f < 76 && Math.hypot(w.x - k.x, w.z - k.z) < 3) return { ...none, x: -this.side.ux * 0.8, z: -this.side.uz * 0.8 }; return none;
      case 'rise': k.slideZ = f > 58 ? -0.022 : 0; if (f % 9 === 1 && f < 108) this.tell(d, 'gather', Math.floor(f / 9), k); if (f >= END.rise) { k.play(COMES, 12); this.go('blow'); } return none;
      case 'blow': {
        k.slideZ = -0.012; if (!this.guard && f < END.blow && (hit || c.press.includes('parry'))) { this.guard = true; w.play(w.arm.parry[w.side]!.slice(0, 1), 1e9); } const hits = this.guard && f >= END.meet; if (!hits && f < END.blow) return none;
        this.parried = hits; onBlade(A, k, k.pose, 0); Object.assign(this.from, { x: A.x, y: A.y, z: A.z, tilt: Math.PI / 2 - k.pose.be, az: k.yaw + k.pose.ba });
        if (hits) { onBlade(A, k, k.pose, 1.3); w.play(w.arm.deflect[w.side] ?? w.arm.parry[0]!, 1e9); k.play(OPEN, 1); this.go('break'); this.tell(d, 'break', 0, { x: w.x, y: 1.0, z: w.z + 0.55 }); } else { w.play(CAT.shut, 1e9); k.play(MERCY, 1); this.go('mercy'); this.tell(d, 'mercy', 0, k); } return none;
      }
      case 'break': case 'mercy': if (f === this.lands) this.tell(d, 'stuck', this.parried ? 1 : 0, PLACE.pole); if (f > 60) k.slideZ = clamp(PLACE.him.z - k.z, -0.012, 0.012); if (f >= END.break) { k.play(KNEEL, 20); this.go('kneel'); } return none;
      case 'kneel': k.slideZ = clamp(PLACE.him.z - k.z, -0.03, 0.03); if (f === 34) this.tell(d, 'knees', 0, k); if (f >= END.kneel) { w.stand(); this.go('bell'); } return none;
      case 'bell': {
        if (this.quiet > 0 && --this.quiet === 0 && this.rung > 2) { w.place(0.5, -1.5, Math.atan2(k.x - 0.5, k.z + 1.5)); w.play(CAT.see, 1e9); k.play(OFFER, 20); this.go('moth'); this.tell(d, 'cut'); this.tell(d, 'moth'); return none; }
        const T = TAP[w.arm.id]; if (w.state === 'scene') { const n = f - this.hit, up = END.struck; /* He turns to it as the weapon goes up. */ w.face(w.yaw + angleDelta(w.yaw, 0) * (n < 14 ? 0.3 : 1)); w.high = n < up ? T.hop * io(up - 12, up, n) : T.hop * (1 - io(up + 2, up + 16, n)); if (n === END.struck) { this.rung++; this.hush = this.quiet = END.rest[this.rung - 1]!; if (d.summit) { this.line = this.rung - 1; this.said = -SAYS.bell; this.hush = this.quiet = Math.max(this.quiet, SAYS.bell + Math.ceil(lasts(this.line))); } k.play(HEAR[this.rung - 1]!, 10); this.tell(d, 'bell', this.rung, BELL); } return none; }
        if (hit && !this.going && this.quiet <= 0 && this.rung < 3 && this.near(d)) this.going = 1;
        if (this.going) { const go = this.approach(w, T); if (go && this.going++ < END.walk) return { ...none, ...go }; this.going = 0; this.hit = f; w.slide(T.x, T.z, w.yaw); w.play(T.keys, END.ring); return none; } return { ...c, press: [], hold: [] };
      }
      case 'moth': if (d.summit && f === SAYS.bye) { this.line = 3; this.said = 0; } if (f === END.moth - 40) this.tell(d, 'lands', 0, this.hand(d)); if (f > END.moth && (any || f > END.letgo)) { this.at = this.hand(d); w.play(CAT.up, 1e9); this.go('away'); this.tell(d, 'letgo'); } return none;
      case 'away': if (f === END.gone) this.tell(d, 'gone'); if (f >= END.away) this.go('flight'); return none;
      case 'flight': {
        const s = f / END.flight, free = 1 - io(0.76, 0.84, s); this.vx += (c.x * 0.07 - this.vx) * 0.09; this.vy += (c.z * 0.055 - this.vy) * 0.09; this.ox = clamp(this.ox + this.vx, -2.5, 2.5) * lerp(0.95, 1, free); this.oy = clamp(this.oy + this.vy, -1.7, 1.7) * lerp(0.95, 1, free);
        LIGHTS.forEach((l, i) => { if (!this.caught[i] && s >= l.s && s - 1 / END.flight < l.s && Math.hypot(l.x - this.ox, l.y - this.oy) < END.reach) { this.caught[i] = true; this.tell(d, 'light', this.count - 1, beside(l.s, l.x, l.y, v3())); } });
        if (f === Math.round(END.flight * 0.86)) this.tell(d, 'far'); if (f >= END.flight) { w.place(-0.1, -0.35, 0); w.play(LONE, 1e9); this.go('alone'); this.tell(d, 'cut'); this.tell(d, 'dusk'); } return none;
      }
      case 'alone': { const n = (END.knocks as readonly number[]).indexOf(f); if (n >= 0) this.tell(d, 'knock', n, w); if (f > END.ask && (any || f > END.still)) { this.answered = any; w.play(ONCE, 1e9); this.go('last'); this.tell(d, 'last'); } return none; }
      case 'last': if (f === 12 && this.answered) this.tell(d, 'knock', 2, w); if (f >= END.out + 24 && (f - END.out - 24) % END.step === 0 && f < END.out + 24 + 12 * END.step) this.tell(d, 'out', (f - END.out - 24) / END.step); if (f >= END.last) { this.go('done'); this.tell(d, 'over'); } return none;
      default: return none;
    }
  }
  /** The way to the spot, round the pole and not through it or him. Null when he is there. */
  private approach(w: Duel['wick'], to: { x: number; z: number }): { x: number; z: number } | null {
    const P = PLACE.pole, dx = to.x - w.x, dz = to.z - w.z, h = Math.hypot(dx, dz); if (h < 0.07) return null;
    const a = Math.atan2(w.x - P.x, w.z - P.z), b = Math.atan2(to.x - P.x, to.z - P.z), him = Math.atan2(PLACE.him.x - P.x, PLACE.him.z - P.z), turn = angleDelta(a, b);
    if (Math.abs(turn) > 0.9) { /* Round it, on the side he is not on. */ const off = angleDelta(a, him), way = Math.sign(off) === Math.sign(turn) && Math.abs(off) < Math.abs(turn) ? -Math.sign(turn) : Math.sign(turn), q = a + way * 0.5, r = 0.95, x = P.x + Math.sin(q) * r - w.x, z = P.z + Math.cos(q) * r - w.z, l = Math.hypot(x, z) || 1; return { x: (x / l) * 0.62, z: (z / l) * 0.62 }; }
    const v = Math.min(0.62, 0.12 + h * 1.4); return { x: (dx / h) * v, z: (dz / h) * v };
  }
  get count() { return this.caught.filter(Boolean).length; }
  private readonly lands = 104;

  /** Where the pole is once he has let go of it. */
  pole(o: Loose, part: number): boolean {
    const P = PLACE.pole, f = this.f - 1 + part, a = this.from; if (this.part === 'fell' || this.part === 'rise' || this.part === 'blow') return false; if (this.part === 'mercy' && f < this.lands) return false; o.x = P.x; o.y = P.y; o.z = P.z; o.tilt = P.tilt; o.az = P.az;
    if (this.part === 'break' && f < this.lands) { const s = clamp(f / this.lands, 0, 1), up = 4 * s * (1 - s); o.x = lerp(a.x, P.x, s); o.z = lerp(a.z, P.z, s) ; o.y = lerp(a.y, P.y, s) + 7.4 * up; o.tilt = lerp(a.tilt - Math.PI * 14, P.tilt, 1 - (1 - s) ** 1.25); o.az = P.az; }
    else if (this.part === 'break' || this.part === 'mercy') { const n = f - this.lands; o.tilt += 0.1 * Math.sin(n * 0.9) * Math.exp(-n / 14); if (this.part === 'mercy') o.tilt = lerp(0.02, o.tilt, io(0, 14, n)); }
    else if (this.part === 'bell') { const n = f - this.hit - END.struck; if (n > 0) o.tilt += 0.09 * Math.sin(n * 0.42) * Math.exp(-n / 26); } return true;
  }

  /** Where the moth is, and how big. False before it comes and after it is out of sight. */
  moth(o: V3, part: number, d: Duel): boolean {
    const f = this.f - 1 + part; if (this.part === 'moth') { const h = this.hand(d), s = io(8, END.moth - 40, f), a = 1.1 + (1 - s) * 7.5, r = 5.5 * (1 - s) ** 1.2; o.x = h.x + Math.sin(a) * r; o.z = h.z + Math.cos(a) * r; o.y = h.y + 10 * (1 - s) ** 1.4 + Math.sin(f * 0.12) * 0.12 * (1 - s); return true; }
    if (this.part === 'away') { const s = io(10, END.away, f); way(0, A); o.x = lerp(this.at.x, A.x, s); o.y = lerp(this.at.y, A.y, s) + Math.sin(s * Math.PI) * 0.2; o.z = lerp(this.at.z, A.z, s); return true; }
    if (this.part === 'flight') { beside(f / END.flight, lerp(this.pox, this.ox, part), lerp(this.poy, this.oy, part) + Math.sin(f * 0.13) * 0.07, o); return true; } return false;
  }

  shot(o: Shot, part: number, d: Duel) {
    const f = this.f - 1 + part, w = d.wick, k = d.keeper, kz = lerp(k.pz, k.z, part), s = (a: number, b: number) => (f - a) / (b - a), q = this.side, L = PLACE.pole;
    if (this.part === 'fell') {
      // From beside the two of them, low, going round as he folds up. Never out through the arches.
      const put = (r: number, on: number, y: number): Six => { let x = q.kx + q.x * r + q.ux * on, z = q.kz + q.z * r + q.uz * on; const h = Math.hypot(x, z), e = h > 8.3 ? 8.3 / h : 1; x *= e; z *= e; return [x, y, z, q.kx, 1.15, q.kz]; }; move(o, io(0, END.fell, f), put(3.0, -1.3, 0.75), put(3.0, 0.5, 0.55), 46, 38); o.ay -= 0.35 * io(10, 60, f);
    } else if (this.part === 'rise') { if (f < 62) move(o, s(0, 62), [1.5, 0.42, -1.1, 0, 0.95, 0.9], [1.25, 0.4, -0.9, 0, 1.15, 0.9], 40, 38); else move(o, io(62, END.rise, f), [-1.5, 0.34, -3.5, 0.15, 1.3, kz], [-1.3, 0.26, -3.1, 0.1, 1.75, kz], 44, 50); }
    else if (this.part === 'blow') move(o, s(0, END.blow), [4.3, 0.8, -1.6, 0, 1.35, -0.8], [3.7, 0.8, -1.5, 0.05, 1.2, -1.0], 44, 42);
    else if (this.part === 'break') {
      if (f < 24) move(o, s(0, 24), [3.7, 0.8, -1.5, 0.05, 1.2, -1.0], [4.1, 0.6, -2.0, 0, 1.3, -1.0], 42, 50);
      else if (f < 96) { this.pole(P, part); move(o, s(24, 96), [1.2, 0.35, -7.6, P.x, P.y, P.z], [0.6, 0.35, -6.6, P.x, P.y, P.z], 38, 28); } else move(o, io(96, END.break, f), [-2.9, 0.4, -2.6, L.x + 0.3, 1.05, L.z + 0.2], [-2.5, 0.5, -2.9, 0, 1.0, 0.5], 42, 40);
    } else if (this.part === 'mercy') { if (f < 78) move(o, io(0, 78, f), [3.7, 0.8, -1.5, 0.05, 1.2, -1.0], [3.3, 0.95, -1.7, 0, 1.2, -1.25], 42, 40); else move(o, io(78, END.mercy, f), [-2.9, 0.4, -2.6, L.x + 0.3, 1.15, L.z + 0.3], [-2.5, 0.5, -2.9, 0, 1.0, 0.5], 42, 40); }
    else if (this.part === 'kneel') { move(o, io(0, 50, f), [-2.5, 0.5, -2.9, 0, 1.0, 0.5], [-2.2, 0.62, -3.3, 0, 0.9, 0.6], 40, 44); o.own = io(30, END.kneel, f); }
    else if (this.part === 'bell') {
      const n = f - this.hit, /* While he is speaking the camera stays with him. */ late = d.summit ? Math.max(58, END.struck + this.hush - 40) : 58; if (this.rung === 3 && n > 44) move(o, io(44, 172, n), [0, 17, -6.5, 0, 0, 0.4], [0, 21, -5.5, 0, 0, 0], 48, 46);
      else { move(o, 0, [L.x + 2.5, 0.75, L.z - 2.3, L.x + 0.05, 1.38, L.z], [0, 0, 0, 0, 0, 0], 46); const at = this.rung > 0 || n < 200 ? io(0, 14, n) * (this.rung < 3 ? 1 - io(late, late + 28, n) : 1) : 0; o.own = 1 - at; }
    } else if (this.part === 'moth') {
      if (f < 112) { this.moth(A, part, d); move(o, s(0, 112), [-1.3, 0.55, -2.0, A.x, A.y, A.z], [-1.1, 0.6, -1.7, A.x * 0.6, lerp(A.y, 1.5, 0.35), A.z * 0.6 + 0.3], 50, 44); } else move(o, io(112, END.moth + 60, f), [1.45, 1.05, -0.75, 0, 1.05, 0.55], [1.3, 1.05, -0.7, 0.02, 1.02, 0.55], 40, 36);
    } else if (this.part === 'away') { this.moth(A, part, d); const e = io(0, 62, f), g = io(30, END.away, f) * 0.55; move(o, e, [1.3, 1.05, -0.7, 0.02, 1.02, 0.55], [2.3, 1.15, -2.4, lerp(0.02, A.x, g), lerp(0.85, A.y, g), lerp(0.7, A.z, g)], 36, 46); }
    else if (this.part === 'flight') {
      const t = f / END.flight, hold = Math.min(t, 0.865), back = hold - lerp(0.05, 0.036, io(0.1, 0.7, t)), x = lerp(this.pox, this.ox, part), y = lerp(this.poy, this.oy, part); if (back < 0) { way(0, A); way(0.02, B); const h = Math.hypot(B.x - A.x, B.z - A.z) || 1, r = (-back / 0.05) * 3; A.x -= ((B.x - A.x) / h) * r; A.z -= ((B.z - A.z) / h) * r; } else beside(back, x * 0.55, 0, A); o.x = A.x; o.y = A.y + 0.75 + y * 0.5; o.z = A.z;
      if (t < 0.865) { const E = v3(); this.moth(E, part, d); beside(t + 0.022, x * 0.6, y * 0.55 - 0.1, B); const e = 1 - 0.75 * io(0.55, 0.8, t) ; B.x = lerp(B.x, E.x, e * 0.8); B.y = lerp(B.y, E.y + 0.35, e * 0.8); B.z = lerp(B.z, E.z, e * 0.8); } else { beside(0.887, x * 0.6, y * 0.55 - 0.1, B); const E = v3(); this.moth(E, part, d); const e = io(0.865, 0.93, t); B.x = lerp(B.x, E.x, e); B.y = lerp(B.y, E.y, e); B.z = lerp(B.z, E.z, e); } o.ax = B.x; o.ay = B.y; o.az = B.z; o.fov = 58; o.own = 0;
    } else if (this.part === 'alone') { if (f < 128) move(o, s(0, 128), [0.95, 0.5, 2.55, -0.12, 0.5, -0.2], [0.8, 0.48, 2.3, -0.12, 0.52, -0.2], 38, 34); else move(o, io(128, 320, f), [-0.95, 0.66, 1.15, w.x, 0.6, w.z], [-0.86, 0.64, 1.02, w.x, 0.6, w.z], 40, 36); }
    else { const e = this.done ? 1 : io(20, END.last, f); move(o, e, [0.55, 0.9, -3.0, -0.2, 0.8, 0.7], [1.2, 5.2, -9.4, 0.8, 1.6, 3.2], 46, 48); }
  }
}
const P: Loose = { x: 0, y: 0, z: 0, tilt: 0, az: 0 };
