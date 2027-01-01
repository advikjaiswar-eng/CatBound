import { damp, smooth } from '../core/math';

/** Everything a cat or a moth can do in a scene. Named for what it looks like, not what it means. */
export const EMOTES = ['none', 'nod', 'shake', 'hop', 'cheer', 'dance', 'laugh', 'sad', 'cover', 'point', 'shrug', 'lean', 'startle', 'sit', 'bow', 'think', 'angry', 'wave', 'tilt', 'lick', 'look', 'away', 'proud', 'offer', 'read', 'give', 'up', 'down', 'catch', 'kneel', 'shiver', 'curl', 'sprawl', 'prone', 'clutch', 'stern', 'reach', 'sweep', 'hammer', 'haul', 'row', 'seaward', 'climb', 'brace', 'write', 'jars', 'wring', 'sign', 'hide', 'forge', 'quench', 'grind', 'stitch', 'dye', 'drizzle', 'tune', 'roll', 'buff', 'carve', 'wrap', 'puff', 'pour', 'sift', 'daub', 'knead', 'knot', 'trim', 'fiddle'] as const;
export type Emote = (typeof EMOTES)[number];

/** These stay until something else happens. The rest finish by themselves after so many seconds. */
const LASTS: Partial<Record<Emote, number>> = { nod: 0.8, shake: 1, hop: 0.85, laugh: 1.6, point: 1.7, shrug: 1.3, startle: 1.1, bow: 1.7, angry: 1.5, wave: 1.5, tilt: 1.4, lick: 1.9, look: 1.5, catch: 2.2, stern: 2.4 };

type V3 = [number, number, number];
export interface Pose {
  /** Off the ground, and towards or away from whoever is being spoken to. */
  y: number; z: number; x: number; crouch: number; pitch: number; twist: number; roll: number;
  hx: number; hy: number; hz: number; ear: number; eye: number; mouth: number; sit: number; lie: number; /** How far a tool is swung up and forward from hanging, in radians. */ tool: number;
  L: V3; R: V3; wL: number; wR: number; tail: number; /** On a wall by all four paws, and how far through a reach. */ hang: number; grip: number; /** How hard, for the few things that are done by degrees. */ work: number;
}
const rest = (): Pose => ({ y: 0, z: 0, x: 0, crouch: 0, pitch: 0, twist: 0, roll: 0, hx: 0, hy: 0, hz: 0, ear: 0, eye: 1, mouth: 0, sit: 0, lie: 0, tool: 0, L: [0.28, 0.45, 0.1], R: [-0.28, 0.45, 0.1], wL: 0, wR: 0, tail: 0, hang: 0, grip: 0, work: 0 });
const dip = (t: number, a: number, len: number) => (t > a && t < a + len ? Math.sin(((t - a) / len) * Math.PI) : 0);
const inOut = (t: number, len: number, edge = 0.18) => smooth(0, edge, t) * (1 - smooth(len - edge * 1.6, len, t));

