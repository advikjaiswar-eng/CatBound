import { smooth } from '../core/math';
import type { Act, Cmd, Duel } from './duel';
import { STAND } from './keeper';
import { track } from './pose';
import { READY } from './wick';

/** Where the lantern is, as seen from the middle of the court, and the spot on the edge nearest to it. */
const AZ = Math.atan2(7.3, 17.8); export const SPOT = { x: Math.sin(AZ) * 7.6, z: Math.cos(AZ) * 7.6, near: 2.6 } as const;
/** Every number is a frame, except `at`: the health he has left when he stops playing fair. */
export const TALE = { at: 135, near: 1.2, falter: 170, knocks: [44, 60, 92], lower: 104, saved: 226, rise: 36, lands: 40, line: 80, looks: [185, 330], ready: 190, reach: 40, end: 260, wake: 84 } as const;

/** He comes on, lifts it, and sees who it is. */
const FALTER = track(STAND, [
  { f: 26, e: 'io', p: { py: 0.02, lean: -0.1, twist: 0, hx: 0.1, hy: 0, ga: -0.2, gy: 1.72, gr: 0.3, ba: 0, be: 1.9, la: 0.1, ly: 1.5, lr: 0.32, two: 1 } },
  { f: 74, e: 'io', p: { lean: -0.04, hx: 0.24, gy: 1.68 } },
  { f: 112, e: 'io', p: { lean: 0.18, hx: 0.42, ga: -0.3, gy: 1.06, gr: 0.44, ba: -0.1, be: 1.46, la: 0.3, ly: 0.95, lr: 0.36, two: 0.4 } },
  { f: 146, e: 'io', p: { hx: 0.5, hy: 0.16 } }, { f: 170, e: 'io', p: { ...STAND } },
]);
const RUSH = track(STAND, [{ f: 6, p: { py: -0.16, lean: 0.62, twist: 0.3, hx: -0.2, gy: 1.05, gr: 0.4, ba: -1.1, be: 0.1, la: 0.2, ly: 1.2, lr: 0.62 } }]);
/** Over him. The foot of the pole on the stone, knock, knock, and knock. Then the bell, slowly. */
const UP = { py: 0.02, lean: 0.06, twist: 0, tip: 0, hx: 0.34, hy: 0, ga: -0.5, gy: 1.2, gr: 0.4, ba: 0, be: 1.52, la: 0.5, ly: 0.8, lr: 0.3, two: 0 }, TAP = TALE.knocks.flatMap((f) => [{ f: f - 7, e: 'io' as const, p: { gy: 1.38 } }, { f, e: 'in' as const, p: { gy: 1.2 } }]);
const LOOM = track(STAND, [
  { f: 5, p: { py: -0.1, lean: 0.5, la: 0, ly: 0.95, lr: 0.72 } }, { f: 30, e: 'io', p: UP }, ...TAP,
  { f: 128, e: 'io', p: { lean: 0.1, hx: 0.42, ga: -0.2, gy: 1.86, gr: 0.36, ba: 0, be: -0.5, la: 0.2, ly: 1.7, lr: 0.4, two: 1 } },
  { f: TALE.saved, e: 'lin', p: { lean: 0.3, hx: 0.5, gy: 1.72, be: -0.86, hy: 0.1 } },
]);
/** Dust in his eyes. He has let go of nothing, but he cannot see you. */
const BLIND = track(STAND, [
  { f: 5, p: { pz: -0.24, py: -0.02, lean: -0.4, twist: 0.5, hx: 0.4, ga: -1.0, gy: 1.2, gr: 0.5, ba: -1.4, be: 0.9, la: 0.1, ly: 1.75, lr: 0.24, two: 0, flz: 0.1, frz: -0.42 } },
  { f: 30, e: 'io', p: { py: -0.3, lean: 0.4, twist: -0.2, hx: 0.5, hy: 0.3, gy: 1.0, ba: -0.5, be: 1.35, ly: 1.5, lr: 0.3 } },
  { f: 70, e: 'io', p: { twist: 0.24, hy: -0.4 } }, { f: 110, e: 'io', p: { twist: -0.2, hy: 0.3 } }, { f: 150, e: 'io', p: { twist: 0.1, hy: -0.1, lean: 0.46 } },
]);
/** Not looking at the cat under the coat. */
const KEEP = track(STAND, [{ f: 1, p: { ...UP, hx: 0.4, hy: 0.7, gy: 1.16 } }, { f: 60, e: 'io', p: { hx: 0.2, hy: 0.2 } }, { f: TALE.wake, e: 'io', p: { ...STAND } }]);
const LYING = { py: -0.24, pz: -0.1, lean: -1.32, twist: 0.12, tip: 0.05, hx: 0.5, hy: 0, ga: -1.3, gy: 0.2, gr: 0.44, ba: -1.4, be: 0, edge: 0, la: 1.2, ly: 0.24, lr: 0.4, two: 0, flx: 0.15, flz: 0.34, frx: -0.15, frz: 0.3, ear: 0.7, eye: 1, sq: 0 };
const HOLD = track(READY, [{ f: 6, p: { lean: -0.1, eye: 1, ear: 0.5 } }], ), FELL = track(READY, [{ f: 9, e: 'in', p: LYING }, { f: 11, p: { py: -0.21 } }, { f: 15, e: 'io', p: { py: -0.24 } }, { f: 190, e: 'io', p: { eye: 0.8 } }, { f: TALE.saved, e: 'lin', p: { eye: 0.14 } }]);
const RISE = track(READY, [{ f: 12, e: 'io', p: { py: -0.24, pz: 0, lean: 0.5, hx: -0.3, ga: -0.9, gy: 0.3, gr: 0.4, ba: -0.4, be: -0.1, two: 0, la: 0.7, ly: 0.2, lr: 0.4, sq: -0.06, eye: 1 } }, { f: 30, e: 'io', p: { ...READY } }]);
const CURL = track(READY, [{ f: 1, p: { py: -0.24, lean: 1.05, hx: 0.3, tip: 0.3, eye: 0.12, ear: 0.6, ga: -0.8, gy: 0.16, gr: 0.34, ba: -1.5, be: 0, two: 0, la: 0.7, ly: 0.16, lr: 0.3, sq: -0.1 } }, { f: 34, e: 'io', p: { eye: 0.12 } }, { f: 42, e: 'io', p: { eye: 1, hx: -0.2, ear: -0.4 } }, { f: 58, e: 'io', p: { lean: 0.5, tip: 0 } }, { f: TALE.wake - 4, e: 'io', p: { ...READY } }]);
/** Up on his toes, with the weapon held out to it. */
const REACH = track(READY, [{ f: 10, p: { py: -0.14, lean: 0.24, gy: 0.4, be: 0.1, two: 0, sq: -0.08 } }, { f: 24, e: 'out', p: { py: 0.05, lean: 0, twist: 0, hx: -0.4, hy: 0, ga: -0.2, gy: 0.98, gr: 0.4, ba: 0, be: 0.95, la: 0.9, ly: 0.7, lr: 0.4, sq: 0.08, ear: -0.4 } }, { f: 80, e: 'io', p: { sq: 0 } }, { f: 110, e: 'io', p: { ...READY } }]);

