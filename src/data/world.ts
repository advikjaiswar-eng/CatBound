import type { EnemyId } from './enemies';

export interface Spawn { type: EnemyId; x: number; z: number; /** Fights as one of a group, with more than one thing to do. */ troupe?: true }
export interface CampDef { id: string; name: string; x: number; z: number; radius: number; spawns: Spawn[]; /** Said when it is cleared. */ done?: string }

export const WORLD = {
  seed: 9119 as number,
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
};

/** The Lantern Meadow. Its numbers are locked: old saves and the reference screenshots depend on them. */
const MEADOW_START = { x: 0, z: -15, yaw: 0 };
const MEADOW_LANTERN = { x: 0, z: 0, clearRadius: 11, interactRange: 3.6 };

const at = (type: EnemyId, x: number, z: number): Spawn => ({ type, x, z }), together = (type: EnemyId, x: number, z: number): Spawn => ({ type, x, z, troupe: true });

/** Roughly in order of difficulty. Each camp introduces one or two ideas. */
export const MEADOW_CAMPS: readonly CampDef[] = [
  { id: 'lint', name: 'Lint Hollow', x: 27, z: 27, radius: 9, spawns: [at('fluffmite', 0, 2), at('fluffmite', -3, -1), at('fluffmite', 3, -1)] },
  { id: 'warren', name: 'Dustbowl Warren', x: 40, z: -12, radius: 10, spawns: [at('dustbunny', 0, 1), at('dustbunny', 4, -3), at('fizzbug', -4, -3), at('fizzbug', -5, 3)] },
  { id: 'unravel', name: 'The Unravelling', x: -40, z: 22, radius: 11, spawns: [at('fluffmite', 2, 2), at('fluffmite', -2, 2), at('dartmoth', 5, -2), at('dartmoth', -5, -2), at('puffspitter', 0, -6)] },
  { id: 'chapel', name: 'Hushed Chapel', x: -42, z: -24, radius: 11, spawns: [at('hushbell', 0, -5), at('snagmole', 4, 2), at('snagmole', -4, 2), at('fluffmite', 2, 5), at('fluffmite', -2, 5)] },
  { id: 'kettle', name: 'Kettle Rise', x: 6, z: 58, radius: 12, spawns: [together('kettleback', 0, -3), together('puffspitter', 3, 3), together('dartmoth', -5, 0), together('snagmole', 6, -1)] },
  { id: 'circle', name: 'The Knitting Circle', x: 14, z: -52, radius: 12, spawns: [at('silkblade', 0, 2), at('knitwitch', 0, -6), at('puffspitter', 6, -4)] },
];

/** The Hollow Night's last word before the lantern catches. */
const MEADOW_AMBUSH: readonly Spawn[] = [
  { type: 'fluffmite', x: 8, z: 0 }, { type: 'fluffmite', x: -8, z: 0 }, { type: 'fluffmite', x: 0, z: -9 },
  { type: 'dartmoth', x: 7, z: 7 }, { type: 'dartmoth', x: -7, z: 7 },
  { type: 'kettleback', x: 0, z: 9 }, { type: 'hushbell', x: -10, z: -8 }, { type: 'puffspitter', x: 10, z: -8 },
];

export const PROPS = {
  trees: 120, yarnBoulders: 26, posts: 22,
  treeMinSpacing: 4.5,
} as const;

export type RegionId = 'meadow' | 'amberwood' | 'hollows' | 'lowtide' | 'harbour';
export const REGION_IDS: readonly RegionId[] = ['meadow', 'amberwood', 'hollows', 'lowtide', 'harbour'];

/** The part of a region the simulation needs. Looks live in `regions.ts`. */
export interface MapDef {
  id: RegionId; seed: number;
  start: { x: number; z: number; yaw: number };
  lantern: { x: number; z: number };
  camps: readonly CampDef[]; ambush: readonly Spawn[];
  /** Level ground, for buildings. */
  flats?: readonly { x: number; z: number; r: number; h?: number }[];
  /** Worn tracks, besides the ones that join the lantern to every camp. */
  trails?: readonly (readonly [number, number, number, number])[];
  /** Tides. Ground below the water sweeps the hero back to dry land. */
  sea?: { low: number; high: number; ebb: number; flood: number; turn: number; shore: number; /** Average seabed. */ floor: number; /** Where the seabed falls away for good, so there is always a sea to look at. `side` is how far out to left and right. */ shelf?: { from: number; to: number; side: number; depth: number } };
  hills?: number;
  /** How high the land stands round the edge. Nobody walks there. */
  rim?: number;
}

/** What the running game is built from. `setMap` swaps these; everything reads them live. */
export let MAP: MapDef | null = null;
export let START: { x: number; z: number; yaw: number } = MEADOW_START;
export let LANTERN: { x: number; z: number; clearRadius: number; interactRange: number } = MEADOW_LANTERN;
export let CAMPS: readonly CampDef[] = MEADOW_CAMPS;
export let AMBUSH: readonly Spawn[] = MEADOW_AMBUSH;
/** `null` is the meadow. Call before building a Sim. */
export function setMap(m: MapDef | null) {
  MAP = m;
  WORLD.seed = m?.seed ?? 9119;
  START = m?.start ?? MEADOW_START;
  LANTERN = m ? { ...MEADOW_LANTERN, ...m.lantern } : MEADOW_LANTERN;
  CAMPS = m?.camps ?? MEADOW_CAMPS;
  AMBUSH = m?.ambush ?? MEADOW_AMBUSH;
}
