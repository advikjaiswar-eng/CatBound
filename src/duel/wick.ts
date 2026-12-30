import { REST, track, type Pose, type Track } from './pose';

/** Every number is a frame at 60 a second, a metre, or a point of health. */
export const WICK = {
  hp: 100, radius: 0.28, height: 1.1,
  /** Metres a second. */ walk: 4.4, run: 6.6, /** Frames to full speed, and to a stop. */ gather: 5, stop: 4,
  /** The part of the sword that cuts, from the hand. */ blade: [0.32, 1.5] as const, thick: 0.07,
  buffer: 8, blend: 3,
  /** `windows`: how early is good enough, first try, second, third. `sharp`: the best of it. A miss costs `recover` frames, and trying again within `again` frames of one shrinks the window. */
  parry: { windows: [9, 4, 2], sharp: 5, guard: 24, recover: 22, total: 32, again: 50, arc: 200, /** A press this soon after being hit was for that blow. It is spent, and does not come out later as a miss. */ late: 5 },
  /** What a good parry earns: Sparks for him, Scorch on the other. */ sparks: 3, earn: { sharp: [1, 14], clean: [0.5, 6] },
  dodge: { total: 30, safe: [3, 13] as const, far: 3.5, parry: 15, jump: 16, attack: 19, walk: 24 },
  /** Off the floor after `up` frames, for `air` frames. Anything low passes under him while he is higher than `clear`. */
  jump: { up: 3, air: 25, high: 0.98, clear: 0.42, act: 29, total: 36, drift: 4.2 },
  hurt: { total: 22, act: 8, push: 0.8 },
  block: { act: 4, attack: 12, total: 18, push: 0.55 },
  fray: 180, turnMax: Math.PI / 3,
  stop_: { light: 3, sharp: 5, clean: 3, guard: 3, hurt: 4 },
} as const;

/** Ready: feet apart, blade up on the right, both paws on it. */
export const READY: Pose = {
  ...REST, py: -0.045, lean: 0.12, twist: -0.24, hx: -0.02, hy: 0.2, ga: -0.62, gy: 0.47, gr: 0.33, ba: 0.42, be: 0.72, edge: 0.7,
  la: 0.1, ly: 0.42, lr: 0.3, two: 1, flx: 0.15, flz: 0.17, frx: -0.17, frz: -0.13,
};
/** Running with it: low, trailing behind on the right. */
export const RUN: Pose = { ...READY, py: -0.03, lean: 0.34, twist: 0, hx: -0.2, hy: 0, ga: -1.35, gy: 0.44, gr: 0.36, ba: -2.75, be: 0.2, edge: 0.3, la: 0.9, ly: 0.52, lr: 0.32, two: 0, ear: -0.5, flx: 0.1, flz: 0, frx: -0.1, frz: 0 };

export interface Swing { damage: number; on: readonly [number, number]; next: number; walk: number; total: number; step: number; keys: Track[] }
const swing = (s: Omit<Swing, 'keys'>, keys: Parameters<typeof track>[1]): Swing => ({ ...s, keys: track(READY, keys) });

