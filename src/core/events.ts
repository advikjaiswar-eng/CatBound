import type { EnemyId } from '../data/enemies';
import type { V3 } from './math';

/** One-way messages from the simulation to audio, vfx, camera and UI. */
export type SimEvent =
  | { type: 'swing'; index: number; heavy: boolean }
  | { type: 'chargeStart' }
  | { type: 'chargeReady' }
  | { type: 'hit'; enemy: number; pos: V3; dx: number; dz: number; damage: number; crit: boolean; heavy: boolean; kill: boolean }
  | { type: 'blocked'; enemy: number; pos: V3; dx: number; dz: number }
  | { type: 'shieldBreak'; enemy: number; pos: V3 }
  | { type: 'stagger'; enemy: number; pos: V3 }
  | { type: 'jump'; pos: V3 }
  | { type: 'land'; pos: V3; speed: number }
  | { type: 'dodge'; pos: V3; yaw: number }
  | { type: 'perfectDodge'; pos: V3 }
  | { type: 'slamLand'; pos: V3; radius: number }
  | { type: 'hurt'; pos: V3; damage: number; dx: number; dz: number }
  | { type: 'death'; pos: V3 }
  | { type: 'respawn'; pos: V3 }
  | { type: 'alert'; enemy: number; pos: V3 }
  | { type: 'telegraph'; enemy: number; lob: boolean; pos: V3 }
  | { type: 'impact'; pos: V3; lob: boolean; radius: number }
  | { type: 'enemyDeath'; enemy: number; kind: EnemyId; pos: V3 }
  | { type: 'enemySpawn'; pos: V3 }
  | { type: 'campCleared'; index: number }
  | { type: 'lanternReady' }
  | { type: 'ambush' }
  | { type: 'lanternLit'; pos: V3 };
