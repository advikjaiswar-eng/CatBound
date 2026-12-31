import { clamp, lerp, smooth, v3 } from '../core/math';
import type { Cmd, Duel } from './duel';
import type { Shot } from './entrance';
import { QUIET, STAND } from './keeper';
import { onBlade, track } from './pose';
import { READY } from './wick';

/** Something that has both of them, and the camera, before the fight does. */
export interface Opening {
  f: number; done: boolean; tick(d: Duel, c: Cmd): Cmd; finish(d: Duel, skipped: boolean): void; shot(o: Shot, part: number, d: Duel): void;
  /** How black the picture is. */ dark?: number; /** How far open his eyes are in it. */ eyes?: number;
  /** Where a coat lies, and whether somebody is still under it. */ coat?: { x: number; y: number; z: number; flat: boolean };
}

/** Frames, at sixty a second. A little under 14 seconds. */
export const SUMMIT = {
  knocks: [84, 108, 156], turn: [182, 238], line: 300, drag: 384, walk: [398, 534], rise: 556, formed: 640,
  /** T H E, then S N U F F E, and after a moment R. */ out: [668, 675, 682, 706, 713, 720, 727, 734, 741, 764], black: 770, eyes: 792, total: 826, skip: 20,
} as const;
const SEA = 6.6, DOWN = { x: 0, z: 1.6 }, GATE = -12, MARK = -2.6;
const io = (a: number, b: number, f: number) => smooth(a, b, f), one = (list: readonly number[], f: number) => list.indexOf(f);

const LEAN = { py: 0.03, lean: 0.02, twist: 0, tip: 0, hx: 0.02, hy: 0, ga: -0.7, gy: 1.2, gr: 0.42, ba: 0, be: 1.55, la: 0.35, ly: 0.78, lr: 0.3, two: 0, lift: 0, flx: 0.14, flz: 0.06, frx: -0.14, frz: -0.02 };
const TAPS = SUMMIT.knocks.flatMap((f) => [{ f: f - 9, e: 'io' as const, p: { gy: 1.42 } }, { f, e: 'in' as const, p: { gy: 1.2 } }]);
/** The pole held up on his right. From there it goes over his hat, once for the small word and once for the long one. */
const WIDE = { ga: -0.1, gy: 2.12, gr: 0.3, ba: -Math.PI / 2, be: 0.78, two: 0, la: 1.1, ly: 0.95, lr: 0.4, lean: -0.08, hx: -0.4, py: 0.05 };
/** He looks at the sea. He turns, with it raised, and sees how small the light is. It comes down by itself. Then he remembers what he is for. */
const HIM = track(STAND, [
  { f: 1, p: LEAN }, ...TAPS, { f: 182, e: 'lin', p: LEAN },
  { f: 232, e: 'io', p: { py: 0.02, lean: -0.06, hx: -0.1, ga: -0.95, gy: 1.62, gr: 0.42, ba: -1.15, be: 1.12, la: 0.5, ly: 1.1, lr: 0.36, two: 0 } }, { f: 262, e: 'io', p: { lean: -0.02, hx: -0.06, gy: 1.6 } },
  { f: 318, e: 'io', p: { lean: 0.12, hx: 0.05, gy: 1.06, gr: 0.44, ba: -1.0, be: -0.12, la: 0.6, ly: 0.8, lr: 0.32 } }, { f: 352, e: 'io', p: { hx: 0.08, hy: 0.14, tip: 0.06, be: -0.2 } },
  { f: SUMMIT.drag, e: 'io', p: { hx: 0.4, hy: -0.1, tip: 0 } }, { f: 410, e: 'io', p: { ...QUIET.drag, hy: 0.3 } }, { f: 530, e: 'lin', p: { ...QUIET.drag } },
  { f: 566, e: 'io', p: { ...LEAN, ga: -0.95, gr: 0.46, hx: 0.06 } }, { f: 622, e: 'io', p: { hx: -0.34, lean: -0.06 } }, { f: 662, e: 'io', p: WIDE },
  { f: 684, e: 'io', p: { be: 2.4, twist: -0.12 } }, { f: 700, e: 'io', p: { be: 0.6, twist: 0.12 } }, { f: 744, e: 'lin', p: { be: 2.3, twist: -0.16 } }, { f: SUMMIT.out[9] + 2, e: 'io', p: { be: 2.62, twist: -0.2 } },
  { f: 776, p: { ...STAND } },
]);
/** Small, and not brave about it. */
const CAT = track(READY, [
  { f: 12, e: 'io', p: { hx: -0.2, hy: 0, twist: 0, ear: -0.2, eye: 1 } }, { f: 70, e: 'io', p: { hx: -0.24 } }, { f: 100, e: 'io', p: { ear: -0.7, py: -0.05, lean: -0.05, hx: -0.16 } }, { f: 250, e: 'lin', p: { hx: -0.2 } },
  { f: 300, e: 'io', p: { hx: -0.5, ear: 0.1, py: -0.02, eye: 1 } }, { f: 390, e: 'lin', p: { hx: -0.52 } }, { f: 410, p: { hx: -0.3, ear: -0.9, py: -0.09 } }, { f: 500, e: 'io', p: { ...READY } },
]);

