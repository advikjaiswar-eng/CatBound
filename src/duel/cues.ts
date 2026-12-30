import type { Cut } from '../audio/recordings';
import type { Ruling } from './duel';
import type { Attack } from './keeper';

/**
 * What every blow looks like, as data. Nothing here can touch the fight: the fight is worked out first, and these play over it.
 * Frames are the fight's own, 60 a second, so a slowed fight slows its effects and a fast screen changes nothing.
 */
export const STAGES = ['gather', 'tell', 'swing', 'contact', 'burst', 'scar'] as const;
export type Stage = (typeof STAGES)[number];
/** Wick is warm gold. He is iron-blue and wax-white. Harm to Wick is red. What cannot be parried is violet-black and swallows light. */
export const TINTS = {
  gold: { hot: [1, 0.68, 0.3], deep: [0.62, 0.23, 0.045], lamp: [1, 0.47, 0.13] }, iron: { hot: [0.55, 0.82, 1.18], deep: [0.052, 0.088, 0.165], lamp: [0.42, 0.68, 1.1] }, wax: { hot: [1, 0.95, 0.78], deep: [0.46, 0.41, 0.3], lamp: [1, 0.86, 0.6] },
  red: { hot: [0.82, 0.03, 0.02], deep: [0.2, 0.005, 0.007], lamp: [1.1, 0.07, 0.03] }, dull: { hot: [0.55, 0.57, 0.62], deep: [0.16, 0.165, 0.18], lamp: [0.5, 0.52, 0.56] }, void: { hot: [0.4, 0.17, 0.62], deep: [0.012, 0.004, 0.024], lamp: [0.3, 0.1, 0.55] },
} as const;
export type Tint = keyof typeof TINTS;
export type MarkLook = 'slash' | 'crack' | 'scorch' | 'wax' | 'wet';
/** Where a layer happens: the head of the weapon, where the two met, the floor under that, or the attacker's feet. */
export type Spot = 'head' | 'touch' | 'under' | 'feet';

type Layers =
  /** Ash wound in to the weapon, and the air with it, until frame `till`. */
  | { kind: 'pull'; till: number; k: number; motes: number }
  /** One hard line of light along the weapon. */ | { kind: 'glint'; tint: Tint; size: number }
  | { kind: 'sound'; cut: Cut; take: number; gain: number }
  /** The ribbon behind the weapon, until frame `till`. `body` is how solid the painted part is. */ | { kind: 'trail'; till: number; tint: Tint; edge: number; body: number }
  /** What hangs in the air of this swing turns this colour. */ | { kind: 'stain'; tint: Tint }
  /** The one bright shape where two things met. Never more than 3 frames. */ | { kind: 'flash'; tint: Tint; size: number; frames: number; power: number }
  /** One of the two real lights. */ | { kind: 'light'; tint: Tint; power: number; frames: number }
  | { kind: 'ring'; look: 'bell' | 'dust'; tint: Tint; size: number; frames: number }
  | { kind: 'sparks'; n: number; speed: number; tint: Tint; wide: number }
  | { kind: 'embers'; n: number; tint: Tint }
  /** Negative speed creeps inwards. */ | { kind: 'dust'; n: number; size: number; speed: number; spot: Spot }
  | { kind: 'chips'; n: number; of: 'stone' | 'wax' | 'cloth'; speed: number; spot: Spot }
  /** The blast that ash, flames and cloth feel. */ | { kind: 'shove'; power: number }
  | { kind: 'mark'; look: MarkLook; tint: Tint; size: number; frames: number; /** Seconds it stays hot for. */ hot?: number; spot: Spot };
export type Cue = { f: number; stage: Stage } & Layers;

/** The warning comes this long before a first hit, every time: long enough to see it, press, and land inside the 9-frame window. */
export const TELL = 16;
/** A follow-up in a string can be as little as 14 frames after the last, so its warning is shorter, but always the same. */
export const TELL_NEXT = 10;
/** One small high chime, always the same recording at the same pitch, so it can be learned by ear. */
const tell = (hit: number, next = false): Cue[] => { const f = hit - (next ? TELL_NEXT : TELL); return [{ f, stage: 'tell', kind: 'glint', tint: 'iron', size: next ? 0.62 : 0.8 }, { f, stage: 'tell', kind: 'sound', cut: 'chime', take: 3, gain: next ? 0.4 : 0.55 }]; };