/** What each gesture asks for at time `t`. Hands are in the body's own space: X is the cat's left, Z is forward. */
function strike(e: Emote, t: number, q: Pose) {
  const L = (x: number, y: number, z: number) => { q.L[0] = x; q.L[1] = y; q.L[2] = z; q.wL = 1; }, R = (x: number, y: number, z: number) => { q.R[0] = -x; q.R[1] = y; q.R[2] = z; q.wR = 1; };
  const both = (x: number, y: number, z: number) => { L(x, y, z); R(x, y, z); }, len = LASTS[e] ?? 1e9, k = inOut(t, len);
  switch (e) {
    case 'nod': q.hx = 0.46 * dip(t, 0, 0.32) + 0.3 * dip(t, 0.36, 0.34); break;
    case 'shake': q.hy = 0.5 * Math.sin(t * 13) * k; q.ear = -0.25 * k; q.eye = 0.8; break;
    case 'hop': q.y = 0.26 * Math.max(dip(t, 0.04, 0.34), 0.7 * dip(t, 0.42, 0.3)); q.crouch = 0.09 * dip(t, 0.32, 0.12); both(0.36, 0.86, 0.14); q.ear = 0.3; q.tail = 0.7; break;
    case 'cheer': q.y = 0.12 * Math.abs(Math.sin(t * 6.2)); both(0.34, 1.04 + 0.06 * Math.sin(t * 12.4), 0.1); q.hx = -0.25; q.tail = 0.9; break;
    case 'dance': { const b = t * 5.4; q.y = 0.07 * Math.abs(Math.sin(b)); q.twist = 0.35 * Math.sin(b); q.roll = 0.12 * Math.sin(b); q.hz = -0.2 * Math.sin(b); L(0.36, 0.66 + 0.24 * Math.sin(b), 0.2); R(0.36, 0.66 - 0.24 * Math.sin(b), 0.2); q.tail = 0.8; break; }
    case 'laugh': q.pitch = -0.14 * k; q.hx = -0.32 * k; q.y = 0.035 * Math.abs(Math.sin(t * 15)) * k; q.eye = 1 - 0.86 * k; L(0.1, 0.5, 0.28); q.mouth = 0.6 * Math.abs(Math.sin(t * 15)) * k; break;
    case 'sad': q.pitch = 0.17; q.hx = 0.38; q.ear = -0.5; q.eye = 0.62; q.crouch = 0.03; both(0.2, 0.32, 0.12); q.tail = -0.7; break;
    case 'cover': q.pitch = 0.2; q.hx = 0.3; q.ear = -0.6; q.eye = 0.1; both(0.1, 0.9, 0.3); q.tail = -0.8; break;
    case 'point': L(0.12, 0.76, 0.52); q.pitch = 0.1 * k; q.twist = -0.22 * k; q.eye = 1.05; break;
    case 'shrug': both(0.46, 0.68, 0.2); q.hz = 0.26 * k; q.y = 0.02 * k; q.hx = -0.1 * k; break;
    case 'lean': q.pitch = 0.3; q.z = 0.12; q.twist = 0.25; q.hx = -0.12; L(0.13, 0.86, 0.32); q.ear = 0.15; break;
    case 'startle': { const j = dip(t, 0, 0.26), after = 1 - smooth(0.6, 1.1, t); q.y = 0.2 * j; q.z = -0.2 * smooth(0, 0.18, t) * after; q.pitch = -0.2 * after; both(0.4, 0.84, 0.2); q.ear = 0.5; q.eye = 1.25; q.tail = 1.2; break; }
    case 'sit': q.sit = 1; q.crouch = 0.23; q.pitch = 0.05; both(0.17, 0.3, 0.3); break;
    case 'bow': q.pitch = 0.85 * k; q.hx = 0.1 * k; L(0.06, 0.6, 0.24); break;
    case 'think': L(0.07, 0.83, 0.31); q.hz = 0.17; q.hx = -0.1; q.hy = 0.28; q.eye = 0.85; break;
    case 'angry': q.pitch = 0.2 * k; q.z = 0.1 * k; L(0.28, 0.8 + 0.08 * Math.sin(t * 19), 0.36); q.ear = -0.45; q.eye = 0.68; q.tail = 0.9; break;
    case 'stern': q.pitch = 0.07; q.hx = 0.12; q.ear = -0.3; q.eye = 0.62; break;
    case 'wave': L(0.42 + 0.1 * Math.sin(t * 13), 1.05, 0.12); q.hz = -0.14 * k; break;
    case 'tilt': q.hz = 0.44 * k; q.hx = -0.08 * k; q.ear = 0.3 * k; q.eye = 1.08; break;
    case 'lick': L(0.12 + 0.05 * Math.sin(t * 9), 0.98 + 0.1 * Math.sin(t * 9), 0.24); q.hz = -0.3 * k; q.hx = 0.24 * k; q.eye = 0.12; break;
    // Turned right round, one arm out.
    case 'seaward': q.twist = 2.75 * smooth(0, 0.7, t); { const a = q.twist, x = -0.24, z = 0.62; R(-(x * Math.cos(a) + z * Math.sin(a)), 0.96, z * Math.cos(a) - x * Math.sin(a)); L(-0.26 * Math.cos(a), 0.45, 0.26 * Math.sin(a)); } q.hx = -0.08; q.ear = 0.1; break;
    case 'look': q.hy = 0.95 * k; q.twist = 0.2 * k; break;
    case 'away': q.hy = -0.75; q.twist = -0.42; q.hx = 0.16; q.ear = -0.15; q.eye = 0.8; break;
    case 'proud': both(0.3, 0.5, 0.05); q.pitch = -0.12; q.hx = -0.12; q.tail = 0.5; break;
    case 'offer': both(0.11, 0.62, 0.46); q.pitch = 0.1; q.hx = 0.12; break;
    // Something made of paper, held where it can be read, or held out to somebody.
    case 'read': both(0.13, 0.66, 0.36); q.pitch = 0.05; q.hx = 0.34 + 0.05 * Math.sin(t * 1.1); q.hy = 0.05 * Math.sin(t * 0.7); q.eye = 0.9; break;
    case 'give': both(0.12, 0.68, 0.5); q.pitch = 0.12; q.hx = 0.08; break;
    case 'reach': L(0.08, 0.72, 0.56); q.pitch = 0.2; q.z = 0.1; break;
    case 'up': q.hx = -0.58; q.pitch = -0.1; q.ear = 0.15; q.eye = 1.15; break;
    case 'down': q.hx = 0.46; q.pitch = 0.08; break;
    case 'catch': q.hx = -0.5 * k; L(0.13, 0.98, 0.34); q.eye = 1.1; break;
    case 'kneel': q.crouch = 0.2; q.pitch = 0.34; q.hx = 0.24; q.sit = 0.35; both(0.2, 0.26, 0.26); q.ear = -0.3; break;
    case 'shiver': q.x = 0.012 * Math.sin(t * 61); q.pitch = 0.12; both(0.05, 0.58, 0.25); q.ear = -0.35; q.tail = -0.8; break;
    case 'curl': q.sit = 1; q.crouch = 0.27; q.pitch = 0.62; q.hx = 0.35; q.eye = 0.08; both(0.1, 0.34, 0.34); q.ear = -0.3; q.y = 0.008 * Math.sin(t * 1.9); break;
    case 'sprawl': q.lie = 1; q.eye = 0.12; q.ear = -0.4; break;
    // On his face, one arm out in front of him.
    case 'prone': q.lie = -1; q.eye = 0.06; q.ear = -0.5; q.hz = 0.5; q.hx = -0.1; break;
    // Holding something shut at the neck.
    case 'clutch': L(0.07, 0.6, 0.27); R(0.09, 0.55, 0.26); q.ear = -0.15; break;
    case 'hide': q.crouch = 0.2; q.sit = 0.5; q.pitch = 0.3; both(0.09, 0.86, 0.3); q.eye = 0.1; break;
    // --- things they do when nobody is looking ---
    case 'sweep': { const b = Math.sin(t * 3.1) * (t % 7 < 5 ? 1 : 0.1); R(0.24 - 0.2 * b, 0.62 + 0.05 * Math.abs(b), 0.36); q.twist = 0.2 * b; q.hx = 0.1; q.hy = -0.15 * b; break; }
    case 'hammer': { const c = t % 1.35, up = smooth(0, 0.62, c) * (1 - smooth(0.66, 0.78, c)), rest = t % 9 > 6.4; if (rest) { L(0.12, 0.96, 0.24); q.hx = -0.1; break; } R(0.24, 0.5 + 0.52 * up, 0.3 - 0.12 * up); q.pitch = 0.16 - 0.16 * up; q.hx = 0.18; q.y = -0.012 * dip(c, 0.74, 0.12); break; }
    // For somebody who has asked for it: both eyes on the work, and the whole back in it.
    case 'forge': { const c = t % 0.95, up = smooth(0.04, 0.46, c) * (1 - smooth(0.5, 0.64, c)), hit = dip(c, 0.62, 0.16); R(0.16 + 0.1 * up, 0.63 + 0.42 * up, 0.3 - 0.16 * up); L(0.17, 0.54, 0.46); q.tool = -1.42 - 1.25 * up; q.pitch = 0.24 - 0.3 * up + 0.05 * hit; q.twist = -0.16 * up; q.hx = 0.24 + 0.1 * up; q.y = -0.02 * hit; q.ear = -0.2 * hit; q.eye = 1 - 0.35 * hit; break; }
    case 'quench': { const g = smooth(0.1, 0.5, t) * (1 - smooth(1.35, 1.8, t)); L(0.17 + 0.24 * g, 0.54 - 0.12 * g, 0.46 - 0.12 * g); q.twist = 0.5 * g; q.pitch = 0.1 + 0.2 * g; q.hx = 0.25; q.eye = 1 - 0.4 * g; q.ear = -0.3 * g; break; }
    case 'grind': { const a = (t / 1.15) * Math.PI * 2; q.x = 0.025 * Math.sin(a); q.pitch = 0.2 + 0.07 * Math.cos(a); q.roll = 0.05 * Math.sin(a); q.hx = 0.32; q.hz = 0.06 * Math.sin(a * 0.5); both(0.08, 0.5, 0.3); break; }
    case 'stitch': { const c = (t % 1.3) / 1.3, a = smooth(0.1, 0.5, c) * (1 - smooth(0.6, 0.95, c)); L(0.11, 0.55, 0.44); R(0.06 + 0.3 * a, 0.57 + 0.3 * a, 0.44 - 0.1 * a); q.hx = 0.36 - 0.1 * a; q.hz = 0.1 * a; q.pitch = 0.16; break; }
    // Every trade has its own paws. Each goes round and round until it is told to stop.
    case 'dye': { const c = (t % 2) / 2, up = smooth(0.08, 0.42, c) * (1 - smooth(0.66, 0.92, c)), w = 0.03 * Math.sin(t * 15) * up; L(0.06 + w, 0.5 + 0.46 * up, 0.46); R(0.06 - w, 0.5 + 0.4 * up, 0.46); q.pitch = 0.3 - 0.26 * up; q.hx = 0.3 - 0.5 * up; q.hz = 0.1 * up; break; }
    case 'drizzle': { const a = t * 2.1; L(0.14, 0.54, 0.4); R(0.01 + 0.05 * Math.sin(a), 0.76 + 0.07 * Math.sin(a * 0.5), 0.42 + 0.04 * Math.cos(a)); q.hx = 0.3; q.hz = -0.16 + 0.08 * Math.sin(a * 0.5); q.pitch = 0.16; q.eye = 1.05; break; }
    case 'tune': { const c = t % 4.6, in_ = c < 3.5 ? 1 : 0, tw = Math.floor(t * 5) % 4 ? 0 : 1; L(0.07, 0.57, 0.42); R(0.01 + 0.03 * tw, 0.6 + 0.02 * tw, 0.42); q.pitch = 0.12 + 0.26 * in_; q.hx = 0.1 + 0.26 * in_; q.hz = in_ ? 0.06 : 0.34; q.ear = in_ ? 0 : 0.35; q.eye = in_ ? 0.72 : 0.9; break; }
    case 'roll': { const a = Math.sin(t * 4.4), f = 0.5 + 0.5 * a; both(0.21, 0.58 - 0.03 * f, 0.3 + 0.2 * f); q.pitch = 0.12 + 0.2 * f; q.z = 0.05 * f; q.hx = 0.24; break; }
    case 'buff': { const a = t * 8.5; L(0.07, 0.6, 0.42); R(0.03 + 0.06 * Math.cos(a), 0.6 + 0.035 * Math.sin(a), 0.43); q.twist = 0.05 * Math.sin(a * 0.5); q.pitch = 0.2; q.hx = 0.24; q.hz = 0.12; q.eye = 0.75; break; }
    case 'carve': { const c = (t % 1.25) / 1.25, s = smooth(0.12, 0.6, c) * (1 - smooth(0.68, 0.98, c)); L(0.1, 0.57, 0.48); R(0.03, 0.68 - 0.09 * s, 0.24 + 0.22 * s); q.pitch = 0.14 + 0.1 * s; q.hx = 0.3; q.twist = -0.1 + 0.16 * s; if (t % 7 > 5.9) { q.hx = 0.12; q.mouth = 0.35; q.eye = 0.5; } break; }
    case 'wrap': { const a = t * 5.2; L(0.1, 0.58 + 0.08 * Math.sin(a), 0.42 + 0.05 * Math.cos(a)); R(0.06, 0.58 - 0.08 * Math.sin(a), 0.42 - 0.05 * Math.cos(a)); q.x = 0.018 * Math.sin(a); q.roll = 0.05 * Math.sin(a * 0.5); q.pitch = 0.2 + 0.04 * Math.cos(a); q.hx = 0.34; break; }
    case 'puff': { const c = t % 2.6, blow = smooth(0.5, 0.8, c) * (1 - smooth(1.9, 2.3, c)); L(0.02, 0.86 - 0.04 * blow, 0.36); R(0, 0.74, 0.5); q.pitch = 0.02 + 0.14 * blow; q.hx = 0.1 + 0.08 * blow; q.mouth = 0.22 * blow; q.eye = 1 - 0.45 * blow; q.ear = -0.25 * blow; q.twist = 0.06 * Math.sin(t * 3); break; }
    case 'pour': { const c = (t % 3.2) / 3.2, up = smooth(0.06, 0.32, c) * (1 - smooth(0.74, 0.94, c)); R(0.08, 0.6 + 0.42 * up, 0.4); L(0.1, 0.55, 0.42); q.hx = 0.32 - 0.16 * up; q.pitch = 0.14 - 0.1 * up; q.hz = -0.12 * up; q.tail = 0.4 * up; break; }
    case 'sift': { const c = t % 4.2, shake = c < 2.6 ? 1 : 0, x = 0.045 * Math.sin(t * 19) * shake; if (shake) { L(0.17 + x, 0.62, 0.42); R(0.17 - x, 0.62, 0.42); q.pitch = 0.16; q.hx = 0.3; q.x = x * 0.25; } else { L(0.15, 0.58, 0.4); R(0.05, 0.94, 0.34); q.hx = -0.06; q.hz = 0.26; q.eye = 0.7; } break; }
    case 'daub': { const c = t % 3.9, on = c < 2.7 ? 1 : 0, d = on * Math.max(0, Math.sin(t * 9)); L(0.13, 0.56, 0.42); if (on) { R(0.02 + 0.05 * Math.sin(t * 1.7), 0.66 - 0.05 * d, 0.4 + 0.05 * d); q.pitch = 0.24; q.hx = 0.24; } else { R(0.24, 0.78, 0.26); q.pitch = -0.1; q.hz = 0.4; q.hx = 0.1; q.eye = 0.6; } break; }
    case 'knead': { const c = (t % 1.1) / 1.1, f = smooth(0.1, 0.45, c) * (1 - smooth(0.55, 0.95, c)); L(0.08, 0.6 - 0.07 * f, 0.28 + 0.2 * f); R(0.08, 0.6 - 0.07 * f, 0.28 + 0.2 * f); q.pitch = 0.1 + 0.28 * f; q.z = 0.06 * f; q.y = 0.025 * (1 - f); q.hx = 0.24 - 0.08 * f; q.roll = 0.05 * Math.sin((Math.floor(t / 1.1) % 2 ? 1 : -1) * f); break; }
    case 'knot': { const c = (t % 1.7) / 1.7, p = smooth(0.5, 0.72, c) * (1 - smooth(0.86, 1, c)), a = c * 12; L(0.05 + 0.24 * p, 0.6 + 0.04 * Math.sin(a) * (1 - p), 0.42 - 0.06 * p); R(0.05 + 0.24 * p, 0.6 - 0.04 * Math.sin(a) * (1 - p), 0.42 - 0.06 * p); q.pitch = 0.22 - 0.14 * p; q.hx = 0.34 - 0.12 * p; q.ear = -0.15 * p; break; }
    case 'trim': { const a = t * 6; L(0.07, 0.6, 0.42); R(0.04 + 0.05 * Math.sin(a), 0.66 + 0.05 * Math.cos(a), 0.42); q.pitch = 0.16; q.hx = 0.22; q.hy = 0.1 * Math.sin(t * 0.9); q.hz = 0.14 * Math.sin(t * 0.7); break; }
    case 'fiddle': { const a = Math.sin(t * 5.2); L(0.24, 0.84, 0.3); R(-0.02 + 0.2 * (0.5 + 0.5 * a), 0.72 - 0.06 * a, 0.34); q.hz = 0.3; q.hx = 0.14; q.twist = 0.14 + 0.07 * a; q.roll = 0.04 * Math.sin(t * 2.6); q.y = 0.014 * Math.abs(Math.sin(t * 2.6)); q.eye = 0.35; q.tail = 0.5; break; }
    case 'haul': { const c = (t % 1.9) / 1.9, a = Math.sin(c * Math.PI * 2); L(0.12, 0.6 + 0.1 * a, 0.34 + 0.1 * a); R(0.12, 0.6 - 0.1 * a, 0.34 - 0.1 * a); q.pitch = 0.1 - 0.08 * a; q.twist = 0.1 * a; q.hy = t % 8 > 6 ? 0.8 : 0; break; }
    // `t` is how many strokes have been pulled, not seconds.
    case 'row': { const a = (t % 1) * Math.PI * 2, k = q.work, z = 0.36 - 0.13 * Math.cos(a) * k, y = 0.62 + 0.075 * Math.sin(a) * k; q.sit = 1; q.crouch = 0.12; both(0.27, y, z); q.pitch = 0.08 + (0.1 - 0.15 * Math.cos(a)) * k; q.hx = -0.06 - 0.06 * k * Math.cos(a); q.ear = 0.1; break; }
    // The same: `t` counts reaches.
    case 'climb': q.hang = 1; q.grip = t; q.crouch = 0.05 + 0.13 * q.work; q.pitch = 0.16 + 0.14 * q.work; q.hx = -0.42 + 0.55 * q.work; q.ear = -0.5 * q.work; q.eye = 1 - 0.55 * q.work; q.tail = 0.3; break;
    case 'brace': q.crouch = 0.22; q.pitch = 0.42; both(0.3, 0.34, 0.34); q.hx = 0.05; q.ear = -0.7; q.eye = 0.4; break;
    case 'write': R(0.02 + 0.05 * Math.sin(t * 8) * (t % 5 < 3.4 ? 1 : 0), 0.62, 0.36); q.hx = t % 5 < 3.4 ? 0.32 : -0.12; break;
    case 'jars': { const c = t % 4.4; L(0.2, 0.52 + 0.24 * smooth(0.2, 0.9, c) * (1 - smooth(1.8, 2.4, c)), 0.36); q.twist = 0.26 * Math.sin(t * 1.43); q.hx = 0.14; q.hz = 0.12 * Math.sin(t * 0.9); break; }
    case 'wring': { const a = 0.03 * Math.sin(t * 6); L(0.04 + a, 0.58, 0.28); R(0.04 - a, 0.55, 0.28); q.hy = t % 6 < 2.6 ? 0.7 : -0.1; q.ear = -0.2; break; }
    case 'sign': q.y = 0.09 * Math.abs(Math.sin(t * 5)) * (t % 6 < 2.4 ? 1 : 0); L(0.34, 0.66 + 0.16 * Math.sin(t * 5) * (t % 6 < 2.4 ? 1 : 0), 0.1); q.tail = 0.6; break;
  }
}