/** One camera, one move, and never a cut: frame, where it is, what it looks at, how wide. It goes smoothly through all of them. */
export type Row = readonly [f: number, x: number, y: number, z: number, ax: number, ay: number, az: number, fov: number];
const PATH: readonly Row[] = [
  // From the last ledge, through the gate.
  [0, 0.35, 1.15, -19.6, 0, 1.75, 4, 40], [90, 0.5, 1.25, -13.4, 0, 1.6, 5, 44], [170, 1.0, 1.15, -7.4, 0.05, 1.45, 5.6, 42],
  // Past Wick, up to him.
  [240, 0.75, 1.0, -0.6, 0.1, 1.6, SEA, 38], [312, -0.5, 1.12, 3.1, 0.14, 1.6, SEA, 36], [368, 0.0, 1.0, 3.3, 0.16, 1.5, SEA, 38],
  // Down to the stone, and backwards in front of the bell.
  [416, 2.1, 0.42, 4.2, 0.5, 0.85, 6.4, 54], [476, 2.25, 0.3, 2.3, 0.5, 0.82, 4.6, 58], [530, 2.4, 0.34, 0.1, 0.25, 1.05, 2.4, 52],
  // Round behind Wick, and up.
  [584, 2.3, 0.5, -4.2, 0.1, 2.0, 2.2, 47], [640, 1.45, 0.45, -6.3, 0.05, 2.75, 2, 50], [770, 1.15, 0.5, -6.7, 0.05, 2.75, 2, 49], [900, 1.1, 0.5, -6.8, 0.05, 2.75, 2, 49],
];
/** Through every row, with no corners: the slope at each is taken from its neighbours. */
export function along(rows: readonly Row[], f: number, out: number[]) {
  let i = 0; while (i < rows.length - 2 && f > rows[i + 1]![0]) i++; const a = rows[i]!, b = rows[i + 1]!, h = b[0] - a[0], t = clamp((f - a[0]) / h, 0, 1), p = rows[i - 1] ?? a, n = rows[i + 2] ?? b, t2 = t * t, t3 = t2 * t;
  for (let c = 1; c < 8; c++) { const ma = p === a ? 0 : ((b[c]! - p[c]!) / (b[0] - p[0])) * h, mb = n === b ? 0 : ((n[c]! - a[c]!) / (n[0] - a[0])) * h; out[c - 1] = (2 * t3 - 3 * t2 + 1) * a[c]! + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[c]! + (t3 - t2) * mb; } return out;
}
const put = (o: Shot, q: number[], own: number) => { [o.x, o.y, o.z, o.ax, o.ay, o.az, o.fov] = q as [number, number, number, number, number, number, number]; o.own = own; };
const A = v3(), Q: number[] = [];

