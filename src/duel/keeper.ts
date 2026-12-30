import { REST, track, type Pose, type Track } from './pose';

/** The man you practise on. The Snuffer proper comes later; this is his height, his weapon and his first two attacks. */
export const KEEPER = {
  hp: 700, radius: 0.4, height: 2.15,
  /** The weapon that hurts: from here to here along the pole, and how thick it is. */ blade: [0.7, 1.78] as const, thick: 0.17,
  /** Metres a second. */ stalk: 1.15, close: 2.7, back: 1.2,
  /** Radians a frame while he may still turn, and how long before contact he stops. */ turn: 0.1, commit: 8,
  /** Where he likes the head of the pole to land, and how far he will back off to get it there. */ spacing: 2.45, give: 0.95, range: 4.1,
  /** Frames between attacks. */ wait: [12, 50] as const, hurry: 0.28,
  catchUp: 1,
} as const;

export const STAND: Pose = {
  ...REST, py: -0.04, lean: 0.3, twist: -0.22, hx: 0.1, hy: 0.18, ga: -0.95, gy: 0.98, gr: 0.42, ba: -0.95, be: -0.3, edge: 0, la: 0.7, ly: 0.9, lr: 0.34, two: 0,
  flx: 0.18, flz: 0.14, frx: -0.2, frz: -0.12,
};

export interface Blow { f: number; damage: number; /** Most he will step for it, and the frames he does it in. */ step: number; go: readonly [number, number]; /** How the weapon sits when a blade has stopped it, on top of the pose. */ caught: Partial<Pose> }
export interface Attack { name: 'Knock' | 'Two-Step'; blows: Blow[]; /** Frames a blow can hurt for. */ on: number; total: number; keys: Track[] }

