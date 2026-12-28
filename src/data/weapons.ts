/** Data for one swing. Times are measured from the start of the move. */
export interface AttackMove {
  duration: number;
  hitStart: number;
  hitEnd: number;
  /** Earliest moment the next light attack may begin. */
  comboAt: number;
  /** Earliest moment movement input may end the recovery. */
  moveCancelAt: number;
  /** Combo multiplier; the weapon's `power` scales it further. */
  mult: number;
  reach: number;
  arcDeg: number;
  lunge: number;
  knockback: number;
  stagger: number;
  heavy: boolean;
  /** Strikes spread evenly over the active window. `mult` is the total. */
  hits?: number;
  /** Shockwave this far ahead of the hero, in place of an arc. */
  area?: { radius: number; ahead: number };
  shot?: ShotDef;
  /** Presentation only: blade path in radians around the hero. */
  swing: { plane: 'flat' | 'over' | 'thrust'; from: number; to: number; tilt: number; spin: boolean };
}

export interface ShotDef { speed: number; range: number; radius: number; splash: number; pierce: boolean; homing: number }

export interface SlamMove {
  hang: number; fallSpeed: number; recover: number;
  mult: number; radius: number; knockback: number; stagger: number;
}

export type WeaponId = 'sword' | 'claws' | 'hammer' | 'staff';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  blurb: string;
  power: number;
  manaPerHit: number;
  /** Crit chance gained per hit, spent on the next crit. */
  critBuild: number;
  /** Shots that connect sooner than this deal `closeScale` damage. */
  closeRange: number;
  closeScale: number;
  assistRange: number;
  assistDeg: number;
  light: readonly [AttackMove, AttackMove, AttackMove];
  heavy: AttackMove;
  slam: SlamMove;
}
export const WEAPON_IDS: readonly WeaponId[] = ['sword', 'claws', 'hammer', 'staff'];

