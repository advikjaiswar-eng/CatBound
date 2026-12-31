import { clamp, lerp, smooth } from '../core/math';
import type { Cmd, Duel } from './duel';
import { STAND } from './keeper';
import { track } from './pose';
import { READY } from './wick';

/** Frames, at sixty a second. The whole of it is 15 seconds, and any button ends it. */
export const ENTER = { stop: 262, knocks: [262, 278, 310], puffs: [336, 345, 354, 363, 372, 381, 390, 399, 408, 417, 446, 470], leap: 592, land: 652, spin: [790, 838], plant: 848, back: 862, total: 922, skip: 20 } as const;
/** Where the lantern is, the lip of its roof he stands on, where he comes down, and where Wick comes in and stops. */
const LIP = { x: 6.9, y: 10.32, z: 16.83 }, DOWN = { x: 0, z: 1.6 }, GATE = -12, MARK = -2.6, TURN = Math.PI * 4;

const TALL = { py: 0.04, lean: -0.02, twist: 0, tip: 0, hx: 0.34, hy: 0, ga: -0.7, gy: 1.2, gr: 0.42, ba: 0, be: 1.55, la: 0.35, ly: 0.78, lr: 0.3, two: 0, lift: 0, flx: 0.14, flz: 0.06, frx: -0.14, frz: -0.02 };
/** Up there, still as a weathervane. Down, all at once. Then slowly up again, the pole twice round over his hat, and its foot on the stone. */
const HIM = track(STAND, [
  { f: 1, p: TALL }, { f: 505, e: 'lin', p: TALL }, { f: 545, e: 'io', p: { hx: 0.5, lean: 0.1 } },
  { f: 578, e: 'io', p: { py: -0.46, lean: 0.62, hx: 0, ga: -0.35, gy: 1.16, be: 1.1, two: 1, la: 0.2, ly: 0.9, flx: 0.22, flz: 0.12, frx: -0.22, frz: -0.16, sq: -0.06 } }, { f: ENTER.leap, e: 'io', p: { py: -0.5, sq: -0.08 } },
  { f: ENTER.leap + 6, e: 'out', p: { py: 0.08, lean: 0.1, gy: 1.7, be: 1.5, sq: 0.1, lift: 1, flz: -0.1, frz: -0.3 } },
  { f: 626, e: 'io', p: { py: 0.1, lean: -0.28, gy: 2.05, gr: 0.36, be: 1.85, hx: 0.3, sq: 0.03, flz: 0.2, frz: -0.28 } }, { f: 642, e: 'io', p: { lean: 0.3, gy: 2.0, gr: 0.6, be: 0.3, hx: -0.1 } },
  { f: ENTER.land, e: 'in', p: { py: -0.42, lean: 0.52, hx: 0, gy: 2.12, gr: 0.6, ga: -0.12, be: -1.38, lift: 0, flx: 0.26, flz: 0.26, frx: -0.26, frz: -0.32, sq: -0.09 } },
  { f: ENTER.land + 5, e: 'out', p: { py: -0.48, lean: 0.7, gy: 2.24, hx: 0.5, sq: -0.02 } }, { f: 706, e: 'io', p: { lean: 0.72 } },
  { f: 762, e: 'io', p: { py: 0.02, lean: 0.12, hx: 0.55, gy: 1.3, gr: 0.44, ga: -0.4, be: 0.3, two: 0.4, flx: 0.18, flz: 0.14, frx: -0.2, frz: -0.12 } },
  { f: 784, e: 'io', p: { hx: -0.04, lean: 0.04 } }, { f: ENTER.spin[0], e: 'io', p: { gy: 2.36, gr: 0.3, ga: 0, be: 0.12, two: 0, la: 1.5, ly: 1.1, lr: 0.5 } },
  { f: ENTER.spin[1], e: 'lin', p: { ba: TURN, be: 0.02, gy: 2.42, lean: 0 } }, { f: ENTER.plant - 3, e: 'io', p: { ba: TURN, be: 1.5, gy: 1.42, gr: 0.44, ga: -0.6, la: 0.5, ly: 0.8, lr: 0.3 } }, { f: ENTER.plant, e: 'in', p: { gy: 1.18, lean: 0.1 } },
  { f: ENTER.total - 10, e: 'io', p: { ...STAND, ba: TURN + STAND.ba } },
]);
/** From the first knock: he stops, listens, sees the candles go, looks up, and is nearly blown off his feet. */
const at = (f: number) => f - ENTER.stop;
const CAT = track(READY, [
  { f: 7, p: { py: -0.03, lean: -0.04, twist: 0, hx: -0.06, hy: 0.4, ear: -0.9, ga: -0.8, gy: 0.38, be: -0.35, ba: -0.2, two: 0, la: 0.6, ly: 0.4 } }, { f: 40, e: 'io', p: { hy: -0.55 } }, { f: 66, e: 'io', p: { hy: 0.5 } },
  { f: at(356), e: 'io', p: { hy: -0.6, twist: -0.2 } }, { f: at(420), e: 'io', p: { hy: 0.62, twist: 0.24 } }, { f: at(444), e: 'io', p: { hy: 0.1, twist: 0, eye: 1 } }, { f: at(470), e: 'io', p: { hy: -0.1 } }, { f: at(496), e: 'io', p: { hx: -0.3, hy: 0, lean: -0.06, ear: -0.3 } },
  { f: at(620), e: 'io', p: { hx: -0.45, py: -0.08 } }, { f: at(ENTER.land), e: 'io', p: { hx: -0.2, py: -0.14 } },
  { f: at(ENTER.land + 5), p: { py: -0.2, lean: -0.36, twist: 0.4, hx: 0.3, ear: 0.9, eye: 0.14, la: 0.1, ly: 0.86, lr: 0.36, ga: -1.3, gy: 0.4, ba: -2.2, be: -0.1, flz: 0.26, frz: -0.34, sq: -0.08 } },
  { f: at(700), e: 'io', p: { lean: -0.1, eye: 0.5 } }, { f: at(752), e: 'io', p: { lean: 0.1, hx: -0.2, ear: -0.5, eye: 1, ly: 0.5 } }, { f: at(810), e: 'io', p: { ...READY } },
]);

