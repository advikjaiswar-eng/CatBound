import { angleDelta, clamp, lerp, smooth } from '../core/math';
import type { Cmd, Duel } from './duel';
import type { Shot } from './entrance';
import { track, type Pose } from './pose';
import { along, type Row } from './summit';
import { READY } from './wick';

/** What the player did before tonight that can be seen from up here. */
export interface Past { /** Town lanterns left wide open, 0 to 5. */ blaze: number; /** How the moth ship got away. */ ship: 'spoke' | 'silent' | 'helped' }
export const NOBODY: Past = { blaze: 2, ship: 'spoke' };
/** Frames, at sixty a second. One minute of it, and one camera from the first to the last. */
export const ASH = { walk: 60, there: 470, pour: 300, cheer: 560, ship: 930, turned: 1540, coat: 1200, flake: 1690, falls: 1800, feel: 2330, prints: 2500, sits: 2300, boats: 2930, say: 3040, toll: 3420, gap: 31, tolls: 8, black: 3676, total: 3800 } as const;
export const WORD = 'It isn\'t snow, Wick.';
/** Where he stops to look: at the edge of the stone, on the side the town is. */
export const RIM = { x: 6, z: -6, yaw: 3.02 } as const;
/** Flicker, out on the rock past the kerb, a step from where the wet feet stop. */
export const PERCH = { x: 7.5, z: -11.3 } as const;
/** Every place a wet foot came down, as a line to walk along: up behind him, round his right side, over the kerb and out. */
export const STEPS = [[2.6, -1.4], [4.6, -3.2], [6.3, -4.4], [6.95, -5.6], [7.05, -7.0], [7.2, -8.6], [6.5, -10.3], [6.1, -12], [5.9, -14.5]] as const;
export type AshMoment = 'leave' | 'pour' | 'cheer' | 'ship' | 'flake' | 'falls' | 'coat' | 'boats' | 'word' | 'toll' | 'black';

/** How much comes down, 0 to 1. Every lantern left open adds to it, and this one most of all. */
export const heavy = (p: Past, light: 'blaze' | 'ember') => clamp(0.35 + 0.07 * p.blaze + (light === 'blaze' ? 0.35 : 0), 0, 1);
/** How far off the ship is when the light reaches it. Cut loose early, it had the longest start; burnt, it hardly left. */
export const FAR = { helped: 150, spoke: 122, silent: 98 } as const;

