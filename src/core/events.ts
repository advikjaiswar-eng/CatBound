import type { Answer, EnemyId } from '../data/enemies';
import type { SpellId } from '../data/spells';
import type { WeaponId } from '../data/weapons';
import type { CharmId } from '../data/charms';
import type { V3 } from './math';

export type Element = 'fire' | 'ice' | 'bolt' | 'wind' | 'star';

/** One-way messages from the simulation to audio, vfx, camera and UI. */
export type SimEvent =
  | { type: 'swing'; index: number; heavy: boolean }
  | { type: 'chargeStart' }
  | { type: 'chargeReady' }
  | { type: 'hit'; enemy: number; pos: V3; dx: number; dz: number; damage: number; crit: boolean; heavy: boolean; kill: boolean; element?: Element }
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
  /** A blow that should have been the last one. */
  | { type: 'spared'; pos: V3 }
  /** A crust out of the pocket, in the nick of time. */
  | { type: 'crust'; pos: V3; amount: number }
  | { type: 'alert'; enemy: number; pos: V3 }
  | { type: 'telegraph'; enemy: number; lob: boolean; pos: V3 }
  /** The moment to answer: a colour and a sound, a beat before the blow. */
  | { type: 'tell'; enemy: number; answer: Answer; pos: V3 }
  /** Somebody behind you, about to. */
  | { type: 'call'; enemy: number; pos: V3 }
  | { type: 'parry'; enemy: number; sharp: boolean; bolt: boolean; pos: V3; dx: number; dz: number }
  | { type: 'guard'; pos: V3; damage: number }
  | { type: 'brace' }
  /** What a weapon does that the others do not: a cut after a parry, a scratch out of a roll, a blow not minded, sparks called home. */
  | { type: 'riposte' | 'rake'; pos: V3 }
  | { type: 'shrug'; pos: V3; damage: number; held: number }
  | { type: 'fetch'; pos: V3; n: number }
  | { type: 'parked'; pos: V3 }
  /** Somebody has been hit the way this weapon likes best. */
  | { type: 'lesson'; weapon: WeaponId; n: number; pos: V3 }
  /** Something in a pocket has done its one thing. */
  | { type: 'charm'; id: CharmId; pos: V3 }
  /** Cobbles coming loose, or a bolt told to wait: it goes on here for this long. */
  | { type: 'ground'; what: 'cobbles' | 'hum'; pos: V3; radius: number; time: number }
  /** An elite, starting the thing only it does; the wool going tight, and on whom; a lid leaving and coming home; feet on marbles. */
  | { type: 'own'; move: string; pos: V3 }
  | { type: 'hooked'; wick: boolean; pos: V3 }
  | { type: 'lidHome' | 'trip'; pos: V3 }
  /** A friend has gone, and somebody minds. */
  | { type: 'rage' | 'panic' | 'lost'; enemy: number; pos: V3 }
  | { type: 'impact'; pos: V3; lob: boolean; radius: number }
  | { type: 'enemyDeath'; enemy: number; kind: EnemyId; pos: V3 }
  | { type: 'enemySpawn'; pos: V3 }
  | { type: 'campCleared'; index: number }
  | { type: 'lanternReady' }
  | { type: 'ambush' }
  | { type: 'lanternLit'; pos: V3 }
  | { type: 'weapon'; id: WeaponId }
  | { type: 'castStart'; spell: SpellId; pos: V3 }
  | { type: 'castFail'; reason: 'mana' | 'cooldown' }
  | { type: 'spell'; spell: SpellId; pos: V3; yaw: number }
  | { type: 'areaHit'; pos: V3; radius: number; heavy: boolean }
  | { type: 'shoot'; pos: V3; heavy: boolean }
  | { type: 'shotEnd'; pos: V3; splash: number }
  | { type: 'arc'; from: V3; to: V3 }
  | { type: 'dot'; enemy: number; pos: V3; damage: number; element: Element }
  | { type: 'freeze'; enemy: number; pos: V3 }
  | { type: 'shatter'; pos: V3; radius: number }
  | { type: 'tornado'; pos: V3 }
  | { type: 'starLand'; pos: V3; radius: number }
  | { type: 'heal'; pos: V3; amount: number }
  | { type: 'purrStop'; broken: boolean }
  | { type: 'enemyHeal'; pos: V3; amount: number }
  | { type: 'burrow'; pos: V3 }
  | { type: 'emerge'; pos: V3 }
  | { type: 'blast'; pos: V3; radius: number }
  | { type: 'evade'; pos: V3 }
  /** A boss changes its mind about how to fight, or kneels. */
  | { type: 'phase'; enemy: number; pos: V3 }
  | { type: 'yield'; enemy: number; pos: V3 }
  /** Flicker's three commands, and the decoy her dust leaves behind. */
  | { type: 'dazzle'; pos: V3; radius: number }
  | { type: 'veil'; pos: V3 }
  | { type: 'decoy'; pos: V3; yaw: number }
  | { type: 'lift'; pos: V3; radius: number }
  | { type: 'swept'; pos: V3 }
  | { type: 'petals'; pos: V3; amount: number }
  /** Work that is not fighting: a rolled ball, a broken jar, a small moth found or frightened, a bell. */
  | { type: 'nudge'; pos: V3; force: number }
  | { type: 'jar' | 'jarSafe' | 'found' | 'squeak' | 'giggle'; pos: V3 }
  | { type: 'bell'; index: number; pos: V3 }
  /** And what goes on along the way: a sheep, a starter's count, weather, a flame going out or catching, a nail, a hum, a knock, something blowing off. */
  | { type: 'baa' | 'tock' | 'gust' | 'puff' | 'kindled' | 'nailed' | 'hum'; pos: V3 }
  | { type: 'rap'; pos: V3; on: 'box' | 'tree' | 'rope' | 'hive' | 'drum' }
  | { type: 'flit'; pos: V3; look: string };
