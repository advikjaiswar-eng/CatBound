import type { Terrain } from '../world/terrain';
import type { EnemyDef, EnemyId } from './enemies';
import { ENEMIES } from './enemies';
import { Rng, TAU } from '../core/math';
import type { CampDef, MapDef, RegionId, Spawn } from './world';
import type { StoryState } from '../story/state';

/** Hand-made scenery. Solids are circles in the piece's own space: x, z, radius, height. */
export type KitModel = 'cottage' | 'cottageB' | 'forge' | 'barn' | 'stall' | 'sign' | 'hollow' | 'amber' | 'amberB' | 'sapling' | 'stump' | 'crate' | 'barrel' | 'net' | 'boat' | 'wreck' | 'mothship' | 'pier' | 'winch' | 'kiln' | 'jars' | 'reeds' | 'mothdoor' | 'mast'
  | 'table' | 'bench' | 'fallen' | 'barricade' | 'post' | 'wool' | 'rockA' | 'rockB' | 'rockC' | 'thornA' | 'thornB' | 'thornC' | 'hearth' | 'tripod';
export interface Dressing { model: KitModel; x: number; z: number; yaw: number; scale?: number; sink?: number; lean?: number; tint?: number; solids?: readonly (readonly [number, number, number, number])[] }

export type NpcId = 'tansy' | 'marrow' | 'quince' | 'bristle' | 'pip' | 'dov' | 'ros' | 'moss' | 'sable' | 'flicker';
export interface NpcSpot { id: NpcId; x: number; z: number; yaw: number; when?: (s: StoryState) => boolean }
export type SpotLook = 'jam' | 'page' | 'ear' | 'door' | 'herb' | 'cache' | 'parcel' | 'rope' | 'wick';
export interface SpotDef { id: string; x: number; z: number; look: SpotLook; label: string }
export interface GateDef { to: RegionId; x: number; z: number; name: string; back?: boolean }

export interface Mood { top: number; mid: number; low: number; fog: number; far: number; sun: number; sunI: number; sky: number; ground: number; hemi: number; dir: [number, number, number] }
export interface Look {
  turf: number; dry: number; soil: number; rock: number; rockDark: number; grass: number;
  /** Before the lantern, after Blaze, after Ember. */
  dark: Mood; blaze: Mood; ember: Mood;
  water?: [number, number];
}
export interface RegionDef extends MapDef {
  name: string; chapter: string; sub: string; look: Look;
  npcs: readonly NpcSpot[]; spots: readonly SpotDef[]; gates: readonly GateDef[];
  /** Hollow things that walk after dark once the lantern is an Ember. */
  night: CampDef;
}

const at = (type: EnemyId, x: number, z: number): Spawn => ({ type, x, z });
const lit = (r: RegionId) => (s: StoryState) => !!s.lanterns[r];
const ember = (r: RegionId) => (s: StoryState) => s.lanterns[r]?.now === 'ember';

/** What the meadow gains. Its ground, scenery and camps are untouched. */
export const MEADOW: Pick<RegionDef, 'name' | 'chapter' | 'npcs' | 'spots' | 'gates' | 'night'> = {
  name: 'Lantern Meadow', chapter: 'Chapter 1: The Cat Who Woke Up',
  npcs: [
    { id: 'tansy', x: 4.6, z: -7.4, yaw: -2.5 },
    { id: 'marrow', x: -5.2, z: -5.6, yaw: 2.3, when: lit('meadow') },
    { id: 'pip', x: -2.4, z: -8.2, yaw: 0.4, when: lit('meadow') },
    { id: 'moss', x: -52, z: 2, yaw: 1.4, when: ember('meadow') },
  ],
  spots: [
    { id: 'm-wick1', x: 27, z: 27, look: 'wick', label: 'Take the lamp wick' }, { id: 'm-wick2', x: 40, z: -12, look: 'wick', label: 'Take the lamp wick' }, { id: 'm-wick3', x: -42, z: -24, look: 'wick', label: 'Take the lamp wick' },
    { id: 'm-herb1', x: 22, z: -36, look: 'herb', label: 'Pick the moonwort' }, { id: 'm-herb2', x: -20, z: 44, look: 'herb', label: 'Pick the moonwort' }, { id: 'm-herb3', x: -58, z: -6, look: 'herb', label: 'Pick the moonwort' },
    { id: 'm-cache', x: 58, z: 14, look: 'cache', label: 'Open the moth cache' },
  ],
  gates: [{ to: 'amberwood', x: 57, z: 40, name: 'Amberwood' }],
  night: { id: 'night', name: 'Night walkers', x: -18, z: 40, radius: 8, spawns: [at('dustbunny', 0, 0), at('snagmole', 4, 2), at('fizzbug', -3, 3)] },
};

const SUN: Mood['dir'] = [0.72, 0.52, -0.62], LOW_SUN: Mood['dir'] = [0.86, 0.3, -0.42];

