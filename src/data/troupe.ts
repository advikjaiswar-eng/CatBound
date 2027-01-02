import type { Answer, AttackShape, EnemyAttack, EnemyId } from './enemies';

/** One thing a creature can do: a blow, or a string of them. */
export interface Move {
  id: string;
  /** Not from closer than this. */ near?: number;
  /** Only once a friend has gone, or only before. */ when?: 'angry' | 'calm';
  /** Nobody else does this one. It comes round every third turn, and cuts do not put it off. */ own?: true; /** Gets this far away from him first. */ off?: number;
  /** Learned once this many lanterns are lit. Further on they know more, and nobody has any more health. */ from?: number;
  strikes: readonly EnemyAttack[];
}
/** Short for the long lists below: shape, answer, pose, warning, damage, reach, and what it costs the creature. */
export const hit = (shape: AttackShape, answer: Answer, pose: string, telegraph: number, damage: number, range: number, recover: number, cooldown = 1.7): EnemyAttack => ({ shape, answer, pose, telegraph, damage, range, recover, cooldown });
export const cone = (reach: number, arcDeg: number): AttackShape => ({ kind: 'cone', reach, arcDeg }), disc = (radius: number): AttackShape => ({ kind: 'circle', radius }), dash = (length: number, width: number, dashTime = 0.14): AttackShape => ({ kind: 'line', length, width, dashTime });
export const bolt = (length = 16, width = 1): AttackShape => ({ kind: 'line', length, width, dashTime: 0.22, bolt: true }), leap = (radius: number, lead = 0.2): AttackShape => ({ kind: 'leap', radius, lead, dashTime: 0.3 }), lob = (radius: number, more = 0, gap = 0.5): AttackShape => ({ kind: 'lob', radius, lead: 0.15, more, gap });

/**
 * Creatures that fight together. Each has one job, and every blow has one answer: blue is parried, green is jumped, pink is dodged.
 * A dodge also gets through blue and green, if it is timed. Health is what it always was.
 */
