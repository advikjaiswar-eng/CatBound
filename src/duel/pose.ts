import { lerp, type V3 } from '../core/math';

/**
 * One pose of one body, as plain numbers. The fight and the picture both read this, so a blade can only hurt what it is
 * drawn touching. Angles are radians. Around the body, 0 is straight ahead and positive is the fighter's own left.
 */
export const REST = {
  /** Hips, from where they stand. */ px: 0, py: 0, pz: 0,
  /** Chest: bend forward, turn left, tilt left. */ lean: 0, twist: 0, tip: 0,
  /** Head, on top of the chest. */ hx: 0, hy: 0,
  /** Right hand: direction round the body, height, distance out. */ ga: 0, gy: 0, gr: 0,
  /** Weapon: direction round, and up. Past a quarter turn up it points back over the shoulder. */ ba: 0, be: 0,
  /** 0 the flat faces the sky, 1 the flat faces sideways. */ edge: 0,
  /** Left hand, and how much of it is on the weapon. */ la: 0, ly: 0, lr: 0, two: 0,
  /** Where the feet want to be. */ flx: 0, flz: 0, frx: 0, frz: 0, /** Both feet off the ground, tucked. */ lift: 0,
  sq: 0, ear: 0, eye: 1,
};
export type Pose = typeof REST;
export type Channel = keyof Pose;
export const CHANNELS = Object.keys(REST) as Channel[];

export const mix = (out: Pose, a: Pose, b: Pose, k: number) => { for (const c of CHANNELS) out[c] = lerp(a[c], b[c], k); return out; };
export const set = (out: Pose, a: Pose) => Object.assign(out, a);

type Ease = 'lin' | 'out' | 'in' | 'io';
const EASE: Record<Ease, (k: number) => number> = {
  lin: (k) => k,
  /** Snap: nearly all of it in the first third. */ out: (k) => 1 - (1 - k) ** 3,
  in: (k) => k * k,
  io: (k) => k * k * (3 - 2 * k),
};
/** Reach this pose on frame `f`. Anything not mentioned stays as it was in the key before. */
export interface Key { f: number; e?: Ease; p: Partial<Pose> }
export interface Track { f: number; e: (k: number) => number; p: Pose }
export const track = (base: Pose, keys: Key[]): Track[] => { let p = base; return keys.map((k) => { p = { ...p, ...k.p }; return { f: k.f, e: EASE[k.e ?? 'out'], p }; }); };

/** The pose on frame `f`, coming from wherever the body was when the move began. */
export function sample(out: Pose, t: Track[], f: number, from: Pose): Pose {
  let a = from, at = 0;
  for (const k of t) { if (f < k.f) return mix(out, a, k.p, k.e((f - at) / (k.f - at))); a = k.p; at = k.f; }
  return set(out, a);
}

export interface Place { x: number; z: number; yaw: number; /** Off the floor. */ y?: number }
/** From the body's own space to the world. */
export const toWorld = (out: V3, at: Place, x: number, y: number, z: number): V3 => { const s = Math.sin(at.yaw), c = Math.cos(at.yaw); out.x = at.x + c * x + s * z; out.y = (at.y ?? 0) + y; out.z = at.z - s * x + c * z; return out; };
/** The point `d` metres along the weapon from the hand. */
/** `left`: along the claw on the other paw, which always mirrors the right one. */
export const onBlade = (out: V3, at: Place, p: Pose, d: number, left = false): V3 => { const flat = Math.cos(p.be) * d; if (left) return toWorld(out, at, p.px + Math.sin(p.la) * p.lr - Math.sin(p.ba) * flat, p.py + p.ly + Math.sin(p.be) * d, p.pz + Math.cos(p.la) * p.lr + Math.cos(p.ba) * flat); return toWorld(out, at, p.px + Math.sin(p.ga) * p.gr + Math.sin(p.ba) * flat, p.py + p.gy + Math.sin(p.be) * d, p.pz + Math.cos(p.ga) * p.gr + Math.cos(p.ba) * flat); };

/** Shortest distance between a segment and an upright line. */
export function toPost(a: V3, b: V3, x: number, z: number, lo: number, hi: number): number {
  let best = 1e9;
  // Twelve samples along the weapon: 10 cm apart on the longest one, and each is measured exactly.
  for (let i = 0; i <= 12; i++) { const k = i / 12, px = lerp(a.x, b.x, k), py = lerp(a.y, b.y, k), pz = lerp(a.z, b.z, k), dy = py < lo ? lo - py : py > hi ? py - hi : 0; best = Math.min(best, Math.hypot(px - x, pz - z, dy)); }
  return best;
}