const AMBERWOOD: RegionDef = {
  id: 'amberwood', name: 'Amberwood', chapter: 'Chapter 2: A Moth in the Rafters', sub: 'A village that smells of hot iron and plums.', seed: 4127, hills: 0.75,
  start: { x: 0, z: -62, yaw: 0 }, lantern: { x: 4, z: 16 },
  camps: [
    { id: 'orchard', name: 'Windfall Orchard', x: 38, z: 12, radius: 10, done: 'The plums are safe. Mostly.', spawns: [at('puffspitter', 0, 5), at('puffspitter', -5, 2), at('dustbunny', 2, -1), at('fluffmite', 5, -3)] },
    { id: 'kiln', name: 'The Cold Kiln', x: -36, z: 18, radius: 10, done: 'Nothing left in there but soot.', spawns: [at('kettleback', 0, 2), at('fizzbug', 4, -3), at('fizzbug', -4, -3), at('snagmole', 0, -4)] },
  ],
  ambush: [at('fluffmite', 8, 0), at('fluffmite', -8, 0), at('dustbunny', 0, 9), at('snagmole', 7, -7), at('snagmole', -7, -7), at('hushbell', 0, 11)],
  flats: [{ x: 0, z: -32, r: 21 }],
  trails: [[0, -32, -13, -30], [0, -34, 11, -40], [0, -30, 14, -19], [4, 16, 0, 66]],
  npcs: [
    { id: 'quince', x: 6.4, z: -36.4, yaw: -2.2 }, { id: 'marrow', x: -9.6, z: -29.6, yaw: 1.7 }, { id: 'pip', x: 1.4, z: -27.4, yaw: 2.8 },
    { id: 'moss', x: -30, z: -48, yaw: 0.9, when: ember('amberwood') },
  ],
  spots: [
    { id: 'jam1', x: 8.6, z: -31, look: 'jam', label: 'Look at the sticky mark' }, { id: 'jam2', x: 4.4, z: -22.6, look: 'jam', label: 'Look at the sticky mark' }, { id: 'jam3', x: 10.6, z: -20.4, look: 'jam', label: 'Look at the sticky mark' },
    { id: 'a-iron1', x: 38, z: 12, look: 'parcel', label: 'Take the iron' }, { id: 'a-iron2', x: -36, z: 18, look: 'parcel', label: 'Take the iron' }, { id: 'a-iron3', x: -16, z: 46, look: 'parcel', label: 'Take the iron' },
    { id: 'a-bell1', x: 26, z: -46, look: 'cache', label: 'Take the small bell' }, { id: 'a-bell2', x: 42, z: 40, look: 'cache', label: 'Take the small bell' }, { id: 'a-bell3', x: -46, z: -14, look: 'cache', label: 'Take the small bell' },
  ],
  gates: [{ to: 'meadow', x: 0, z: -69, name: 'Lantern Meadow', back: true }, { to: 'hollows', x: 0, z: 68, name: 'the deep wood' }],
  night: { id: 'night', name: 'Night walkers', x: -14, z: 46, radius: 8, spawns: [at('dustbunny', 0, 0), at('dustbunny', 4, 2), at('hushbell', -4, 3)] },
  look: {
    turf: 0x86a83e, dry: 0xd0a53c, soil: 0xb98055, rock: 0xb09cc0, rockDark: 0x8a74a6, grass: 0xa8b044,
    dark: { top: 0x6a6fb4, mid: 0xc7a9cc, low: 0xffc79a, fog: 0xcfa9b4, far: 150, sun: 0xffcf9c, sunI: 3.3, sky: 0xc4bcff, ground: 0x96785a, hemi: 1.8, dir: SUN },
    blaze: { top: 0x3f8ee2, mid: 0x9ad2f2, low: 0xfff0c8, fog: 0xe6d6c0, far: 200, sun: 0xffe9bc, sunI: 4.7, sky: 0xd2deff, ground: 0xb09a62, hemi: 2.2, dir: SUN },
    ember: { top: 0x4c4f96, mid: 0xb98cb0, low: 0xffb27a, fog: 0xb890a8, far: 140, sun: 0xffb478, sunI: 3.4, sky: 0xa8a6ea, ground: 0x8a6a5c, hemi: 1.7, dir: LOW_SUN },
  },
};