/** Four ways to hold a paw while making a point. */
const BEATS: V3[] = [[0.3, 0.66, 0.36], [0.22, 0.58, 0.42], [0.4, 0.62, 0.26], [0.16, 0.72, 0.36]];

/** One performer. Ask it to do something, say when it is talking, and read the pose. */
export class Acting {
  emote: Emote = 'none'; t = 0; mind = 0; readonly pose = rest(); talking = false;
  private readonly q = rest(); private voice = 0; private beat = 0; private beatT = 0; private seed: number;
  constructor(seed = 0) { this.seed = seed; }
  play(e: Emote) { if (e === this.emote && !LASTS[e]) return; this.emote = e; this.t = 0; }
  get idle() { return this.emote === 'none'; }

  update(dt: number) {
    const q = this.q, p = this.pose; Object.assign(q, rest(), { L: q.L, R: q.R }); q.wL = q.wR = 0; q.work = this.mind;
    this.t += dt; if (this.t > (LASTS[this.emote] ?? 1e9)) this.emote = 'none';
    if (this.emote !== 'none') strike(this.emote, this.t, q);
    if (this.talking) {
      this.voice += dt; this.beatT -= dt; if (this.beatT < 0) { this.beatT = 0.55 + ((this.seed * 7.3 + this.voice * 3.1) % 1) * 0.9; this.beat = (this.beat + 1 + Math.floor((this.seed + this.voice) % 2)) % 5; }
      // Uneven, because words are.
      const v = this.voice, s = Math.max(0, Math.sin(v * 17 + this.seed) * 0.6 + Math.sin(v * 27.3) * 0.5) * (Math.sin(v * 3.7 + this.seed) > -0.75 ? 1 : 0);
      q.mouth = Math.max(q.mouth, s); q.hx += 0.07 * s - 0.02; q.hy += 0.09 * Math.sin(v * 2.3 + this.seed); q.hz += 0.06 * Math.sin(v * 1.7); q.pitch += 0.03 * Math.sin(v * 2.9);
      if (!q.wL && this.beat < 4) { const b = BEATS[this.beat]!; q.L[0] = b[0]; q.L[1] = b[1] + 0.05 * s; q.L[2] = b[2]; q.wL = 0.85; }
    }
    const k = damp(17, dt), slow = damp(9, dt), at = (a: number, b: number, f = k) => a + (b - a) * f;
    for (const c of ['y', 'x', 'z', 'crouch', 'pitch', 'twist', 'roll', 'hx', 'hy', 'hz', 'ear', 'eye'] as const) p[c] = at(p[c], q[c]);
    p.tool = at(p.tool, q.tool, damp(26, dt)); p.mouth = at(p.mouth, q.mouth, damp(34, dt)); p.wL = at(p.wL, q.wL, slow * 1.2 > 1 ? 1 : slow * 1.2); p.wR = at(p.wR, q.wR, slow); p.sit = at(p.sit, q.sit, slow); p.lie = at(p.lie, q.lie); p.hang = at(p.hang, q.hang, damp(14, dt)); p.grip = q.grip; p.work = q.work; p.tail = at(p.tail, q.tail, slow);
    for (let i = 0; i < 3; i++) { p.L[i] = at(p.L[i]!, q.L[i]!, damp(13, dt)); p.R[i] = at(p.R[i]!, q.R[i]!, damp(13, dt)); }
  }
  /** Be there already, for the first frame of a shot. */
  snap() { for (let i = 0; i < 40; i++) this.update(0.02); }
}

/** What a face does with a sentence when the script does not say. */
export function readLine(text: string, k: number): Emote {
  if (/\.\.\.|…/.test(text)) return k % 2 ? 'look' : 'sad';
  if (/!/.test(text)) return (['hop', 'point', 'cheer', 'startle'] as const)[k % 3]!;
  if (/\?/.test(text)) return (['tilt', 'shrug', 'think'] as const)[k % 3]!;
  if (/^(no|not|never)\b/i.test(text)) return 'shake';
  if (/^(yes|aye|good|right)\b/i.test(text)) return 'nod';
  return 'none';
}