export const ATTACKS: Attack[] = [
  // Everything goes up. It waits there, sinks half a hand, and comes down.
  { name: 'Knock', on: 3, total: 88, blows: [{ f: 34, damage: 28, step: 1.5, go: [23, 33], caught: { gr: -0.38, be: 0.4, gy: 0.02, pz: -0.16, lean: -0.14 } }], keys: track(STAND, [
    { f: 3, p: { lean: 0.42, py: -0.12, gy: 0.92, be: -0.42, ba: -0.4, two: 0.6, sq: -0.03 } },
    { f: 13, e: 'out', p: { py: 0.04, pz: -0.1, lean: -0.24, twist: -0.42, hx: 0.3, hy: 0.36, ga: -0.62, gy: 1.86, gr: 0.24, ba: 0.05, be: 2.15, two: 1, flx: 0.17, flz: 0.06, frx: -0.22, frz: -0.3, sq: 0.05 } },
    { f: 25, e: 'io', p: { lean: -0.32, be: 2.36, gy: 1.92, pz: -0.14 } },
    { f: 30, e: 'io', p: { py: -0.05, lean: -0.36, be: 2.5, gy: 1.86, sq: -0.04, flz: 0.42 } },
    { f: 34, e: 'in', p: { py: -0.2, pz: 0.18, lean: 0.62, twist: 0.14, hx: -0.2, hy: -0.05, ga: -0.1, gy: 1.06, gr: 0.62, ba: 0, be: -0.12, frz: -0.42, sq: -0.04 } },
    { f: 36, e: 'lin', p: { py: -0.27, lean: 0.74, gy: 0.86, be: -0.36 } },
    { f: 38, e: 'out', p: { be: -0.3, gy: 0.9 } },
    { f: 58, e: 'io', p: { lean: 0.68, py: -0.24, be: -0.33 } },
    { f: 88, e: 'io', p: { ...STAND } },
  ]) },
  // Everything goes round. Once each way, one foot each.
  { name: 'Two-Step', on: 3, total: 100, blows: [{ f: 30, damage: 22, step: 1.3, go: [19, 29], caught: { gr: -0.32, ba: -0.36, be: 0.14, pz: -0.1, twist: -0.12 } }, { f: 48, damage: 22, step: 1.1, go: [37, 47], caught: { gr: -0.32, ba: 0.36, be: 0.14, pz: -0.1, twist: 0.12 } }], keys: track(STAND, [
    { f: 3, p: { lean: 0.34, py: -0.08, twist: 0.05, be: -0.34, ba: -0.3 } },
    { f: 13, e: 'out', p: { py: -0.22, pz: -0.05, lean: 0.42, twist: -1.0, tip: -0.1, hx: -0.12, hy: 0.85, ga: -1.7, gy: 0.94, gr: 0.5, ba: -2.35, be: 0.12, two: 0.0, la: 0.35, ly: 1.1, lr: 0.5, flx: 0.2, flz: 0.2, frx: -0.22, frz: -0.26 } },
    { f: 23, e: 'io', p: { twist: -1.12, ba: -2.5, py: -0.25 } },
    { f: 27, e: 'in', p: { twist: -0.72, ga: -1.35, ba: -1.75, flz: 0.42, pz: 0.05 } },
    { f: 30, e: 'lin', p: { py: -0.2, pz: 0.14, lean: 0.4, twist: 0.1, hy: 0, ga: -0.22, gy: 0.9, gr: 0.6, ba: 0, be: -0.06, la: 1.2, ly: 1.0 } },
    { f: 33, e: 'lin', p: { twist: 0.75, hy: -0.6, ga: 0.8, ba: 1.55, be: 0.02, frz: -0.34 } },
    { f: 38, e: 'out', p: { py: -0.14, lean: 0.3, twist: 1.02, tip: 0.1, hy: -0.85, ga: 1.25, gy: 1.12, gr: 0.46, ba: 2.3, be: 0.3, two: 1, flz: 0.1, frz: 0.05 } },
    { f: 43, e: 'io', p: { twist: 1.08, ba: 2.42, be: 0.34, frz: 0.3 } },
    { f: 45, e: 'in', p: { twist: 0.74, ga: 0.95, ba: 1.72, be: 0.2, frz: 0.44 } },
    { f: 48, e: 'lin', p: { py: -0.22, pz: 0.16, lean: 0.46, twist: -0.1, hy: 0, ga: 0.12, gy: 0.94, gr: 0.6, ba: 0, be: -0.08, flz: -0.3 } },
    { f: 51, e: 'lin', p: { twist: -0.8, hy: 0.5, ga: -0.95, ba: -1.5, be: 0.0 } },
    { f: 56, e: 'out', p: { twist: -1.0, ga: -1.2, ba: -2.1, be: -0.12, py: -0.27, lean: 0.55, hx: 0.25 } },
    { f: 74, e: 'io', p: { be: -0.18, py: -0.24, two: 0.6 } },
    { f: 100, e: 'io', p: { ...STAND } },
  ]) },
];
/** His last blow was thrown off, and it takes him with it. */
export const REEL = { total: 74, keys: [1, -1].map((s) => track(STAND, [
  { f: 4, p: { pz: -0.2, py: -0.02, lean: -0.34, twist: 0.5 * s, tip: 0.12 * s, hx: 0.36, hy: -0.2 * s, ga: -0.9, gy: 1.55, gr: 0.5, ba: -0.9 * s, be: 1.35, two: 0, la: 1.4, ly: 1.5, lr: 0.6, flx: 0.24, flz: 0.1, frx: -0.24, frz: -0.42, sq: 0.04 } },
  { f: 12, e: 'io', p: { lean: -0.42, be: 1.6, py: -0.1 } },
  { f: 22, e: 'io', p: { py: -0.3, lean: 0.5, hx: 0.3, gy: 1.1, ga: -0.6, ba: -0.3, be: 1.2, la: 0.9, ly: 0.75, lr: 0.4, two: 0, twist: 0.1 * s, tip: 0 } },
  { f: 50, e: 'io', p: { py: -0.32, lean: 0.56 } },
  { f: 74, e: 'io', p: { ...STAND } },
])) };
export const DOWN = track(STAND, [
  { f: 5, p: { pz: -0.16, lean: -0.36, hx: 0.4, gy: 1.4, be: 1.1, la: 1.4, ly: 1.4, lr: 0.55 } },
  { f: 30, e: 'in', p: { py: -0.62, pz: 0.02, lean: 0.62, hx: 0.5, hy: 0, ga: -0.5, gy: 1.05, gr: 0.44, ba: -0.2, be: 1.4, la: 0.4, ly: 0.5, lr: 0.4, frz: -0.5, flz: 0.2 } },
  { f: 90, e: 'io', p: { lean: 0.76, hx: 0.6 } },
]);