const HOLLOWS: RegionDef = {
  id: 'hollows', name: 'The Hollows', chapter: 'Chapter 3: What the Trees Heard', sub: 'The old trees keep what is said beside them.', seed: 7351, hills: 1.15,
  start: { x: 0, z: -64, yaw: 0 }, lantern: { x: 2, z: -4 },
  camps: [
    { id: 'rootknot', name: 'Rootknot', x: 22, z: -46, radius: 9, done: 'The roots let go.', spawns: [at('snagmole', 0, 0), at('snagmole', 4, 3), at('fluffmite', -3, 2), at('fluffmite', -1, -4)] },
    { id: 'doorstep', name: 'The Dark House', x: -40, z: -14, radius: 9, done: 'The house is only a house again.', spawns: [at('kettleback', 0, 0), at('knitwitch', -4, 3), at('fizzbug', 4, -2), at('hushbell', 2, 5)] },
  ],
  ambush: [at('fluffmite', 8, 0), at('fluffmite', -8, 0), at('fluffmite', 0, -9), at('snagmole', 8, 7), at('puffspitter', -9, 8), at('knitwitch', 0, 11), at('kettleback', 0, 8)],
  flats: [{ x: 0, z: 46, r: 14 }, { x: -46, z: -12, r: 8 }],
  trails: [[2, -4, 0, 46], [2, -4, -28, -34], [2, -4, 34, -14], [2, -4, -36, 22], [2, -4, 36, 26], [0, 46, 0, 68]],
  npcs: [
    { id: 'ros', x: -34, z: -24, yaw: 2.6 }, { id: 'tansy', x: 6.6, z: -9, yaw: -2.4, when: lit('hollows') },
    { id: 'moss', x: 46, z: 4, yaw: -1.5, when: ember('hollows') },
  ],
  spots: [
    { id: 'h-key1', x: 22, z: -46, look: 'parcel', label: 'Take the child\'s boot' }, { id: 'h-key2', x: -40, z: -14, look: 'parcel', label: 'Take the blanket' }, { id: 'h-key3', x: 30, z: 44, look: 'parcel', label: 'Take the tin spoon' },
    { id: 'h-seed1', x: -52, z: 14, look: 'herb', label: 'Gather the night seed' }, { id: 'h-seed2', x: 52, z: -16, look: 'herb', label: 'Gather the night seed' }, { id: 'h-seed3', x: -24, z: 52, look: 'herb', label: 'Gather the night seed' },
  ],
  gates: [{ to: 'amberwood', x: 0, z: -71, name: 'Amberwood', back: true }, { to: 'lowtide', x: 0, z: 70, name: 'Saltwhisker Coast' }],
  night: { id: 'night', name: 'Night walkers', x: 26, z: 48, radius: 8, spawns: [at('snagmole', 0, 0), at('knitwitch', -3, 4), at('fizzbug', 4, 0)] },
  look: {
    turf: 0x4f8a4c, dry: 0x9a9a44, soil: 0x9a7058, rock: 0xa08cb8, rockDark: 0x7a669c, grass: 0x64984c,
    dark: { top: 0x4c5aa0, mid: 0x9c96cc, low: 0xe8b8b4, fog: 0x9c92bc, far: 110, sun: 0xffd0a8, sunI: 3, sky: 0xb4b8ff, ground: 0x6c7460, hemi: 1.75, dir: SUN },
    blaze: { top: 0x3c8ade, mid: 0x98d0ee, low: 0xf2f2d0, fog: 0xc0d8cc, far: 170, sun: 0xfff0c4, sunI: 4.6, sky: 0xc8e0ff, ground: 0x86a066, hemi: 2.2, dir: SUN },
    ember: { top: 0x3a4488, mid: 0x8c80bc, low: 0xf6a886, fog: 0x8a80b0, far: 105, sun: 0xffa878, sunI: 3.1, sky: 0x9ea6f2, ground: 0x5e6858, hemi: 1.65, dir: LOW_SUN },
  },
};

