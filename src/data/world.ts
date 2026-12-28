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

export const CAMPS: readonly CampDef[] = [
  {
    id: 'lint', name: 'Lint Hollow', x: 27, z: 27, radius: 9,
    spawns: [
      { type: 'fluffmite', x: 0, z: 2 }, { type: 'fluffmite', x: -3, z: -1 }, { type: 'fluffmite', x: 3, z: -1 },
    ],
  },
  {
    id: 'unravel', name: 'The Unravelling', x: -40, z: 22, radius: 11,
    spawns: [
      { type: 'fluffmite', x: 2, z: 2 }, { type: 'fluffmite', x: -2, z: 2 },
      { type: 'dartmoth', x: 5, z: -2 }, { type: 'dartmoth', x: -5, z: -2 },
      { type: 'puffspitter', x: 0, z: -6 },
    ],
  },
  {
    id: 'kettle', name: 'Kettle Rise', x: 6, z: 58, radius: 12,
    spawns: [
      { type: 'kettleback', x: 0, z: 0 },
      { type: 'fluffmite', x: 4, z: -2 }, { type: 'fluffmite', x: -4, z: -2 },
      { type: 'dartmoth', x: 0, z: 5 }, { type: 'puffspitter', x: 6, z: 5 },
    ],
  },
];

/** The Hollow Night's last word before the lantern catches. */
export const AMBUSH: readonly Spawn[] = [
  { type: 'fluffmite', x: 8, z: 0 }, { type: 'fluffmite', x: -8, z: 0 }, { type: 'fluffmite', x: 0, z: -9 },
  { type: 'dartmoth', x: 7, z: 7 }, { type: 'dartmoth', x: -7, z: 7 },
  { type: 'kettleback', x: 0, z: 9 }, { type: 'puffspitter', x: 10, z: -8 },
];

export const PROPS = {
  trees: 120, yarnBoulders: 26, posts: 22,
  treeMinSpacing: 4.5,
} as const;