/** Where the picture is taken from, what it looks at, and how wide. */
export interface Shot { x: number; y: number; z: number; ax: number; ay: number; az: number; fov: number; /** How much of it is the fight's own view. */ own: number }
type Six = readonly [number, number, number, number, number, number];
const move = (o: Shot, k: number, a: Six, b: Six, fov: number, fov2 = fov) => { const e = clamp(k, 0, 1); o.x = lerp(a[0], b[0], e); o.y = lerp(a[1], b[1], e); o.z = lerp(a[2], b[2], e); o.ax = lerp(a[3], b[3], e); o.ay = lerp(a[4], b[4], e); o.az = lerp(a[5], b[5], e); o.fov = lerp(fov, fov2, e); o.own = 0; };

/**
 * How the fight begins. It needs a `Duel` and nothing else: it moves the two of them on the fight's own ticks, says where the
 * camera is, and hands over with both of them standing where every fight starts. So it can open any fight that has the two of them in it.
 */
export class Entrance {
  f = 0; done = false;
  constructor(d: Duel) { const w = d.wick, k = d.keeper; w.lock = true; w.place(0, GATE, 0); k.place(LIP.x, LIP.z, Math.atan2(-LIP.x, MARK - LIP.z)); k.y = k.oy = LIP.y; k.play(HIM, 1); k.high = LIP.y; d.emit({ type: 'hush' }); }