const LOWTIDE: RegionDef = {
  id: 'lowtide', name: 'Saltwhisker Coast', chapter: 'Chapter 4: Low Tide', sub: 'The sea goes out twice a cup of tea.', seed: 2203, hills: 0.6,
  start: { x: 0, z: -62, yaw: 0 }, lantern: { x: -28, z: -20 },
  camps: [
    { id: 'pots', name: 'The Crab Pots', x: 34, z: -14, radius: 9, done: 'No crabs. There were never any crabs.', spawns: [at('snagmole', 0, 0), at('snagmole', -4, 3), at('puffspitter', 3, 5), at('puffspitter', 5, -2)] },
    { id: 'dune', name: 'Whistling Dune', x: -2, z: -40, radius: 9, done: 'The dune stops whistling. Rude, really.', spawns: [at('dustbunny', 0, 1), at('fluffmite', 4, 0), at('fluffmite', -4, 0), at('fizzbug', 0, -4)] },
  ],
  ambush: [at('snagmole', 8, 0), at('snagmole', -8, 0), at('dustbunny', 0, 9), at('puffspitter', 9, -8), at('kettleback', -7, 7), at('hushbell', 0, -11)],
  flats: [{ x: 8, z: 54, r: 13, h: 1.15 }, { x: 8, z: -20, r: 9, h: 2.1 }],
  trails: [[-28, -20, 8, -20], [8, -20, 8, 14], [8, -20, 62, -28]],
  sea: { low: -1.62, high: 0.42, ebb: 62, flood: 20, turn: 7, shore: 16, floor: -1.5, shelf: { from: 47, to: 74, side: 60, depth: 5 } },
  npcs: [{ id: 'bristle', x: 7.4, z: -15.4, yaw: 0.5 }, { id: 'moss', x: -54, z: -22, yaw: 1.5, when: ember('lowtide') }],
  spots: [
    { id: 'page1', x: -26, z: 24, look: 'page', label: 'Read the wet page' }, { id: 'page2', x: 34, z: 25, look: 'page', label: 'Read the wet page' }, { id: 'page3', x: -6, z: 40, look: 'page', label: 'Read the wet page' }, { id: 'page4', x: 15.6, z: 54.6, look: 'page', label: 'Read the last page' },
    { id: 'l-net1', x: 34, z: -14, look: 'rope', label: 'Take the coil of rope' }, { id: 'l-net2', x: 44, z: 12, look: 'rope', label: 'Take the coil of rope' }, { id: 'l-net3', x: 2, z: 60, look: 'rope', label: 'Take the coil of rope' },
    { id: 'l-lamp1', x: -48, z: 4, look: 'cache', label: 'Uncover the marker' }, { id: 'l-lamp2', x: -20, z: 40, look: 'cache', label: 'Uncover the marker' }, { id: 'l-lamp3', x: 30, z: 42, look: 'cache', label: 'Uncover the marker' },
  ],
  gates: [{ to: 'hollows', x: 0, z: -69, name: 'the Hollows', back: true }, { to: 'harbour', x: 62, z: -28, name: 'Bristle Harbour' }],
  night: { id: 'night', name: 'Night walkers', x: 24, z: -38, radius: 8, spawns: [at('snagmole', 0, 0), at('snagmole', 4, 2), at('kettleback', -4, 0)] },
  look: {
    turf: 0x7cae58, dry: 0xd8bf72, soil: 0xe4c48e, rock: 0xb8a6c4, rockDark: 0x8e7aa6, grass: 0xa6b45e, water: [0x6fd3c4, 0x4f9fcf],
    dark: { top: 0x5a72b8, mid: 0xb4b4d8, low: 0xffd0b0, fog: 0xc2b6cc, far: 190, sun: 0xffdcb0, sunI: 3.4, sky: 0xc4ccff, ground: 0xa09478, hemi: 1.9, dir: SUN },
    blaze: { top: 0x2f86e6, mid: 0x86cdf8, low: 0xf6f8de, fog: 0xc8e6f0, far: 230, sun: 0xfff2d0, sunI: 4.8, sky: 0xcbe9ff, ground: 0xb8b080, hemi: 2.3, dir: SUN },
    ember: { top: 0x464e9a, mid: 0xb090bc, low: 0xffb48a, fog: 0xb498b4, far: 170, sun: 0xffb884, sunI: 3.5, sky: 0xacaef0, ground: 0x8e7a6c, hemi: 1.8, dir: LOW_SUN },
  },
};

