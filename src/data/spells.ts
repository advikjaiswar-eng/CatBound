export type SpellId = 'flame' | 'frost' | 'thunder' | 'purr' | 'gale' | 'star';
export const SPELL_IDS: readonly SpellId[] = ['flame', 'frost', 'thunder', 'purr', 'gale', 'star'];

export interface SpellDef {
  id: SpellId; name: string; blurb: string; color: number;
  mana: number; cooldown: number;
  /** Seconds before it goes off; dodging out before then costs nothing. */
  cast: number; recover: number;
}

export const SPELLS: Record<SpellId, SpellDef> = {
  flame: { id: 'flame', name: 'Flame Ring', blurb: 'Burns everything around you.', color: 0xff8a3c, mana: 30, cooldown: 4, cast: 0.18, recover: 0.2 },
  frost: { id: 'frost', name: 'Frost Paw', blurb: 'A cone that slows, then freezes. Heavy hits shatter the frozen.', color: 0x7fe0ff, mana: 25, cooldown: 5, cast: 0.16, recover: 0.2 },
  thunder: { id: 'thunder', name: 'Thunder Pounce', blurb: 'Leap to a target. Lightning jumps to its friends.', color: 0xffe45c, mana: 30, cooldown: 5, cast: 0.1, recover: 0.16 },
  purr: { id: 'purr', name: 'Healing Purr', blurb: 'Heals over time. Being hit stops the purring.', color: 0x8ff0a0, mana: 35, cooldown: 12, cast: 0.25, recover: 0.1 },
  gale: { id: 'gale', name: 'Gale Tail', blurb: 'Pulls enemies together. Burning ones make it a fire tornado.', color: 0xc9f5e4, mana: 30, cooldown: 7, cast: 0.2, recover: 0.2 },
  star: { id: 'star', name: 'Star Fall', blurb: 'Slow, huge, and worth the wait.', color: 0xffc9f0, mana: 80, cooldown: 22, cast: 0.85, recover: 0.35 },
};

export const MANA = {
  max: 100, start: 60,
  /** Slow trickle outside combat, up to this much. Beyond it, mana must be earned by hitting things. */
  restCap: 45, restPerSec: 6,
  buffer: 0.2,
} as const;

export const MAGIC = {
  flame: { radius: 4.6, mult: 1.4, knockback: 5, stagger: 18 },
  burn: { time: 4, tick: 0.5, mult: 0.22 },
  frost: { reach: 6.5, arcDeg: 85, mult: 0.9, knockback: 1, stagger: 8 },
  chill: { time: 4.5, scale: 0.45, freezeAfter: 0.8 },
  freeze: { time: 2.6, bigTime: 1.5, bigMass: 2 },
  shatter: { mult: 2, radius: 3.8, splash: 1.5, knockback: 9, stagger: 40 },
  thunder: { range: 13, freeDash: 6, speed: 44, maxTime: 0.36, mult: 2, knockback: 4, stagger: 45, chains: 3, chainRange: 6.5, chainMult: 1 },
  purr: { time: 3, heal: 45 },
  gale: { radius: 7.5, ahead: 2.2, time: 1.7, pull: 9, tick: 0.3, mult: 0.18, throwOut: 8 },
  tornado: { time: 3, mult: 0.55, radius: 8.5 },
  star: { range: 15, ahead: 6, fall: 1.1, radius: 5.5, mult: 8, knockback: 15, stagger: 200 },
} as const;
export type Loadout = [SpellId, SpellId, SpellId, SpellId];
export const DEFAULT_LOADOUT: Loadout = ['flame', 'frost', 'thunder', 'gale'];
