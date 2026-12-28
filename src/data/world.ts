import type { EnemyId } from './enemies';

export interface Spawn { type: EnemyId; x: number; z: number }
export interface CampDef { id: string; name: string; x: number; z: number; radius: number; spawns: Spawn[] }

export const WORLD = {
  seed: 9119,
  /** Square terrain, `cells` x `cells` quads of `size / cells` metres. */
  size: 208,
  cells: 208,
  /** Cliffs begin here and top out at rimEnd. */
  rimStart: 78,
  rimEnd: 92,
  rimHeight: 24,
  playRadius: 88,
  hillHeight: 3.4,
  campRespawn: 40,
  campRespawnDistance: 34,
} as const;

export const START = { x: 0, z: -15, yaw: 0 } as const;
export const LANTERN = { x: 0, z: 0, clearRadius: 11, interactRange: 3.6 } as const;

const at = (type: EnemyId, x: number, z: number): Spawn => ({ type, x, z });

/** Roughly in order of difficulty. Each camp introduces one or two ideas. */
export const CAMPS: readonly CampDef[] = [
  { id: 'lint', name: 'Lint Hollow', x: 27, z: 27, radius: 9, spawns: [at('fluffmite', 0, 2), at('fluffmite', -3, -1), at('fluffmite', 3, -1)] },
  { id: 'warren', name: 'Dustbowl Warren', x: 40, z: -12, radius: 10, spawns: [at('dustbunny', 0, 1), at('dustbunny', 4, -3), at('fizzbug', -4, -3), at('fizzbug', -5, 3)] },
  { id: 'unravel', name: 'The Unravelling', x: -40, z: 22, radius: 11, spawns: [at('fluffmite', 2, 2), at('fluffmite', -2, 2), at('dartmoth', 5, -2), at('dartmoth', -5, -2), at('puffspitter', 0, -6)] },
  { id: 'chapel', name: 'Hushed Chapel', x: -42, z: -24, radius: 11, spawns: [at('hushbell', 0, -5), at('snagmole', 4, 2), at('snagmole', -4, 2), at('fluffmite', 2, 5), at('fluffmite', -2, 5)] },
  { id: 'kettle', name: 'Kettle Rise', x: 6, z: 58, radius: 12, spawns: [at('kettleback', 0, 0), at('fluffmite', 4, -2), at('fluffmite', -4, -2), at('dartmoth', 0, 5), at('puffspitter', 6, 5)] },
  { id: 'circle', name: 'The Knitting Circle', x: 14, z: -52, radius: 12, spawns: [at('silkblade', 0, 2), at('knitwitch', 0, -6), at('puffspitter', 6, -4)] },
];

/** The Hollow Night's last word before the lantern catches. */
export const AMBUSH: readonly Spawn[] = [
  { type: 'fluffmite', x: 8, z: 0 }, { type: 'fluffmite', x: -8, z: 0 }, { type: 'fluffmite', x: 0, z: -9 },
  { type: 'dartmoth', x: 7, z: 7 }, { type: 'dartmoth', x: -7, z: 7 },
  { type: 'kettleback', x: 0, z: 9 }, { type: 'hushbell', x: -10, z: -8 }, { type: 'puffspitter', x: 10, z: -8 },
];

export const PROPS = {
  trees: 120, yarnBoulders: 26, posts: 22,
  treeMinSpacing: 4.5,
} as const;
