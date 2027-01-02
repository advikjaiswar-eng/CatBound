import type { AttackMove, ShotDef, WeaponId } from './weapons';
import { WEAPONS } from './weapons';

/** One way of doing it. */
export interface Pick { name: string; does: string }
export interface Row { /** What of the weapon's it changes. */ what: 'Charged attack' | 'Its own trick'; /** Lessons before it opens. */ at: number; picks: readonly [Pick, Pick, Pick] }

/**
 * Each weapon teaches by being used its own way, not by being used a lot: one lesson from each creature, three from the big ones.
 * Two rows of three. Nothing costs anything, and a mind can be changed whenever nobody is fighting.
 */
export const MASTERY: Record<WeaponId, { /** What counts as a lesson. */ well: string; rows: readonly [Row, Row] }> = {
  sword: { well: 'Parry somebody, and land the cut that follows', rows: [
    { what: 'Charged attack', at: 6, picks: [
      { name: 'Out and Back', does: 'The cut flies off the blade, goes through everybody, and comes back.' },
      { name: 'Straight Through', does: 'You go with it. Through all of them and out the other side, untouched.' },
      { name: 'Round and Round', does: 'Spin four times. You can walk while you do it.' } ] },
    { what: 'Its own trick', at: 18, picks: [
      { name: 'Return to Sender', does: 'The cut after a parry keeps going, as far as it can see.' },
      { name: 'And Another Thing', does: 'One parry is good for three cuts, not one.' },
      { name: 'Sit Down', does: 'The cut after a parry sits everybody near you down.' } ] } ] },
  claws: { well: 'Land a cut in somebody\'s back', rows: [
    { what: 'Charged attack', at: 6, picks: [
      { name: 'From Over There', does: 'Leap nine metres onto somebody, claws first.' },
      { name: 'Up You Go', does: 'Throws light ones in the air, where everything hurts more.' },
      { name: 'Hit and Run', does: 'Five quick cuts, then you are somewhere else. Nothing can touch you on the way.' } ] },
    { what: 'Its own trick', at: 18, picks: [
      { name: 'Next, Please', does: 'Land behind one, press again, and you are behind another. Up to four.' },
      { name: 'Leave a Mark', does: 'A cut in the back goes on hurting for five seconds.' },
      { name: 'Not There', does: 'Roll past somebody, and a cat of dust stays where you were.' } ] } ] },
  hammer: { well: 'Charge it, and land it on two at once, or after being hit', rows: [
    { what: 'Charged attack', at: 6, picks: [
      { name: 'The Floor Goes Too', does: 'Three blows in a line, each further off than the last.' },
      { name: 'Merry-Go-Round', does: 'Round twice, dragging everybody in. Nothing stops it.' },
      { name: 'Loose Cobbles', does: 'Breaks the ground for five seconds. Whoever walks on it trips.' } ] },
    { what: 'Its own trick', at: 18, picks: [
      { name: 'Say That Again', does: 'Put up with three hits, and the next charge takes no time at all.' },
      { name: 'Personal Space', does: 'Each hit you put up with throws everybody back.' },
      { name: 'Feel Better Now', does: 'Giving it back gives you 8 health for every hit you put up with.' } ] } ] },
  staff: { well: 'Fetch a spark back through somebody', rows: [
    { what: 'Charged attack', at: 6, picks: [
      { name: 'Three at Once', does: 'Three bolts, in a fan.' },
      { name: 'Wait There', does: 'The bolt stops a little way off, and hums at everybody near it for three seconds.' },
      { name: 'Loud One', does: 'Goes off on the first thing it meets, and takes the rest with it.' } ] },
    { what: 'Its own trick', at: 18, picks: [
      { name: 'Mind the Step', does: 'A spark on the ground goes off when somebody treads near it.' },
      { name: 'Round You Go', does: 'Fetched sparks circle you for six seconds, and sting whoever comes close.' },
      { name: 'Fetch Them', does: 'Fetched sparks go and find somebody, in place of coming back.' } ] } ] },
};
export type Styles = Record<WeaponId, [number, number]>;
export const plainStyles = (): Styles => ({ sword: [0, 0], claws: [0, 0], hammer: [0, 0], staff: [0, 0] });

