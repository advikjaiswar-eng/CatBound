import { MOVES, type Move } from './troupe';

/** What gets you past a blow. */
export type Answer = 'parry' | 'jump' | 'dodge';
export type EnemyId = 'fluffmite' | 'dartmoth' | 'puffspitter' | 'kettleback' | 'dustbunny' | 'fizzbug' | 'snagmole' | 'hushbell' | 'knitwitch' | 'silkblade';

/** Ground marker shapes. Damage is applied to this exact shape when it fills. */
export type AttackShape =
  | { kind: 'cone'; reach: number; arcDeg: number }
  | { kind: 'circle'; radius: number; /** Nobody is hurt closer in than this. */ inner?: number; /** Drags Wick towards the middle at this speed until it lands. */ pull?: number }
  /** Something rolling out along the ground from the middle, or back in to it: rings, one after another. */
  | { kind: 'wave'; radius: number; rings: number; gap: number; back?: true }
  | { kind: 'line'; length: number; width: number; dashTime: number; /** Something thrown along it. The thrower stays put. */ bolt?: true; /** Comes back along the same line this long after. */ back?: number; /** Has a loop on the end. Whoever loses is pulled. */ hook?: true }
  /** Comes down on a spot, and is there when it lands. */
  | { kind: 'leap'; radius: number; lead: number; dashTime: number }
  | { kind: 'lob'; radius: number; lead: number; /** And this many after it, `gap` seconds apart. */ more?: number; gap?: number; /** And leaves the ground tangled for this long. */ stays?: number }
  /** Tunnels to the hero, then erupts. Cannot be hit while underground. */
  | { kind: 'burrow'; radius: number; speed: number; maxTime: number }
  /** Self-destructs, hurting other enemies too. Killing it first defuses it. */
  | { kind: 'blast'; radius: number; foeDamage: number }
  /** Support actions: the marker is harmless and interrupting it prevents the effect. */
  | { kind: 'heal'; radius: number; fraction: number };

export interface EnemyAttack {
  shape: AttackShape;
  /** Seconds for the marker to fill (spec: 0.5-1.0). */
  telegraph: number;
  damage: number;
  /** Enemy begins the attack once this close to the hero. */
  range: number;
  recover: number;
  cooldown: number;
  /** Without one, the old rules: a jump or a dodge gets past anything, and nothing is parried. */
  answer?: Answer;
  /** How the body does it. */ pose?: string;
}

export interface EnemyDef {
  id: EnemyId;
  name: string;
  role: 'melee' | 'ranged' | 'support';
  hp: number;
  radius: number;
  height: number;
  /** Visual hover height for flyers. */
  hover: number;
  speed: number;
  poise: number;
  /** Knockback divisor. */
  mass: number;
  aggro: number;
  leash: number;
  /** Distance kept while waiting for a turn to attack. */
  ring: number;
  /** Frontal block half-angle in degrees, or 0 for no shield. */
  shieldDeg: number;
  /** Done on its own clock, between blows, when somebody needs it. */
  mend?: EnemyAttack;
  /** Children released on death. */
  splits?: { type: EnemyId; count: number; hp: number };
  /** Chance to sidestep a nearby swing. */
  evade?: number;
  /** Everything it knows. */
  moves: readonly Move[];
  elite?: boolean;
  /** Drawn this much bigger. */
  scale?: number;
  /** Kneels instead of dying, so the player can decide. */
  yields?: boolean;
  /** Below this share of health the fight changes, once. */
  phase?: { at: number; next: Partial<EnemyDef> };
  color: number;
}