const HARBOUR: RegionDef = {
  id: 'harbour', name: 'Bristle Harbour', chapter: 'Chapter 5: The Harbour Vote', sub: 'Everyone is on the quay. Nobody is fishing.', seed: 8843, hills: 0.5,
  start: { x: 0, z: -64, yaw: 0 }, lantern: { x: -24, z: -34 },
  camps: [
    { id: 'ropewalk', name: 'The Ropewalk', x: 36, z: -36, radius: 9, done: 'All that rope and nobody tied up.', spawns: [at('knitwitch', 0, -3), at('kettleback', 0, 3), at('fluffmite', 4, 1), at('fluffmite', -4, 1)] },
    { id: 'saltpans', name: 'The Salt Pans', x: -46, z: -2, radius: 9, done: 'Seasoned, and swept.', spawns: [at('snagmole', 0, 0), at('puffspitter', -4, 3), at('puffspitter', 4, 3), at('fizzbug', 0, -5), at('hushbell', 2, 4)] },
  ],
  ambush: [at('kettleback', 8, 0), at('kettleback', -8, 0), at('knitwitch', 0, -10), at('fizzbug', 8, 8), at('fizzbug', -8, 8), at('snagmole', 0, 10), at('puffspitter', 11, -4)],
  flats: [{ x: 2, z: 0, r: 23, h: 1.5 }, { x: 10, z: 19, r: 9, h: 1.3 }, { x: 10, z: 27, r: 4.5, h: 1.28 }],
  trails: [[0, -64, 0, -8], [0, -8, 10, 20], [-24, -34, 0, -10], [0, -8, 36, -36], [0, -8, -46, -2]],
  sea: { low: -0.35, high: -0.35, ebb: 1e9, flood: 1, turn: 1, shore: 34, floor: -3 },
  npcs: [
    { id: 'bristle', x: 9.4, z: 14.6, yaw: 2.9 }, { id: 'marrow', x: -3.6, z: -1.6, yaw: 0.9 }, { id: 'quince', x: -7.4, z: 3.4, yaw: 1.4 }, { id: 'dov', x: 4.2, z: 1.4, yaw: -1.2 }, { id: 'tansy', x: -1.6, z: 6.2, yaw: 2.6 },
    { id: 'moss', x: 13.4, z: 21.6, yaw: 2.7, when: (s) => !s.flags['ship-gone'] }, { id: 'moss', x: -16.5, z: -17.5, yaw: 0.8, when: (s) => !!s.flags['ship-gone'] && s.lanterns.harbour?.now === 'ember' }, { id: 'pip', x: 1.8, z: -8, yaw: 0.2 },
  ],
  spots: [
    { id: 'b-crate1', x: 36, z: -36, look: 'parcel', label: 'Take the crate of oil' }, { id: 'b-crate2', x: -46, z: -2, look: 'parcel', label: 'Take the crate of oil' }, { id: 'b-crate3', x: 40, z: 2, look: 'parcel', label: 'Take the crate of oil' },
    { id: 'b-silk1', x: -12, z: 22, look: 'cache', label: 'Take the torn silk' }, { id: 'b-silk2', x: 34, z: 16, look: 'cache', label: 'Take the torn silk' }, { id: 'b-silk3', x: 46, z: -18, look: 'cache', label: 'Take the torn silk' },
  ],
  gates: [{ to: 'lowtide', x: 0, z: -71, name: 'the shore road', back: true }],
  night: { id: 'night', name: 'Night walkers', x: 22, z: -50, radius: 8, spawns: [at('kettleback', 0, 0), at('snagmole', 4, 2), at('hushbell', -4, 2)] },
  look: {
    turf: 0x74a656, dry: 0xcdb76c, soil: 0xcfae86, rock: 0xb09cc0, rockDark: 0x8a74a6, grass: 0x98ae5a, water: [0x62c8c2, 0x458fc4],
    dark: { top: 0x545ea8, mid: 0xb09cc8, low: 0xffb898, fog: 0xb8a2be, far: 170, sun: 0xffc89a, sunI: 3.3, sky: 0xbcbcff, ground: 0x94806e, hemi: 1.85, dir: LOW_SUN },
    blaze: { top: 0x2f86e6, mid: 0x8ed0f6, low: 0xfaf6da, fog: 0xcce4ea, far: 220, sun: 0xfff0cc, sunI: 4.8, sky: 0xcde6ff, ground: 0xb2a67c, hemi: 2.3, dir: SUN },
    ember: { top: 0x3e468e, mid: 0xa684b4, low: 0xffa880, fog: 0xa88cac, far: 150, sun: 0xffac7c, sunI: 3.3, sky: 0xa4a8ee, ground: 0x826e66, hemi: 1.75, dir: LOW_SUN },
  },
};

export const REGIONS: Record<Exclude<RegionId, 'meadow'>, RegionDef> = { amberwood: AMBERWOOD, hollows: HOLLOWS, lowtide: LOWTIDE, harbour: HARBOUR };
export const mapOf = (id: RegionId): RegionDef | null => (id === 'meadow' ? null : REGIONS[id]);
export const placeOf = (id: RegionId) => (id === 'meadow' ? MEADOW : REGIONS[id]);

/** The four trees that remember, and how long to stand still beside each. */
export const EARS = [
  { id: 'ear1', x: -28, z: -34 }, { id: 'ear2', x: 36, z: -14 }, { id: 'ear3', x: -36, z: 24 }, { id: 'ear4', x: 38, z: 28 },
] as const;
/** Where Flicker runs when she is found with the jam. */
export const RAFTERS: readonly (readonly [number, number])[] = [[13.4, -17], [-3, -20], [-14, -24], [-7, -38], [3.6, -31]];

// --- bosses ---------------------------------------------------------------

