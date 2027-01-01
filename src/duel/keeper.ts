import { REST, track, type Pose, type Track } from './pose';

/** The Snuffer, in his first form: the Keeper. Heavy, patient, precise. Every number of his is here. */
/** The first time anybody meets him. Less of him to get through, slower, and only the blows that teach something: one to parry, two to parry, one to jump, one to dodge. */
export const MILD = { hp: 430, slow: 1.75, /** What his blows are worth, next to the ones on the mountain. */ soft: 0.6, /** Every time he has won, he comes back with this much less. He does not want to win. */ tires: 90, moves: ['Knock', 'Two-Step', 'Low Sweep', 'Snuff'] as readonly Name[], string: 2 } as const;
export const KEEPER = {
  /** Everything he does takes this many times as long as it is written below. He is an early boss. A later form, or a later boss, can be 1. */ slow: 1.6, /** The same for the Swat he answers non-stop swinging with. */ swat: 1.3,
  hp: 900, radius: 0.4, height: 2.15,
  /** The weapon that hurts: from here to here along the pole, and how thick it is. */ blade: [0.7, 1.78] as const, thick: 0.17,
  /** Radians a frame while he may still turn, and how long before contact he stops. */ turn: 0.1, commit: 8,
  /** Where he likes the head of the pole to land, and how far he will back off to get it there. */ spacing: 2.45, give: 0.95,
  /** After a blow that leads on, frames until the next move starts. */ follow: 9,
  /** What a cut is worth in a wind-up, and when he is only standing there with the pole between you. */ guarded: 0.4, braced: 0.15, /** A strike from over his head while his string is still going on. The pole is no use up there, but he has not lost his feet. */ over: 0.4, /** Radians off his nose from which nothing is in the way. */ behind: 1.92,
  /** This many cuts outside an opening, and he answers. They are forgotten after `calm` frames. */ greed: 3, calm: 150, /** And for this long after his answer he keeps the pole between you, so cuts only graze him. */ wary: 240,
  /** Left alone this long, what has been scorched starts to heal, this much a frame. */ mend: 180, heal: 0.25,
} as const;

export const STAND: Pose = {
  ...REST, py: -0.04, lean: 0.3, twist: -0.22, hx: 0.1, hy: 0.18, ga: -0.95, gy: 0.98, gr: 0.42, ba: -0.95, be: -0.3, edge: 0, la: 0.7, ly: 0.9, lr: 0.34, two: 0,
  flx: 0.18, flz: 0.14, frx: -0.2, frz: -0.12,
};

export type Name = 'Knock' | 'False Knock' | 'Two-Step' | 'Long Walk' | 'Low Sweep' | 'Shoulder' | 'Snuff' | 'Bell Drop' | 'Swat';
/** What answers a blow. Only `parry` can be turned with the sword. */
export type Answer = 'parry' | 'jump' | 'dodge';
/** `pole` is the pole as drawn. `body` is his shoulder, `cap` the snuffer coming down over somebody, `slam` the floor round it. */
export type Part = 'pole' | 'body' | 'cap' | 'slam';
export interface Blow {
  f: number; damage: number; answer: Answer; /** Metres it shoves you back, parried or not. */ shove?: number; /** Most he will step for it, and the frames he does it in. */ step: number; go: readonly [number, number]; /** How the weapon sits when a blade has stopped it, on top of the pose. */ caught: Partial<Pose>;
  part?: Part; /** Frames it can hurt for. */ on?: number; /** He may leave the move here and go on into another. */ cut?: boolean; steals?: boolean; /** How far away he wants to be when it lands, if not his usual. */ spacing?: number;
}
export type Role = 'opener' | 'link' | 'finisher';
export interface Move {
  name: Name; roles: readonly Role[]; /** Nearest and furthest he will start it from, and where he likes it best. */ range: readonly [number, number, number];
  blows: Blow[]; /** The frame he can move again, if it was the end of the string. */ total: number; keys: Track[];
  /** Holds back longer than it seems to promise. */ delayed?: boolean; /** Catches somebody who only rolls, or who only parries, or who stays up in the air. */ beats?: { dodge?: number; parry?: number; jump?: number; far?: number };
  leap?: { up: number; down: number; high: number }; /** A wave through the stone, this long after the start. */ ring?: Blow;
}

