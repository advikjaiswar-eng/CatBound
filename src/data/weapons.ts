/** Data for one swing. Times are measured from the start of the move. */
export interface AttackMove {
  duration: number;
  hitStart: number;
  hitEnd: number;
  /** Earliest moment the next light attack may begin. */
  comboAt: number;
  /** Earliest moment movement input may end the recovery. */
  moveCancelAt: number;
  mult: number;
  reach: number;
  arcDeg: number;
  lunge: number;
  knockback: number;
  stagger: number;
  heavy: boolean;
  /** Presentation only: blade path in radians around the hero. */
  swing: { plane: 'flat' | 'over'; from: number; to: number; tilt: number; spin: boolean };
}

export interface SlamMove {
  hang: number;
  fallSpeed: number;
  recover: number;
  mult: number;
  radius: number;
  knockback: number;
  stagger: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  light: readonly [AttackMove, AttackMove, AttackMove];
  heavy: AttackMove;
  slam: SlamMove;
}

export type WeaponId = 'sword';

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  sword: {
    id: 'sword',
    name: 'Overcompensator',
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
};