/** From the first frame of each of his attacks, whether or not it lands. */
export const ATTACK: Record<Attack['name'], Cue[]> = {
  Knock: [
    { f: 2, stage: 'gather', kind: 'pull', till: 26, k: 1, motes: 38 }, { f: 4, stage: 'gather', kind: 'dust', n: 6, size: 0.5, speed: -1.1, spot: 'feet' },
    ...tell(34),
    { f: 29, stage: 'swing', kind: 'trail', till: 39, tint: 'iron', edge: 1, body: 0.8 },
  ],
  'Two-Step': [
    { f: 2, stage: 'gather', kind: 'pull', till: 21, k: 0.8, motes: 28 }, { f: 4, stage: 'gather', kind: 'dust', n: 4, size: 0.45, speed: -0.9, spot: 'feet' },
    ...tell(30),
    { f: 25, stage: 'swing', kind: 'trail', till: 37, tint: 'iron', edge: 0.9, body: 0.7 },
    { f: 34, stage: 'gather', kind: 'pull', till: 42, k: 0.5, motes: 12 },
    ...tell(48, true),
    { f: 43, stage: 'swing', kind: 'trail', till: 55, tint: 'iron', edge: 1, body: 0.8 },
  ],
};
/** Wick's three swings, from their first frame. Quick ones are only an edge. The big one takes a breath first. */
export const SWINGS: Cue[][] = [
  [{ f: 6, stage: 'swing', kind: 'trail', till: 12, tint: 'gold', edge: 0.8, body: 0.42 }],
  [{ f: 6, stage: 'swing', kind: 'trail', till: 12, tint: 'gold', edge: 0.8, body: 0.42 }],
  [
    { f: 1, stage: 'gather', kind: 'pull', till: 8, k: 0.55, motes: 14 }, { f: 7, stage: 'tell', kind: 'glint', tint: 'gold', size: 0.5 },
    { f: 10, stage: 'swing', kind: 'trail', till: 17, tint: 'gold', edge: 1, body: 0.62 },
  ],
];
/** The big swing meets nothing but floor. */
export const WHIFF = { f: 14, cues: [{ f: 0, stage: 'burst', kind: 'dust', n: 3, size: 0.42, speed: 1.0, spot: 'head' }, { f: 0, stage: 'scar', kind: 'mark', look: 'slash', tint: 'dull', size: 0.95, frames: 190, spot: 'head' }] as Cue[] };

