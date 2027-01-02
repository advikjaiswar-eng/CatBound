import type { Move } from './troupe';

/** What gets you past a blow. */
export type Answer = 'parry' | 'jump' | 'dodge';
export type EnemyId = 'fluffmite' | 'dartmoth' | 'puffspitter' | 'kettleback' | 'dustbunny' | 'dustkit' | 'fizzbug' | 'snagmole' | 'hushbell' | 'knitwitch' | 'silkblade';

/** Ground marker shapes. Damage is applied to this exact shape when it fills. */
export type AttackShape =
  | { kind: 'cone'; reach: number; arcDeg: number }
  | { kind: 'circle'; radius: number }
  | { kind: 'line'; length: number; width: number; dashTime: number; /** Something thrown along it. The thrower stays put. */ bolt?: true }
  /** Comes down on a spot, and is there when it lands. */
  | { kind: 'leap'; radius: number; lead: number; dashTime: number }
  | { kind: 'lob'; radius: number; lead: number; /** And this many after it, `gap` seconds apart. */ more?: number; gap?: number }
  /** Tunnels to the hero, then erupts. Cannot be hit while underground. */
  | { kind: 'burrow'; radius: number; speed: number; maxTime: number }
  /** Self-destructs, hurting other enemies too. Killing it first defuses it. */
  | { kind: 'blast'; radius: number; foeDamage: number }
  /** Support actions: the marker is harmless and interrupting it prevents the effect. */
  | { kind: 'heal'; radius: number; fraction: number }
  | { kind: 'summon'; radius: number; type: EnemyId; count: number; cap: number };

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
  attack: EnemyAttack;
  /** Follow-ups performed straight after `attack` while the hero stays close. */
  chain?: readonly EnemyAttack[];
  /** Children released on death. */
  splits?: { type: EnemyId; count: number };
  /** Chance to sidestep a nearby swing. */
  evade?: number;
  /** Several things to do instead of one. Creatures with these fight as a group. */
  moves?: readonly Move[];
  elite?: boolean;
  /** Drawn this much bigger. */
  scale?: number;
  /** Kneels instead of dying, so the player can decide. */
  yields?: boolean;
  /** Below this share of health the fight changes, once. */
  phase?: { at: number; next: Partial<EnemyDef>; reshield?: boolean };
  color: number;
}