/** What each lantern lit so far adds to a creature's hits. Not to its health: further on they know more instead (`from` in troupe.ts). A warning is as long in the last place as in the first. */
export const FURTHER = 0.45;
/** The big ones already hit as hard as they should. */
const FURTHER_BIG = 0.25;
/** Every blow of a creature, changed in the same way. */
export const strikes = (d: EnemyDef, f: (q: EnemyAttack) => EnemyAttack): EnemyDef => { const all = (l: readonly Move[]) => l.map((m) => ({ ...m, strikes: m.strikes.map(f) })); return { ...d, moves: all(d.moves), ...(d.phase ? { phase: { ...d.phase, next: { ...d.phase.next, ...(d.phase.next.moves ? { moves: all(d.phase.next.moves) } : {}) } } } : {}) }; };
/** The same creature in a later life: more of it, hitting harder, and a little quicker to start. And the same one further down the road. */
export const harder = (d: EnemyDef, k: number, lamps = 0): EnemyDef => ({ ...strikes(d, (q) => ({ ...q, damage: Math.round(q.damage * (1 + 0.22 * k + (d.elite ? FURTHER_BIG : FURTHER) * lamps)), telegraph: q.telegraph * Math.max(0.82, 1 - 0.05 * k) })), hp: Math.round(d.hp * (1 + 0.3 * k)) });

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  fluffmite: {
    id: 'fluffmite', moves: MOVES.fluffmite, name: 'Fluffmite', role: 'melee',
    hp: 42, radius: 0.5, height: 0.95, hover: 0, speed: 5, poise: 32, mass: 1,
    aggro: 12, leash: 30, ring: 4.2, shieldDeg: 0,
    color: 0xb77bd8,
  },
  dartmoth: {
    id: 'dartmoth', moves: MOVES.dartmoth, name: 'Dartmoth', role: 'melee',
    hp: 34, radius: 0.45, height: 1.5, hover: 0.75, speed: 6, poise: 24, mass: 0.8,
    aggro: 15, leash: 34, ring: 6.2, shieldDeg: 0,
    color: 0x5fb6e8,
  },
  puffspitter: {
    id: 'puffspitter', moves: MOVES.puffspitter, name: 'Puffspitter', role: 'ranged',
    hp: 38, radius: 0.55, height: 1.25, hover: 0, speed: 3.2, poise: 26, mass: 1.2,
    aggro: 17, leash: 32, ring: 9, shieldDeg: 0,
    color: 0xf0925a,
  },
  kettleback: {
    id: 'kettleback', moves: MOVES.kettleback, name: 'Kettleback', role: 'melee',
    hp: 110, radius: 0.85, height: 1.45, hover: 0, speed: 3.4, poise: 70, mass: 2.6,
    aggro: 13, leash: 30, ring: 4.6, shieldDeg: 75,
    color: 0xd98a4b,
  },

  dustbunny: {
    id: 'dustbunny', moves: MOVES.dustbunny, name: 'Dust Bunny', role: 'melee',
    hp: 85, radius: 0.8, height: 1.35, hover: 0, speed: 4.2, poise: 48, mass: 1.7,
    aggro: 12, leash: 30, ring: 4.6, shieldDeg: 0,
    splits: { type: 'fluffmite', count: 2, hp: 16 },
    color: 0xc9b8a8,
  },
  fizzbug: {
    id: 'fizzbug', moves: MOVES.fizzbug, name: 'Fizzbug', role: 'melee',
    hp: 24, radius: 0.42, height: 0.95, hover: 0, speed: 7.2, poise: 60, mass: 0.7,
    aggro: 15, leash: 32, ring: 6.5, shieldDeg: 0,
    color: 0xff6f52,
  },
  snagmole: {
    id: 'snagmole', moves: MOVES.snagmole, name: 'Snagmole', role: 'melee',
    hp: 58, radius: 0.6, height: 1.05, hover: 0, speed: 3.8, poise: 34, mass: 1.3,
    aggro: 14, leash: 32, ring: 6, shieldDeg: 0,
    color: 0x7a6a8e,
  },
  hushbell: {
    id: 'hushbell', moves: MOVES.hushbell, name: 'Hushbell', role: 'support',
    hp: 40, radius: 0.45, height: 1.6, hover: 0.5, speed: 4.4, poise: 20, mass: 0.9,
    aggro: 15, leash: 32, ring: 9.5, shieldDeg: 0,
    mend: { shape: { kind: 'heal', radius: 8, fraction: 0.25 }, telegraph: 1.2, damage: 0, range: 99, recover: 0.8, cooldown: 6, pose: 'mend' },
    color: 0x9fe6b0,
  },
  knitwitch: {
    id: 'knitwitch', moves: MOVES.knitwitch, name: 'Knitwitch', role: 'support',
    hp: 78, radius: 0.6, height: 1.6, hover: 0, speed: 3, poise: 38, mass: 1.4,
    aggro: 16, leash: 34, ring: 10.5, shieldDeg: 0,
    color: 0xe05c8a,
  },
  silkblade: {
    id: 'silkblade', moves: MOVES.silkblade, name: 'Silkblade', role: 'melee', elite: true,
    hp: 260, radius: 0.6, height: 1.95, hover: 0, speed: 5.6, poise: 95, mass: 2.2,
    aggro: 14, leash: 34, ring: 4.8, shieldDeg: 0, evade: 0.35,
    color: 0xb9a7ff,
  },
};