export type BossId = 'sable' | 'boiler';
export const BOSSES: Record<BossId, EnemyDef> = {
  /** A knight of the moths, holding a road so that others can use it. */
  sable: {
    ...ENEMIES.silkblade, name: 'Sable, Knight of Dust', hp: 620, poise: 130, scale: 1.18, height: 2.25, aggro: 60, leash: 70, evade: 0.3, yields: true,
    phase: {
      at: 0.5, next: {
        speed: 6.4, evade: 0.42,
        chain: [
          { shape: { kind: 'cone', reach: 3.6, arcDeg: 150 }, telegraph: 0.5, damage: 13, range: 5, recover: 1, cooldown: 1 },
          { shape: { kind: 'line', length: 10, width: 1.6, dashTime: 0.12 }, telegraph: 0.65, damage: 17, range: 11, recover: 1.2, cooldown: 1 },
          { shape: { kind: 'circle', radius: 4.2 }, telegraph: 0.85, damage: 20, range: 12, recover: 1.9, cooldown: 1.8 },
        ],
      },
    },
  },
  /** The dark got cold and climbed inside a ship's boiler. */
  boiler: {
    ...ENEMIES.kettleback, name: 'The Ship\'s Boiler', hp: 760, radius: 1.5, height: 2.9, poise: 150, mass: 6, scale: 2, speed: 3.6, elite: true, aggro: 60, leash: 60, ring: 6,
    attack: { shape: { kind: 'circle', radius: 4.8 }, telegraph: 1, damage: 20, range: 3.8, recover: 1.5, cooldown: 1.6 },
    chain: [{ shape: { kind: 'line', length: 11, width: 2.6, dashTime: 0.16 }, telegraph: 0.95, damage: 20, range: 14, recover: 1.7, cooldown: 1.7 }],
    phase: {
      at: 0.55, reshield: true, next: {
        chain: [
          { shape: { kind: 'line', length: 11, width: 2.6, dashTime: 0.16 }, telegraph: 0.85, damage: 20, range: 14, recover: 1.2, cooldown: 1.4 },
          { shape: { kind: 'circle', radius: 6.2 }, telegraph: 1, damage: 24, range: 16, recover: 2.1, cooldown: 1.8 },
        ],
      },
    },
  },
};

// --- scenery ---------------------------------------------------------------

type Solids = NonNullable<Dressing['solids']>;
const HOUSE: Solids = [[-1.35, 0, 1.75, 3], [1.35, 0, 1.75, 3], [0, 0.9, 1.3, 3], [0, -0.9, 1.3, 3]];
const TRUNK: Solids = [[0, 0, 0.36, 5]];
const SOLID: Partial<Record<KitModel, Solids>> = {
  cottage: HOUSE, cottageB: HOUSE, barn: [[-2.6, 0, 1.5, 4], [2.6, 0, 1.5, 4], [-2.4, -1.8, 1.4, 4], [2.4, -1.8, 1.4, 4], [0, -2.4, 1.6, 4]], forge: [[-1.9, -1.3, 1.1, 3], [0, -1.6, 1, 3], [1.9, -1.4, 0.4, 3], [-1.9, 1.4, 0.22, 3], [1.9, 1.4, 0.22, 3], [0.5, 0.3, 0.45, 0.8]],
  stall: [[-0.9, 0, 0.55, 1.2], [0, 0, 0.6, 1.2], [0.9, 0, 0.55, 1.2]], sign: [[0, 0, 0.16, 2]], hollow: [[0, 0, 1.5, 6]], amber: TRUNK, amberB: TRUNK, stump: [[0, 0, 0.5, 0.6]], crate: [[0, 0, 0.5, 0.8]], barrel: [[0, 0, 0.4, 0.9]],
  boat: [[0, -1.1, 0.8, 0.9], [0, 0, 0.95, 0.9], [0, 1.1, 0.8, 0.9]], wreck: [[-1.2, -5, 1.3, 3], [-1.6, -2.4, 1.6, 3], [-1.7, 0.4, 1.7, 3], [-1.4, 3, 1.5, 3], [-0.6, 5.4, 1.2, 3]], winch: [[0, 0, 0.8, 1.2]], kiln: [[0, 0, 1.8, 3]], mothdoor: [[-1.1, 0, 0.35, 3], [1.1, 0, 0.35, 3]], mast: [[0, 0, 0.25, 5]],
  table: [[-0.9, 0, 0.5, 0.65], [0, 0, 0.5, 0.65], [0.9, 0, 0.5, 0.65]], post: [[0, 0, 0.24, 2]], barricade: [[-1.6, 0, 0.18, 1.4], [-0.95, 0.1, 0.22, 1.3], [-0.38, 0, 0.18, 1.2], [1.6, 0.1, 0.2, 1]],
  rockA: [[0, 0, 0.95, 1]], rockB: [[0, 0, 0.55, 0.6]], thornA: [[0, 0, 0.3, 3]], thornB: [[0, 0, 0.3, 3]], thornC: [[0, 0, 0.32, 3]], hearth: [[0, 0, 1.1, 0.5]],
};
const put = (model: KitModel, x: number, z: number, yaw: number, o: Partial<Dressing> = {}): Dressing => ({ model, x, z, yaw, solids: SOLID[model], ...o });

