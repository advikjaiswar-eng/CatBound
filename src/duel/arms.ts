import type { WeaponId } from '../data/weapons';
import { WEAPONS } from '../data/weapons';
import { track, type Key, type Pose, type Track } from './pose';
import { guardPose, LIGHT, MORE, READY, RUN, WICK, type Hit, type Kind, type Swing } from './wick';

/**
 * The story's four weapons, cut for this fight. Each has its own stance, its own three swings, its own heavy and its own answer to a
 * sharp parry. The parry itself is the same on all of them: same frames, same rules, so picking one is taste and not a tax.
 */
export interface Arm {
  id: WeaponId; name: string; blurb: string; ready: Pose; run: Pose; light: Swing[]; more: Record<Exclude<Kind, 'light'>, Swing>;
  /** The part that hurts, from the hand, and how thick it is. */ blade: readonly [number, number]; thick: number; /** Where along it a blow is met. */ meet: number;
  /** How close he walks in for a swing. 0: he stays where he is. */ near: number; /** Mana for a full hit. */ mana: number; /** What one cut adds to the other man's temper. */ rude: number; /** Frames a cut holds both of them. */ stop: number;
  parry: Track[][]; deflect: Track[][]; block: Track[]; loose: Track[][]; /** Chance of a critical hit gained by every scratch. */ crit: number;
}

type Keys = Key[]; type Side = 1 | -1;
const cutTo = (base: Pose, s: Omit<Swing, 'keys' | 'kind' | 'on'>, keys: Keys, kind: Kind = 'light'): Swing => ({ kind, on: s.hits[0]!.on, ...s, keys: track(base, [...keys, { f: s.total, e: 'io', p: { ...base } }]) });
const one = (a: number, b: number, more: Partial<Hit> = {}): Hit[] => [{ on: [a, b], ...more }];
/** A sword move carried over to another weapon: slower or quicker, heavier or lighter, and back to that weapon's own stance. */
const carry = (s: Swing, k: number, force: number, base: Pose, extra: Partial<Swing> = {}): Swing => {
  const f = (n: number) => Math.round(n * k), a = f(s.on[0]), hits: Hit[] = [{ on: [a, a + 2] }], keys = s.keys.map((q, i) => ({ ...q, f: q.f * k, p: i === s.keys.length - 1 ? base : q.p }));
  return { ...s, damage: Math.round(s.damage * force), ...(s.full ? { full: Math.round(s.full * force) } : {}), on: hits[0]!.on, hits, next: f(s.next), walk: f(s.walk), total: f(s.total), keys, ...extra };
};
/** Everything a weapon does when it is in the way, from the shape it makes when it is up and the shape it makes when it throws a blow off. */
const guards = (base: Pose, up: (s: Side) => Partial<Pose>, push: (s: Side) => Partial<Pose>, off: (s: Side) => Partial<Pose>, miss: (s: Side) => Partial<Pose>) => ({
  parry: ([1, -1] as const).map((s) => track(base, [{ f: 2, p: up(s) }, { f: 9, e: 'io', p: { pz: 0.05 } }, { f: 14, e: 'io', p: { py: -0.09, lean: 0.24, twist: 0.2 * s, eye: 0.9, ...miss(s) } }, { f: 22, e: 'io', p: {} }, { f: 32, e: 'io', p: { ...base } }])),
  deflect: ([1, -1] as const).map((s) => track(base, [{ f: 1, p: { ...up(s), pz: 0.13, lean: 0.24, sq: 0.07, eye: 0.6, ...push(s) } }, { f: 4, p: { pz: 0.1, twist: 0.42 * s, sq: 0, ...off(s) } }, { f: 12, e: 'io', p: { eye: 0.85 } }, { f: 26, e: 'io', p: { ...base } }])),
  block: track(base, [{ f: 2, p: { ...up(1), pz: -0.13, lean: -0.2, py: -0.15, hx: 0.2, sq: -0.09, eye: 0.3, ear: 0.6 } }, { f: 9, e: 'io', p: { pz: -0.08 } }, { f: 18, e: 'io', p: { ...base } }]),
  loose: ([1, -1] as const).map((s) => track(base, [{ f: 2, p: { ...up(s), py: -0.14, lean: 0.3, sq: 0.08, eye: 0.55, ear: -0.6, ...push(s), pz: 0.16 } }, { f: 8, e: 'io', p: { pz: 0.12 } }, { f: 14, e: 'io', p: { py: -0.09, lean: 0.24, eye: 0.9, ...miss(s) } }, { f: 32, e: 'io', p: { ...base } }])),
});