/** How far the wave has gone, `k` frames after the floor broke. It gathers under him for 22 frames, long enough to finish the dodge that got you out from under the bell, then it runs. */
export const ringAt = (k: number) => (k <= 0 ? 0 : k < 22 ? 0.88 * (k / 22) ** 1.8 : 0.88 + (k - 22) * 0.16);

const KNOCK_UP: Parameters<typeof track>[1] = [
    { f: 3, p: { lean: 0.42, py: -0.12, gy: 0.92, be: -0.42, ba: -0.4, two: 0.6, sq: -0.03 } },
    { f: 13, e: 'out', p: { py: 0.04, pz: -0.1, lean: -0.24, twist: -0.42, hx: 0.3, hy: 0.36, ga: -0.62, gy: 1.86, gr: 0.24, ba: 0.05, be: 2.15, two: 1, flx: 0.17, flz: 0.06, frx: -0.22, frz: -0.3, sq: 0.05 } },
    { f: 25, e: 'io', p: { lean: -0.32, be: 2.36, gy: 1.92, pz: -0.14 } },
];
const back = { gr: -0.38, be: 0.4, gy: 0.02, pz: -0.16, lean: -0.14 };

export const MOVES: Record<Name, Move> = {
  // Everything goes up. It waits there, sinks half a hand, and comes down.
  Knock: { name: 'Knock', roles: ['opener', 'link', 'finisher'], range: [0.9, 4.3, 2.5], total: 98, beats: { jump: 1 }, blows: [{ f: 34, damage: 25, answer: 'parry', step: 1.7, go: [21, 33], caught: back }], keys: track(STAND, [
    ...KNOCK_UP,
    { f: 30, e: 'io', p: { py: -0.05, lean: -0.36, be: 2.5, gy: 1.86, sq: -0.04, flz: 0.42 } },
    { f: 34, e: 'in', p: { py: -0.2, pz: 0.18, lean: 0.62, twist: 0.14, hx: -0.2, hy: -0.05, ga: -0.1, gy: 1.06, gr: 0.62, ba: 0, be: -0.12, frz: -0.42, sq: -0.04 } },
    { f: 36, e: 'lin', p: { py: -0.27, lean: 0.74, gy: 0.86, be: -0.36 } },
    { f: 38, e: 'out', p: { be: -0.3, gy: 0.9 } },
    { f: 66, e: 'io', p: { lean: 0.7, py: -0.26, be: -0.33 } },
    { f: 98, e: 'io', p: { ...STAND } },
  ]) },
  // The same, up to the moment it should fall. He sees you flinch. Then he goes up on his toes and it does fall.
  'False Knock': { name: 'False Knock', roles: ['link', 'finisher'], range: [0.9, 4.6, 2.5], total: 124, delayed: true, beats: { parry: 1.4, jump: 1 }, blows: [{ f: 58, damage: 31, answer: 'parry', step: 2.0, go: [30, 57], caught: back }], keys: track(STAND, [
    ...KNOCK_UP,
    { f: 31, e: 'io', p: { be: 2.12, gy: 1.8, lean: -0.24, py: -0.08 } },
    { f: 36, e: 'out', p: { be: 2.42, gy: 1.94, lean: -0.34, hx: 0.36 } },
    { f: 49, e: 'io', p: { py: 0.09, lean: -0.42, be: 2.72, gy: 2.02, twist: -0.62, tip: 0.1, sq: 0.06, two: 0, la: 1.0, ly: 1.5, lr: 0.62 } },
    { f: 54, e: 'io', p: { be: 2.84, sq: -0.03, py: 0.02, flz: 0.46 } },
    { f: 58, e: 'in', p: { py: -0.26, pz: 0.24, lean: 0.74, twist: 0.42, tip: 0, hx: -0.2, hy: -0.3, ga: -0.12, gy: 1.12, gr: 0.72, ba: 0.06, be: -0.14, la: 2.1, ly: 1.0, lr: 0.5, frz: -0.5, sq: -0.05 } },
    { f: 60, e: 'lin', p: { py: -0.36, lean: 0.86, gy: 0.94, be: -0.38 } },
    { f: 64, e: 'out', p: { be: -0.34 } },
    { f: 92, e: 'io', p: { lean: 0.8, py: -0.34, two: 0.4, la: 0.9, ly: 0.8, lr: 0.4 } },
    { f: 124, e: 'io', p: { ...STAND } },
  ]) },
  // Everything goes round. Once each way, one foot each.
  'Two-Step': { name: 'Two-Step', roles: ['opener', 'link'], range: [0.9, 4.2, 2.6], total: 108, beats: { dodge: 1.6 }, blows: [{ f: 30, damage: 22, answer: 'parry', cut: true, step: 1.5, go: [18, 29], caught: { gr: -0.32, ba: -0.36, be: 0.14, pz: -0.1, twist: -0.12 } }, { f: 48, damage: 22, answer: 'parry', step: 1.5, go: [35, 47], caught: { gr: -0.32, ba: 0.36, be: 0.14, pz: -0.1, twist: 0.12 } }], keys: track(STAND, [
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
    { f: 78, e: 'io', p: { be: -0.18, py: -0.24, two: 0.6 } },
    { f: 108, e: 'io', p: { ...STAND } },
  ]) },
  // He just keeps coming. Up from the right, down from the left, a shove with the end of it. Then he stops, and there is one more.
  'Long Walk': { name: 'Long Walk', roles: ['opener', 'finisher'], range: [1.2, 6.2, 3.8], total: 152, delayed: true, beats: { dodge: 1.4, far: 1.6 }, blows: [
    { f: 30, damage: 22, answer: 'parry', cut: true, step: 2.6, go: [12, 29], caught: { gr: -0.3, ba: -0.3, be: -0.2, pz: -0.08 } }, { f: 46, damage: 22, answer: 'parry', cut: true, step: 1.7, go: [33, 45], caught: { gr: -0.3, ba: 0.3, be: 0.3, pz: -0.08 } },
    { f: 62, damage: 22, answer: 'parry', cut: true, step: 1.7, go: [49, 61], caught: { gr: -0.42, pz: -0.12, lean: -0.12 }, spacing: 2.6 }, { f: 88, damage: 24, answer: 'parry', step: 2.6, go: [66, 87], caught: back }], keys: track(STAND, [
    { f: 5, p: { lean: 0.22, py: -0.04, twist: -0.4, hy: 0.3, be: -0.3, ba: -1.5 } },
    { f: 15, e: 'out', p: { py: -0.14, lean: 0.4, twist: -0.85, tip: -0.14, hy: 0.75, ga: -1.6, gy: 0.86, gr: 0.46, ba: -2.2, be: -0.32, two: 0.2, la: 0.3, ly: 1.0, lr: 0.44, flz: 0.3, frz: -0.2 } },
    { f: 25, e: 'io', p: { twist: -1.0, ba: -2.35, py: -0.18 } },
    { f: 30, e: 'in', p: { py: -0.08, pz: 0.12, lean: 0.3, twist: 0.1, tip: 0.06, hy: 0, ga: -0.1, gy: 0.98, gr: 0.62, ba: 0, be: 0.06, two: 0.6, frz: 0.36, flz: -0.2 } },
    { f: 33, e: 'lin', p: { twist: 0.7, hy: -0.55, ga: 0.55, gy: 1.45, gr: 0.5, ba: 1.1, be: 0.85, lean: 0.12, tip: 0.16 } },
    { f: 38, e: 'out', p: { twist: 0.85, hy: -0.7, gy: 1.72, gr: 0.36, ba: 1.7, be: 1.25, two: 1, py: -0.02 } },
    { f: 42, e: 'io', p: { be: 1.35, ba: 1.6, flz: 0.42, frz: -0.1 } },
    { f: 46, e: 'in', p: { py: -0.18, pz: 0.14, lean: 0.5, twist: -0.05, tip: -0.08, hy: 0, ga: -0.05, gy: 1.04, gr: 0.62, ba: 0, be: -0.12, frz: -0.34 } },
    { f: 49, e: 'lin', p: { twist: -0.6, hy: 0.45, ga: -0.75, gy: 0.86, gr: 0.44, ba: -0.8, be: -0.34 } },
    { f: 54, e: 'out', p: { py: -0.2, pz: -0.14, lean: 0.24, twist: -0.8, hy: 0.66, ga: -1.35, gy: 1.1, gr: 0.36, ba: -0.12, be: 0.03, two: 0.4, tip: 0, frz: 0.3, flz: 0.05 } },
    { f: 58, e: 'io', p: { gr: 0.42, ga: -1.6, sq: -0.03 } },
    { f: 62, e: 'in', p: { pz: 0.26, lean: 0.52, twist: 0.4, hy: -0.35, ga: -0.12, gy: 1.06, gr: 0.86, ba: 0, be: -0.02, frz: 0.46, flz: -0.24, sq: 0.03 } },
    { f: 66, e: 'out', p: { gr: 0.8, lean: 0.48 } },
    // The rest is quiet. He straightens, and carries it up on the far side.
    { f: 76, e: 'io', p: { py: 0.02, pz: 0, lean: 0.02, twist: 0.5, hx: 0.12, hy: -0.4, ga: 0.35, gy: 1.62, gr: 0.3, ba: 0.9, be: 1.5, two: 1, tip: 0.1, flz: 0.2, frz: 0 } },
    { f: 83, e: 'io', p: { gy: 1.86, be: 2.2, ba: 0.6, lean: -0.24, twist: 0.62, sq: 0.05, flz: 0.44 } },
    { f: 88, e: 'in', p: { py: -0.26, pz: 0.22, lean: 0.7, twist: -0.2, tip: -0.1, hx: -0.2, hy: 0.1, ga: 0.08, gy: 1.08, gr: 0.66, ba: 0, be: -0.12, frz: -0.5, sq: -0.05 } },
    { f: 91, e: 'lin', p: { twist: -0.5, ga: -0.3, gy: 0.94, ba: -0.4, be: -0.36, lean: 0.82, py: -0.32 } },
    { f: 118, e: 'io', p: { lean: 0.74, py: -0.3 } },
    { f: 152, e: 'io', p: { ...STAND } },
  ]) },
  // Right down, and the whole length of it along the floor.
  'Low Sweep': { name: 'Low Sweep', roles: ['opener', 'link', 'finisher'], range: [0.9, 4.0, 2.2], total: 106, beats: { dodge: 1.3, parry: 1.1 }, blows: [{ f: 40, damage: 33, answer: 'jump', on: 2, step: 1.4, go: [22, 39], caught: {}, spacing: 2.2 }], keys: track(STAND, [
    { f: 6, p: { lean: 0.5, py: -0.2, twist: -0.4, gy: 0.8, be: -0.4, ba: -1.4 } },
    { f: 18, e: 'out', p: { py: -0.42, pz: -0.05, lean: 0.72, twist: -1.05, tip: -0.12, hx: -0.4, hy: 0.95, ga: -1.7, gy: 0.74, gr: 0.6, ba: -2.35, be: -0.09, two: 0, la: 0.5, ly: 0.62, lr: 0.6, flx: 0.26, flz: 0.34, frx: -0.28, frz: -0.32 } },
    { f: 33, e: 'io', p: { twist: -1.25, ba: -2.6, py: -0.46 } },
    { f: 36, e: 'in', p: { twist: -0.8, ga: -1.3, ba: -1.6, hy: 0.7 } },
    { f: 40, e: 'lin', p: { twist: 0.1, hy: 0, ga: -0.15, gy: 0.75, gr: 0.66, ba: 0, be: -0.08, la: 1.5 } },
    { f: 44, e: 'lin', p: { twist: 0.95, hy: -0.7, ga: 0.95, ba: 1.7, be: -0.06, la: 2.2, ly: 0.8 } },
    { f: 51, e: 'out', p: { twist: 1.3, hy: -0.9, ga: 1.3, ba: 2.45, py: -0.4, tip: 0.12 } },
    { f: 76, e: 'io', p: { twist: 1.1, py: -0.36, lean: 0.66, be: -0.12 } },
    { f: 106, e: 'io', p: { ...STAND } },
  ]) },
  // No pole in it at all. He turns his iron side and runs you down.
  Shoulder: { name: 'Shoulder', roles: ['opener', 'link'], range: [0.7, 3.2, 1.4], total: 88, beats: { dodge: 0.8 }, blows: [{ f: 28, damage: 22, answer: 'parry', part: 'body', on: 3, step: 2.2, go: [17, 27], caught: { pz: -0.34, lean: -0.4, tip: 0.1 }, spacing: 0.95 }], keys: track(STAND, [
    { f: 4, p: { lean: 0.1, py: -0.1, twist: 0.3, be: 0.2 } },
    { f: 13, e: 'out', p: { py: -0.44, pz: -0.34, lean: 0.3, twist: 0.8, tip: 0.22, hx: 0.1, hy: -0.7, ga: 0.6, gy: 0.92, gr: 0.3, ba: 2.0, be: 0.7, two: 0, la: 2.4, ly: 1.0, lr: 0.4, flz: 0.12, frz: -0.34, sq: -0.04 } },
    { f: 22, e: 'io', p: { py: -0.52, twist: 0.98, pz: -0.42, lean: 0.38, sq: -0.09 } },
    { f: 28, e: 'in', p: { py: -0.08, pz: 0.4, lean: 0.6, twist: 1.24, tip: -0.22, hx: -0.1, hy: -1.0, frz: 0.42, flz: -0.4, sq: 0.03 } },
    { f: 32, e: 'out', p: { pz: 0.3, lean: 0.5 } },
    { f: 54, e: 'io', p: { pz: 0.1, twist: 0.8, lean: 0.4 } },
    { f: 88, e: 'io', p: { ...STAND } },
  ]) },
  // The thing the pole is for. It goes up over you, turns its mouth down, and closes.
  Snuff: { name: 'Snuff', roles: ['finisher'], range: [0.8, 4.4, 2.0], total: 118, beats: { parry: 2, jump: 0.6 }, blows: [{ f: 52, damage: 33, answer: 'dodge', part: 'cap', on: 3, steals: true, step: 2.8, go: [26, 51], caught: {}, spacing: 1.45 }], keys: track(STAND, [
    { f: 6, p: { lean: 0.14, py: -0.08, twist: 0, two: 0.7, be: 0.2, ba: -0.4, hx: 0.1, hy: 0 } },
    { f: 20, e: 'out', p: { py: 0.05, pz: -0.06, lean: -0.16, twist: 0, hx: 0.28, ga: -0.25, gy: 1.96, gr: 0.34, ba: 0, be: 1.1, two: 1, flx: 0.24, flz: 0.02, frx: -0.24, frz: 0, sq: 0.06 } },
    { f: 38, e: 'io', p: { py: 0.1, gy: 2.22, gr: 0.5, be: 0.42, lean: 0.02, hx: 0.05, sq: 0.08 } },
    { f: 46, e: 'io', p: { gy: 2.28, be: 0.3, gr: 0.52 } },
    { f: 52, e: 'in', p: { py: -0.18, pz: 0.12, lean: 0.56, hx: -0.1, gy: 1.9, gr: 0.9, ga: -0.14, be: -1.24, flz: 0.34, frz: -0.24, sq: -0.05 } },
    { f: 56, e: 'out', p: { py: -0.24, lean: 0.62, gy: 1.94 } },
    // He grinds it, as you would a wick.
    { f: 66, e: 'io', p: { twist: 0.28, tip: 0.08, ga: 0.04 } }, { f: 76, e: 'io', p: { twist: -0.24, tip: -0.08, ga: -0.24 } },
    { f: 88, e: 'io', p: { twist: 0, tip: 0, py: -0.2 } },
    { f: 118, e: 'io', p: { ...STAND } },
  ]) },
  // He goes up and the bell comes down first. The floor carries what is left of it.
  'Bell Drop': { name: 'Bell Drop', roles: ['finisher'], range: [1.4, 9, 4.6], total: 158, beats: { far: 2.6, parry: 1.2 }, leap: { up: 26, down: 56, high: 2.5 }, ring: { f: 56, damage: 28, answer: 'jump', step: 0, go: [0, 0], caught: {} }, blows: [{ f: 56, damage: 33, answer: 'dodge', part: 'slam', on: 1, step: 0, go: [0, 0], caught: {}, spacing: 0.95 }], keys: track(STAND, [
    { f: 6, p: { lean: 0.36, py: -0.18, two: 0.8, be: 0.5, ba: -0.2 } },
    { f: 18, e: 'out', p: { py: -0.5, lean: 0.62, twist: 0, hx: -0.3, hy: 0, ga: -0.35, gy: 1.16, gr: 0.42, ba: 0, be: 1.25, two: 1, flx: 0.24, flz: 0.1, frx: -0.24, frz: -0.16, sq: -0.05 } },
    { f: 24, e: 'io', p: { py: -0.56, sq: -0.08 } },
    { f: 28, e: 'lin', p: { py: 0.08, lean: 0.1, gy: 1.7, be: 1.5, sq: 0.1, lift: 1, flz: -0.1, frz: -0.3 } },
    { f: 40, e: 'io', p: { py: 0.1, lean: -0.24, gy: 2.05, gr: 0.36, be: 1.75, hx: 0.3, sq: 0.03, flz: 0.18, frz: -0.24 } },
    { f: 48, e: 'io', p: { lean: 0.3, gy: 2.0, gr: 0.6, be: 0.1, hx: -0.2 } },
    { f: 56, e: 'in', p: { py: -0.42, pz: 0, lean: 0.52, hx: 0, gy: 2.12, gr: 0.6, ga: -0.12, be: -1.38, lift: 0, flx: 0.26, flz: 0.26, frx: -0.26, frz: -0.32, sq: -0.09 } },
    { f: 61, e: 'out', p: { py: -0.56, lean: 0.66, gy: 2.26, hx: 0.3, sq: -0.02 } },
    { f: 124, e: 'io', p: { lean: 0.74, hx: 0.45, py: -0.58 } },
    { f: 158, e: 'io', p: { ...STAND } },
  ]) },
  // The back of one hand, almost without looking. For anybody who will not leave him alone.
  Swat: { name: 'Swat', roles: ['link'], range: [0, 3.6, 1.8], total: 84, blows: [{ f: 28, damage: 24, answer: 'parry', shove: 2.2, on: 3, step: 0.9, go: [18, 27], caught: { ga: 0.3, ba: 0.6, gr: -0.2, twist: 0.2 }, spacing: 2.1 }], keys: track(STAND, [
    { f: 6, p: { py: 0.02, lean: 0.02, twist: 0.5, hx: 0.06, hy: -0.4, ga: 0.5, gy: 1.2, gr: 0.34, ba: 1.9, be: 0.36, two: 0, la: 1.8, ly: 0.9, lr: 0.32 } },
    { f: 20, e: 'io', p: { twist: 0.66, ba: 2.15, be: 0.42, ga: 0.62, hy: -0.6 } },
    { f: 24, e: 'io', p: { twist: 0.6, ba: 1.9 } },
    { f: 28, e: 'in', p: { py: -0.04, lean: 0.16, twist: -0.1, hy: 0.05, ga: -0.15, gy: 1.06, gr: 0.72, ba: 0, be: -0.12 } },
    { f: 31, e: 'lin', p: { twist: -0.6, hy: 0.5, ga: -1.0, ba: -1.5, be: 0.02 } },
    { f: 36, e: 'out', p: { twist: -0.75, ga: -1.25, ba: -1.95, be: 0.1, gr: 0.6 } },
    { f: 84, e: 'io', p: { ...STAND } },
  ]) },
};
export const ALL = Object.values(MOVES);