/** Placed by hand, a cluster at a time. */
const FIXED: Record<Exclude<RegionId, 'meadow'>, readonly Dressing[]> = {
  amberwood: [
    // The square: forge on one side, jam on the other, barn at the end.
    put('forge', -13.5, -31.5, 1.35), put('cottage', 12.5, -41, -1), put('cottageB', -9.5, -45.5, 0.55), put('cottage', -18.5, -20.5, 2.2, { scale: 0.95 }), put('barn', 15.5, -16.5, -2.35, { scale: 1.15 }),
    put('stall', 7.6, -34.2, -0.7), put('jars', 7.7, -34.1, -0.7), put('barrel', 9.6, -33, 0.3), put('crate', 10.1, -34.1, 0.5), put('table', -2.6, -24.8, 0.25), put('bench', -2.4, -23.7, 0.31), put('post', 3.2, -44, 0.5, { scale: 1.1 }), put('stump', -9.4, -32.8, 0),
    put('hearth', 0, -32.4, 0.4, { scale: 0.9 }), put('barrel', -15.8, -27.8, 1), put('crate', 11.2, -21.4, 0.9), put('wool', 6.2, -24, 0.9),
    // The kiln went cold in the middle of a firing. The orchard was being picked.
    put('kiln', -41.5, 21.5, 2.2), put('crate', -38, 24.4, 0.4), put('jars', -39.4, 23.9, 1.1), put('barrel', 42.5, 16.4, 0), put('crate', 43.6, 15.3, 0.6), put('crate', 41.2, 17.6, 1.1, { scale: 0.85 }),
    put('sign', 2.7, -56, 0.1), put('sign', 2.6, 60, 0.2), put('mothdoor', -31.8, -49.5, 0.95),
  ],
  hollows: [
    ...EARS.map((e, i) => put('hollow', e.x, e.z, Math.atan2(2 - e.x, -4 - e.z), { scale: [1, 1.15, 0.95, 1.25][i] })),
    // The dark house, and what was carried out of it.
    put('cottageB', -47, -11.5, 1.45), put('fallen', -42.6, -10, 0.7), put('barrel', -42.8, -17.6, 0), put('barricade', -36.6, -19.6, 1),
    // Sable has been standing here for some time.
    put('rockA', -11, 55, 0.4, { scale: 1.6, sink: 0.3 }), put('rockB', -8.6, 57.2, 1.8, { scale: 1.5 }), put('rockA', 12, 54, 2.2, { scale: 1.5, sink: 0.35 }), put('thornA', 15, 49, 0.2, { scale: 1.3 }), put('fallen', 6.4, 58, 1.2),
    put('sign', 2.4, -58, 0.1), put('stump', -7, -24, 0), put('stump', 10, 18, 1), put('mothdoor', 47.8, 5.4, -1.4),
  ],
  lowtide: [
    put('cottage', 11.6, -23.6, -0.5), put('net', 3.4, -19.4, 0.2), put('barrel', 4.8, -21, 0), put('crate', 15.6, -18.6, 0.5), put('boat', 0.6, 1.4, 0.5), put('boat', 15.8, 4.2, -0.35, { scale: 0.85 }), put('net', 18.6, -9.6, 1.3),
    put('wreck', 12.4, 56, 0.55), put('mast', 1.4, 61, 0.4, { lean: 0.35 }), put('crate', 5.6, 60.6, 0.7), put('barrel', 3.6, 48, 1), put('rockA', -4, 61, 1, { scale: 1.5, sink: 0.2 }),
    put('rockB', -27.4, 25.6, 0.7, { scale: 1.6 }), put('rockA', 36, 27, 2, { scale: 1.3, sink: 0.2 }), put('rockB', -7.6, 41.6, 1.4, { scale: 1.8 }), put('rockA', -44, 14, 0.5, { scale: 2, sink: 0.4 }), put('rockA', 48, 16, 0.2, { scale: 1.8, sink: 0.4 }),
    put('crate', 30.4, -11, 0.2), put('net', 32, -8.6, 2), put('sign', 2.6, -56, 0.1), put('sign', 56, -25, -1.2), put('mothdoor', -56.2, -23, 1.5),
  ],
  harbour: [
    put('cottage', -12.5, -7.5, 1.25), put('cottageB', -14, 3.5, 1.65), put('cottage', 13.6, -9, -1.1), put('cottageB', 15, 2.6, -1.5), put('cottage', -7.6, -15.4, 0.4, { scale: 0.95 }), put('stall', 6.4, -3.6, -0.5), put('jars', 6.4, -3.6, -0.5),
    put('pier', 10, 24, 0), put('winch', 7, 19.4, 0.3), put('mothship', 10, 38.5, Math.PI / 2 + 0.06), put('barrel', 14.6, 17.6, 0), put('crate', 5.2, 16.4, 0.4), put('crate', 4.4, 17.6, 1.2, { scale: 0.8 }), put('net', 0, 16.6, 0.4), put('boat', -7.4, 17.2, 0.9),
    put('cottage', -21.5, -14, 1), put('cottageB', -23, 10, 1.9), put('cottageB', 23.5, -14.5, -1.1, { scale: 1.05 }), put('barn', 25.5, 9, -1.75), put('cottage', 7.4, -21.6, -0.45, { scale: 0.92 }),
    put('crate', 18.4, -5.2, 0.5), put('crate', 18.8, -4.4, 1.1, { scale: 0.75 }), put('barrel', -10.2, 7.4, 0), put('stump', -9.2, 8.2, 0), put('table', -17.6, 9.6, 1.9), put('net', -18.8, 15.8, 1.1), put('crate', 21, 5.4, 0.3), put('barrel', 20.6, 12.6, 0), put('barrel', 19.8, 13.2, 1), put('net', 20, 18, -0.5),
    put('boat', -14.5, 20.5, 1.3, { scale: 0.9 }), put('post', -1.6, -0.6, 0.4, { scale: 1.3 }), put('bench', 1.6, 4.8, 2.7), put('barrel', 17.6, -4, 0.2), put('crate', 32, -40, 0.4), put('barrel', 40, -32, 0), put('sign', 2.6, -58, 0.1),
  ],
};