const SWORD: Arm = {
  id: 'sword', name: WEAPONS.sword.name, blurb: 'Balanced.', ready: READY, run: RUN, light: LIGHT, more: MORE, blade: WICK.blade, thick: WICK.thick, meet: 0.88, near: 1.45, mana: WEAPONS.sword.manaPerHit, rude: 1, stop: 3, crit: 0,
  ...guards(READY, (s) => guardPose(s), (s) => ({ ga: -0.35 * s, gy: 0.68, gr: 0.5, ba: 1.05 * s, be: 0.72 }), (s) => ({ ga: 0.25 * s, gy: 0.74, gr: 0.46, ba: 1.75 * s, be: 0.95 }), (s) => ({ gy: 0.44, be: 0.12, ba: 0.55 * s, ga: -0.2 * s, gr: 0.44 })),
};

// --- claws: a pair. The left one always mirrors the right one's angle, so `ba` turns both of them. ---------------------------------
/** Low and forward, both paws up in front of his chest. */
const CREEP: Pose = { ...READY, py: -0.1, lean: 0.26, twist: 0, hx: -0.12, hy: 0, ga: -0.5, gy: 0.52, gr: 0.36, ba: 0.25, be: 0.5, edge: 0, la: 0.5, ly: 0.52, lr: 0.36, two: 0, flx: 0.15, flz: 0.14, frx: -0.15, frz: -0.16 };
const RIGHT: Keys = [
  { f: 2, p: { py: -0.13, lean: 0.12, twist: -0.6, hy: 0.45, ga: -1.35, gy: 0.78, gr: 0.42, ba: -1.4, be: 0.5, ear: -0.4, eye: 0.7, frz: -0.24, sq: -0.05 } },
  { f: 4, e: 'lin', p: { ba: -0.6, ga: -0.6, gr: 0.5, twist: -0.1, flz: 0.32 } },
  { f: 6, e: 'lin', p: { pz: 0.18, lean: 0.4, twist: 0.5, hy: -0.35, ga: 0.35, gy: 0.52, gr: 0.52, ba: 0.95, be: 0, sq: 0.06 } },
  { f: 9, p: { twist: 0.68, ga: 0.7, ba: 1.6, be: -0.05, sq: 0 } },
];
const LEFT: Keys = [
  { f: 2, p: { py: -0.13, lean: 0.12, twist: 0.6, hy: -0.45, la: 1.35, ly: 0.78, lr: 0.42, ba: -1.4, be: 0.5, ear: -0.4, eye: 0.7, frz: 0.3, flz: -0.2, sq: -0.05 } },
  { f: 4, e: 'lin', p: { ba: -0.6, la: 0.6, lr: 0.5, twist: 0.1 } },
  { f: 6, e: 'lin', p: { pz: 0.18, lean: 0.4, twist: -0.5, hy: 0.35, la: -0.35, ly: 0.52, lr: 0.52, ba: 0.95, be: 0, sq: 0.06 } },
  { f: 9, p: { twist: -0.68, la: -0.7, ba: 1.6, be: -0.05, sq: 0 } },
];
const at = (k: Keys, n: number): Keys => k.map((q) => ({ ...q, f: q.f + n }));
const WIDE: Partial<Pose> = { py: 0.02, lean: -0.12, twist: 0, hy: 0, ga: -1.3, gy: 0.92, gr: 0.44, la: 1.3, ly: 0.92, lr: 0.44, ba: -1.0, be: 0.9, sq: 0.08 }, SHUT: Partial<Pose> = { py: -0.14, pz: 0.2, lean: 0.5, ga: 0.12, gy: 0.6, gr: 0.5, la: -0.12, ly: 0.6, lr: 0.5, ba: 0.7, be: 0.05, sq: -0.05 }, RIP: Partial<Pose> = { lean: 0.3, ga: -1.15, gy: 0.56, gr: 0.5, la: 1.15, ly: 0.56, lr: 0.5, ba: -1.1, be: 0.1, sq: 0.05 };
const CLAWS: Arm = {
  id: 'claws', name: WEAPONS.claws.name, blurb: 'Fast and close. Every scratch makes a critical hit likelier.', ready: CREEP, run: { ...RUN, ba: 0.2, be: 0.1, ga: -1.0, la: 1.0, ly: 0.44, lr: 0.36 }, blade: [0.08, 0.66], thick: 0.11, meet: 0.42, near: 1.15, mana: 4, rude: 0.6, stop: 2, crit: WEAPONS.claws.critBuild,
  light: [
    cutTo(CREEP, { damage: 4, hits: one(4, 6), next: 9, walk: 12, total: 24, step: 1.1 }, RIGHT), cutTo(CREEP, { damage: 4, hits: one(4, 6, { hand: 'l' }), next: 9, walk: 12, total: 24, step: 1.1 }, LEFT),
    // Both at once, in, and then out again.
    cutTo(CREEP, { damage: 4, hits: [{ on: [6, 7], hand: 'b' }, { on: [10, 11], hand: 'b' }], next: 17, walk: 18, total: 32, step: 1.3 }, [{ f: 3, p: { ...WIDE, ear: -0.4, eye: 0.7 } }, { f: 7, e: 'lin', p: SHUT }, { f: 8, p: {} }, { f: 11, e: 'lin', p: RIP }, { f: 18, e: 'io', p: { py: -0.1 } }]),
  ],
  more: {
    // Four scratches and a pounce, as fast as he can go.
    heavy: cutTo(CREEP, { damage: 4, full: 7, at: 10, hits: [{ on: [14, 15] }, { on: [18, 19], hand: 'l' }, { on: [22, 23] }, { on: [26, 27], hand: 'l' }, { on: [32, 33], hand: 'b' }], next: 42, walk: 43, total: 58, step: 2.2 }, [
      { f: 4, p: { py: -0.2, lean: 0.5, ga: -1.2, la: 1.2, gy: 0.4, ly: 0.4, ba: -0.6, be: 0.1, ear: -0.8, eye: 0.6 } }, { f: 10, e: 'io', p: { py: -0.27, pz: -0.12, lean: 0.62, hx: -0.4, sq: -0.12 } },
      ...at(RIGHT.slice(0, 3), 10), ...at(LEFT.slice(1, 3), 13.4), ...at(RIGHT.slice(1, 3), 17.4), ...at(LEFT.slice(1, 3), 21.4), { f: 30, p: WIDE }, { f: 33, e: 'lin', p: SHUT }, { f: 42, e: 'io', p: { eye: 0.9 } }], 'heavy'),
    run: carry(MORE.run, 0.85, 0.85, CREEP), roll: carry(MORE.roll, 0.8, 0.85, CREEP), stab: carry(MORE.stab, 1, 0.85, CREEP), vault: carry(MORE.vault, 1, 0.9, CREEP),
    // Inside his guard, and both paws up the front of his coat.
    riposte: cutTo(CREEP, { damage: 11, hits: [{ on: [10, 11], hand: 'b' }, { on: [15, 16], hand: 'b' }], next: 23, walk: 24, total: 38, step: 1.9 }, [
      { f: 4, p: { py: -0.24, pz: 0.02, lean: 0.6, ga: -0.7, la: 0.7, gy: 0.34, ly: 0.34, gr: 0.34, lr: 0.34, ba: -0.2, be: -0.2, ear: -0.7, eye: 0.6, sq: -0.12 } }, { f: 8, e: 'io', p: { pz: 0.12 } },
      { f: 11, e: 'lin', p: { py: 0.02, pz: 0.26, lean: 0.1, ga: -0.2, la: 0.2, gy: 0.85, ly: 0.85, gr: 0.5, lr: 0.5, ba: 0.1, be: 0.8, sq: 0.14 } }, { f: 13, p: WIDE }, { f: 16, e: 'lin', p: SHUT }, { f: 23, e: 'io', p: {} }], 'riposte'),
  },
  ...guards(CREEP, (s) => ({ py: -0.12, pz: 0.04, lean: 0.12, twist: -0.1 * s, hx: 0, hy: 0.08 * s, ga: -0.28, gy: 0.74, gr: 0.44, la: 0.28, ly: 0.74, lr: 0.44, ba: 0.95, be: 0.62, two: 0, flx: 0.18, flz: 0.16, frx: -0.18, frz: -0.18, ear: -0.3, eye: 0.7, sq: -0.03 }),
    () => ({ ga: -0.2, gy: 0.82, gr: 0.6, la: 0.2, ly: 0.82, lr: 0.6, ba: 0.75, be: 0.6 }), () => ({ ga: -1.0, gy: 0.84, gr: 0.5, la: 1.0, ly: 0.84, lr: 0.5, ba: -0.7, be: 0.5 }), () => ({ gy: 0.46, ly: 0.46, ga: -0.35, la: 0.35, gr: 0.46, lr: 0.46, ba: 0.2, be: 0 })),
};

