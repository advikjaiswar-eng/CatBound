export type EnemyId = 'fluffmite' | 'dartmoth' | 'puffspitter' | 'kettleback';

/** Ground marker shapes. Damage is applied to this exact shape when it fills. */
export type AttackShape =
  | { kind: 'cone'; reach: number; arcDeg: number }
  | { kind: 'circle'; radius: number }
  | { kind: 'line'; length: number; width: number; dashTime: number }
  | { kind: 'lob'; radius: number; lead: number };

export interface EnemyAttack {
  shape: AttackShape;
  /** Seconds for the marker to fill (spec: 0.5-1.0). */
  telegraph: number;
  damage: number;
  /** Enemy begins the attack once this close to the hero. */
  range: number;
  recover: number;
  cooldown: number;
}

export interface EnemyDef {
  id: EnemyId;
  name: string;
  role: 'melee' | 'ranged';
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
  color: number;
}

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
};
