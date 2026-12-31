import type { Cut } from '../audio/recordings';
import type { Ruling } from './duel';
import type { Moment } from './ending';
import type { SpellId } from '../data/spells';
import type { Answer, Name } from './keeper';
import type { Swing } from './wick';

/**
 * What every blow looks like, as data. Nothing here can touch the fight: the fight is worked out first, and these play over it.
 * Frames are the fight's own, 60 a second, so a slowed fight slows its effects and a fast screen changes nothing.
 */
export const STAGES = ['gather', 'tell', 'swing', 'contact', 'burst', 'scar'] as const;
export type Stage = (typeof STAGES)[number];
/** Wick is warm gold, his magic is mint, and the star he calls down is rose. He is iron-blue and wax-white. Harm to Wick is red. What cannot be parried is violet-black and swallows light. */
export const TINTS = {
  gold: { hot: [1, 0.68, 0.3], deep: [0.62, 0.23, 0.045], lamp: [1, 0.47, 0.13] }, iron: { hot: [0.55, 0.82, 1.18], deep: [0.052, 0.088, 0.165], lamp: [0.42, 0.68, 1.1] }, wax: { hot: [1, 0.95, 0.78], deep: [0.46, 0.41, 0.3], lamp: [1, 0.86, 0.6] },
  red: { hot: [0.82, 0.03, 0.02], deep: [0.2, 0.005, 0.007], lamp: [1.1, 0.07, 0.03] }, dull: { hot: [0.55, 0.57, 0.62], deep: [0.16, 0.165, 0.18], lamp: [0.5, 0.52, 0.56] }, void: { hot: [0.4, 0.17, 0.62], deep: [0.012, 0.004, 0.024], lamp: [0.3, 0.1, 0.55] },
  mint: { hot: [0.5, 1, 0.72], deep: [0.07, 0.2, 0.14], lamp: [0.42, 0.95, 0.66] }, rose: { hot: [1, 0.55, 0.66], deep: [0.4, 0.13, 0.2], lamp: [1, 0.55, 0.62] },
  // Only ever in his warnings: jump this, dodge this.
  leaf: { hot: [0.5, 1.2, 0.08], deep: [0.012, 0.022, 0.004], lamp: [0.5, 1.1, 0.1] }, plum: { hot: [1.3, 0.16, 0.85], deep: [0.024, 0.004, 0.018], lamp: [1.1, 0.15, 0.8] },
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
  /** The ribbon behind the weapon, until frame `till`. `body` is how solid the painted part is. */ | { kind: 'trail'; till: number; tint: Tint; edge: number; body: number; /** Which paw it follows. Left out, the right one. */ hand?: 'l' | 'b' }
  /** What hangs in the air of this swing turns this colour. */ | { kind: 'stain'; tint: Tint }
  /** The one bright shape where two things met. Never more than 3 frames. */ | { kind: 'flash'; tint: Tint; size: number; frames: number; power: number }
  /** One of the two real lights. */ | { kind: 'light'; tint: Tint; power: number; frames: number }
  | { kind: 'ring'; look: 'bell' | 'dust'; tint: Tint; size: number; frames: number }
  | { kind: 'sparks'; n: number; speed: number; tint: Tint; wide: number }
  | { kind: 'embers'; n: number; tint: Tint }
  /** Negative speed creeps inwards. */ | { kind: 'dust'; n: number; size: number; speed: number; spot: Spot }
  | { kind: 'chips'; n: number; of: 'stone' | 'wax' | 'cloth' | 'ice'; speed: number; spot: Spot }
  /** The blast that ash, flames and cloth feel. */ | { kind: 'shove'; power: number }
  | { kind: 'mark'; look: MarkLook; tint: Tint; size: number; frames: number; /** Seconds it stays hot for. */ hot?: number; spot: Spot };
export type Cue = { f: number; stage: Stage } & Layers;

/** The warning comes this long before a first hit, every time: long enough to see it, press, and land inside the 9-frame window. */
export const TELL = 16;
/** A follow-up in a string can be as little as 14 frames after the last, so its warning is shorter, but always the same. */
export const TELL_NEXT = 10;
/**
 * A warning says which answer it wants, by colour and by sound, and it is the same recording every time so it can be learned.
 * Blue and a small high chime: parry it. Green and scraped steel: it is low, jump. Pink and one deep drum: get out from under it.
 * The colour is on his weapon long before this, and a ring closes on Wick: see warn.ts.
 */
const SAY = { parry: ['iron', 'chime', 3, 0.55], jump: ['leaf', 'steel', 1, 0.6], dodge: ['plum', 'drum', 2, 0.85] } as const satisfies Record<Answer, readonly [Tint, Cut, number, number]>;
const tell = (hit: number, next = false, answer: Answer = 'parry'): Cue[] => { const f = hit - (next ? TELL_NEXT : TELL), [tint, cut, take, gain] = SAY[answer]; return [{ f, stage: 'tell', kind: 'glint', tint, size: answer === 'parry' ? (next ? 0.62 : 0.8) : 1.15 }, { f, stage: 'tell', kind: 'sound', cut, take, gain: gain * (next ? 0.73 : 1) }]; };
/** Knock and False Knock share this to the letter, or the false one would give itself away. */
const RISE: Cue[] = [{ f: 2, stage: 'gather', kind: 'pull', till: 26, k: 1, motes: 38 }, { f: 4, stage: 'gather', kind: 'dust', n: 6, size: 0.5, speed: -1.1, spot: 'feet' }];

/** From the first frame of each of his attacks, whether or not it lands. */
export const ATTACK: Record<Name, Cue[]> = {
  Knock: [...RISE, ...tell(34), { f: 29, stage: 'swing', kind: 'trail', till: 39, tint: 'iron', edge: 1, body: 0.8 }],
  'False Knock': [...RISE, { f: 38, stage: 'gather', kind: 'pull', till: 52, k: 1.2, motes: 26 }, ...tell(58), { f: 53, stage: 'swing', kind: 'trail', till: 63, tint: 'iron', edge: 1.1, body: 0.95 }],
  'Two-Step': [
    { f: 2, stage: 'gather', kind: 'pull', till: 21, k: 0.8, motes: 28 }, { f: 4, stage: 'gather', kind: 'dust', n: 4, size: 0.45, speed: -0.9, spot: 'feet' },
    ...tell(30),
    { f: 25, stage: 'swing', kind: 'trail', till: 37, tint: 'iron', edge: 0.9, body: 0.7 },
    { f: 34, stage: 'gather', kind: 'pull', till: 42, k: 0.5, motes: 12 },
    ...tell(48, true),
    { f: 43, stage: 'swing', kind: 'trail', till: 55, tint: 'iron', edge: 1, body: 0.8 },
  ],
  // Every stride kicks up its own dust, and the quiet before the fourth is the loudest thing in it.
  'Long Walk': [
    { f: 3, stage: 'gather', kind: 'dust', n: 4, size: 0.45, speed: 0.8, spot: 'feet' }, { f: 4, stage: 'gather', kind: 'pull', till: 22, k: 0.6, motes: 18 },
    ...tell(30), { f: 26, stage: 'swing', kind: 'trail', till: 34, tint: 'iron', edge: 0.8, body: 0.5 }, { f: 31, stage: 'gather', kind: 'dust', n: 3, size: 0.45, speed: 1, spot: 'feet' },
    ...tell(46, true), { f: 42, stage: 'swing', kind: 'trail', till: 50, tint: 'iron', edge: 0.8, body: 0.6 }, { f: 47, stage: 'gather', kind: 'dust', n: 3, size: 0.45, speed: 1, spot: 'feet' },
    ...tell(62, true), { f: 58, stage: 'swing', kind: 'trail', till: 65, tint: 'iron', edge: 1, body: 0.25 },
    { f: 67, stage: 'gather', kind: 'pull', till: 82, k: 1, motes: 30 }, ...tell(88), { f: 83, stage: 'swing', kind: 'trail', till: 93, tint: 'iron', edge: 1.1, body: 0.9 },
  ],
  'Low Sweep': [
    { f: 3, stage: 'gather', kind: 'dust', n: 7, size: 0.55, speed: -1, spot: 'feet' }, { f: 4, stage: 'gather', kind: 'pull', till: 30, k: 0.7, motes: 20 },
    ...tell(40, false, 'jump'), { f: 34, stage: 'swing', kind: 'trail', till: 50, tint: 'void', edge: 0.5, body: 1.3 }, { f: 40, stage: 'swing', kind: 'shove', power: 0.7 },
  ],
  // He is the weapon, so there is no ribbon: the ground gives way behind him instead.
  Shoulder: [
    { f: 3, stage: 'gather', kind: 'dust', n: 4, size: 0.5, speed: -0.8, spot: 'feet' }, ...tell(28),
    ...[18, 21, 24, 27].map((f): Cue => ({ f, stage: 'swing', kind: 'dust', n: 3, size: 0.62, speed: 1.3, spot: 'feet' })), { f: 24, stage: 'swing', kind: 'shove', power: 0.8 },
  ],
  Snuff: [
    { f: 2, stage: 'gather', kind: 'dust', n: 8, size: 0.6, speed: -1.5, spot: 'feet' }, { f: 4, stage: 'gather', kind: 'pull', till: 47, k: 1.6, motes: 64 },
    ...tell(52, false, 'dodge'), { f: 47, stage: 'swing', kind: 'trail', till: 56, tint: 'void', edge: 0.55, body: 1.3 },
  ],
  'Bell Drop': [
    { f: 3, stage: 'gather', kind: 'dust', n: 8, size: 0.6, speed: -1.3, spot: 'feet' }, { f: 4, stage: 'gather', kind: 'pull', till: 24, k: 1, motes: 30 },
    ...tell(56, false, 'dodge'), { f: 48, stage: 'swing', kind: 'trail', till: 58, tint: 'void', edge: 0.55, body: 1.3 },
  ],
  // Next to nothing. It is over before it has begun.
  Swat: [{ f: 2, stage: 'gather', kind: 'dust', n: 2, size: 0.35, speed: 0.8, spot: 'feet' }, ...tell(28), { f: 25, stage: 'swing', kind: 'trail', till: 34, tint: 'iron', edge: 1.1, body: 0.28 }],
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
const slowed = new Map<Cue[], Cue[]>();
/** The same warnings and trails for a slower swing. */
export const eased = (l: Cue[], slow: number): Cue[] => { if (slow === 1) return l; let o = slowed.get(l); if (!o) { o = l.map((c) => ({ ...c, f: Math.round(c.f * slow), ...('till' in c ? { till: Math.round(c.till * slow) } : {}) }) as Cue); slowed.set(l, o); } return o; };

/** From the frame one of his blows is settled, by what it came to. */
export const MEET: Record<Ruling | 'floor', Cue[]> = {
  sharp: [
    { f: 0, stage: 'contact', kind: 'flash', tint: 'gold', size: 0.52, frames: 3, power: 12 }, { f: 0, stage: 'contact', kind: 'light', tint: 'gold', power: 2.1, frames: 9 },
    { f: 1, stage: 'burst', kind: 'ring', look: 'bell', tint: 'gold', size: 1.15, frames: 9 }, { f: 1, stage: 'burst', kind: 'sparks', n: 32, speed: 14, tint: 'gold', wide: 0.62 }, { f: 1, stage: 'burst', kind: 'dust', n: 7, size: 0.55, speed: 2.5, spot: 'under' }, { f: 1, stage: 'burst', kind: 'shove', power: 1 },
    { f: 2, stage: 'scar', kind: 'mark', look: 'scorch', tint: 'gold', size: 1.1, frames: 230, spot: 'under' }, { f: 2, stage: 'scar', kind: 'embers', n: 10, tint: 'gold' },
  ],
  // Just in time. Gold, because it worked, but half the size of the real thing, and nothing rings.
  clean: [
    { f: 0, stage: 'contact', kind: 'flash', tint: 'gold', size: 0.38, frames: 3, power: 6 }, { f: 0, stage: 'contact', kind: 'light', tint: 'gold', power: 0.8, frames: 5 },
    { f: 1, stage: 'burst', kind: 'sparks', n: 18, speed: 9.5, tint: 'gold', wide: 0.45 }, { f: 1, stage: 'burst', kind: 'dust', n: 4, size: 0.48, speed: 1.8, spot: 'under' }, { f: 1, stage: 'burst', kind: 'shove', power: 0.5 },
    { f: 2, stage: 'scar', kind: 'mark', look: 'scorch', tint: 'gold', size: 0.6, frames: 185, spot: 'under' }, { f: 2, stage: 'scar', kind: 'embers', n: 3, tint: 'gold' },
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
  jumped: [{ f: 0, stage: 'burst', kind: 'shove', power: 0.3 }],
  floor: [
    { f: 0, stage: 'contact', kind: 'flash', tint: 'iron', size: 0.42, frames: 2, power: 4.5 }, { f: 0, stage: 'contact', kind: 'light', tint: 'iron', power: 0.75, frames: 6 },
    { f: 1, stage: 'burst', kind: 'ring', look: 'dust', tint: 'dull', size: 2.3, frames: 18 }, { f: 1, stage: 'burst', kind: 'chips', n: 13, of: 'stone', speed: 3.6, spot: 'touch' }, { f: 1, stage: 'burst', kind: 'sparks', n: 14, speed: 10, tint: 'iron', wide: 0.8 }, { f: 1, stage: 'burst', kind: 'dust', n: 9, size: 0.75, speed: 2.7, spot: 'touch' }, { f: 1, stage: 'burst', kind: 'shove', power: 0.9 },
    { f: 1, stage: 'scar', kind: 'mark', look: 'crack', tint: 'iron', size: 1.9, frames: 330, spot: 'touch' }, { f: 3, stage: 'scar', kind: 'embers', n: 5, tint: 'gold' },
  ],
};
/** What each of the heavy ones does to the stone. The rest leave it alone. */
export const FLOOR: Partial<Record<Name, Cue[]>> = {
  Knock: MEET.floor, 'False Knock': MEET.floor,
  // It closes. Light goes in under the rim, and a black ring is left where it stood.
  Snuff: [
    { f: 0, stage: 'contact', kind: 'light', tint: 'void', power: 0.7, frames: 7 }, { f: 0, stage: 'burst', kind: 'dust', n: 9, size: 0.7, speed: -1.6, spot: 'under' }, { f: 1, stage: 'burst', kind: 'ring', look: 'dust', tint: 'dull', size: 1.6, frames: 16 }, { f: 1, stage: 'burst', kind: 'shove', power: 0.6 }, { f: 1, stage: 'burst', kind: 'chips', n: 5, of: 'stone', speed: 2.2, spot: 'under' },
    { f: 1, stage: 'scar', kind: 'mark', look: 'scorch', tint: 'void', size: 1.7, frames: 340, spot: 'under' }, { f: 6, stage: 'scar', kind: 'mark', look: 'wax', tint: 'wax', size: 0.9, frames: 300, spot: 'under' },
  ],
  'Bell Drop': [
    { f: 0, stage: 'contact', kind: 'flash', tint: 'iron', size: 0.6, frames: 3, power: 6 }, { f: 0, stage: 'contact', kind: 'light', tint: 'iron', power: 1.5, frames: 10 },
    { f: 1, stage: 'burst', kind: 'ring', look: 'dust', tint: 'dull', size: 3.1, frames: 22 }, { f: 1, stage: 'burst', kind: 'chips', n: 26, of: 'stone', speed: 5, spot: 'under' }, { f: 1, stage: 'burst', kind: 'sparks', n: 22, speed: 11, tint: 'iron', wide: 1 }, { f: 1, stage: 'burst', kind: 'dust', n: 14, size: 1, speed: 3.2, spot: 'under' }, { f: 1, stage: 'burst', kind: 'shove', power: 1.4 },
    { f: 1, stage: 'scar', kind: 'mark', look: 'crack', tint: 'iron', size: 3.4, frames: 360, spot: 'under' }, { f: 3, stage: 'scar', kind: 'embers', n: 6, tint: 'gold' },
  ],
};
/** The bell along the stone: soft while he drags it, hard in the sweep. */
export const SCRAPE: Record<'soft' | 'hard', Cue[]> = {
  soft: [{ f: 0, stage: 'burst', kind: 'sparks', n: 3, speed: 2.6, tint: 'iron', wide: 0.8 }],
  hard: [{ f: 0, stage: 'burst', kind: 'sparks', n: 8, speed: 6.5, tint: 'iron', wide: 0.6 }, { f: 0, stage: 'burst', kind: 'dust', n: 2, size: 0.5, speed: 1.2, spot: 'under' }],
};
export const LEAP: Cue[] = [{ f: 0, stage: 'burst', kind: 'dust', n: 9, size: 0.75, speed: 2.4, spot: 'feet' }, { f: 0, stage: 'burst', kind: 'chips', n: 6, of: 'stone', speed: 2.6, spot: 'feet' }, { f: 0, stage: 'burst', kind: 'shove', power: 0.8 }];
export const HOP: Cue[] = [{ f: 0, stage: 'burst', kind: 'dust', n: 3, size: 0.3, speed: 1, spot: 'feet' }];
/** A man in an iron coat, from ten metres up. Only the entrance has this one. */
export const CRATER: Cue[] = [
  { f: 0, stage: 'burst', kind: 'dust', n: 22, size: 1.9, speed: 6.4, spot: 'under' }, { f: 2, stage: 'burst', kind: 'dust', n: 16, size: 2.3, speed: 3.4, spot: 'under' }, { f: 6, stage: 'burst', kind: 'dust', n: 12, size: 2.0, speed: 1.4, spot: 'under' }, { f: 0, stage: 'burst', kind: 'ring', look: 'dust', tint: 'dull', size: 7, frames: 40 },
  { f: 0, stage: 'burst', kind: 'chips', n: 34, of: 'stone', speed: 8, spot: 'under' }, { f: 0, stage: 'burst', kind: 'shove', power: 2.6 }, { f: 1, stage: 'scar', kind: 'mark', look: 'crack', tint: 'iron', size: 5.6, frames: 520, spot: 'under' },
];
/** The ending. Struck aside for the last time: everything he had gathered, let go at once. */
export const LAST: Partial<Record<Moment, Cue[]>> = {
  fell: [{ f: 0, stage: 'contact', kind: 'flash', tint: 'gold', size: 0.6, frames: 3, power: 12 }, { f: 1, stage: 'burst', kind: 'sparks', n: 40, speed: 11, tint: 'gold', wide: 0.9 }, { f: 1, stage: 'burst', kind: 'embers', n: 30, tint: 'gold' }, { f: 1, stage: 'burst', kind: 'dust', n: 10, size: 0.9, speed: 2.4, spot: 'under' }, { f: 0, stage: 'burst', kind: 'shove', power: 1.8 }],
  break: [
    { f: 0, stage: 'contact', kind: 'flash', tint: 'gold', size: 0.95, frames: 3, power: 13 }, { f: 0, stage: 'contact', kind: 'light', tint: 'gold', power: 3, frames: 26 }, ...[1, 5, 11].map((f, i): Cue => ({ f, stage: 'burst', kind: 'ring', look: 'bell', tint: i === 1 ? 'wax' : 'gold', size: 2.2 + i * 1.6, frames: 22 + i * 6 })), { f: 1, stage: 'burst', kind: 'ring', look: 'dust', tint: 'dull', size: 13, frames: 54 },
    { f: 0, stage: 'burst', kind: 'sparks', n: 90, speed: 17, tint: 'gold', wide: 1.1 }, { f: 3, stage: 'burst', kind: 'sparks', n: 50, speed: 11, tint: 'wax', wide: 1.4 }, { f: 2, stage: 'burst', kind: 'embers', n: 60, tint: 'gold' }, { f: 0, stage: 'burst', kind: 'dust', n: 20, size: 1.7, speed: 7, spot: 'under' }, { f: 4, stage: 'burst', kind: 'dust', n: 14, size: 2, speed: 3.6, spot: 'under' }, { f: 0, stage: 'burst', kind: 'chips', n: 30, of: 'stone', speed: 8, spot: 'under' }, { f: 0, stage: 'burst', kind: 'shove', power: 3 }, { f: 1, stage: 'scar', kind: 'mark', look: 'crack', tint: 'iron', size: 4.6, frames: 9000, spot: 'under' },
  ],
  stuck: [{ f: 0, stage: 'burst', kind: 'chips', n: 22, of: 'stone', speed: 5.5, spot: 'under' }, { f: 0, stage: 'burst', kind: 'dust', n: 12, size: 0.9, speed: 3, spot: 'under' }, { f: 1, stage: 'burst', kind: 'ring', look: 'dust', tint: 'dull', size: 4, frames: 30 }, { f: 1, stage: 'scar', kind: 'mark', look: 'crack', tint: 'iron', size: 2.2, frames: 9000, spot: 'under' }, { f: 0, stage: 'burst', kind: 'shove', power: 1.2 }],
  knees: [{ f: 0, stage: 'burst', kind: 'dust', n: 9, size: 0.8, speed: 1.6, spot: 'under' }],
  bell: [{ f: 0, stage: 'contact', kind: 'light', tint: 'wax', power: 2, frames: 40 }, { f: 0, stage: 'burst', kind: 'embers', n: 26, tint: 'gold' }, { f: 0, stage: 'burst', kind: 'shove', power: 1.3 }],
  gone: [{ f: 0, stage: 'contact', kind: 'light', tint: 'wax', power: 2.2, frames: 70 }, ...[0, 6, 12, 20, 30].map((f): Cue => ({ f, stage: 'burst', kind: 'embers', n: 30, tint: f % 12 ? 'wax' : 'gold' })), { f: 0, stage: 'burst', kind: 'dust', n: 12, size: 0.9, speed: 0.9, spot: 'under' }],
  light: [{ f: 0, stage: 'burst', kind: 'sparks', n: 12, speed: 2.6, tint: 'gold', wide: 1.5 }],
  knock: [{ f: 0, stage: 'burst', kind: 'dust', n: 4, size: 0.3, speed: 0.8, spot: 'under' }],
};
export const LANDED: Cue[] = [{ f: 0, stage: 'burst', kind: 'dust', n: 4, size: 0.34, speed: 1.2, spot: 'feet' }];
/** Feet. */
export const DODGE: Cue[] = [{ f: 1, stage: 'burst', kind: 'dust', n: 4, size: 0.34, speed: 1.1, spot: 'feet' }, { f: 1, stage: 'burst', kind: 'shove', power: 0.25 }];
export const TREAD: Cue[] = [{ f: 0, stage: 'burst', kind: 'dust', n: 1, size: 0.3, speed: 0.6, spot: 'feet' }];
/** Each parry in a string is a little bigger than the last, and the one that ends it is clearly the end. */
export const grow = (n: number, last: boolean, many: boolean) => (many ? 1 + 0.1 * n + (last ? 0.16 : 0) : 1.1);

/** The sword's three have sheets of their own above. Everything else he can swing is worked out from the swing: a breath and a glint first if it is a big one, and a ribbon for every part that cuts. */
const made = new WeakMap<Swing, Cue[]>();
export function sheet(m: Swing): Cue[] {
  let l = made.get(m); if (l) return l; const first = m.hits[0]!.on[0], big = m.kind === 'heavy' || m.kind === 'riposte' || m.kind === 'vault' || m.damage >= 18, body = Math.min(0.8, 0.3 + m.damage / 60); l = [];
  if (big) l.push({ f: 1, stage: 'gather', kind: 'pull', till: first - 2, k: 0.6, motes: 16 }, { f: Math.max(2, first - 5), stage: 'tell', kind: 'glint', tint: 'gold', size: 0.5 });
  for (const h of m.hits) if (!h.shot) l.push({ f: Math.max(1, h.on[0] - (h.area ? 4 : 1)), stage: 'swing', kind: 'trail', till: h.on[1] + 3, tint: 'gold', edge: 0.85, body, ...(h.hand ? { hand: h.hand } : {}) });
  else l.push({ f: Math.max(1, h.on[0] - 5), stage: 'gather', kind: 'pull', till: h.on[0], k: h.shot.big ? 0.8 : 0.3, motes: h.shot.big ? 20 : 6 }, { f: h.on[0], stage: 'contact', kind: 'light', tint: 'gold', power: h.shot.big ? 0.9 : 0.35, frames: 5 });
  l.sort((a, b) => a.f - b.f); made.set(m, l); return l;
}
const hum = (tint: Tint, n: number): Cue[] => [{ f: 0, stage: 'burst', kind: 'embers', n, tint }];
/** All the way back, and it can go now. */
export const FULL: Cue[] = [{ f: 0, stage: 'tell', kind: 'glint', tint: 'gold', size: 0.95 }, { f: 0, stage: 'tell', kind: 'light', tint: 'gold', power: 0.7, frames: 8 }, { f: 1, stage: 'burst', kind: 'dust', n: 6, size: 0.4, speed: 1.6, spot: 'feet' }];
export const LOOSE: Cue[] = [{ f: 0, stage: 'swing', kind: 'trail', till: 9, tint: 'gold', edge: 1, body: 0.5 }];
/** A weapon coming down on the floor of its own accord. */
export const QUAKE: Record<'hammer' | 'star', Cue[]> = {
  hammer: [{ f: 0, stage: 'contact', kind: 'flash', tint: 'gold', size: 0.4, frames: 2, power: 4 }, { f: 0, stage: 'contact', kind: 'light', tint: 'gold', power: 0.8, frames: 6 }, { f: 1, stage: 'burst', kind: 'ring', look: 'dust', tint: 'dull', size: 2, frames: 16 }, { f: 1, stage: 'burst', kind: 'chips', n: 12, of: 'stone', speed: 3.6, spot: 'under' }, { f: 1, stage: 'burst', kind: 'dust', n: 8, size: 0.7, speed: 2.6, spot: 'under' }, { f: 1, stage: 'burst', kind: 'shove', power: 0.9 }, { f: 1, stage: 'scar', kind: 'mark', look: 'crack', tint: 'gold', size: 2, frames: 300, hot: 0.4, spot: 'under' }],
  star: [{ f: 0, stage: 'contact', kind: 'flash', tint: 'rose', size: 0.8, frames: 3, power: 6 }, { f: 0, stage: 'contact', kind: 'light', tint: 'rose', power: 2, frames: 16 }, { f: 1, stage: 'burst', kind: 'ring', look: 'dust', tint: 'rose', size: 5, frames: 24 }, { f: 1, stage: 'burst', kind: 'chips', n: 24, of: 'stone', speed: 5, spot: 'under' }, { f: 1, stage: 'burst', kind: 'sparks', n: 40, speed: 14, tint: 'rose', wide: 1.1 }, { f: 1, stage: 'burst', kind: 'dust', n: 16, size: 1, speed: 3.6, spot: 'under' }, { f: 1, stage: 'burst', kind: 'shove', power: 1.6 }, { f: 1, stage: 'scar', kind: 'mark', look: 'crack', tint: 'rose', size: 3.6, frames: 360, hot: 1, spot: 'under' }, { f: 3, stage: 'scar', kind: 'embers', n: 22, tint: 'rose' }],
};
/** The wax going on, and the wax going up. */
export const WAXED: Cue[] = [{ f: 0, stage: 'contact', kind: 'flash', tint: 'wax', size: 0.36, frames: 2, power: 3 }, { f: 0, stage: 'burst', kind: 'chips', n: 7, of: 'wax', speed: 2.4, spot: 'touch' }, { f: 1, stage: 'burst', kind: 'dust', n: 5, size: 0.5, speed: 2, spot: 'under' }];
export const POP: Cue[] = [
  { f: 0, stage: 'contact', kind: 'flash', tint: 'gold', size: 0.8, frames: 3, power: 9 }, { f: 0, stage: 'contact', kind: 'light', tint: 'gold', power: 2, frames: 14 }, { f: 1, stage: 'burst', kind: 'ring', look: 'bell', tint: 'gold', size: 1.9, frames: 13 }, { f: 1, stage: 'burst', kind: 'sparks', n: 46, speed: 14, tint: 'gold', wide: 1 },
  { f: 1, stage: 'burst', kind: 'chips', n: 18, of: 'wax', speed: 4.6, spot: 'touch' }, { f: 1, stage: 'burst', kind: 'dust', n: 9, size: 0.8, speed: 2.8, spot: 'under' }, { f: 1, stage: 'burst', kind: 'shove', power: 1.2 }, { f: 2, stage: 'scar', kind: 'embers', n: 24, tint: 'gold' }, { f: 4, stage: 'scar', kind: 'mark', look: 'wax', tint: 'wax', size: 1.6, frames: 320, spot: 'under' }, { f: 2, stage: 'scar', kind: 'mark', look: 'scorch', tint: 'gold', size: 1.5, frames: 260, spot: 'under' },
];
export const CRIT: Cue[] = [{ f: 0, stage: 'contact', kind: 'light', tint: 'gold', power: 1.2, frames: 7 }, { f: 1, stage: 'burst', kind: 'ring', look: 'bell', tint: 'gold', size: 0.8, frames: 8 }, { f: 1, stage: 'burst', kind: 'sparks', n: 16, speed: 13, tint: 'gold', wide: 0.8 }];
/** The breath before each spell. */
export const CAST: Record<SpellId, Cue[]> = Object.fromEntries((['purr', 'flame', 'frost', 'thunder', 'gale', 'star'] as const).map((id) => [id, [{ f: 1, stage: 'gather', kind: 'light', tint: id === 'flame' || id === 'thunder' ? 'gold' : id === 'star' ? 'rose' : 'mint', power: id === 'star' ? 0.9 : 0.4, frames: id === 'star' ? 50 : 12 }, ...hum(id === 'flame' || id === 'thunder' ? 'gold' : id === 'star' ? 'rose' : 'mint', id === 'star' ? 16 : 6)]])) as Record<SpellId, Cue[]>;
/** From the frame it goes off, round Wick's feet. */
export const SPELL: Record<SpellId, Cue[]> = {
  purr: [{ f: 0, stage: 'burst', kind: 'ring', look: 'dust', tint: 'mint', size: 1.3, frames: 20 }, { f: 0, stage: 'burst', kind: 'embers', n: 14, tint: 'mint' }, { f: 0, stage: 'burst', kind: 'light', tint: 'mint', power: 0.9, frames: 30 }],
  flame: [{ f: 0, stage: 'contact', kind: 'light', tint: 'gold', power: 1.8, frames: 16 }, { f: 0, stage: 'burst', kind: 'ring', look: 'dust', tint: 'gold', size: 4.4, frames: 18 }, { f: 1, stage: 'burst', kind: 'dust', n: 10, size: 0.8, speed: 4, spot: 'under' }, { f: 1, stage: 'burst', kind: 'embers', n: 26, tint: 'gold' }, { f: 1, stage: 'burst', kind: 'shove', power: 1.2 }],
  frost: [{ f: 0, stage: 'contact', kind: 'light', tint: 'mint', power: 1.2, frames: 12 }, { f: 0, stage: 'burst', kind: 'dust', n: 8, size: 0.7, speed: 3, spot: 'under' }],
  thunder: [{ f: 0, stage: 'burst', kind: 'dust', n: 6, size: 0.5, speed: 2.4, spot: 'under' }, { f: 0, stage: 'burst', kind: 'sparks', n: 12, speed: 8, tint: 'gold', wide: 1 }],
  gale: [{ f: 0, stage: 'burst', kind: 'dust', n: 10, size: 0.8, speed: 3.2, spot: 'under' }, { f: 0, stage: 'burst', kind: 'shove', power: 1.4 }],
  star: [{ f: 0, stage: 'burst', kind: 'embers', n: 20, tint: 'rose' }, { f: 0, stage: 'burst', kind: 'light', tint: 'rose', power: 1.2, frames: 20 }],
};
/** On him, when magic lands. */
export const SINGE: Record<SpellId | 'burn' | 'storm', Cue[]> = {
  purr: [], flame: [{ f: 0, stage: 'contact', kind: 'flash', tint: 'gold', size: 0.46, frames: 3, power: 5 }, { f: 1, stage: 'burst', kind: 'sparks', n: 14, speed: 8, tint: 'gold', wide: 1 }], frost: [{ f: 0, stage: 'contact', kind: 'flash', tint: 'mint', size: 0.42, frames: 3, power: 4 }, { f: 1, stage: 'burst', kind: 'chips', n: 10, of: 'ice', speed: 3, spot: 'touch' }],
  thunder: [{ f: 0, stage: 'contact', kind: 'flash', tint: 'gold', size: 0.7, frames: 3, power: 8 }, { f: 0, stage: 'contact', kind: 'light', tint: 'gold', power: 2, frames: 10 }, { f: 1, stage: 'burst', kind: 'sparks', n: 30, speed: 13, tint: 'gold', wide: 1 }, { f: 1, stage: 'burst', kind: 'dust', n: 7, size: 0.7, speed: 2.6, spot: 'under' }, { f: 1, stage: 'scar', kind: 'mark', look: 'scorch', tint: 'gold', size: 1.4, frames: 260, spot: 'under' }],
  gale: [], star: [], burn: [{ f: 0, stage: 'burst', kind: 'embers', n: 4, tint: 'gold' }], storm: [{ f: 0, stage: 'burst', kind: 'sparks', n: 3, speed: 6, tint: 'mint', wide: 1 }],
};
export const SHATTER: Cue[] = [{ f: 0, stage: 'contact', kind: 'flash', tint: 'mint', size: 0.7, frames: 3, power: 7 }, { f: 0, stage: 'contact', kind: 'light', tint: 'mint', power: 1.5, frames: 10 }, { f: 1, stage: 'burst', kind: 'chips', n: 30, of: 'ice', speed: 5, spot: 'touch' }, { f: 1, stage: 'burst', kind: 'ring', look: 'bell', tint: 'mint', size: 1.4, frames: 11 }];
export const THAW: Cue[] = [{ f: 0, stage: 'burst', kind: 'chips', n: 12, of: 'ice', speed: 1.8, spot: 'touch' }];
export const DUST: Cue[] = [{ f: 0, stage: 'burst', kind: 'embers', n: 22, tint: 'wax' }, { f: 0, stage: 'burst', kind: 'sparks', n: 14, speed: 3.4, tint: 'wax', wide: 1.2 }];
export const GULP: Cue[] = [{ f: 0, stage: 'burst', kind: 'embers', n: 18, tint: 'mint' }, { f: 0, stage: 'burst', kind: 'light', tint: 'mint', power: 1, frames: 20 }, { f: 0, stage: 'burst', kind: 'ring', look: 'dust', tint: 'mint', size: 1.1, frames: 16 }];