/** From the frame a cut lands on him. */
export const LAND: Record<'light' | 'heavy', Cue[]> = {
  light: [
    { f: 0, stage: 'contact', kind: 'flash', tint: 'gold', size: 0.38, frames: 2, power: 5 }, { f: 0, stage: 'contact', kind: 'light', tint: 'gold', power: 0.55, frames: 4 },
    { f: 1, stage: 'burst', kind: 'sparks', n: 8, speed: 8.5, tint: 'gold', wide: 0.35 }, { f: 1, stage: 'burst', kind: 'chips', n: 4, of: 'wax', speed: 2.4, spot: 'touch' },
    { f: 9, stage: 'scar', kind: 'mark', look: 'wax', tint: 'wax', size: 0.42, frames: 200, spot: 'under' },
  ],
  heavy: [
    { f: 0, stage: 'contact', kind: 'flash', tint: 'gold', size: 0.46, frames: 3, power: 9 }, { f: 0, stage: 'contact', kind: 'light', tint: 'gold', power: 1.5, frames: 8 },
    { f: 1, stage: 'burst', kind: 'sparks', n: 18, speed: 11.5, tint: 'gold', wide: 0.45 }, { f: 1, stage: 'burst', kind: 'chips', n: 9, of: 'wax', speed: 3.4, spot: 'touch' }, { f: 1, stage: 'burst', kind: 'chips', n: 5, of: 'stone', speed: 2.4, spot: 'under' },
    { f: 1, stage: 'burst', kind: 'ring', look: 'dust', tint: 'dull', size: 1.7, frames: 16 }, { f: 1, stage: 'burst', kind: 'dust', n: 6, size: 0.6, speed: 2.1, spot: 'under' }, { f: 1, stage: 'burst', kind: 'shove', power: 0.8 },
    { f: 2, stage: 'scar', kind: 'mark', look: 'crack', tint: 'gold', size: 1.35, frames: 270, hot: 0.5, spot: 'under' }, { f: 8, stage: 'scar', kind: 'mark', look: 'wax', tint: 'wax', size: 0.8, frames: 300, spot: 'under' }, { f: 3, stage: 'scar', kind: 'embers', n: 7, tint: 'gold' },
  ],
};
/** From the frame one of his blows is settled, by what it came to. */
export const MEET: Record<Ruling | 'floor', Cue[]> = {
  perfect: [
    { f: 0, stage: 'contact', kind: 'flash', tint: 'gold', size: 0.52, frames: 3, power: 12 }, { f: 0, stage: 'contact', kind: 'light', tint: 'gold', power: 2.1, frames: 9 },
    { f: 1, stage: 'burst', kind: 'ring', look: 'bell', tint: 'gold', size: 1.15, frames: 9 }, { f: 1, stage: 'burst', kind: 'sparks', n: 32, speed: 14, tint: 'gold', wide: 0.62 }, { f: 1, stage: 'burst', kind: 'dust', n: 7, size: 0.55, speed: 2.5, spot: 'under' }, { f: 1, stage: 'burst', kind: 'shove', power: 1 },
    { f: 2, stage: 'scar', kind: 'mark', look: 'scorch', tint: 'gold', size: 1.1, frames: 230, spot: 'under' }, { f: 2, stage: 'scar', kind: 'embers', n: 10, tint: 'gold' },
  ],
  // Dull on purpose: no ring and no light, so it can never be taken for the good one.
  guard: [
    { f: 0, stage: 'contact', kind: 'flash', tint: 'dull', size: 0.3, frames: 2, power: 1.1 },
    { f: 0, stage: 'burst', kind: 'sparks', n: 6, speed: 6, tint: 'dull', wide: 0.35 }, { f: 1, stage: 'burst', kind: 'dust', n: 3, size: 0.42, speed: 1.3, spot: 'under' }, { f: 1, stage: 'burst', kind: 'shove', power: 0.3 },
    { f: 3, stage: 'scar', kind: 'mark', look: 'slash', tint: 'dull', size: 0.7, frames: 185, spot: 'under' },
  ],
  hit: [
    { f: 0, stage: 'contact', kind: 'flash', tint: 'red', size: 0.78, frames: 3, power: 2.3 }, { f: 0, stage: 'contact', kind: 'stain', tint: 'red' }, { f: 0, stage: 'contact', kind: 'light', tint: 'red', power: 0.7, frames: 7 },
    { f: 1, stage: 'burst', kind: 'chips', n: 8, of: 'cloth', speed: 3.2, spot: 'touch' }, { f: 1, stage: 'burst', kind: 'dust', n: 5, size: 0.55, speed: 1.9, spot: 'under' }, { f: 1, stage: 'burst', kind: 'shove', power: 0.7 },
    { f: 3, stage: 'scar', kind: 'mark', look: 'slash', tint: 'red', size: 1.2, frames: 240, spot: 'under' },
  ],
  dodged: [{ f: 0, stage: 'burst', kind: 'shove', power: 0.35 }, { f: 0, stage: 'burst', kind: 'dust', n: 3, size: 0.5, speed: 1.6, spot: 'under' }],
  floor: [
    { f: 0, stage: 'contact', kind: 'flash', tint: 'iron', size: 0.42, frames: 2, power: 4.5 }, { f: 0, stage: 'contact', kind: 'light', tint: 'iron', power: 0.75, frames: 6 },
    { f: 1, stage: 'burst', kind: 'ring', look: 'dust', tint: 'dull', size: 2.3, frames: 18 }, { f: 1, stage: 'burst', kind: 'chips', n: 13, of: 'stone', speed: 3.6, spot: 'touch' }, { f: 1, stage: 'burst', kind: 'sparks', n: 14, speed: 10, tint: 'iron', wide: 0.8 }, { f: 1, stage: 'burst', kind: 'dust', n: 9, size: 0.75, speed: 2.7, spot: 'touch' }, { f: 1, stage: 'burst', kind: 'shove', power: 0.9 },
    { f: 1, stage: 'scar', kind: 'mark', look: 'crack', tint: 'iron', size: 1.9, frames: 330, spot: 'touch' }, { f: 3, stage: 'scar', kind: 'embers', n: 5, tint: 'gold' },
  ],
};
/** Feet. */
export const DODGE: Cue[] = [{ f: 1, stage: 'burst', kind: 'dust', n: 4, size: 0.34, speed: 1.1, spot: 'feet' }, { f: 1, stage: 'burst', kind: 'shove', power: 0.25 }];
export const TREAD: Cue[] = [{ f: 0, stage: 'burst', kind: 'dust', n: 1, size: 0.3, speed: 0.6, spot: 'feet' }];
/** Each parry in a string is a little bigger than the last, and the one that ends it is clearly the end. */
export const grow = (n: number, last: boolean, many: boolean) => (many ? 1 + 0.1 * n + (last ? 0.16 : 0) : 1.1);