export const MOVES: Record<EnemyId, readonly Move[]> = {
  // The blocker. Stands between you and whoever is behind it.
  kettleback: [
    { id: 'shove', strikes: [{ shape: { kind: 'cone', reach: 2.9, arcDeg: 90 }, answer: 'parry', pose: 'shove', telegraph: 0.65, damage: 11, range: 2.4, recover: 1.1, cooldown: 1.6 }] },
    // The second one waits. That is the whole trick.
    { id: 'knock', strikes: [{ shape: { kind: 'cone', reach: 2.9, arcDeg: 90 }, answer: 'parry', pose: 'shove', telegraph: 0.6, damage: 9, range: 2.4, recover: 1.3, cooldown: 1.8 }, { shape: { kind: 'cone', reach: 3.2, arcDeg: 100 }, answer: 'parry', pose: 'shove', telegraph: 1, damage: 12, range: 2.4, recover: 1.3, cooldown: 1.8 }] },
    { id: 'stomp', strikes: [{ shape: { kind: 'circle', radius: 4.4 }, answer: 'jump', pose: 'stomp', telegraph: 0.95, damage: 14, range: 3.4, recover: 1.3, cooldown: 1.8 }] },
    { id: 'charge', when: 'angry', near: 3, strikes: [{ shape: { kind: 'line', length: 7.5, width: 1.7, dashTime: 0.28 }, answer: 'dodge', pose: 'charge', telegraph: 1, damage: 16, range: 6.5, recover: 1.6, cooldown: 1.6 }] },
    { id: 'ringing', from: 4, strikes: [hit(disc(4.4), 'jump', 'stomp', 0.95, 12, 3.4, 1.5, 1.9), hit(cone(3.2, 100), 'parry', 'shove', 0.8, 12, 4.6, 1.5, 1.9)] },
  ],
  // The archer. Keeps its distance, and keeps somebody in the way.
  puffspitter: [
    { id: 'seed', near: 3.5, strikes: [{ shape: { kind: 'line', length: 16, width: 1, dashTime: 0.22, bolt: true }, answer: 'parry', pose: 'spit', telegraph: 0.9, damage: 10, range: 14, recover: 0.9, cooldown: 1.7 }] },
    { id: 'lob', when: 'calm', near: 3.5, strikes: [{ shape: { kind: 'lob', radius: 1.9, lead: 0.25 }, answer: 'dodge', pose: 'lob', telegraph: 1, damage: 11, range: 14, recover: 0.9, cooldown: 1.7 }] },
    { id: 'three', near: 3.5, strikes: [{ shape: { kind: 'lob', radius: 1.5, lead: 0.1, more: 2, gap: 0.45 }, answer: 'dodge', pose: 'lob', telegraph: 1, damage: 9, range: 14, recover: 1.5, cooldown: 2 }] },
    { id: 'pair', when: 'angry', near: 3.5, strikes: [{ shape: { kind: 'line', length: 16, width: 1, dashTime: 0.22, bolt: true }, answer: 'parry', pose: 'spit', telegraph: 0.8, damage: 8, range: 14, recover: 1.2, cooldown: 1.7 }, { shape: { kind: 'line', length: 16, width: 1, dashTime: 0.22, bolt: true }, answer: 'parry', pose: 'spit', telegraph: 0.5, damage: 8, range: 14, recover: 1.2, cooldown: 1.7 }] },
    { id: 'spores', strikes: [{ shape: { kind: 'circle', radius: 2.9 }, answer: 'jump', pose: 'spores', telegraph: 0.75, damage: 8, range: 2.8, recover: 0.5, cooldown: 1.2 }] },
    { id: 'after', from: 3, near: 3.5, strikes: [hit(bolt(), 'parry', 'spit', 0.9, 9, 14, 1.4, 2), hit(lob(1.9), 'dodge', 'lob', 1, 10, 16, 1.4, 2)] },
  ],
  // The rusher. Never where you left it.
  dartmoth: [
    { id: 'dart', near: 2.5, strikes: [{ shape: { kind: 'line', length: 8, width: 1.3, dashTime: 0.12 }, answer: 'parry', pose: 'dart', telegraph: 0.75, damage: 12, range: 6.6, recover: 0.95, cooldown: 1.8 }] },
    { id: 'return', near: 2.5, strikes: [{ shape: { kind: 'line', length: 8, width: 1.3, dashTime: 0.12 }, answer: 'parry', pose: 'dart', telegraph: 0.75, damage: 9, range: 6.6, recover: 1.2, cooldown: 2 }, { shape: { kind: 'line', length: 8, width: 1.3, dashTime: 0.12 }, answer: 'parry', pose: 'dart', telegraph: 0.6, damage: 9, range: 12, recover: 1.2, cooldown: 2 }] },
    { id: 'skim', near: 2.5, strikes: [{ shape: { kind: 'line', length: 9, width: 2.3, dashTime: 0.3 }, answer: 'jump', pose: 'skim', telegraph: 0.9, damage: 10, range: 6.6, recover: 1, cooldown: 1.8 }] },
    { id: 'drop', strikes: [{ shape: { kind: 'leap', radius: 1.9, lead: 0.2, dashTime: 0.3 }, answer: 'dodge', pose: 'drop', telegraph: 1.05, damage: 13, range: 8, recover: 1.3, cooldown: 1.8 }] },
    { id: 'loop', from: 1, near: 2.5, strikes: [hit(dash(8, 1.3, 0.12), 'parry', 'dart', 0.75, 9, 6.6, 1.4, 2), hit(dash(9, 2.3, 0.3), 'jump', 'skim', 0.8, 9, 12, 1.4, 2)] },
  ],
  // The ambusher. Waits behind you for a quiet moment, such as the one in which you heal.
  snagmole: [
    { id: 'under', strikes: [{ shape: { kind: 'burrow', radius: 2.2, speed: 9.5, maxTime: 1.8 }, answer: 'dodge', pose: 'under', telegraph: 0.75, damage: 14, range: 15, recover: 1.5, cooldown: 1.8 }] },
    { id: 'claws', strikes: [{ shape: { kind: 'cone', reach: 2.4, arcDeg: 110 }, answer: 'parry', pose: 'clawL', telegraph: 0.6, damage: 8, range: 1.9, recover: 1.1, cooldown: 1.6 }, { shape: { kind: 'cone', reach: 2.6, arcDeg: 110 }, answer: 'parry', pose: 'clawR', telegraph: 0.5, damage: 8, range: 1.9, recover: 1.1, cooldown: 1.6 }] },
    { id: 'sweep', strikes: [{ shape: { kind: 'circle', radius: 3 }, answer: 'jump', pose: 'sweep', telegraph: 0.8, damage: 10, range: 2.2, recover: 1.2, cooldown: 1.6 }] },
    { id: 'again', from: 2, strikes: [hit({ kind: 'burrow', radius: 2.2, speed: 9.5, maxTime: 1.8 }, 'dodge', 'under', 0.75, 12, 15, 1.5, 2), hit(cone(2.6, 120), 'parry', 'clawL', 0.6, 9, 3, 1.5, 2)] },
  ],
  // Lint with ideas. The first thing anybody fights, so it only asks one small question at a time.
  fluffmite: [
    { id: 'swipe', strikes: [hit(cone(2.5, 100), 'parry', 'swipe', 0.7, 9, 1.9, 0.9, 1.4)] },
    { id: 'tumble', near: 2, strikes: [hit(dash(5.5, 1.7, 0.25), 'jump', 'tumble', 0.85, 8, 4.6, 1)] },
    { id: 'pounce', near: 2, strikes: [hit(leap(1.6), 'dodge', 'pounce', 0.95, 9, 5.5, 1.1)] },
    { id: 'twice', from: 1, strikes: [hit(cone(2.5, 100), 'parry', 'swipe', 0.65, 7, 1.9, 1.1), hit(cone(2.7, 110), 'parry', 'swipe', 0.55, 8, 2.2, 1.1)] },
  ],
  // The heavy one. It bounces, and comes apart into lint.
  dustbunny: [
    { id: 'hug', strikes: [hit(cone(2.9, 110), 'parry', 'hug', 0.85, 12, 2.2, 1.1)] },
    { id: 'hops', near: 2, strikes: [hit(leap(2.3), 'jump', 'hop', 0.9, 9, 6, 1.4, 2), hit(leap(2.3), 'jump', 'hop', 0.75, 9, 9, 1.4, 2)] },
    { id: 'sit', strikes: [hit(disc(2.7), 'dodge', 'sit', 1.05, 15, 2.2, 1.4)] },
    { id: 'long', from: 3, near: 2, strikes: [hit(leap(2.3), 'jump', 'hop', 0.9, 8, 6, 1.6, 2.2), hit(leap(2.3), 'jump', 'hop', 0.7, 8, 9, 1.6, 2.2), hit(leap(2.5), 'dodge', 'hop', 1.05, 12, 9, 1.6, 2.2)] },
  ],
  // The bomber. Runs in, leaves something, runs out. At the end it is the something.
  fizzbug: [
    { id: 'kick', near: 2.5, strikes: [hit(bolt(12, 1.1), 'parry', 'kick', 0.8, 10, 9, 1)] },
    { id: 'sparks', strikes: [hit(disc(2.6), 'jump', 'sparks', 0.75, 9, 2, 0.8, 1.4)] },
    { id: 'toss', when: 'calm', near: 2.5, strikes: [hit(lob(2.1), 'dodge', 'toss', 1, 12, 8, 0.8)] },
    { id: 'string', when: 'calm', from: 1, near: 2.5, strikes: [hit(bolt(12, 1.1), 'parry', 'kick', 0.8, 8, 9, 1.2), hit(lob(2.1), 'dodge', 'toss', 0.95, 11, 12, 1.2)] },
    { id: 'blast', when: 'angry', strikes: [hit({ kind: 'blast', radius: 3.2, foeDamage: 45 }, 'dodge', 'blast', 1, 22, 1.8, 0.1, 1)] },
  ],
  // The healer. Mending is `mend` in enemies.ts; this is what it does to anybody who comes to stop it.
  hushbell: [
    { id: 'chime', near: 3, strikes: [hit(bolt(), 'parry', 'chime', 0.9, 9, 13, 1)] },
    { id: 'toll', strikes: [hit(disc(3.2), 'jump', 'toll', 0.85, 9, 2.8, 0.9)] },
    { id: 'hush', near: 3, strikes: [hit(lob(1.9), 'dodge', 'hush', 1, 10, 13, 1)] },
    { id: 'hours', from: 4, strikes: [hit(disc(3.2), 'jump', 'toll', 0.85, 8, 2.8, 1.3, 2), hit(disc(3.8), 'jump', 'toll', 0.9, 9, 4.5, 1.3, 2)] },
  ],
  // The controller. Wherever her wool lands stays slow for a while, and nobody can run through it.
  knitwitch: [
    { id: 'needle', near: 3, strikes: [hit(bolt(), 'parry', 'needle', 0.85, 10, 14, 1)] },
    { id: 'trip', near: 3, strikes: [hit(bolt(14, 3), 'jump', 'trip', 0.95, 9, 12, 1.1)] },
    { id: 'wool', near: 2.5, strikes: [hit({ kind: 'lob', radius: 2, lead: 0.2, more: 1, gap: 0.6, stays: 6 }, 'dodge', 'wool', 1, 7, 14, 1.3, 2.6)] },
    { id: 'pins', from: 2, near: 3, strikes: [hit(bolt(), 'parry', 'needle', 0.8, 8, 14, 1.3, 2), hit(bolt(), 'parry', 'needle', 0.55, 8, 16, 1.3, 2)] },
    { id: 'shoo', strikes: [hit(cone(2.8, 120), 'parry', 'needle', 0.7, 9, 2.4, 1)] },
  ],
  // The duellist. Everything it does can be met, and some of it waits to see if you will.
  silkblade: [
    { id: 'cuts', strikes: [hit(cone(3.2, 120), 'parry', 'cutL', 0.65, 11, 2.6, 1.2, 1.3), hit(cone(3.4, 150), 'parry', 'cutR', 0.5, 11, 4.5, 1.2, 1.3)] },
    { id: 'late', strikes: [hit(cone(3.2, 120), 'parry', 'cutL', 0.65, 10, 2.6, 1.4, 1.3), hit(cone(3.4, 150), 'parry', 'cutR', 1, 14, 4.5, 1.4, 1.3)] },
    { id: 'lunge', near: 2.5, strikes: [hit(dash(9, 1.5), 'parry', 'lunge', 0.75, 15, 8, 1.4)] },
    { id: 'reap', strikes: [hit(disc(3.5), 'jump', 'reap', 0.8, 13, 2.8, 1.3)] },
    { id: 'fall', near: 3, strikes: [hit(leap(2.3), 'dodge', 'fall', 1, 16, 8, 1.5)] },
    { id: 'three', from: 1, strikes: [hit(cone(3.2, 120), 'parry', 'cutL', 0.65, 10, 2.6, 1.6, 1.6), hit(disc(3.5), 'jump', 'reap', 0.8, 11, 5, 1.6, 1.6), hit(dash(9, 1.5), 'parry', 'lunge', 0.7, 14, 10, 1.6, 1.6)] },
  ],
};
/** Bosses. The second half is more to answer, and not more to hit. */
export const SABLE: readonly Move[] = [...MOVES.silkblade];
export const SABLE_LATE: readonly Move[] = [
  ...MOVES.silkblade.filter((m) => m.id !== 'cuts'),
  { id: 'dance', strikes: [hit(cone(3.4, 130), 'parry', 'cutL', 0.6, 11, 3, 1.7, 1.6), hit(cone(3.4, 150), 'parry', 'cutR', 0.5, 11, 5, 1.7, 1.6), hit(disc(3.8), 'jump', 'reap', 0.8, 13, 6, 1.7, 1.6), hit(leap(2.5), 'dodge', 'fall', 1, 17, 12, 1.7, 1.6)] },
  { id: 'there', near: 2.5, strikes: [hit(dash(10, 1.6), 'parry', 'lunge', 0.7, 14, 10, 1.5), hit(dash(10, 1.6), 'parry', 'lunge', 0.6, 14, 14, 1.5)] },
];
/** Big, slow and heavy, with a lid on. */
export const BOILER: readonly Move[] = [
  { id: 'shove', strikes: [hit(cone(4.6, 100), 'parry', 'shove', 0.8, 15, 3.8, 1.4), hit(cone(4.8, 110), 'parry', 'shove', 1.05, 17, 5, 1.6)] },
  { id: 'stomp', strikes: [hit(disc(5.4), 'jump', 'stomp', 1, 17, 4.4, 1.6)] },
  { id: 'charge', near: 4, strikes: [hit(dash(11, 2.8, 0.26), 'dodge', 'charge', 1.05, 20, 12, 1.8)] },
  { id: 'rivet', near: 5, strikes: [hit(bolt(18, 1.4), 'parry', 'rivet', 1, 12, 16, 1.2)] },
];
/** The lid is gone for good, and everything under it is coming out. */
export const BOILER_LATE: readonly Move[] = [
  ...BOILER.filter((m) => m.id !== 'rivet'),
  { id: 'rivets', near: 4, strikes: [hit(bolt(18, 1.4), 'parry', 'rivet', 0.95, 10, 16, 1.5), hit(bolt(18, 1.4), 'parry', 'rivet', 0.6, 10, 18, 1.5), hit(bolt(18, 1.4), 'parry', 'rivet', 0.9, 12, 18, 1.5)] },
  { id: 'rolling', strikes: [hit(disc(5.4), 'jump', 'stomp', 1, 14, 4.4, 2), hit(disc(5.9), 'jump', 'stomp', 0.9, 14, 7, 2), hit(cone(4.8, 120), 'parry', 'shove', 0.9, 16, 6.5, 2)] },
  { id: 'steam', near: 3, strikes: [hit(lob(2.3, 2, 0.6), 'dodge', 'vent', 1.1, 13, 16, 1.8, 2.2)] },
];