const paces = new Map<number, Record<Name, Move>>();
/** The same moves, slower. Blows land on whole frames; the poses between them stretch to fit. */
export function paced(slow: number): Record<Name, Move> {
  if (slow === 1) return MOVES; const had = paces.get(slow); if (had) return had;
  const r = (f: number) => Math.round(f * slow), hits = new Set<number>(), two = (g: readonly [number, number]) => [r(g[0]), r(g[1])] as const, blow = (b: Blow): Blow => ({ ...b, f: r(b.f), go: two(b.go) });
  const out = Object.fromEntries(ALL.map((m) => { hits.clear(); for (const b of m.blows) hits.add(b.f); return [m.name, { ...m, total: r(m.total), blows: m.blows.map(blow), ...(m.ring ? { ring: blow(m.ring) } : {}), ...(m.leap ? { leap: { ...m.leap, up: r(m.leap.up), down: r(m.leap.down) } } : {}), keys: m.keys.map((k) => ({ ...k, f: hits.has(k.f) ? r(k.f) : k.f * slow })) }]; })) as Record<Name, Move>;
  paces.set(slow, out); return out;
}


/** His last blow was thrown off, and it takes him with it. The longest he is ever open. */
export const REEL = { total: 84, keys: [1, -1].map((s) => track(STAND, [
  { f: 4, p: { pz: -0.2, py: -0.02, lean: -0.34, twist: 0.5 * s, tip: 0.12 * s, hx: 0.36, hy: -0.2 * s, ga: -0.9, gy: 1.55, gr: 0.5, ba: -0.9 * s, be: 1.35, two: 0, la: 1.4, ly: 1.5, lr: 0.6, flx: 0.24, flz: 0.1, frx: -0.24, frz: -0.42, sq: 0.04 } },
  { f: 13, e: 'io', p: { lean: -0.42, be: 1.6, py: -0.1 } },
  { f: 25, e: 'io', p: { py: -0.4, lean: 0.56, hx: 0.34, gy: 1.1, ga: -0.6, ba: -0.3, be: 1.2, la: 0.9, ly: 0.75, lr: 0.4, two: 0, twist: 0.1 * s, tip: 0 } },
  { f: 60, e: 'io', p: { py: -0.42, lean: 0.62 } },
  { f: 84, e: 'io', p: { ...STAND } },
])) };
export const DOWN = track(STAND, [
  { f: 5, p: { pz: -0.16, lean: -0.36, hx: 0.4, gy: 1.4, be: 1.1, la: 1.4, ly: 1.4, lr: 0.55 } },
  { f: 30, e: 'in', p: { py: -0.62, pz: 0.02, lean: 0.62, hx: 0.5, hy: 0, ga: -0.5, gy: 1.05, gr: 0.44, ba: -0.2, be: 1.4, la: 0.4, ly: 0.5, lr: 0.4, frz: -0.5, flz: 0.2 } },
  { f: 90, e: 'io', p: { lean: 0.76, hx: 0.6 } },
]);