export const LIGHT: Swing[] = [
  // Right to left, flat, off the back foot.
  swing({ damage: 12, on: [7, 9], next: 14, walk: 17, total: 34, step: 0.95 }, [
    { f: 3, p: { py: -0.1, lean: 0.06, twist: -0.85, tip: 0.08, hy: 0.7, ga: -1.55, gy: 0.6, gr: 0.36, ba: -2.25, be: 0.3, edge: 0, two: 0, la: 0.5, ly: 0.62, lr: 0.36, flz: 0.1, frz: -0.2, ear: -0.4, eye: 0.7, sq: -0.05 } },
    { f: 6, e: 'lin', p: { ba: -1.75, ga: -1.35, twist: -0.6, pz: 0.03, flz: 0.32 } },
    { f: 9, e: 'lin', p: { py: -0.12, pz: 0.12, lean: 0.24, twist: 0.62, tip: -0.06, hy: -0.4, ga: 0.55, gy: 0.52, gr: 0.44, ba: 1.05, be: 0.02, la: 1.8, ly: 0.5, lr: 0.36, frz: -0.26, sq: 0.06 } },
    { f: 12, p: { twist: 0.82, hy: -0.55, ga: 0.82, ba: 1.75, be: 0.1, sq: 0 } },
    { f: 20, e: 'io', p: { twist: 0.76, ga: 0.78, ba: 1.85, be: 0.16, py: -0.09, eye: 0.85 } },
    { f: 34, e: 'io', p: { ...READY } },
  ]),
  // Back the other way, rising, both paws.
  swing({ damage: 12, on: [7, 9], next: 14, walk: 17, total: 34, step: 0.95 }, [
    { f: 3, p: { py: -0.13, lean: 0.12, twist: 0.95, tip: -0.1, hy: -0.75, ga: 0.95, gy: 0.42, gr: 0.36, ba: 2.3, be: -0.08, edge: 0, two: 1, flx: 0.15, flz: -0.18, frx: -0.16, frz: 0.1, ear: -0.4, eye: 0.7, sq: -0.05 } },
    { f: 6, e: 'lin', p: { ba: 1.75, ga: 0.7, twist: 0.7, frz: 0.32, pz: 0.03 } },
    { f: 9, e: 'lin', p: { py: -0.03, pz: 0.12, lean: 0.14, twist: -0.55, tip: 0.08, hy: 0.35, ga: -0.55, gy: 0.64, gr: 0.43, ba: -1.05, be: 0.26, flz: -0.24, sq: 0.07 } },
    { f: 12, p: { twist: -0.8, hy: 0.55, ga: -0.95, gy: 0.7, ba: -1.75, be: 0.5, sq: 0 } },
    { f: 20, e: 'io', p: { ba: -1.85, be: 0.56, py: -0.05, eye: 0.85 } },
    { f: 34, e: 'io', p: { ...READY } },
  ]),
  // Over the top with everything he has.
  swing({ damage: 18, on: [11, 13], next: 26, walk: 27, total: 46, step: 1.25 }, [
    { f: 3, p: { py: 0.02, lean: -0.2, twist: -0.35, hx: -0.15, hy: 0.3, ga: -0.7, gy: 0.92, gr: 0.2, ba: 0.1, be: 1.9, edge: 1, two: 1, flx: 0.14, flz: 0.02, frx: -0.16, frz: -0.12, ear: 0.3, sq: 0.08, eye: 0.7 } },
    { f: 8, e: 'out', p: { py: 0.05, lean: -0.34, gy: 1.04, gr: 0.1, be: 2.5, sq: 0.1, pz: -0.04 } },
    { f: 10, e: 'in', p: { lean: -0.05, be: 1.9, gy: 1.0, gr: 0.2, flz: 0.36, pz: 0.08 } },
    { f: 13, e: 'lin', p: { py: -0.17, pz: 0.2, lean: 0.62, twist: 0.08, hx: -0.35, hy: 0, ga: -0.1, gy: 0.4, gr: 0.48, ba: 0, be: -0.16, frz: -0.32, sq: -0.09 } },
    { f: 16, p: { py: -0.19, be: -0.24, gy: 0.36, sq: -0.04 } },
    { f: 27, e: 'io', p: { py: -0.17, lean: 0.55, sq: 0, eye: 0.9 } },
    { f: 46, e: 'io', p: { ...READY } },
  ]),
];

