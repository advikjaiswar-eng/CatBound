/** What upgrades change, as numbers the simulation multiplies by. At these values the game plays exactly as it did before there were any. */
export interface Perks {
  /** Charged swings. */ heavy: number; /** Seconds to charge, times this. */ charge: number; /** Added to the chance of a critical hit. */ crit: number;
  /** Damage taken. */ guard: number; /** Seconds between rolls. */ roll: number; /** Running. */ run: number; /** Once per fight, a blow that should have been the last is not. */ ninth: boolean;
  /** Spell damage. */ spell: number; /** Seconds until a spell is ready. */ cool: number; /** Most mana held. */ mana: number; /** Mana from each hit. */ sip: number; /** Health from a purr. */ purr: number;
  /** How far Flicker's dust reaches. */ dust: number; /** How long her dust cat lasts. */ cat: number;
}
export const PLAIN: Readonly<Perks> = { heavy: 1, charge: 1, crit: 0, guard: 1, roll: 1, run: 1, ninth: false, spell: 1, cool: 1, mana: 0, sip: 1, purr: 1, dust: 1, cat: 1 };