/** What each lantern lit so far adds to a creature's health and to its hits. Never to its speed: a warning is as long in the last place as in the first. */
export const FURTHER = 0.25;
/** The same creature in a later life: more of it, hitting harder, and a little quicker to start. And the same one further down the road. */
export const harder = (d: EnemyDef, k: number, lamps = 0): EnemyDef => { const a = (q: EnemyAttack): EnemyAttack => ({ ...q, damage: Math.round(q.damage * (1 + 0.22 * k + FURTHER * lamps)), telegraph: q.telegraph * Math.max(0.82, 1 - 0.05 * k) }); return { ...d, hp: Math.round(d.hp * (1 + 0.3 * k + FURTHER * lamps)), attack: a(d.attack), ...(d.chain ? { chain: d.chain.map(a) } : {}), ...(d.moves ? { moves: d.moves.map((m) => ({ ...m, strikes: m.strikes.map(a) })) } : {}) }; };

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  fluffmite: {
    id: 'fluffmite', name: 'Fluffmite', role: 'melee',
    hp: 42, radius: 0.5, height: 0.95, hover: 0, speed: 5, poise: 32, mass: 1,
    aggro: 12, leash: 30, ring: 4.2, shieldDeg: 0,
    attack: {
      shape: { kind: 'cone', reach: 2.5, arcDeg: 100 },
      telegraph: 0.6, damage: 9, range: 1.9, recover: 0.7, cooldown: 1.2,
    },
    color: 0xb77bd8,
  },
  dartmoth: {
    id: 'dartmoth', name: 'Dartmoth', role: 'melee',
    hp: 34, radius: 0.45, height: 1.5, hover: 0.75, speed: 6, poise: 24, mass: 0.8,
    aggro: 15, leash: 34, ring: 6.2, shieldDeg: 0,
    attack: {
      shape: { kind: 'line', length: 8, width: 1.3, dashTime: 0.12 },
      telegraph: 0.75, damage: 12, range: 6.6, recover: 0.95, cooldown: 1.8,
    },
    color: 0x5fb6e8,
  },
  puffspitter: {
    id: 'puffspitter', name: 'Puffspitter', role: 'ranged',
    hp: 38, radius: 0.55, height: 1.25, hover: 0, speed: 3.2, poise: 26, mass: 1.2,
    aggro: 17, leash: 32, ring: 9, shieldDeg: 0,
    attack: {
      shape: { kind: 'lob', radius: 1.9, lead: 0.25 },
      telegraph: 1, damage: 11, range: 14, recover: 0.9, cooldown: 1.6,
    },
    color: 0xf0925a,
  },
  kettleback: {
    id: 'kettleback', name: 'Kettleback', role: 'melee',
    hp: 110, radius: 0.85, height: 1.45, hover: 0, speed: 3.4, poise: 70, mass: 2.6,
    aggro: 13, leash: 30, ring: 4.6, shieldDeg: 75,
    attack: {
      shape: { kind: 'circle', radius: 3.1 },
      telegraph: 0.95, damage: 18, range: 2.3, recover: 1.2, cooldown: 1.8,
    },
    color: 0xd98a4b,
  },

  dustbunny: {
    id: 'dustbunny', name: 'Dust Bunny', role: 'melee',
    hp: 85, radius: 0.8, height: 1.35, hover: 0, speed: 4.2, poise: 48, mass: 1.7,
    aggro: 12, leash: 30, ring: 4.6, shieldDeg: 0,
    attack: { shape: { kind: 'circle', radius: 2.5 }, telegraph: 0.8, damage: 13, range: 2.1, recover: 0.9, cooldown: 1.6 },
    splits: { type: 'dustkit', count: 3 },
    color: 0xc9b8a8,
  },
  dustkit: {
    id: 'dustkit', name: 'Dust Kit', role: 'melee',
    hp: 14, radius: 0.34, height: 0.65, hover: 0, speed: 6.4, poise: 8, mass: 0.6,
    aggro: 14, leash: 34, ring: 3.6, shieldDeg: 0,
    attack: { shape: { kind: 'cone', reach: 1.7, arcDeg: 90 }, telegraph: 0.5, damage: 5, range: 1.3, recover: 0.6, cooldown: 1.4 },
    color: 0xdccfc0,
  },
  fizzbug: {
    id: 'fizzbug', name: 'Fizzbug', role: 'melee',
    hp: 24, radius: 0.42, height: 0.95, hover: 0, speed: 7.2, poise: 60, mass: 0.7,
    aggro: 15, leash: 32, ring: 6.5, shieldDeg: 0,
    attack: { shape: { kind: 'blast', radius: 3.2, foeDamage: 45 }, telegraph: 1, damage: 22, range: 1.8, recover: 0.1, cooldown: 1 },
    color: 0xff6f52,
  },
  snagmole: {
    id: 'snagmole', name: 'Snagmole', role: 'melee',
    hp: 58, radius: 0.6, height: 1.05, hover: 0, speed: 3.8, poise: 34, mass: 1.3,
    aggro: 14, leash: 32, ring: 6, shieldDeg: 0,
    attack: { shape: { kind: 'burrow', radius: 2.2, speed: 9.5, maxTime: 1.8 }, telegraph: 0.7, damage: 14, range: 15, recover: 1.5, cooldown: 1.6 },
    color: 0x7a6a8e,
  },
  hushbell: {
    id: 'hushbell', name: 'Hushbell', role: 'support',
    hp: 40, radius: 0.45, height: 1.6, hover: 0.5, speed: 4.4, poise: 20, mass: 0.9,
    aggro: 15, leash: 32, ring: 9.5, shieldDeg: 0,
    attack: { shape: { kind: 'heal', radius: 8, fraction: 0.35 }, telegraph: 1, damage: 0, range: 99, recover: 0.8, cooldown: 4.5 },
    color: 0x9fe6b0,
  },
  knitwitch: {
    id: 'knitwitch', name: 'Knitwitch', role: 'support',
    hp: 78, radius: 0.6, height: 1.6, hover: 0, speed: 3, poise: 38, mass: 1.4,
    aggro: 16, leash: 34, ring: 10.5, shieldDeg: 0,
    attack: { shape: { kind: 'summon', radius: 1.6, type: 'dustkit', count: 2, cap: 4 }, telegraph: 1, damage: 0, range: 99, recover: 1, cooldown: 6 },
    color: 0xe05c8a,
  },
  silkblade: {
    id: 'silkblade', name: 'Silkblade', role: 'melee', elite: true,
    hp: 260, radius: 0.6, height: 1.95, hover: 0, speed: 5.6, poise: 95, mass: 2.2,
    aggro: 14, leash: 34, ring: 4.8, shieldDeg: 0, evade: 0.35,
    attack: { shape: { kind: 'cone', reach: 3.2, arcDeg: 120 }, telegraph: 0.6, damage: 13, range: 2.6, recover: 1.1, cooldown: 1.2 },
    chain: [
      { shape: { kind: 'cone', reach: 3.4, arcDeg: 150 }, telegraph: 0.5, damage: 13, range: 4.5, recover: 1.1, cooldown: 1.2 },
      { shape: { kind: 'line', length: 9, width: 1.5, dashTime: 0.12 }, telegraph: 0.7, damage: 18, range: 9, recover: 1.5, cooldown: 1.6 },
    ],
    color: 0xb9a7ff,
  },
};
