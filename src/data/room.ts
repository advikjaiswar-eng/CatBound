import { clamp } from '../core/math';
import { MAP } from './world';

/** Kettle Rise. Everything here was put down by hand; nothing in this room is scattered. */
export const ROOM = { x: 6, z: 60, full: 28, fade: 41 } as const;

/** 1 in the room, 0 in the untouched meadow. */
export function roomAt(x: number, z: number): number {
  // Every region after the meadow is built with Kettle Rise's materials throughout.
  if (MAP) return 1;
  const t = clamp((ROOM.fade - Math.hypot(x - ROOM.x, z - ROOM.z)) / (ROOM.fade - ROOM.full), 0, 1);
  return t * t * (3 - 2 * t);
}

export type RoomModel = 'hearth' | 'embers' | 'tripod' | 'kettle' | 'table' | 'bench' | 'fallen' | 'barricade' | 'post' | 'wool' | 'rockA' | 'rockB' | 'rockC' | 'thornA' | 'thornB' | 'thornC';
/** Solids are circles in the piece's own space: x, z, radius, height. `lean` tips it sideways, `sink` buries it. */
export interface Piece { model: RoomModel; x: number; z: number; yaw: number; scale?: number; lean?: number; sink?: number; solids?: readonly (readonly [number, number, number, number])[] }

export const HEARTH = { x: 0.8, z: 66.4 } as const;

export const PIECES: readonly Piece[] = [
  // Supper: fire, kettle, table, and the bench the first cat knocked over on the way out.
  { model: 'hearth', ...HEARTH, yaw: 0.4, scale: 1.22, solids: [[0, 0, 1.15, 0.5]] },
  { model: 'embers', ...HEARTH, yaw: 0.4, scale: 1.22 },
  { model: 'tripod', ...HEARTH, yaw: 0.2, scale: 1.22 },
  { model: 'kettle', ...HEARTH, yaw: -0.35, scale: 1.22 },
  { model: 'table', x: -4.5, z: 67.9, yaw: 0.2, solids: [[-0.9, 0, 0.5, 0.65], [0, 0, 0.5, 0.65], [0.9, 0, 0.5, 0.65]] },
  { model: 'bench', x: -4.3, z: 69.05, yaw: 0.26 },
  { model: 'fallen', x: -5.6, z: 66.3, yaw: -0.22 },
  { model: 'wool', x: -3.6, z: 67.4, yaw: 0.9 },
  // The way in: they tried to block the path with what they had.
  { model: 'barricade', x: 4.6, z: 43.6, yaw: 0.16, scale: 1.1, solids: [[-1.6, 0, 0.18, 1.4], [-0.95, 0.1, 0.22, 1.3], [-0.38, 0, 0.18, 1.2], [1.6, 0.1, 0.2, 1]] },
  // The village post, tipped by something heavy leaning on it.
  { model: 'post', x: 13.4, z: 57.2, yaw: 2.6, scale: 1.12, lean: 0.17, solids: [[0, 0, 0.24, 2]] },
  // Hawthorns, all combed the same way by wind off the cliff.
  { model: 'thornA', x: -10.6, z: 62.5, yaw: 0.2, scale: 1.2, solids: [[0, 0, 0.32, 3]] },
  { model: 'thornB', x: -14.2, z: 67, yaw: -0.3, scale: 1.05, solids: [[0, 0, 0.28, 3]] },
  { model: 'thornC', x: 20.5, z: 67.5, yaw: 0.1, scale: 1.15, solids: [[0, 0, 0.36, 3]] },
  { model: 'thornB', x: -18.5, z: 46, yaw: 0.35, scale: 1.25, solids: [[0, 0, 0.32, 3]] },
  // Rock that came off the cliff. Big ones roll furthest.
  { model: 'rockA', x: 16.8, z: 63.6, yaw: 0.5, scale: 1.25, sink: 0.25, solids: [[0, 0, 1.15, 1.2]] },
  { model: 'rockC', x: 15.2, z: 62.7, yaw: 1.9, sink: 0.08 },
  { model: 'rockB', x: 4.6, z: 72.4, yaw: 2.2, scale: 1.15, sink: 0.14, solids: [[0, 0, 0.7, 0.8]] },
  { model: 'rockC', x: 5.7, z: 73.1, yaw: 0.4, scale: 1.2, sink: 0.1 },
  { model: 'rockA', x: 11.5, z: 76.6, yaw: 2.8, scale: 1.5, sink: 0.3, solids: [[0, 0, 1.4, 1.6]] },
  { model: 'rockB', x: 9.4, z: 77.2, yaw: 0.9, scale: 1.3, sink: 0.15 },
  { model: 'rockC', x: 10.2, z: 75.2, yaw: 2.1, scale: 1.1, sink: 0.08 },
  { model: 'rockC', x: 12.9, z: 74.9, yaw: 0.2, scale: 0.8, sink: 0.06 },
];