/** What a charged attack or a shot can do that an ordinary one cannot. */
export interface Art { /** Goes this far, through everybody. */ dash?: number; /** Goes for somebody this far off. */ leap?: number; /** Can be walked about in. */ walk?: number; /** Springs away after. */ away?: number; lift?: number; pull?: number; quakes?: number; cobbles?: number; fan?: number }
type Move = AttackMove & Art;
const H = WEAPONS, blade: ShotDef = { speed: 21, range: 9.5, radius: 1, splash: 0, pierce: true, homing: 0, blade: true };
/** The cut that leaves the blade: once for the charge, once for the answer to a parry, and a small one for a long straw. */
export const EDGE = { back: { ...blade, returns: true } as ShotDef, on: { ...blade, speed: 26, range: 18 } as ShotDef, straw: { ...blade, speed: 24, range: 9, radius: 0.55 } as ShotDef };

export const CHARGED: Record<WeaponId, readonly [Move, Move, Move]> = {
  sword: [
    { ...H.sword.heavy, mult: 1.6, shot: EDGE.back, swing: { plane: 'flat', from: -2.2, to: 1.7, tilt: 0.1, spin: false } },
    { ...H.sword.heavy, duration: 0.6, hitStart: 0.1, hitEnd: 0.3, comboAt: 0.44, moveCancelAt: 0.44, mult: 2.3, reach: 1.5, arcDeg: 360, lunge: 0, knockback: 3, dash: 8, swing: { plane: 'thrust', from: -0.4, to: 0.3, tilt: 0, spin: false } },
    { ...H.sword.heavy, duration: 1, hitStart: 0.1, hitEnd: 0.8, comboAt: 0.86, moveCancelAt: 0.86, mult: 3, reach: 2.9, arcDeg: 360, lunge: 0, knockback: 3, stagger: 90, hits: 4, walk: 0.7, swing: { plane: 'flat', from: -2.4, to: 22.7, tilt: 0.05, spin: true } },
  ],
  claws: [
    { ...H.claws.heavy, leap: 9, mult: 2.4 },
    { ...H.claws.heavy, duration: 0.5, hitEnd: 0.18, comboAt: 0.32, moveCancelAt: 0.32, hits: 1, mult: 1.5, reach: 2.6, lift: 1.5, knockback: 0, swing: { plane: 'over', from: 2, to: -1, tilt: 0, spin: false } },
    { ...H.claws.heavy, duration: 0.72, mult: 2.3, away: 5.5, comboAt: 0.64, moveCancelAt: 0.64 },
  ],
  hammer: [
    { ...H.hammer.heavy, mult: 1.9, area: { radius: 2.7, ahead: 1.9 }, quakes: 2 },
    { ...H.hammer.heavy, duration: 1.15, hitStart: 0.16, hitEnd: 0.86, comboAt: 0.98, moveCancelAt: 0.98, mult: 2.6, reach: 3.4, arcDeg: 360, lunge: 0, knockback: 2, hits: 2, area: undefined, walk: 0.35, pull: 7, swing: { plane: 'flat', from: -2.3, to: 10.3, tilt: 0.1, spin: true } },
    { ...H.hammer.heavy, mult: 1.4, cobbles: 5 },
  ],
  staff: [
    { ...H.staff.heavy, mult: 1.25, fan: 0.42 },
    { ...H.staff.heavy, mult: 0.5, shot: { speed: 17, range: 7, radius: 0.7, splash: 0, pierce: true, homing: 0, waits: 3 } },
    { ...H.staff.heavy, mult: 3, shot: { speed: 19, range: 20, radius: 0.7, splash: 4.2, pierce: false, homing: 2 } },
  ],
};
/** The rest of the numbers. */
export const ART = {
  answers: 3, sit: 1, chain: 4, mark: { time: 5, tick: 0.5, mult: 0.16 }, stayed: 1.8,
  quake: { step: 2.6, wait: 0.16, mult: 0.75 }, cobble: { radius: 4.2, tick: 1, trip: 0.55, mult: 0.2 }, shove: { radius: 4, push: 11, stagger: 20 }, better: 8,
  hum: { radius: 3.3, tick: 0.4, mult: 0.13 }, step: { radius: 1.4, blast: 2, mult: 0.42, wait: 1.1 }, ring: { time: 6, out: 2.1, tick: 0.4, mult: 0.42, radius: 0.75 },
} as const;