const LOOK: Partial<Pose> = { ...READY, two: 0, twist: 0, hy: 0, ga: -0.9, gy: 0.36, gr: 0.3, be: -0.4, ba: -0.2, la: 0.75, ly: 0.36, lr: 0.26, lean: 0, py: 0 };
const CAT = {
  sea: track(READY, [{ f: 50, e: 'io', p: { ...LOOK, hx: -0.12, ear: -0.3 } }, { f: 240, e: 'io', p: { hx: -0.02, ear: 0.1 } }]),
  /** Something small and grey is coming down. He holds a paw out for it. */
  paw: track(READY, [{ f: 60, e: 'io', p: { ...LOOK, ga: -0.08, gy: 0.62, gr: 0.4, hx: 0.3, hy: -0.12, ear: 0.1 } }, { f: 210, e: 'io', p: { hx: 0.36, hy: -0.2, ear: 0.4, lean: 0.05 } }]),
  up: track(READY, [{ f: 90, e: 'io', p: { ...LOOK, ga: -0.12, gy: 0.54, gr: 0.36, hx: -0.5, ear: 0.3 } }, { f: 330, e: 'io', p: { hx: -0.42, hy: 0.22, ear: 0.6 } }]),
  /** It is heavy, and it is warm. */
  feel: track(READY, [{ f: 50, e: 'io', p: { ...LOOK, la: 0.2, ly: 0.6, lr: 0.2, hx: 0.26, hy: 0.42, ear: 0.5 } }, { f: 130, e: 'io', p: { hx: 0.4, hy: 0.1, ear: 0.7, lean: 0.06 } }, { f: 240, e: 'io', p: { hx: 0.04, hy: 0.3, ear: 0.3 } }]),
  her: track(READY, [{ f: 90, e: 'io', p: { ...LOOK, la: 0.2, ly: 0.56, lr: 0.2, hx: 0.06, ear: 0.2 } }, { f: 420, e: 'io', p: { hx: 0.16, ear: 0.6 } }]),
};
/** f, the eye, what it looks at, the lens. */
const PATH: readonly Row[] = [
  [0, 0.82, 0.95, 4.64, 6.16, 3.6, 14.8, 52], [50, 0.83, 0.96, 4.6, 5.9, 3.1, 13.8, 52], [95, 0.85, 1.0, 4.3, 3.9, 1.6, 8.4, 52], [130, 0.95, 1.05, 4.0, 4.0, 1.0, 4.2, 51], [165, 1.25, 1.15, 3.2, 4.5, 0.9, 1.9, 50], [200, 1.95, 1.25, 1.8, 4.9, 0.85, -0.6, 50], [240, 2.9, 1.4, 0, 5.5, 0.85, -3, 50], [310, 3.9, 1.5, -1.5, 6.0, 0.8, -5.9, 50], [400, 4.6, 1.6, -2.6, 6.2, 0.6, -8.5, 49], [520, 5.0, 1.7, -3.1, 7.0, 0, -18, 47], [760, 5.3, 1.8, -3.5, 7.5, -0.4, -20, 43],
  [940, 5.8, 1.98, -4.6, 8.4, 0.3, -20, 35], [1090, 5.95, 2.02, -5.0, 9.0, 0.3, -20, 27], [1500, 5.95, 2.0, -5.1, 9.3, 0.1, -20, 23],
  [1600, 6.75, 1.7, -5.35, 6.3, 0.75, -9.6, 32], [1690, 7.0, 1.24, -6.5, 6.1, 0.76, -6.32, 36], [1830, 6.95, 1.2, -6.65, 6.08, 0.77, -6.3, 33], [1960, 7.35, 1.12, -6.95, 6.0, 0.86, -6.1, 42], [2110, 7.48, 1.1, -7.35, 5.96, 0.88, -5.95, 46], [2300, 7.42, 1.15, -7.45, 5.98, 0.85, -5.95, 46], [2460, 7.4, 1.2, -7.4, 6.0, 0.8, -5.95, 45],
  [2560, 7.9, 1.8, -7.3, 6.5, 0.3, -6.2, 47], [2660, 8.2, 2.1, -7.2, 7.1, -0.05, -7.8, 48], [2770, 7.6, 1.9, -7.8, 6.6, -0.35, -11.5, 46], [2870, 6.8, 0.95, -8.85, 7.3, -0.12, -11.3, 41], [2960, 6.8, 0.46, -9.75, 7.48, -0.18, -11.3, 34], [3210, 6.88, 0.42, -9.95, 7.5, -0.18, -11.3, 32],
  [3310, 6.9, 0.95, -7.9, 7.4, 0.05, -11.8, 42], [3410, 6.55, 1.8, -4.5, 7.3, 0.4, -11.5, 47], [3520, 6.35, 1.95, -3.7, 7.2, 0.5, -11.5, 48], [3800, 6.3, 2.05, -3.3, 7.2, 0.6, -11.5, 48],
];
const Q: number[] = [];

/**
 * What the light does. It follows the shutters without a cut: the town cheers, the ship turns, and then something begins to fall.
 * Nothing is asked of the player, nobody explains it, and it can be skipped. It needs a `Duel` and nothing else.
 */
