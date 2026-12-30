import { MAGIC, MANA as STORY, SPELLS, SPELL_IDS, type SpellId } from '../data/spells';
import { track, type Track } from './pose';
import { READY } from './wick';

/** The story's six spells, in this fight's frames. Reach, and most of the mana, are the story's own; what had to change for one tall man on his own says why. */
export const MANA = { max: STORY.max, start: STORY.start, /** Of the story's mana for a hit. He is hit far more often here than anything in the story is. */ gain: 0.45 } as const;
const F = (s: number) => Math.round(s * 60);
export interface Power { id: SpellId; name: string; blurb: string; mana: number; cooldown: number; /** The frame it goes off, and the last. */ cast: number; total: number; keys: Track[] }
const low = { ga: -1.3, gy: 0.44, gr: 0.36, ba: -1.9, be: 0.1, two: 0 }, end = (f: number) => ({ f, e: 'io' as const, p: { ...READY } });
const KEYS: Record<SpellId, Track[]> = {
  // Down on his haunches, eyes shut, both paws in.
  purr: track(READY, [{ f: 7, p: { py: -0.2, lean: 0.16, twist: 0, hx: 0.12, hy: 0, ...low, la: 0.05, ly: 0.52, lr: 0.22, eye: 0.12, ear: 0.3, sq: -0.08 } }, { f: 15, e: 'io', p: { py: -0.16, lean: 0.02, hx: -0.1, ly: 0.6, sq: 0.06 } }, { f: 20, e: 'io', p: { sq: 0 } }, end(28)]),
  // One paw up, and slapped down flat.
  flame: track(READY, [{ f: 6, p: { py: 0.05, lean: -0.16, twist: 0.3, ...low, la: 0.3, ly: 1.12, lr: 0.3, sq: 0.08, eye: 0.7, ear: -0.4 } }, { f: 11, e: 'in', p: { py: -0.3, lean: 0.74, twist: -0.2, hx: -0.4, la: 0.1, ly: 0.1, lr: 0.42, flz: 0.26, frz: -0.26, sq: -0.14 } }, { f: 16, e: 'io', p: { sq: -0.05 } }, end(28)]),
  // Drawn back behind his ear, and thrown out open.
  frost: track(READY, [{ f: 5, p: { py: -0.08, lean: -0.08, twist: 0.75, hy: -0.6, ...low, la: 1.9, ly: 0.8, lr: 0.4, eye: 0.7, ear: -0.3 } }, { f: 10, e: 'in', p: { py: -0.12, pz: 0.14, lean: 0.36, twist: -0.6, hy: 0.5, la: -0.05, ly: 0.74, lr: 0.62, flz: 0.34, frz: -0.28, sq: 0.06 } }, { f: 15, e: 'io', p: { la: -0.4 } }, end(26)]),
  // Right down on his toes.
  thunder: track(READY, [{ f: 6, p: { py: -0.32, pz: -0.12, lean: 0.62, hx: -0.5, hy: 0, twist: 0, ...low, la: 0.9, ly: 0.2, lr: 0.4, flz: 0.1, frz: -0.34, sq: -0.16, ear: -0.8, eye: 0.6 } }, end(12)]),
  // Round he goes, tail and all.
  gale: track(READY, [{ f: 5, p: { py: -0.14, lean: 0.16, twist: 1.1, hy: -0.8, tip: 0.12, ...low, la: 2.2, ly: 0.5, lr: 0.46, ear: -0.4, eye: 0.7 } }, { f: 12, e: 'in', p: { py: 0.02, lean: 0.1, twist: -1.2, hy: 0.9, tip: -0.12, la: -0.9, ly: 0.86, lr: 0.56, sq: 0.08 } }, { f: 17, e: 'io', p: { twist: -1.05 } }, end(30)]),
  // Up on tiptoe, asking the sky for something.
  star: track(READY, [{ f: 10, p: { py: -0.16, lean: 0.3, ...low, la: 0.9, ly: 0.3, lr: 0.36, eye: 0.4, sq: -0.08 } }, { f: 24, e: 'io', p: { py: 0.06, lean: -0.3, hx: -0.5, twist: 0, hy: 0, ga: -0.9, gy: 0.98, gr: 0.36, ba: -0.9, be: 1.1, la: 0.8, ly: 1.12, lr: 0.36, eye: 0.8, sq: 0.1, ear: 0.4 } }, { f: 46, e: 'io', p: { lean: -0.38, py: 0.08, ly: 1.18 } }, { f: 51, e: 'in', p: { py: -0.18, lean: 0.4, hx: -0.1, ga: -0.6, gy: 0.5, ba: -0.4, be: 0.3, la: 0.4, ly: 0.5, lr: 0.5, sq: -0.12 } }, end(72)]),
};
const TOTAL: Record<SpellId, number> = { purr: 28, flame: 28, frost: 26, thunder: 12, gale: 30, star: 72 };
/** Frost has a long wait here. In the story it costs a boss nothing for 5 seconds; on one man alone that is a fight in which he hardly moves. */
const COOL: Partial<Record<SpellId, number>> = { frost: F(18), gale: F(10), purr: F(7) };
/** Cheaper than the story's, and a hit does not stop it: he hits too often for a heal that fragile. */
const PURR = { mana: 20, heal: 55, blurb: 'Heals over time, even while you fight.' };
export const POWERS = Object.fromEntries(SPELL_IDS.map((id) => [id, { id, name: SPELLS[id].name, blurb: id === 'purr' ? PURR.blurb : SPELLS[id].blurb, mana: id === 'purr' ? PURR.mana : SPELLS[id].mana, cooldown: COOL[id] ?? F(SPELLS[id].cooldown), cast: F(SPELLS[id].cast), total: TOTAL[id], keys: KEYS[id] }])) as Record<SpellId, Power>;
/** Healing first: it is the one you need in a hurry. */
export const POWER_IDS: readonly SpellId[] = ['purr', 'flame', 'frost', 'thunder', 'gale', 'star'];
/** One swing of the story's sword is worth 10. Here it is 8, and so is everything measured by it. */
const D = 8;
/** Then every spell that hurts is worth this much more, so that casting is a real choice next to the blade. */
const M = 2 * D;
export const EFFECT = {
  purr: { heal: PURR.heal, time: F(MAGIC.purr.time) },
  flame: { radius: MAGIC.flame.radius, damage: MAGIC.flame.mult * M, burn: { time: F(MAGIC.burn.time), every: F(MAGIC.burn.tick), damage: MAGIC.burn.mult * M } },
  /** He never freezes in the middle of a string: that would take away the thing the whole fight is about. He freezes when he stops. */
  frost: { reach: MAGIC.frost.reach, arc: MAGIC.frost.arcDeg, damage: MAGIC.frost.mult * M, freeze: F(MAGIC.freeze.bigTime), chill: F(MAGIC.chill.time), slow: MAGIC.chill.scale, shatter: MAGIC.shatter.mult },
  thunder: { range: MAGIC.thunder.range, speed: MAGIC.thunder.speed / 60, damage: MAGIC.thunder.mult * M, near: 1.25, high: 0.85, least: 8 },
  gale: { time: F(MAGIC.gale.time), every: F(MAGIC.gale.tick), damage: MAGIC.gale.mult * M, behind: 2.6, pull: 1.5 / 60, radius: 4, fire: { time: F(MAGIC.tornado.time), damage: MAGIC.tornado.mult * M } },
  star: { fall: F(MAGIC.star.fall), radius: MAGIC.star.radius, damage: MAGIC.star.mult * M },
} as const;

/** Flicker, the moth. She helps with a pinch of dust, and she is never in the way. */
export type Trick = 'dazzle' | 'veil' | 'lift';
export const TRICK_IDS: readonly Trick[] = ['dazzle', 'veil', 'lift'];
export const TRICKS: Record<Trick, { name: string; blurb: string; cooldown: number; time: number }> = {
  dazzle: { name: 'Dazzle', blurb: 'Dust in his eyes. Stops whatever he is doing.', cooldown: F(35), time: 54 },
  veil: { name: 'Dust Veil', blurb: 'Your next dodge leaves a cat made of dust, and he goes for that.', cooldown: F(30), time: F(2.6) },
  lift: { name: 'Lift', blurb: 'He is too heavy to throw. He only loses his footing.', cooldown: F(35), time: 46 },
};
export const VEIL = F(8);
