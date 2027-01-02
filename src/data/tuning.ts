import { TELL } from '../duel/cues';
import { WICK } from '../duel/wick';
/** Every gameplay number lives in src/data. Units: metres, seconds, radians unless noted. */

export const SIM = {
  step: 1 / 60,
  /** Longest real frame the loop will try to catch up on. */
  maxFrame: 0.1,
} as const;

export const MOVE = {
  runSpeed: 8,
  gallopSpeed: 14,
  accelTime: 0.12,
  stopTime: 0.1,
  airControl: 0.6,
  jumpHeight: 2.2,
  /** Time to reach the apex; gravity is derived from this and jumpHeight. */
  jumpRise: 0.36,
  fallGravityScale: 1.5,
  maxFall: 32,
  coyote: 0.1,
  jumpBuffer: 0.12,
  turnRate: 22,
  gallopTurnRate: 9,
  capsuleRadius: 0.35,
  capsuleHalf: 0.25,
  skin: 0.02,
  maxSlopeDeg: 50,
  snap: 0.35,
  stepHeight: 0.35,
} as const;

export const DODGE = {
  duration: 0.45,
  distance: 5,
  iframeStart: 0.05,
  iframeEnd: 0.3,
  /** Perfect-dodge window, measured from iframeStart. */
  perfectWindow: 0.15,
  /** Measured from the START of the roll, so 0.15 s after the roll ends. */
  cooldown: 0.6,
  buffer: 0.15,
  /** 0 = constant speed; higher = faster start, slower finish. */
  frontLoad: 0.4,
  slowScale: 0.3,
  slowTime: 0.6,
} as const;

/** The Snuffer's numbers, in seconds: it is the same parry with every weapon and against everyone. */
export const PARRY = {
  /** First try, and then for mashing. */ windows: [WICK.parry.windows[0] / 60, WICK.parry.windows[1] / 60, WICK.parry.windows[2] / 60],
  sharp: WICK.parry.sharp / 60, guard: WICK.parry.guard / 60, recover: WICK.parry.recover / 60, total: WICK.parry.total / 60, again: WICK.parry.again / 60,
  /** Free to do something else this soon after a good one. */ free: 6 / 60, buffer: 0.1,
  /** The colour and the sound come this long before the blow. */ tell: TELL / 60, mana: { clean: 4, sharp: 10 },
} as const;

export const ATTACK = {
  buffer: 0.15,
  /** A press held this long becomes a charge. Must be below every light move's hitStart. */
  holdThreshold: 0.14,
  chargeTime: 0.6,
  chargeMoveScale: 0.3,
  comboReset: 0.5,
  steerRange: 3,
  steerAngleDeg: 60,
  turnRate: 18,
} as const;

export const HIT = {
  stopLight: 0.04,
  stopHeavy: 0.09,
  stopCrit: 0.12,
  stopHurt: 0.07,
  critMult: 1.8,
  /** Shake trauma, 0-1. Displacement scales with trauma squared. */
  shakeLight: 0.22,
  shakeHeavy: 0.45,
  shakeCrit: 0.5,
  shakeHurt: 0.5,
} as const;

export const HERO = {
  maxHp: 100,
  attack: 10,
  critChance: 0.08,
  hurtTime: 0.25,
  hurtKnock: 7,
  mercy: 0.6,
  regenDelay: 4,
  regenPerSec: 9,
  respawnTime: 2.2,
  radius: 0.35,
} as const;

export const AI = {
  maxMelee: 2,
  maxRanged: 1,
  /** Minimum gap between two enemies being allowed to attack. */
  ticketGap: 0.45,
  ticketTimeout: 3,
  alertTime: 0.5,
  packAlertRadius: 11,
  staggerTime: 1.1,
  shieldBreakStagger: 2,
  flinchTime: 0.16,
  deathTime: 0.45,
  knockDrag: 9,
  poiseRecover: 12,
  followThrough: 0.2,
  /** Being this high above the ground clears ground-level attacks. */
  jumpClear: 1,
  combatLinger: 2,
} as const;

export const LOCK = {
  range: 18,
  breakRange: 24,
  switchCooldown: 0.35,
} as const;

export const CAMERA = {
  fov: 58,
  gallopFov: 68,
  distance: 6.2,
  minDistance: 1.1,
  groupExtra: 2.2,
  groupCount: 3,
  gallopExtra: 1.2,
  pivotHeight: 1.25,
  pitchMin: -0.35,
  pitchMax: 1.25,
  startPitch: 0.32,
  lockPitch: 0.46,
  lockExtra: 0.7,
  pivotDamp: 16,
  pivotDampY: 9,
  lockDamp: 7,
  /** Pull in instantly on collision, ease back out at this rate. */
  returnDamp: 3.5,
  probeRadius: 0.28,
  groundClearance: 0.4,
  heroFadeStart: 2,
  mouseSens: 0.0024,
  stickSens: 3.1,
  shakeOffset: 0.42,
  shakeRoll: 0.05,
  traumaDecay: 1.9,
} as const;