  tick(d: Duel, c: Cmd): Cmd {
    const f = ++this.f, w = d.wick, k = d.keeper, none: Cmd = { ...c, x: 0, z: 0, press: [], hold: [] };
    if (f > ENTER.skip && c.press.length) { this.finish(d, true); return none; }
    if ((ENTER.knocks as readonly number[]).includes(f)) d.emit({ type: 'knock', at: f < 300 ? { x: LIP.x * 0.5, y: 3, z: LIP.z * 0.5 } : { x: 0, y: 1, z: 2 } });
    const n = (ENTER.puffs as readonly number[]).indexOf(f); if (n >= 0) d.emit({ type: 'puff', n });
    if (f === ENTER.leap) d.emit({ type: 'leap' }); if (f === ENTER.land - 8) d.emit({ type: 'heave', attack: 'Bell Drop', n: 0 });
    if (f >= ENTER.leap && f <= ENTER.land) {
      // Up a little, over, and then very fast. He hangs at the top of it for longer than he should.
      const s = (f - ENTER.leap) / (ENTER.land - ENTER.leap), go = smooth(0, 1, s), up = LIP.y * (1 - s ** 3.2) + 2.4 * Math.sin(Math.PI * Math.min(1, s * 1.15)) * (1 - s); k.high = f === ENTER.land ? 0 : Math.max(0, up); k.slideX = lerp(LIP.x, DOWN.x, go) - k.x; k.slideZ = lerp(LIP.z, DOWN.z, go) - k.z;
      if (f === ENTER.land) { d.emit({ type: 'floor', at: { x: 0, y: 0, z: 0.35 }, attack: 'Bell Drop' }); d.emit({ type: 'crater', at: { x: 0, y: 0, z: 0.9 } }); }
    }
    if (f === ENTER.spin[0] + 2 || f === ENTER.spin[0] + 26) d.emit({ type: 'whirl' }); if (f === ENTER.plant) d.emit({ type: 'knock', at: { x: k.x, y: 0, z: k.z } });
    if (f < ENTER.stop) return { ...none, z: clamp((MARK - w.z) * 1.8, 0, 1) * 0.6 };
    if (f === ENTER.stop) w.play(CAT, 1e9); if (f >= ENTER.total) this.finish(d, false); return none;
  }
  /** Both of them where a fight starts, whether it was watched or not. */
  finish(d: Duel, skipped: boolean) {
    const w = d.wick, k = d.keeper; this.done = true; k.high = 0; k.y = k.oy = 0; k.pose.ba -= k.pose.ba > 9 ? TURN : 0; k.was.ba -= k.was.ba > 9 ? TURN : 0;
    if (skipped) { w.reset(0, MARK, 0); k.reset(DOWN.x, DOWN.z, Math.PI); } else { w.stand(); k.x = DOWN.x; k.z = DOWN.z; } d.emit({ type: 'entered', skipped }); d.entered();
  }

  /** The picture, at any moment between two ticks. */
  shot(o: Shot, part: number, d: Duel) {
    const f = this.f - 1 + part, w = d.wick, k = d.keeper, wz = lerp(w.pz, w.z, part), kx = lerp(k.px, k.x, part), ky = lerp(k.oy, k.y, part), kz = lerp(k.pz, k.z, part), s = (a: number, b: number) => (f - a) / (b - a);
    // One candle, near enough to feel, and somebody small a long way off.
    if (f < 206) move(o, smooth(-0.15, 1.1, s(0, 206)), [5.0, 0.98, 10.5, 0.2, 1.1, -9], [2.7, 1.5, 8.3, 0, 0.7, -5], 34, 30);
    // At his heels. Look at the roof of the lantern.
    else if (f < 330) move(o, s(206, 330), [-1.5, 0.35, wz - 3.1, 3.1, 5.0, 14], [-1.7, 0.5, wz - 2.5, 4.0, 6.0, 14], 44, 36);
    // The ring from above, going dark from the lantern round to the gate.
    else if (f < 432) move(o, s(330, 432), [0, 24, -5.5, 0, 0, 0.6], [0, 19, -5.5, 0, 0, -0.4], 46, 44);
    else if (f < 504) move(o, smooth(0, 1, s(432, 504)), [0.6, 0.86, -0.95, 0, 0.74, MARK], [0.24, 1.0, -1.35, 0, 0.86, MARK], 38, 32);
    else if (f < 588) move(o, s(504, 588), [2.6, 8.7, 7.6, 6.95, 11.35, 17], [3.9, 9.5, 10.4, 6.95, 11.45, 17], 36, 32);
    // He comes over the top of you.
    else if (f < ENTER.land + 5) move(o, s(588, ENTER.land), [-1.5, 0.3, wz - 2.6, kx - 0.6, ky + 0.7, kz], [-1.3, 0.34, wz - 2.2, kx - 0.2, ky + 0.9, kz], 30, 50);
    else if (f < 768) move(o, s(ENTER.land + 5, 768), [5.0, 0.42, -1.9, -0.1, 0.95, -0.1], [3.9, 0.7, -1.7, 0, 1.15, 0.1], 42, 38);
    else { move(o, s(768, ENTER.back), [0.9, 0.5, -1.3, 0, 1.7, 1.6], [1.25, 0.85, -1.6, 0, 1.75, 1.6], 52, 46); const q = o.own = smooth(ENTER.back - 8, ENTER.total - 4, f); /* Round him and over him on the way back, not through him and his sword. */ o.x += 5.5 * q; o.y += 4 * q; }
  }
}