/** Three frames of nothing would be too late: the first drawn frame is already most of the way there. */
const guardPose = (side: 1 | -1): Partial<Pose> => ({ py: -0.1, pz: 0.03, lean: 0.1, twist: -0.12 * side, tip: 0, hx: 0, hy: 0.1 * side, ga: -0.55 * side, gy: 0.62, gr: 0.36, ba: 1.25 * side, be: 0.55, edge: 0.95, two: 1, flx: 0.17, flz: 0.16, frx: -0.18, frz: -0.16, ear: -0.2, eye: 0.75, sq: -0.03 });
export const PARRY = [1, -1].map((s) => track(READY, [
  { f: 2, p: guardPose(s as 1 | -1) },
  { f: 9, e: 'io', p: { pz: 0.05 } },
  // Missed: the blade carries on past him and has to be brought back.
  { f: 14, e: 'io', p: { gy: 0.44, py: -0.09, be: 0.12, ba: 0.55 * s, ga: -0.2 * s, gr: 0.44, lean: 0.24, twist: 0.2 * s, eye: 0.9 } },
  { f: 22, e: 'io', p: { gy: 0.42, be: 0.16, ba: 0.6 * s } },
  { f: 32, e: 'io', p: { ...READY } },
]));
/** The blade meets it and throws it off. */
export const DEFLECT = [1, -1].map((s) => track(READY, [
  { f: 1, p: { ...guardPose(s as 1 | -1), pz: 0.13, lean: 0.24, ga: -0.35 * s, gy: 0.68, gr: 0.5, ba: 1.05 * s, be: 0.72, sq: 0.07, eye: 0.6 } },
  { f: 4, p: { pz: 0.1, twist: 0.42 * s, ga: 0.25 * s, gy: 0.74, gr: 0.46, ba: 1.75 * s, be: 0.95, sq: 0 } },
  { f: 12, e: 'io', p: { eye: 0.85 } },
  { f: 26, e: 'io', p: { ...READY } },
]));
export const BLOCK = track(READY, [
  { f: 2, p: { ...guardPose(1), pz: -0.13, lean: -0.2, py: -0.15, gr: 0.24, gy: 0.66, be: 0.8, hx: 0.2, sq: -0.09, eye: 0.3, ear: 0.6 } },
  { f: 9, e: 'io', p: { pz: -0.08 } }, { f: 18, e: 'io', p: { ...READY } },
]);
export const HURT = track(READY, [
  { f: 2, p: { pz: -0.16, py: -0.05, lean: -0.5, twist: 0.4, tip: 0.14, hx: 0.45, hy: -0.2, ga: -1.2, gy: 0.66, gr: 0.42, ba: -1.5, be: 0.5, two: 0, la: 1.3, ly: 0.75, lr: 0.42, flz: 0.24, frz: -0.24, ear: 0.9, eye: 0.12, sq: -0.08 } },
  { f: 8, e: 'io', p: { lean: -0.36 } }, { f: 22, e: 'io', p: { ...READY } },
]);
export const DEAD = track(READY, [
  { f: 3, p: { pz: -0.16, lean: -0.5, hx: 0.45, ga: -1.2, gy: 0.6, gr: 0.42, ba: -1.4, be: 0.4, two: 0, la: 1.3, ly: 0.7, lr: 0.42, ear: 0.9, eye: 0.12 } },
  { f: 14, e: 'in', p: { py: -0.26, pz: 0.02, lean: 0.55, hx: 0.35, ga: -0.5, gy: 0.4, gr: 0.34, ba: 0.1, be: -0.42, two: 1, flz: 0.1, frz: -0.22 } },
  { f: 60, e: 'io', p: { lean: 0.72, hx: 0.5 } },
]);
/** `s` sideways (+ left) and `a` ahead, of the way he is going. */
export const dodgeTrack = (s: number, a: number): Track[] => track(READY, [
  { f: 3, p: { py: -0.2, lean: 0.62 * a + 0.12, tip: 0.5 * s, twist: -0.5 * s, hx: -0.3 * a, hy: 0.4 * s, ga: -1.2, gy: 0.4, gr: 0.38, ba: a > 0.3 ? -2.7 : -1.5 - 1.1 * s, be: 0.12, edge: 0, two: 0, la: 1.2, ly: 0.4, lr: 0.4, flx: 0.13 - 0.22 * s, flz: -0.26 * a, frx: -0.13 - 0.22 * s, frz: -0.3 * a, lift: 1, sq: -0.08, ear: -0.8, eye: 0.6 } },
  { f: 13, e: 'io', p: { py: -0.15, lift: 1 } },
  { f: 19, e: 'io', p: { py: -0.21, lean: 0.24 - 0.18 * a, tip: -0.16 * s, twist: 0.1 * s, hx: 0, lift: 0, flx: 0.16 + 0.16 * Math.max(0, s), flz: 0.2 * a + 0.06, frx: -0.16 + 0.16 * Math.min(0, s), frz: 0.2 * a - 0.1, sq: -0.05, eye: 1 } },
  { f: 30, e: 'io', p: { ...READY } },
]);
/** Straight up off both feet, knees to his chest, and down again. */
export const JUMP = track(READY, [
  { f: 2, p: { py: -0.2, lean: 0.34, twist: -0.1, ga: -0.9, gy: 0.36, gr: 0.36, ba: -1.9, be: -0.1, two: 0, la: 1.2, ly: 0.32, lr: 0.36, sq: -0.13, ear: 0.4, eye: 0.7 } },
  { f: 5, e: 'lin', p: { py: 0.04, lean: 0.06, sq: 0.13, ly: 0.78, gy: 0.62, lift: 1, ear: -0.7 } },
  { f: 15, e: 'io', p: { py: 0.06, lean: 0.42, hx: 0.25, gy: 0.72, gr: 0.42, ba: -2.0, be: 0.45, la: 1.5, ly: 0.7, lr: 0.44, sq: 0, flx: 0.13, flz: 0.1, frx: -0.13, frz: -0.02, eye: 1 } },
  { f: 26, e: 'io', p: { py: 0.0, lean: 0.12, hx: 0.3, sq: 0.05, be: 0.6, ear: 0.6 } },
  { f: 29, e: 'out', p: { py: -0.22, lean: 0.4, hx: 0, gy: 0.42, sq: -0.14, lift: 0, flx: 0.18, flz: 0.14, frx: -0.18, frz: -0.12, ear: 0.1 } },
  { f: 36, e: 'io', p: { ...READY } },
]);
export const parried = (r: string): r is 'sharp' | 'clean' => r === 'sharp' || r === 'clean';