/** How he meets Wick at the top of the mountain. It ends exactly where the plain fight begins. */
export class Summit implements Opening {
  f = 0; done = false; dark = 1; eyes = 0; private went = false;
  constructor(d: Duel) { const w = d.wick, k = d.keeper; w.lock = true; w.place(0, GATE, 0); k.place(0, SEA, 0); k.fixed = true; k.play(HIM, 1); d.emit({ type: 'summit' }); }
  tick(d: Duel, c: Cmd): Cmd {
    const f = ++this.f, w = d.wick, k = d.keeper, S = SUMMIT, none: Cmd = { ...c, x: 0, z: 0, press: [], hold: [] };
    if (f > S.skip && c.press.length) { this.finish(d, true); return none; }
    const n = one(S.knocks, f); if (n >= 0) d.emit({ type: 'knock', at: { x: k.x + 0.4, y: 0, z: k.z + 0.3 }, ring: n });
    if (f > S.turn[0] && f <= S.turn[1]) k.slideYaw = Math.PI * (io(S.turn[0], S.turn[1], f) - io(S.turn[0], S.turn[1], f - 1));
    if (f === S.line) d.emit({ type: 'say', who: 'him', text: 'Leave it out.' });
    k.strides = f > S.walk[0] && f <= S.walk[1] + 4; if (f > S.walk[0] && f <= S.walk[1]) { const go = (q: number) => { const s = (q - S.walk[0]) / (S.walk[1] - S.walk[0]); return lerp(s, s * s * (3 - 2 * s), 0.55); }; k.slideZ = (DOWN.z - SEA) * (go(f) - go(f - 1)); if (f % 4 === 0) { onBlade(A, k, k.pose, 1.78); if (A.y < 0.34) d.emit({ type: 'scrape', at: { x: A.x, y: 0.03, z: A.z }, hard: f % 8 === 0 }); if (A.y < 0.34) d.emit({ type: 'shower', at: { x: A.x, y: 0.05, z: A.z } }); } }
    if (f === S.rise) d.emit({ type: 'name', n: -1 }); const o = one(S.out, f); if (o >= 0) d.emit({ type: 'name', n: o });
    this.dark = f < 40 ? 1 - io(0, 40, f) : f < S.out[3] ? 0 : f < S.out[9] ? 0.5 * io(S.out[3], S.out[8], f) : 0.5 + 0.5 * io(S.out[9], S.black, f); this.eyes = io(S.eyes, S.eyes + 9, f);
    // He stops for every knock, and then goes on, because the only way is up.
    const still = S.knocks.some((q) => f > q && f < q + 15); if (!this.went) { if (w.z > MARK - 0.06 || f > 330) { this.went = true; w.play(CAT, 1e9); } else return { ...none, z: still ? 0 : clamp((MARK - w.z) * 1.8, 0.15, 1) * 0.72 }; }
    if (f >= S.total) this.finish(d, false); return none;
  }
  finish(d: Duel, skipped: boolean) {
    const w = d.wick, k = d.keeper; this.done = true; this.dark = this.eyes = 0; k.fixed = k.strides = false; k.slideX = k.slideZ = k.slideYaw = 0;
    if (skipped) { w.reset(0, MARK, 0); k.reset(DOWN.x, DOWN.z, Math.PI); } else { w.slide(0, MARK, 0); w.stand(); k.slide(DOWN.x, DOWN.z, Math.PI); }
    onBlade(A, k, k.pose, 1.7); d.emit({ type: 'clang', at: { x: A.x, y: 0.05, z: A.z } }); d.emit({ type: 'entered', skipped }); d.entered();
  }
  shot(o: Shot, part: number, _d: Duel) { const f = this.f - 1 + part; put(o, along(PATH, f, Q), f > SUMMIT.black + 2 ? 1 : 0); }
}

/** The last ledge before the gate, and the frames it takes to get up off it. */
export const WOKEN = { x: 0, y: -0.12, z: -17.7, eyes: 34, up: 64, shut: 104, total: 122, skip: 8 } as const;
const CURL = track(READY, [{ f: 1, p: { py: -0.24, lean: 1.05, hx: 0.3, tip: 0.3, eye: 0.12, ear: 0.6, ga: -0.8, gy: 0.16, gr: 0.34, ba: -1.5, be: 0, two: 0, la: 0.7, ly: 0.16, lr: 0.3, sq: -0.1 } }, { f: 28, e: 'io', p: { eye: 0.12 } }, { f: WOKEN.eyes, e: 'io', p: { eye: 1, hx: -0.2, ear: -0.4 } }, { f: 48, e: 'io', p: { lean: 0.5, tip: 0 } }, { f: 72, e: 'io', p: { ...READY, hx: -0.1 } }, { f: 100, e: 'io', p: { hx: -0.22, py: 0 } }]);
const AWAY = track(STAND, [{ f: 1, p: LEAN }]);
const RISE: readonly Row[] = [[0, 0.85, 0.42, -19.9, 0.05, 0.28, WOKEN.z, 38], [40, 0.8, 0.5, -20.0, 0.03, 0.42, WOKEN.z, 38], [84, 0.62, 0.98, -20.7, 0.02, 1.15, -12, 40], [130, 0.5, 1.05, -20.3, 0, 1.3, -10, 38]];

/** He lost. Somebody has carried him down to the ledge and put a coat over him, and gone back to the sea. */
export class Woken implements Opening {
  f = 0; done = false; dark = 1; readonly coat = { x: WOKEN.x, y: WOKEN.y, z: WOKEN.z, flat: false };
  constructor(d: Duel) { const w = d.wick, k = d.keeper; w.place(WOKEN.x, WOKEN.z, 0); w.y = w.oy = WOKEN.y; k.place(0, SEA, 0); k.fixed = true; k.play(AWAY, 1); w.play(CURL, 1e9); d.emit({ type: 'wake' }); }
  tick(d: Duel, c: Cmd): Cmd {
    const f = ++this.f, W = WOKEN; if (f >= W.total || (f > W.skip && c.press.length)) this.finish(d); this.coat.flat = f > W.eyes + 6; if (!this.done) this.dark = f < W.shut ? 1 - io(2, 30, f) : io(W.shut, W.total - 4, f);
    return { ...c, x: 0, z: 0, press: [], hold: [] };
  }
  /** On his feet in front of him: the same start as every other try. */
  finish(d: Duel) { this.done = true; this.dark = 0; d.keeper.fixed = false; d.wick.reset(0, MARK, 0); d.keeper.reset(DOWN.x, DOWN.z, Math.PI); d.emit({ type: 'entered', skipped: true }); d.entered(); }
  shot(o: Shot, part: number) { put(o, along(RISE, this.f - 1 + part, Q), 0); }
}