export type Phase = 'falter' | 'wake' | 'fight' | 'rush' | 'pin' | 'blind' | 'after' | 'lit';
/**
 * The first meeting, from chapter 1 of docs/story/CHAPTERS.md. It sits on top of the fight and only takes it over between blows.
 * It runs on the fight's own ticks, so it is the same at any frame rate.
 */
export class Tale {
  phase: Phase; f = 0; constructor(d: Duel, /** He lost, and somebody has put a coat over him. */ readonly woken: boolean) { this.phase = woken ? 'wake' : 'falter'; if (woken) { d.wick.play(CURL, TALE.wake); d.keeper.play(KEEP); d.emit({ type: 'wake' }); } else d.keeper.play(FALTER); }
  /** Nobody has come to help him yet. */ get alone() { return this.phase !== 'blind' && this.phase !== 'after' && this.phase !== 'lit'; }
  /** The lantern burns and there is nothing left to see. */ get done() { return this.phase === 'lit' && this.f > TALE.end; }
  get burning() { return this.phase === 'lit' && this.f >= TALE.reach; }
  /** How close the bell is, 0 to 1. The picture goes dark with it. */
  dark(d: Duel) { return this.phase === 'pin' ? smooth(TALE.lower, TALE.saved, this.f) : this.phase === 'blind' ? 1 - smooth(0, 14, this.f) : this.phase === 'wake' ? 1 - smooth(4, 44, this.f) : d.result === 'dead' ? smooth(24, 80, d.ended) : 0; }
  private go(p: Phase) { this.phase = p; this.f = 0; }
  /** Somebody has had enough of standing about. */ hurry(d: Duel) { if (this.phase === 'falter' || this.phase === 'wake') { this.go('fight'); d.keeper.resume(d); } }
  /** True if what is left of him is not the player's to take yet. */
  spare(d: Duel, left: number) { if (this.phase === 'pin' || this.phase === 'rush') return true; if (this.phase === 'blind' || this.phase === 'after' || this.phase === 'lit' || left > TALE.at) return false; if (d.result) return true; this.go('rush'); d.clear(); d.wick.play(HOLD, 1e9); d.keeper.play(RUSH, 6); return true; }
  nearLamp(d: Duel) { return Math.hypot(d.wick.x - SPOT.x, d.wick.z - SPOT.z) < SPOT.near; }
  /** Before either of them moves. Gives back what the player is still allowed to do. */
  tick(d: Duel, c: Cmd): Cmd {
    const w = d.wick, k = d.keeper, f = ++this.f, dx = w.x - k.x, dz = w.z - k.z, far = Math.hypot(dx, dz) || 1, on = (n: number) => { k.slideX = (dx / far) * n; k.slideZ = (dz / far) * n; };
    if (this.phase === 'falter') { if (far > 2.7 && f < 30) on(0.05); if (f === 62) d.emit({ type: 'say', who: 'him', text: 'Leave it out.' }); if (f >= TALE.falter) { this.go('fight'); k.resume(d); } }
    else if (this.phase === 'wake') { if (f >= TALE.wake || (f > 8 && c.press.length)) { this.hurry(d); w.stand(); } }
    else if (this.phase === 'rush') { on(Math.min(0.42, Math.max(0, far - TALE.near))); if (far <= TALE.near + 0.02 || f > 60) { this.go('pin'); w.play(FELL, 1e9); k.play(LOOM, 6); d.emit({ type: 'pin' }); } }
    else if (this.phase === 'pin') {
      on(Math.max(-0.03, Math.min(0.03, far - TALE.near))); if ((TALE.knocks as readonly number[]).includes(f)) d.emit({ type: 'knock', at: { x: k.x, y: 0, z: k.z } });
      if (f >= TALE.saved) { this.go('blind'); k.play(BLIND, 1); w.play(RISE, TALE.rise); d.emit({ type: 'save' }); d.emit({ type: 'trick', trick: 'dazzle', at: { x: k.x, y: 0, z: k.z } }); }
    } else if (this.phase === 'blind') { if (d.result === 'won') this.go('after'); else if (f < 26) on(far < 1.9 ? -0.04 : 0); }
    else if (this.phase === 'after') {
      if (f === TALE.line) d.emit({ type: 'say', who: 'moth', text: 'Good. You\'re still in one piece.' });
      if (f > TALE.ready && this.nearLamp(d) && c.press.some((a: Act) => a === 'attack' || a === 'heavy') && w.state === 'move') { this.go('lit'); w.face(Math.atan2(7.3 - w.x, 17.8 - w.z)); w.play(REACH, 110); d.emit({ type: 'kindle', at: { x: w.x, y: 1.6, z: w.z } }); return { ...c, press: [] }; }
    } else if (this.phase === 'lit' && f === TALE.reach) d.emit({ type: 'lantern' });
    return c;
  }
}