/** How a group behaves. Seconds and metres. */
export const GROUP = {
  /** All of them together, arrows included. */ most: 2,
  /** Who likes somebody else to stand in front. */ shy: ['puffspitter', 'hushbell', 'knitwitch'] as readonly EnemyId[],
  /** The bomber lights its own fuse below this share of its health. */ fuse: 0.55,
  /** What wool does to somebody running through it. */ wool: 0.4,
  /** No two blows land closer together than this. */ apart: 0.45,
  /** Somebody you cannot see calls out, and then waits this long. */ call: 0.45, side: 0.85,
  /** Too close for the archer. */ crowd: 4.5,
  /** How far off they lose you, and how long they look. */ lost: 21, look: 4,
  /** The rusher thinks again below this share of its health. */ hurt: 0.4, rest: 2.6,
  /** The archer's nerve goes when the blocker does. */ panic: 1.8,
  /** How long each of them takes to go. */ fall: 1,
  /** A quick cut does not stop a blow that has begun; this is how much of it still tells. Anything as heavy as `solid` stops what it always did. */ nerve: 0.25, solid: 20,
  /** Every hit brings its answer this much nearer. */ temper: 0.5,
  /** And how much less they wait for every lantern lit. */ eager: 0.1,
  /** What a parry takes out of their balance. */ parry: { clean: 40, sharp: 75, open: 1.7 },
} as const;
