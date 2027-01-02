/** What upgrades change, as numbers the simulation multiplies by. At these values the game plays exactly as it did before there were any. */
export interface Perks {
  /** Charged swings. */ heavy: number; /** Seconds to charge, times this. */ charge: number; /** Added to the chance of a critical hit. */ crit: number;
  /** Damage taken. */ guard: number; /** Seconds between rolls. */ roll: number; /** Running. */ run: number; /** Once per fight, a blow that should have been the last is not. */ ninth: boolean;
  /** Spell damage. */ spell: number; /** Seconds until a spell is ready. */ cool: number; /** Most mana held. */ mana: number; /** Mana from each hit. */ sip: number; /** Health from a purr. */ purr: number;
  /** How far Flicker's dust reaches. */ dust: number; /** How long her dust cat lasts. */ cat: number;
  // Blade: slam damage and reach, swing reach, the third swing, stagger, the staff up close (added), elites, seconds a combo waits (added), big swings that burn, and critical damage.
  slam: number; drum: number; reach: number; third: number; stagger: number; close: number; big: number; combo: number; alight: boolean; bright: number;
  // Coat and pantry: seconds of grace (added), being pushed, the first hit of a fight, a purr that carries on, healing by itself, health for each enemy, a crust once a fight, health for a perfect dodge, mana at rest and how fast, and mana off a purr.
  mercy: number; steady: number; first: number; calm: boolean; mend: number; crumbs: number; crust: number; nimble: number; brew: number; steep: number; purrcost: number;
  // Paws: galloping, how far a roll goes, walking while charging, and the perfect dodge: how long there is to do it, and how long it slows things (both added).
  gallop: number; tuck: number; stride: number; window: number; slow: number;
  // Magic: reach of the flame ring, seconds of burning, seconds of ice, more jumps for lightning, seconds of gale, its pull, and how wide the star lands.
  flame: number; burn: number; freeze: number; chains: number; gale: number; pull: number; star: number;
  // Flicker: seconds of dazzle and lift, damage in the air (all added), a dust cat that sneezes, and seconds off her wait for a perfect dodge.
  dazzle: number; lift: number; aloft: number; sneeze: boolean; song: number;
  // Won from the five old things, and kept: marbles underfoot after a perfect dodge, health for a sharp parry, a thread on whoever throws something, a slam that drags them in, and an early parry that costs nothing.
  marbles: boolean; clapper: number; loose: boolean; plug: boolean; lid: boolean;
}
export const PLAIN: Readonly<Perks> = { heavy: 1, charge: 1, crit: 0, guard: 1, roll: 1, run: 1, ninth: false, spell: 1, cool: 1, mana: 0, sip: 1, purr: 1, dust: 1, cat: 1,
  slam: 1, drum: 1, reach: 1, third: 1, stagger: 1, close: 0, big: 1, combo: 0, alight: false, bright: 1, mercy: 0, steady: 1, first: 1, calm: false, mend: 1, crumbs: 0, crust: 0, nimble: 0, brew: 0, steep: 1, purrcost: 0,
  gallop: 1, tuck: 1, stride: 1, window: 0, slow: 0, flame: 1, burn: 0, freeze: 0, chains: 0, gale: 0, pull: 1, star: 1, dazzle: 0, lift: 0, aloft: 0, sneeze: false, song: 0, marbles: false, clapper: 0, loose: false, plug: false, lid: false };