const bolt: ShotDef = { speed: 25, range: 19, radius: 0.35, splash: 0, pierce: false, homing: 3 };
const melee = { closeRange: 0, closeScale: 1, assistRange: 3, assistDeg: 60 };

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  sword: {
    id: 'sword', name: 'Overcompensator', blurb: 'Balanced. Wide swings and a big finish.',
    power: 1, manaPerHit: 8, critBuild: 0, ...melee,
    light: [
      {
        duration: 0.4, hitStart: 0.15, hitEnd: 0.22, comboAt: 0.26, moveCancelAt: 0.3,
        mult: 1, reach: 2.3, arcDeg: 130, lunge: 0.9, knockback: 3, stagger: 10, heavy: false,
        swing: { plane: 'flat', from: -2.2, to: 1.7, tilt: 0.25, spin: false },
      },
      {
        duration: 0.4, hitStart: 0.15, hitEnd: 0.22, comboAt: 0.26, moveCancelAt: 0.3,
        mult: 1, reach: 2.3, arcDeg: 130, lunge: 0.9, knockback: 3, stagger: 10, heavy: false,
        swing: { plane: 'flat', from: 2, to: -1.8, tilt: -0.2, spin: false },
      },
      {
        duration: 0.56, hitStart: 0.19, hitEnd: 0.29, comboAt: 0.44, moveCancelAt: 0.44,
        mult: 1.6, reach: 2.7, arcDeg: 200, lunge: 1.4, knockback: 11, stagger: 22, heavy: false,
        swing: { plane: 'flat', from: -2.4, to: 4.2, tilt: 0.05, spin: true },
      },
    ],
    heavy: {
      duration: 0.62, hitStart: 0.1, hitEnd: 0.18, comboAt: 0.46, moveCancelAt: 0.46,
      mult: 2.5, reach: 3, arcDeg: 110, lunge: 1.6, knockback: 9, stagger: 60, heavy: true,
      swing: { plane: 'over', from: -1, to: 2, tilt: 0, spin: false },
    },
    slam: { hang: 0.08, fallSpeed: 28, recover: 0.32, mult: 1.4, radius: 3, knockback: 7, stagger: 28 },
  },

  claws: {
    id: 'claws', name: 'Bad Manners', blurb: 'Fast, light hits. Every scratch raises your critical chance.',
    power: 0.66, manaPerHit: 5, critBuild: 0.06, ...melee,
    light: [
      {
        duration: 0.27, hitStart: 0.142, hitEnd: 0.18, comboAt: 0.185, moveCancelAt: 0.21,
        mult: 1, reach: 1.6, arcDeg: 110, lunge: 1.2, knockback: 1.2, stagger: 6, heavy: false,
        swing: { plane: 'flat', from: -1.7, to: 1.3, tilt: 0.5, spin: false },
      },
      {
        duration: 0.27, hitStart: 0.142, hitEnd: 0.18, comboAt: 0.185, moveCancelAt: 0.21,
        mult: 1, reach: 1.6, arcDeg: 110, lunge: 1.2, knockback: 1.2, stagger: 6, heavy: false,
        swing: { plane: 'flat', from: 1.7, to: -1.3, tilt: 0.5, spin: false },
      },
      {
        duration: 0.36, hitStart: 0.142, hitEnd: 0.25, comboAt: 0.27, moveCancelAt: 0.29,
        mult: 1.6, reach: 1.9, arcDeg: 170, lunge: 1.6, knockback: 7, stagger: 14, heavy: false, hits: 2,
        swing: { plane: 'flat', from: -2.4, to: 4.2, tilt: 0.1, spin: true },
      },
    ],
    heavy: {
      duration: 0.66, hitStart: 0.08, hitEnd: 0.42, comboAt: 0.48, moveCancelAt: 0.48,
      mult: 2.5, reach: 2.1, arcDeg: 150, lunge: 3.2, knockback: 3, stagger: 45, heavy: true, hits: 5,
      swing: { plane: 'flat', from: -2.4, to: 10.4, tilt: 0.15, spin: true },
    },
    slam: { hang: 0.05, fallSpeed: 32, recover: 0.22, mult: 1.4, radius: 2.4, knockback: 5, stagger: 18 },
  },

  hammer: {
    id: 'hammer', name: 'Loud Opinion', blurb: 'Slow, wide and rude. Staggers almost anything.',
    power: 1.75, manaPerHit: 13, critBuild: 0, ...melee,
    light: [
      {
        duration: 0.68, hitStart: 0.3, hitEnd: 0.39, comboAt: 0.47, moveCancelAt: 0.52,
        mult: 1, reach: 2.5, arcDeg: 170, lunge: 1, knockback: 6, stagger: 26, heavy: false,
        swing: { plane: 'flat', from: -2.3, to: 1.8, tilt: 0.1, spin: false },
      },
      {
        duration: 0.68, hitStart: 0.3, hitEnd: 0.39, comboAt: 0.47, moveCancelAt: 0.52,
        mult: 1, reach: 2.5, arcDeg: 170, lunge: 1, knockback: 6, stagger: 26, heavy: false,
        swing: { plane: 'flat', from: 2.2, to: -1.9, tilt: 0.1, spin: false },
      },
      {
        duration: 0.84, hitStart: 0.36, hitEnd: 0.42, comboAt: 0.64, moveCancelAt: 0.66,
        mult: 1.6, reach: 0, arcDeg: 0, lunge: 0.8, knockback: 12, stagger: 45, heavy: false, area: { radius: 2.9, ahead: 1.5 },
        swing: { plane: 'over', from: -1.1, to: 1.95, tilt: 0, spin: false },
      },
    ],
    heavy: {
      duration: 0.92, hitStart: 0.16, hitEnd: 0.24, comboAt: 0.72, moveCancelAt: 0.72,
      mult: 2.5, reach: 0, arcDeg: 0, lunge: 1.2, knockback: 13, stagger: 110, heavy: true, area: { radius: 4.2, ahead: 1.7 },
      swing: { plane: 'over', from: -1.3, to: 2, tilt: 0, spin: false },
    },
    slam: { hang: 0.12, fallSpeed: 32, recover: 0.45, mult: 1.4, radius: 4, knockback: 11, stagger: 60 },
  },

  staff: {
    id: 'staff', name: 'Fetch Quest', blurb: 'Seeking sparks from a distance. Feeble up close.',
    power: 0.8, manaPerHit: 6, critBuild: 0, closeRange: 3.2, closeScale: 0.45, assistRange: 17, assistDeg: 40,
    light: [
      {
        duration: 0.4, hitStart: 0.15, hitEnd: 0.18, comboAt: 0.27, moveCancelAt: 0.24,
        mult: 1, reach: 0, arcDeg: 0, lunge: 0, knockback: 2.5, stagger: 8, heavy: false, shot: bolt,
        swing: { plane: 'thrust', from: -0.8, to: 0.35, tilt: 0, spin: false },
      },
      {
        duration: 0.4, hitStart: 0.15, hitEnd: 0.18, comboAt: 0.27, moveCancelAt: 0.24,
        mult: 1, reach: 0, arcDeg: 0, lunge: 0, knockback: 2.5, stagger: 8, heavy: false, shot: bolt,
        swing: { plane: 'thrust', from: 0.8, to: -0.35, tilt: 0, spin: false },
      },
      {
        duration: 0.58, hitStart: 0.2, hitEnd: 0.24, comboAt: 0.44, moveCancelAt: 0.4,
        mult: 1.6, reach: 0, arcDeg: 0, lunge: 0, knockback: 10, stagger: 18, heavy: false, shot: { ...bolt, radius: 0.55, splash: 1.8 },
        swing: { plane: 'thrust', from: -1.4, to: 0, tilt: 0, spin: false },
      },
    ],
    heavy: {
      duration: 0.7, hitStart: 0.12, hitEnd: 0.16, comboAt: 0.52, moveCancelAt: 0.5,
      mult: 2.5, reach: 0, arcDeg: 0, lunge: 0, knockback: 9, stagger: 60, heavy: true, shot: { speed: 17, range: 20, radius: 0.85, splash: 0, pierce: true, homing: 1 },
      swing: { plane: 'over', from: -1, to: 1.4, tilt: 0, spin: false },
    },
    slam: { hang: 0.08, fallSpeed: 26, recover: 0.34, mult: 1.4, radius: 3.2, knockback: 9, stagger: 20 },
  },
};
