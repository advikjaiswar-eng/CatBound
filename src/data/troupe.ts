import type { EnemyAttack, EnemyDef, EnemyId } from './enemies';
import { ENEMIES } from './enemies';

/** One thing a creature can do: a blow, or a string of them. */
export interface Move {
  id: string;
  /** Not from closer than this. */ near?: number;
  /** Only once a friend has gone, or only before. */ when?: 'angry' | 'calm';
  strikes: readonly EnemyAttack[];
}
type Kind = 'kettleback' | 'puffspitter' | 'dartmoth' | 'snagmole';

/**
 * Creatures that fight together. Each has one job, and every blow has one answer: blue is parried, green is jumped, pink is dodged.
 * A dodge also gets through blue and green, if it is timed. Health is what it always was.
 */
export const MOVES: Record<Kind, readonly Move[]> = {
  // The blocker. Stands between you and whoever is behind it.
  kettleback: [
    { id: 'shove', strikes: [{ shape: { kind: 'cone', reach: 2.9, arcDeg: 90 }, answer: 'parry', pose: 'shove', telegraph: 0.65, damage: 11, range: 2.4, recover: 1.1, cooldown: 1.6 }] },
    // The second one waits. That is the whole trick.
    { id: 'knock', strikes: [{ shape: { kind: 'cone', reach: 2.9, arcDeg: 90 }, answer: 'parry', pose: 'shove', telegraph: 0.6, damage: 9, range: 2.4, recover: 1.3, cooldown: 1.8 }, { shape: { kind: 'cone', reach: 3.2, arcDeg: 100 }, answer: 'parry', pose: 'shove', telegraph: 1, damage: 12, range: 2.4, recover: 1.3, cooldown: 1.8 }] },
    { id: 'stomp', strikes: [{ shape: { kind: 'circle', radius: 4.4 }, answer: 'jump', pose: 'stomp', telegraph: 0.95, damage: 14, range: 3.4, recover: 1.3, cooldown: 1.8 }] },
    { id: 'charge', when: 'angry', near: 3, strikes: [{ shape: { kind: 'line', length: 7.5, width: 1.7, dashTime: 0.28 }, answer: 'dodge', pose: 'charge', telegraph: 1, damage: 16, range: 6.5, recover: 1.6, cooldown: 1.6 }] },
  ],
  // The archer. Keeps its distance, and keeps somebody in the way.
  puffspitter: [
    { id: 'seed', near: 3.5, strikes: [{ shape: { kind: 'line', length: 16, width: 1, dashTime: 0.22, bolt: true }, answer: 'parry', pose: 'spit', telegraph: 0.9, damage: 10, range: 14, recover: 0.9, cooldown: 1.7 }] },
    { id: 'lob', when: 'calm', near: 3.5, strikes: [{ shape: { kind: 'lob', radius: 1.9, lead: 0.25 }, answer: 'dodge', pose: 'lob', telegraph: 1, damage: 11, range: 14, recover: 0.9, cooldown: 1.7 }] },
    { id: 'three', near: 3.5, strikes: [{ shape: { kind: 'lob', radius: 1.5, lead: 0.1, more: 2, gap: 0.45 }, answer: 'dodge', pose: 'lob', telegraph: 1, damage: 9, range: 14, recover: 1.5, cooldown: 2 }] },
    { id: 'pair', when: 'angry', near: 3.5, strikes: [{ shape: { kind: 'line', length: 16, width: 1, dashTime: 0.22, bolt: true }, answer: 'parry', pose: 'spit', telegraph: 0.8, damage: 8, range: 14, recover: 1.2, cooldown: 1.7 }, { shape: { kind: 'line', length: 16, width: 1, dashTime: 0.22, bolt: true }, answer: 'parry', pose: 'spit', telegraph: 0.5, damage: 8, range: 14, recover: 1.2, cooldown: 1.7 }] },
    { id: 'spores', strikes: [{ shape: { kind: 'circle', radius: 2.9 }, answer: 'jump', pose: 'spores', telegraph: 0.75, damage: 8, range: 2.8, recover: 0.5, cooldown: 1.2 }] },
  ],
  // The rusher. Never where you left it.
  dartmoth: [
    { id: 'dart', near: 2.5, strikes: [{ shape: { kind: 'line', length: 8, width: 1.3, dashTime: 0.12 }, answer: 'parry', pose: 'dart', telegraph: 0.75, damage: 12, range: 6.6, recover: 0.95, cooldown: 1.8 }] },
    { id: 'return', near: 2.5, strikes: [{ shape: { kind: 'line', length: 8, width: 1.3, dashTime: 0.12 }, answer: 'parry', pose: 'dart', telegraph: 0.75, damage: 9, range: 6.6, recover: 1.2, cooldown: 2 }, { shape: { kind: 'line', length: 8, width: 1.3, dashTime: 0.12 }, answer: 'parry', pose: 'dart', telegraph: 0.6, damage: 9, range: 12, recover: 1.2, cooldown: 2 }] },
    { id: 'skim', near: 2.5, strikes: [{ shape: { kind: 'line', length: 9, width: 2.3, dashTime: 0.3 }, answer: 'jump', pose: 'skim', telegraph: 0.9, damage: 10, range: 6.6, recover: 1, cooldown: 1.8 }] },
    { id: 'drop', strikes: [{ shape: { kind: 'leap', radius: 1.9, lead: 0.2, dashTime: 0.3 }, answer: 'dodge', pose: 'drop', telegraph: 1.05, damage: 13, range: 8, recover: 1.3, cooldown: 1.8 }] },
  ],
  // The ambusher. Waits behind you for a quiet moment, such as the one in which you heal.
  snagmole: [
    { id: 'under', strikes: [{ shape: { kind: 'burrow', radius: 2.2, speed: 9.5, maxTime: 1.8 }, answer: 'dodge', pose: 'under', telegraph: 0.75, damage: 14, range: 15, recover: 1.5, cooldown: 1.8 }] },
    { id: 'claws', strikes: [{ shape: { kind: 'cone', reach: 2.4, arcDeg: 110 }, answer: 'parry', pose: 'clawL', telegraph: 0.6, damage: 8, range: 1.9, recover: 1.1, cooldown: 1.6 }, { shape: { kind: 'cone', reach: 2.6, arcDeg: 110 }, answer: 'parry', pose: 'clawR', telegraph: 0.5, damage: 8, range: 1.9, recover: 1.1, cooldown: 1.6 }] },
    { id: 'sweep', strikes: [{ shape: { kind: 'circle', radius: 3 }, answer: 'jump', pose: 'sweep', telegraph: 0.8, damage: 10, range: 2.2, recover: 1.2, cooldown: 1.6 }] },
  ],
};

export const TROUPE: Record<Kind, EnemyDef> = Object.fromEntries((Object.keys(MOVES) as Kind[]).map((k) => [k, { ...ENEMIES[k], attack: MOVES[k][0]!.strikes[0]!, moves: MOVES[k] }])) as unknown as Record<Kind, EnemyDef>;
export const inTroupe = (t: EnemyId): t is Kind => t in TROUPE;

/** How a group behaves. Seconds and metres. */
export const GROUP = {
  /** All of them together, arrows included. */ most: 2,
  /** No two blows land closer together than this. */ apart: 0.45,
  /** Somebody you cannot see calls out, and then waits this long. */ call: 0.45, side: 0.85,
  /** Too close for the archer. */ crowd: 4.5,
  /** How far off they lose you, and how long they look. */ lost: 21, look: 4,
  /** The rusher thinks again below this share of its health. */ hurt: 0.4, rest: 2.6,
  /** The archer's nerve goes when the blocker does. */ panic: 1.8,
  /** How long each of them takes to go. */ fall: 1,
  /** What a parry takes out of their balance. */ parry: { clean: 40, sharp: 75, open: 1.7 },
} as const;