// --- hammer: slow, and the floor feels it ----------------------------------------------------------------------------------------
const SHOULDER: Pose = { ...READY, py: -0.05, lean: 0.06, twist: -0.3, ga: -0.78, gy: 0.6, gr: 0.27, ba: -0.5, be: 1.9, edge: 0.6, two: 1, flx: 0.18, flz: 0.15, frx: -0.2, frz: -0.14 };
const HAMMER: Arm = {
  id: 'hammer', name: WEAPONS.hammer.name, blurb: 'Slow and heavy. The third swing cracks the floor.', ready: SHOULDER, run: { ...RUN, ga: -1.2, gy: 0.5, ba: -2.8, be: 0.5 }, blade: [0.78, 1.46], thick: 0.26, meet: 0.62, near: 1.5, mana: WEAPONS.hammer.manaPerHit, rude: 1.6, stop: 5, crit: 0,
  light: [
    cutTo(SHOULDER, { damage: 13, hits: one(14, 16), next: 27, walk: 30, total: 50, step: 1.1 }, [
      { f: 6, p: { py: -0.12, lean: 0.1, twist: -1.0, tip: 0.1, hy: 0.8, ga: -1.65, gy: 0.52, gr: 0.4, ba: -2.4, be: 0.25, edge: 0, flz: 0.1, frz: -0.26, ear: -0.3, eye: 0.7, sq: -0.06 } }, { f: 11, e: 'io', p: { twist: -1.15, ba: -2.6, be: 0.1, pz: -0.05 } }, { f: 13, e: 'in', p: { ba: -1.6, ga: -1.2, twist: -0.6, flz: 0.4 } },
      { f: 16, e: 'lin', p: { py: -0.15, pz: 0.16, lean: 0.34, twist: 0.8, hy: -0.55, ga: 0.6, gy: 0.52, gr: 0.5, ba: 1.15, be: -0.02, frz: -0.34, sq: 0.08 } }, { f: 21, p: { twist: 1.15, tip: -0.12, hy: -0.8, ga: 1.05, ba: 2.2, be: 0.06, sq: 0 } }, { f: 33, e: 'io', p: { ba: 2.3, py: -0.12, eye: 0.85 } }]),
    cutTo(SHOULDER, { damage: 13, hits: one(14, 16), next: 27, walk: 30, total: 50, step: 1.1 }, [
      { f: 6, p: { py: -0.16, lean: 0.16, twist: 1.1, tip: -0.12, hy: -0.85, ga: 1.15, gy: 0.44, gr: 0.4, ba: 2.45, be: -0.1, edge: 0, flz: -0.16, frz: 0.14, ear: -0.3, eye: 0.7, sq: -0.06 } }, { f: 11, e: 'io', p: { twist: 1.2, ba: 2.6, pz: -0.05 } }, { f: 13, e: 'in', p: { ba: 1.6, ga: 0.7, twist: 0.6, frz: 0.4 } },
      { f: 16, e: 'lin', p: { py: -0.06, pz: 0.16, lean: 0.2, twist: -0.7, hy: 0.5, ga: -0.6, gy: 0.66, gr: 0.48, ba: -1.15, be: 0.3, flz: -0.3, sq: 0.08 } }, { f: 21, p: { twist: -1.0, ga: -1.0, gy: 0.8, ba: -1.9, be: 0.8, sq: 0 } }, { f: 33, e: 'io', p: { py: -0.06, eye: 0.85 } }]),
    cutTo(SHOULDER, { damage: 19, hits: one(21, 22, { area: { radius: 1.9, ahead: 1.45 } }), next: 39, walk: 41, total: 62, step: 1.4 }, [
      { f: 6, p: { py: 0.03, lean: -0.22, twist: -0.3, hx: -0.15, hy: 0.25, ga: -0.6, gy: 0.94, gr: 0.2, ba: 0, be: 2.0, edge: 1, flx: 0.16, flz: 0.02, frx: -0.18, frz: -0.14, ear: 0.3, sq: 0.08, eye: 0.7 } }, { f: 15, e: 'io', p: { py: 0.08, lean: -0.4, gy: 1.06, gr: 0.08, be: 2.75, sq: 0.12, pz: -0.06 } }, { f: 18, e: 'in', p: { lean: -0.05, be: 1.9, gy: 1.02, gr: 0.2, flz: 0.4, pz: 0.08 } },
      { f: 21, e: 'lin', p: { py: -0.24, pz: 0.2, lean: 0.7, twist: 0.06, hx: -0.35, hy: 0, ga: -0.1, gy: 0.4, gr: 0.5, ba: 0, be: -0.2, frz: -0.36, sq: -0.12 } }, { f: 25, p: { gy: 0.46, be: -0.1, sq: -0.05 } }, { f: 42, e: 'io', p: { py: -0.2, lean: 0.6, eye: 0.9 } }]),
  ],
  more: {
    // Dragged round behind him, up over his ears, and into the ground.
    heavy: cutTo(SHOULDER, { damage: 20, full: 48, at: 16, hits: one(26, 27, { area: { radius: 2.7, ahead: 1.6 } }), next: 47, walk: 48, total: 74, step: 1.7 }, [
      { f: 6, p: { py: -0.14, lean: 0.3, twist: -0.9, hy: 0.75, ga: -1.5, gy: 0.44, gr: 0.38, ba: -2.6, be: -0.1, edge: 0.5, flz: 0.26, frz: -0.24, eye: 0.7 } }, { f: 16, e: 'io', p: { py: -0.25, pz: -0.14, lean: 0.4, twist: -1.2, hy: 1.0, ga: -1.8, gy: 0.4, ba: -2.95, be: -0.22, sq: -0.1, eye: 0.5, ear: -0.7 } },
      { f: 22, e: 'in', p: { py: 0.1, pz: 0.08, lean: -0.2, twist: -0.2, hy: 0.2, ga: -0.4, gy: 1.06, gr: 0.18, ba: 0, be: 2.3, lift: 0.7, sq: 0.14 } }, { f: 26, e: 'lin', p: { py: -0.3, pz: 0.26, lean: 0.82, twist: 0, hx: -0.4, hy: 0, ga: -0.08, gy: 0.4, gr: 0.52, be: -0.24, lift: 0, flz: 0.42, frz: -0.4, sq: -0.15 } }, { f: 31, p: { gy: 0.48, be: -0.1, sq: -0.05 } }, { f: 50, e: 'io', p: { lean: 0.7, eye: 0.9 } }], 'heavy'),
    run: carry(MORE.run, 1.3, 1.45, SHOULDER), roll: carry(MORE.roll, 1.4, 1.5, SHOULDER), stab: carry(MORE.stab, 1.1, 1.4, SHOULDER, { hits: [{ on: [6, 7], area: { radius: 2, ahead: 0.7 } }], on: [6, 7] }), vault: carry(MORE.vault, 1, 1.4, SHOULDER),
    // Low, from right behind him, and up under the chin.
    riposte: cutTo(SHOULDER, { damage: 30, hits: one(16, 18), next: 30, walk: 31, total: 52, step: 1.6 }, [
      { f: 5, p: { py: -0.2, lean: 0.34, twist: -1.0, hy: 0.8, ga: -1.6, gy: 0.4, gr: 0.38, ba: -2.5, be: -0.25, edge: 1, flz: 0.24, frz: -0.24, ear: -0.5, eye: 0.6, sq: -0.08 } }, { f: 13, e: 'io', p: { py: -0.24, twist: -1.15, ba: -2.7, pz: -0.06 } }, { f: 15, e: 'in', p: { ba: -1.2, be: -0.28, ga: -0.9, twist: -0.4, flz: 0.44 } },
      { f: 18, e: 'lin', p: { py: 0.04, pz: 0.22, lean: -0.02, twist: 0.35, hx: 0.25, hy: -0.2, ga: 0.1, gy: 0.8, gr: 0.5, ba: 0.1, be: 0.62, frz: -0.36, sq: 0.14 } }, { f: 23, p: { gy: 1.02, gr: 0.3, be: 1.8, lean: -0.24, sq: 0.03 } }, { f: 34, e: 'io', p: { be: 1.95, py: -0.02 } }], 'riposte'),
  },
  // The handle takes it, held out flat in both paws.
  ...guards(SHOULDER, (s) => ({ ...guardPose(s), gy: 0.72, gr: 0.38, ga: -0.62 * s, ba: 1.45 * s, be: 0.3, two: 0, la: 0.75 * s, ly: 0.85, lr: 0.46 }), (s) => ({ ga: -0.45 * s, gy: 0.8, gr: 0.52, ba: 1.35 * s, be: 0.35, la: 0.6 * s, ly: 0.95, lr: 0.6 }), (s) => ({ ga: -0.1 * s, gy: 0.78, gr: 0.44, ba: 1.9 * s, be: 0.7, la: 0.9 * s }), (s) => ({ gy: 0.46, be: 0.05, ba: 0.6 * s, ga: -0.2 * s, gr: 0.44, two: 1 })),
};