export class Ash {
  f = 0; done = false; /** 0 to 1. */ readonly much: number; private cut = false;
  constructor(d: Duel, readonly past: Past, light: 'blaze' | 'ember') { this.much = heavy(past, light); this.tell(d, 'leave'); }
  private tell(d: Duel, what: AshMoment, n = 0) { d.emit({ type: 'ash', what, n }); }
  /** Black all at once, on the last bell. */ get dark() { return this.cut || this.f >= ASH.black ? 1 : 0; }
  /** How far the light has got over the water, in metres, and how strong it is. */ get front() { return 1500 * smooth(ASH.pour, ASH.pour + 460, this.f) ** 1.5; }
  /** Grey over the gold. */ get grey() { return smooth(ASH.falls, ASH.falls + 900, this.f) * (0.35 + 0.5 * this.much); }
  /** How thick it is in the air: one flake, a few, and then all of it. */ get falling() { return this.f < ASH.flake ? 0 : (0.02 + 0.98 * smooth(ASH.falls - 60, ASH.falls + 560, this.f) ** 1.5) * this.much; }
  /** On his shoulders. Nobody sees it get there. */ get worn() { return this.f >= ASH.coat; }
  get speech(): { text: string; words: number; on: boolean } | null { const n = this.f - ASH.say; return n < 0 || this.cut ? null : { text: WORD, words: Math.min(4, 1 + Math.floor(n / 24)), on: n < 230 }; }
  skip(d: Duel) { if (this.cut || this.f >= ASH.black) return; this.cut = true; this.f = ASH.black; this.tell(d, 'black', 1); }

  tick(d: Duel, c: Cmd): Cmd {
    const f = ++this.f, w = d.wick, A = ASH, none: Cmd = { ...c, x: 0, z: 0, press: [], hold: [] }; if (this.cut) { if (f >= A.black + 40) this.done = true; return none; }
    for (const m of ['pour', 'cheer', 'ship', 'flake', 'falls', 'boats'] as const) if (f === A[m]) this.tell(d, m); if (f === A.feel) this.tell(d, 'coat'); if (f === A.say) this.tell(d, 'word'); if (f === A.black) this.tell(d, 'black');
    if (f >= A.toll && (f - A.toll) % A.gap === 0 && f < A.toll + A.gap * A.tolls) this.tell(d, 'toll', (f - A.toll) / A.gap); if (f >= A.total) { this.done = true; return none; }
    if (f < A.walk) return none; if (f === A.walk) w.stand();
    if (f < A.there) {
      // He hears them, and goes to see.
      const dx = RIM.x - w.x, dz = RIM.z - w.z, h = Math.hypot(dx, dz); if (h > 0.12) { const v = Math.min(0.6, 0.08 + h * 0.55, (f - A.walk) / 50) / h; return { ...none, x: dx * v, z: dz * v }; }
      w.face(w.yaw + angleDelta(w.yaw, RIM.yaw) * 0.08); return none;
    }
    if (f === A.there) { w.slide(RIM.x, RIM.z, w.yaw); w.play(CAT.sea, 1e9); } else if (f === A.flake - 100) w.play(CAT.paw, 1e9); else if (f === A.falls + 90) w.play(CAT.up, 1e9); else if (f === A.feel) w.play(CAT.feel, 1e9); else if (f === A.boats - 60) w.play(CAT.her, 1e9);
    w.face(w.yaw + angleDelta(w.yaw, RIM.yaw + (f > A.boats - 60 ? -0.14 : 0)) * 0.06); return none;
  }
  shot(o: Shot, part: number) { along(PATH, Math.min(this.f, ASH.black) - 1 + part, Q); [o.x, o.y, o.z, o.ax, o.ay, o.az, o.fov] = Q as [number, number, number, number, number, number, number]; o.own = 0; }
}

/** The ship, `f` frames in: sailing away with her side to the town, then slowly round until she points at the light. */
export function sails(past: Past, f: number, out: { x: number; z: number; yaw: number }) {
  const D = Math.PI / 180, far = FAR[past.ship], at = 169 * D; let x = 6.9 + Math.sin(at) * far, z = -5 + Math.cos(at) * far, yaw = 0; const step = 12;
  for (let t = 0; t <= f; t += step) { yaw = lerp(150, 344, smooth(ASH.ship, ASH.turned, t)) * D; const v = 0.05 * (1 - 0.55 * smooth(ASH.ship, ASH.ship + 200, t) + 0.55 * smooth(ASH.turned - 200, ASH.turned + 100, t)) * (1 - smooth(2600, 3500, t)) * Math.min(step, f - t); x += Math.sin(yaw) * v; z += Math.cos(yaw) * v; }
  out.x = x; out.z = z; out.yaw = lerp(150, 344, smooth(ASH.ship, ASH.turned, f)) * D; return out;
}