/** Up, as if it were a Knock, and then he thinks better of it. */
export const FEINT = { total: 30, keys: track(STAND, [
  { f: 9, p: { py: 0.02, lean: -0.1, twist: -0.4, hx: 0.2, hy: 0.34, ga: -0.7, gy: 1.6, gr: 0.28, ba: -0.1, be: 1.8, two: 1, flz: 0.34 } },
  { f: 13, e: 'io', p: { be: 1.7, gy: 1.56 } },
  { f: 30, e: 'io', p: { ...STAND } },
]) };
/** What he does with himself between strings. */
export const QUIET = {
  /** Straight at you, using it as a walking stick. */ walk: { ...STAND, py: 0.02, lean: 0.12, twist: -0.1, hy: 0.06, ga: -0.62, gy: 1.12, gr: 0.46, ba: 0, be: 1.42, la: 0.5, ly: 0.8, lr: 0.3 },
  circle: STAND,
  /** The bell drags behind him on the stone. */ drag: { ...STAND, py: -0.08, lean: 0.46, twist: -0.4, hx: -0.12, hy: 0.36, ga: -1.7, gy: 0.82, gr: 0.4, ba: -2.75, be: -0.38 },
  /** Stopped. Up straight, both hands on it, looking. */ still: { ...STAND, py: 0.03, lean: 0.0, twist: 0, hx: 0.06, hy: 0, tip: 0.05, ga: -0.12, gy: 1.16, gr: 0.42, ba: 0, be: 1.5, la: 0.2, ly: 1.0, lr: 0.4, two: 1 },
  feint: STAND,
} satisfies Record<string, Pose>;