// --- staff: throws light, and would rather be over there --------------------------------------------------------------------------
const PLANTED: Pose = { ...READY, py: -0.03, lean: 0.05, twist: -0.12, hy: 0.1, ga: -0.72, gy: 0.52, gr: 0.36, ba: 0.15, be: 1.3, edge: 0.2, la: 0.55, ly: 0.5, lr: 0.32, two: 0 };
const bolt = { speed: 25 / 60, range: 19, radius: 0.35, big: false }, big = { speed: 17 / 60, range: 20, radius: 0.7, big: true };
const STAFF: Arm = {
  id: 'staff', name: WEAPONS.staff.name, blurb: 'Throws seeking sparks. Weak up close, best from four paces.', ready: PLANTED, run: { ...RUN, be: 0.35 }, blade: [0.25, 1.36], thick: 0.09, meet: 0.55, near: 0, mana: WEAPONS.staff.manaPerHit, rude: 0.7, stop: 3, crit: 0,
  light: [
    cutTo(PLANTED, { damage: 8, hits: one(8, 9, { shot: bolt }), next: 16, walk: 17, total: 32, step: 0 }, [
      { f: 3, p: { py: -0.05, lean: -0.05, twist: -0.4, hy: 0.35, ga: -0.95, gy: 0.74, gr: 0.24, ba: 0.4, be: 1.85, la: 0.2, ly: 0.7, lr: 0.46, ear: -0.2, eye: 0.7 } }, { f: 8, e: 'in', p: { py: -0.09, pz: 0.1, lean: 0.26, twist: 0.24, hy: -0.15, ga: -0.2, gy: 0.7, gr: 0.54, ba: 0, be: 0.2, la: 1.6, ly: 0.5, lr: 0.4, flz: 0.32, frz: -0.24, sq: 0.05 } }, { f: 11, p: { be: 0.34, gr: 0.48, sq: 0 } }, { f: 18, e: 'io', p: { eye: 0.9 } }]),
    cutTo(PLANTED, { damage: 8, hits: one(8, 9, { shot: bolt }), next: 16, walk: 17, total: 32, step: 0 }, [
      { f: 3, p: { py: -0.1, lean: 0.12, twist: 0.6, hy: -0.5, ga: 0.55, gy: 0.62, gr: 0.32, ba: 1.7, be: 0.35, la: 1.6, ly: 0.44, lr: 0.36, frz: 0.12, flz: -0.12, ear: -0.2, eye: 0.7 } }, { f: 8, e: 'in', p: { py: -0.05, pz: 0.08, lean: 0.14, twist: -0.3, hy: 0.25, ga: -0.35, gy: 0.82, gr: 0.5, ba: -0.05, be: 0.34, frz: 0.3, sq: 0.05 } }, { f: 11, p: { ba: -0.4, be: 0.5, gr: 0.46, sq: 0 } }, { f: 18, e: 'io', p: { eye: 0.9 } }]),
    // Both paws, once round his head, and a fat one.
    cutTo(PLANTED, { damage: 13, hits: one(14, 15, { shot: { ...bolt, radius: 0.55 } }), next: 28, walk: 29, total: 46, step: 0 }, [
      { f: 5, p: { py: 0.02, lean: -0.2, twist: -0.5, hx: -0.2, hy: 0.4, ga: -0.4, gy: 1.0, gr: 0.16, ba: -1.6, be: 0.5, two: 1, sq: 0.08, ear: 0.2, eye: 0.7 } }, { f: 10, e: 'lin', p: { ba: -4.4, be: 0.7, twist: 0.2 } }, { f: 14, e: 'in', p: { py: -0.14, pz: 0.16, lean: 0.46, twist: 0.05, hx: -0.2, hy: 0, ga: -0.12, gy: 0.7, gr: 0.56, ba: -6.283, be: 0.05, flz: 0.38, frz: -0.32, sq: -0.05 } }, { f: 18, p: { gr: 0.46, be: 0.14, sq: 0 } }, { f: 30, e: 'io', p: { eye: 0.9 } }, { f: 31, e: 'lin', p: { ba: 0 } }]),
  ],
  more: {
    heavy: cutTo(PLANTED, { damage: 14, full: 34, at: 12, hits: one(18, 19, { shot: big }), next: 34, walk: 35, total: 54, step: 0 }, [
      { f: 5, p: { py: -0.08, lean: 0.05, twist: 0, hy: 0, ga: -0.2, gy: 0.74, gr: 0.36, ba: 0, be: 1.52, two: 1, flx: 0.2, flz: 0.16, frx: -0.2, frz: -0.16, eye: 0.8 } }, { f: 12, e: 'io', p: { py: -0.16, pz: -0.1, lean: -0.12, gy: 0.86, gr: 0.24, be: 1.9, sq: -0.06, eye: 0.5, ear: -0.5 } },
      { f: 18, e: 'in', p: { py: -0.16, pz: 0.22, lean: 0.5, hx: -0.2, gy: 0.68, gr: 0.6, be: 0.04, flz: 0.42, frz: -0.38, sq: 0.06 } }, { f: 22, p: { pz: 0.1, gr: 0.42, be: 0.3, sq: 0 } }, { f: 36, e: 'io', p: { eye: 0.9 } }], 'heavy'),
    run: carry(MORE.run, 1, 0.9, PLANTED), roll: carry(MORE.roll, 1, 0.9, PLANTED), stab: carry(MORE.stab, 1, 0.9, PLANTED), vault: carry(MORE.vault, 1, 0.9, PLANTED), riposte: carry(MORE.riposte, 1, 0.95, PLANTED),
  },
  // A quarterstaff: one paw near each end, and the blow lands in the middle.
  ...guards(PLANTED, (s) => ({ ...guardPose(s), gy: 0.78, gr: 0.46, ga: -0.85 * s, ba: 1.55 * s, be: 0.12, two: 0, la: 0.8 * s, ly: 0.86, lr: 0.48 }), (s) => ({ ga: -0.68 * s, gy: 0.86, gr: 0.58, ba: 1.5 * s, be: 0.16, la: 0.62 * s, ly: 0.94, lr: 0.6 }), (s) => ({ ga: -0.3 * s, gy: 0.8, gr: 0.46, ba: 2.1 * s, be: 0.5, la: 1.0 * s, ly: 0.7 }), (s) => ({ gy: 0.5, be: 0.2, ba: 0.6 * s, ga: -0.25 * s, gr: 0.42 })),
};
export const ARMS: Record<WeaponId, Arm> = { sword: SWORD, claws: CLAWS, hammer: HAMMER, staff: STAFF };