const WILD: Record<Exclude<RegionId, 'meadow'>, readonly { models: readonly KitModel[]; n: number; gap: number; scale: [number, number]; zMax?: number; zMin?: number; group?: number }[]> = {
  amberwood: [{ models: ['amber', 'amberB', 'amber'], n: 66, gap: 5, scale: [0.9, 1.4] }, { models: ['thornB'], n: 5, gap: 9, scale: [1.2, 1.5] }, { models: ['sapling'], n: 34, gap: 3, scale: [0.8, 1.3] }, { models: ['rockB', 'rockC', 'rockA'], n: 26, gap: 2.4, scale: [0.8, 1.6] }],
  hollows: [{ models: ['amberB', 'amber'], n: 84, gap: 4.4, scale: [1.2, 1.9] }, { models: ['thornC'], n: 8, gap: 8, scale: [1.2, 1.7] }, { models: ['stump', 'rockA', 'rockB'], n: 34, gap: 3, scale: [0.8, 1.6] }, { models: ['sapling'], n: 46, gap: 2.4, scale: [0.9, 1.6] }],
  lowtide: [{ models: ['thornB', 'thornC', 'thornA'], n: 9, gap: 9, scale: [1, 1.4], zMax: -14 }, { models: ['reeds'], n: 70, gap: 1.8, scale: [0.8, 1.4], zMax: 2 }, { models: ['rockA', 'rockB', 'rockC', 'rockC'], n: 46, gap: 2.4, scale: [0.8, 1.7], zMax: 46 }],
  harbour: [{ models: ['thornA', 'thornC'], n: 9, gap: 9, scale: [1, 1.4], zMax: -14 }, { models: ['amber'], n: 14, gap: 6, scale: [0.9, 1.2], zMax: -26 }, { models: ['reeds'], n: 44, gap: 1.8, scale: [0.8, 1.3], zMax: 14 }, { models: ['rockA', 'rockB', 'rockC'], n: 30, gap: 2.6, scale: [0.8, 1.6], zMax: 28 }],
};
const TREES = new Set<KitModel>(['amber', 'amberB', 'thornA', 'thornB', 'thornC']);

/** Everything standing in a region: the hand-placed pieces, then woods and stones kept clear of paths, camps and anything a player must reach. */
export function dress(id: RegionId, t: Terrain): Dressing[] {
  if (id === 'meadow') return [];
  const r = REGIONS[id], out: Dressing[] = [...FIXED[id]], rng = new Rng(r.seed);
  const keep: [number, number, number][] = [
    [r.start.x, r.start.z, 6], [r.lantern.x, r.lantern.z, 10], ...r.camps.map((c): [number, number, number] => [c.x, c.z, c.radius + 1]), [r.night.x, r.night.z, 6], ...r.spots.map((s): [number, number, number] => [s.x, s.z, 2.4]), ...r.npcs.map((n): [number, number, number] => [n.x, n.z, 3]),
    ...r.gates.map((g): [number, number, number] => [g.x, g.z, 5]), ...(r.flats ?? []).map((f): [number, number, number] => [f.x, f.z, f.r * 0.95]), ...FIXED[id].map((d): [number, number, number] => [d.x, d.z, d.model === 'hollow' ? 6 : 4]),
  ];
  for (const w of WILD[id]) {
    let made = 0;
    for (let k = 0; made < w.n && k < w.n * 60; k++) {
      const a = rng.next() * TAU, q = Math.sqrt(rng.next()) * 76, x = Math.sin(a) * q, z = Math.cos(a) * q, model = rng.pick(w.models), scale = rng.range(...w.scale);
      if (w.zMax !== undefined && z > w.zMax || t.pathAt(x, z) > (TREES.has(model) ? 0.02 : 0.2) || t.slopeAt(x, z) > 0.8) continue;
      if (keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr) || out.some((d) => Math.hypot(d.x - x, d.z - z) < w.gap)) continue;
      out.push(put(model, x, z, rng.next() * TAU, { scale, sink: model.startsWith('rock') ? 0.12 * scale : 0, tint: rng.next() })); made++;
    }
  }
  return out;
}
