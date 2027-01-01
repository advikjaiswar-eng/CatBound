import { clamp, lerp, smooth } from '../core/math';
import { valueNoise as vn } from '../world/terrain';

/** Seconds. Black water, dawn, the lamp behind them, what is under them, the storm, him, the wave, two paws, nothing, sand, the dune, the Queen, the name. */
export const T = { dawn: 5, rise: 16, under: 25, storm: 31.5, cliff: 41, lamps: 42.6, each: 0.84, bow: 50.3, wave: 52.4, drown: 56.2, still: 58.8, wake: 61.2, stir: 64, stand: 66.6, climb: 69, away: 74.6, calm: 86.4, title: 87.6, end: 94.5 } as const;
/** When the sky opens. Never two within a second of each other, and the light is in one part of the cloud and not on the whole picture. */
export const BOLTS = [34.2, 36.9, 39.2, 41.8, 52.9] as const;
export const LAMPS = 9;
/** Out of the harbour and away from the rock, which is behind them. In metres; the boat goes along +z. */
export const ROCK = { x: -34, z: -400, high: 118 }, CLIFF = { x: 28, z: 150, high: 24 }, STATUE = { x: 235, z: -60, high: 290 }, CREST = { z: 17, up: 6.2 };
export type Place = 'sea' | 'cliff' | 'deep' | 'sand';
export type Cue = { cut: 'bolt' | 'boom' | 'gust' | 'creak' | 'cloth' | 'soil' | 'ember' | 'chime' | 'splat' | 'drip' | 'lint' | 'paper' | 'wings'; gain: number; rate?: number };
const CUES: readonly [number, Cue][] = [
  [8, { cut: 'creak', gain: 0.22, rate: 0.8 }], [11.6, { cut: 'paper', gain: 0.1, rate: 1.1 }], [14, { cut: 'creak', gain: 0.2, rate: 0.7 }], [20.5, { cut: 'creak', gain: 0.18, rate: 0.75 }], [26.4, { cut: 'boom', gain: 0.14, rate: 0.4 }], [29.6, { cut: 'creak', gain: 0.4, rate: 0.5 }], [31.8, { cut: 'gust', gain: 0.5, rate: 0.6 }], [35, { cut: 'gust', gain: 0.6, rate: 0.7 }],
  ...BOLTS.flatMap((t, i): [number, Cue][] => [[t + [1.1, 0.5, 0.3, 0.25, 0.1][i]!, { cut: 'bolt', gain: [0.3, 0.5, 0.6, 0.6, 0.7][i]!, rate: 0.55 }], [t + [1.2, 0.6, 0.4, 0.35, 0.2][i]!, { cut: 'boom', gain: [0.4, 0.55, 0.65, 0.5, 0.7][i]!, rate: 0.5 }]]),
  ...Array.from({ length: LAMPS }, (_, i): [number, Cue] => [T.lamps + i * T.each, { cut: 'ember', gain: 0.3 + 0.03 * i, rate: 0.8 }]), [T.bow + 0.3, { cut: 'cloth', gain: 0.3, rate: 0.6 }], [53.4, { cut: 'gust', gain: 0.8, rate: 0.45 }], [54.6, { cut: 'creak', gain: 0.6, rate: 0.5 }], [T.drown - 0.25, { cut: 'splat', gain: 0.9, rate: 0.45 }], [T.drown, { cut: 'boom', gain: 0.8, rate: 0.35 }],
  [T.stir + 0.2, { cut: 'soil', gain: 0.3, rate: 0.8 }], [T.stir + 0.9, { cut: 'cloth', gain: 0.4, rate: 0.8 }], [T.stand, { cut: 'soil', gain: 0.35 }], [T.stand + 0.5, { cut: 'cloth', gain: 0.35, rate: 0.7 }],
];

type Row = readonly [t: number, x: number, y: number, z: number, ax: number, ay: number, az: number, fov: number];
/** Beside the boat, in her own metres: she is at 0, 0 and the sea is at 0. */
const SEA: readonly Row[] = [
  [5, 3.5, 0.5, 8.2, 0.1, 0.75, 0, 32], [11, 2.7, 0.72, 5.6, 0, 0.95, -0.2, 35], [16, 2.3, 1.35, 5.0, -0.1, 1.05, -1.2, 40], [20, 2.2, 3.9, 9.6, -0.6, 3.5, -18, 52], [23, 2.3, 5.0, 12.2, -0.7, 4.6, -18, 54], [25, 2.1, 5.9, 12.6, -0.7, 4.3, -14, 52], [27.6, 1.6, 9.6, 6.2, 0, 0, 0.2, 46], [31, 0.9, 11.2, -3.4, 0, 0, 0.6, 46],
  [33.6, 2.5, 3.2, -6.6, 0.4, 1.5, 3, 47], [36, 2.1, 2.2, -5.9, 2.4, 2.2, 10, 46], [38.9, 1.9, 2.3, -5.4, 4.2, 4.0, 15, 5.4], [41, 1.9, 2.4, -5.2, 4.3, 4.6, 15, 4.2],
];
const WAVE: readonly Row[] = [[52.4, -3.1, 2.1, -5.9, 0.1, 1.1, 3, 46], [54.3, -3.0, 1.8, -5.6, 0.1, 1.7, 4, 48], [56.4, -2.8, 1.5, -5.2, 0.1, 3.4, 5, 54]];
/** Where he is standing is 0, 0. */
const EDGE: readonly Row[] = [[41, 2.7, 1.75, -2.9, -3, 1.55, 1.4, 40], [47, 2.4, 1.85, -2.6, -3, 1.6, 1.4, 38], [52.4, 1.95, 1.95, -2.1, -3, 1.5, 1.35, 36]];
/** Where he wakes is 0, 0, and heights are above the sand under the camera and under what it looks at. */
const SAND: readonly Row[] = [
  [61.2, 1.75, 0.3, 2.0, 0.12, 0.14, 0.52, 31], [64.5, 1.8, 0.4, 2.1, 0.1, 0.24, 0.45, 32], [67, 1.9, 0.8, 2.5, 0, 0.55, 0.1, 37], [69, 0.9, 1.15, -2.7, 0, 0.9, 1.6, 42], [71.5, -1.1, 1.2, -1.2, 0, 0.9, 6.2, 44], [74.6, -2.3, 1.3, 9.6, 0, 1.0, 16.4, 46],
];
/** And then back, and back. Real metres, all of them. */
const AWAY: readonly Row[] = [[74.6, 0, 0, 0, 0, 0, 0, 46], [77.5, -14, 16, -6, 12, 6, 12, 46], [80.5, -88, 42, -62, 60, 22, 0, 46], [84, -270, 88, -225, 105, 76, -25, 47], [87.6, -385, 108, -318, 112, 84, -30, 46], [94.5, -432, 116, -358, 112, 84, -30, 45]];
const Q = [0, 0, 0, 0, 0, 0, 0];
/** Through the points without stopping at them. */
function path(rows: readonly Row[], t: number) {
  const n = rows.length; let i = 0; while (i < n - 2 && t > rows[i + 1]![0]) i++; const a = rows[i]!, b = rows[i + 1]!, h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), p = rows[i - 1], q = rows[i + 2], u2 = u * u, u3 = u2 * u;
  for (let k = 1; k < 8; k++) { const d = (b[k]! - a[k]!) / h, l = p ? (a[k]! - p[k]!) / (a[0] - p[0]) : 0, r = q ? (q[k]! - b[k]!) / (q[0] - b[0]) : 0, flat = (x: number, y: number) => (x * y <= 0 ? 0 : (2 * x * y) / (x + y)), m0 = p ? flat(l, d) : 0, m1 = q ? flat(d, r) : 0; Q[k - 1] = (2 * u3 - 3 * u2 + 1) * a[k]! + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * b[k]! + (u3 - u2) * h * m1; }
  return Q;
}

/** The sand. One long slope to climb where he wakes, and the rest as far as anybody can see. */
export function dune(x: number, z: number) {
  const r = Math.hypot(x, z - 8), far = smooth(26, 90, r), a = vn(x * 0.0085 + 3, z * 0.013 + 9), b = vn(x * 0.021 + 30 + a * 1.6, z * 0.03 + 4), ridge = (v: number) => 1 - Math.abs(v * 2 - 1);
  const own = CREST.up * (z < CREST.z ? smooth(2.5, CREST.z, z) : 1 - 0.85 * smooth(CREST.z, CREST.z + 15, z) ** 0.8) * Math.exp(-((x / 42) ** 2));
  return own * (1 - smooth(50, 110, r)) + far * (ridge(a) ** 1.6 * 24 + ridge(b) ** 1.5 * 7 - 9) + 0.1 * (vn(x * 0.5, z * 0.35) - 0.5);
}

export interface Shot { place: Place; x: number; y: number; z: number; ax: number; ay: number; az: number; fov: number }
/** From the cut to black to the name of the next act. Runs on its own clock, asks nothing of the player, and knows nothing about drawing. */
export class Journey {
  t = 0; cues: Cue[] = []; private at = -1; /** Seconds since somebody had seen enough, or since it was over. */ private out = -1; /** The card is up, and waiting. */ card = false; done = false; private left = -1;
  readonly shot: Shot = { place: 'sea', x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 1, fov: 45 };
  constructor() { this.look(); }
  get place(): Place { const t = this.t; return t < T.cliff || t >= T.wave && t < T.drown ? 'sea' : t < T.wave ? 'cliff' : t < T.wake - 0.4 ? 'deep' : 'sand'; }
  /** How far along the boat has come, in metres. */ get along() { return this.t * 0.5 + 3 * smooth(T.storm, T.wave, this.t); }
  get storm() { return this.place === 'sand' ? 0 : smooth(T.storm - 1, T.storm + 6, this.t); }
  /** Brightness of the sky where it opened. Up in a twentieth of a second, down in half of one, with one flicker on the way. */
  get flash() { let k = 0; for (const b of BOLTS) { const u = this.t - b; if (u > 0 && u < 0.9) k = Math.max(k, smooth(0, 0.05, u) * Math.exp(-u * 5) * (1 - 0.5 * smooth(0.1, 0.14, u) * (1 - smooth(0.18, 0.24, u)))); } return k; }
  /** Which bolt that is. */ get bolt() { let n = 0; BOLTS.forEach((b, i) => { if (this.t >= b) n = i; }); return n; }
  /** How brightly the lamp of that number is burning. */ lamp(i: number) { const u = this.t - T.lamps - i * T.each; return u < 0 ? 0 : smooth(0, 0.5, u) * (1 + 0.5 * Math.exp(-u * 2.4)); }
  /** His head goes down. */ get bow() { return smooth(T.bow, T.bow + 1.5, this.t); }
  /** Metres from the boat to the top of the wave, and how high it is. */ get wall() { const u = clamp((this.t - T.wave) / (T.drown + 0.1 - T.wave), 0, 1); return { far: lerp(110, -4, u ** 1.5), high: 15 * smooth(0, 0.6, u) }; }
  /** Held, and then not: 0 together, 1 gone. */ get apart() { return smooth(T.drown + 1.15, T.drown + 2.5, this.t); }
  get wind() { return this.place === 'sand' ? 1 - smooth(T.calm - 1.6, T.calm, this.t) : 0.15 + 0.85 * this.storm; }
  /** What he is doing in the sand. */ get doing(): 'lie' | 'stir' | 'kneel' | 'stand' | 'walk' | 'top' { const t = this.t; return t < T.stir ? 'lie' : t < T.stir + 1.1 ? 'stir' : t < T.stand ? 'kneel' : t < T.climb - 0.6 ? 'stand' : t < T.away - 0.2 ? 'walk' : 'top'; }
  /** How far up the slope he is. */ get walked() { const t = clamp(this.t, T.climb - 0.6, T.away - 0.2), a = T.climb - 0.6, b = T.away - 0.2, u = (t - a) / (b - a); return CREST.z * (u + 0.12 * Math.sin(u * Math.PI * 2) / (Math.PI * 2)); }
  /** What can be heard, apart from music: how much sea, how much wind, how much boat. */
  get heard() { const t = this.t, p = this.place, gone = this.card ? 0 : 1, w = this.storm; if (p === 'sand') return { sea: 0, wind: 0.62 * this.wind * smooth(T.wake - 0.4, T.wake + 2.5, t) * gone, hull: 0 }; if (p === 'deep') return { sea: 0, wind: 0, hull: t < T.still ? 0.5 : 0 }; return { sea: gone * lerp(0.34, 0.75, w), wind: gone * (0.05 + 0.85 * w), hull: p === 'cliff' ? 0 : gone * 0.4 * smooth(T.dawn - 2, T.dawn + 2, t) }; }
  get dark() {
    const t = this.t; if (this.left >= 0) return 1; if (this.card) return 1; if (this.out >= 0) return Math.max(this.picture(t), smooth(0, 0.5, this.out)); return this.picture(t);
  }
  private picture(t: number) { return Math.max(1 - smooth(T.dawn, T.dawn + 2.6, t), smooth(T.cliff - 0.5, T.cliff - 0.05, t) * (1 - smooth(T.cliff + 0.05, T.cliff + 0.5, t)), smooth(T.wave - 0.45, T.wave - 0.05, t) * (1 - smooth(T.wave, T.wave + 0.5, t)), smooth(T.drown - 0.12, T.drown, t) * (1 - smooth(T.drown + 0.1, T.drown + 0.5, t)), smooth(T.still - 0.5, T.still, t) * (1 - smooth(T.wake, T.wake + 1.4, t)), smooth(T.end - 1.3, T.end - 0.1, t)); }
  get title() { return this.out < 0 && this.t > T.title && this.t < T.end - 0.9; }
  /** Seen enough. */ skip() { if (this.out < 0 && !this.card) this.out = 0; }
  /** Back to the islands. */ go() { if (this.card && this.left < 0) this.left = 0; }
  update(dt: number) {
    this.cues = []; if (this.done) return; if (this.card) { if (this.left >= 0 && (this.left += dt) > 0.45) this.done = true; return; }
    if (this.out >= 0) { this.out += dt; if (this.out > 0.7) this.card = true; } const was = this.at; this.t = Math.min(T.end, this.t + dt); this.at = this.t; if (this.out < 0) this.cues = CUES.filter(([s]) => s > was && s <= this.t).map(([, c]) => c); if (this.t >= T.end) this.card = true; this.look();
  }
  private look() {
    const t = this.t, s = this.shot, p = (s.place = this.place); const put = (q: number[], x: number, y: number, z: number, y2 = y) => { s.x = q[0]! + x; s.y = q[1]! + y; s.z = q[2]! + z; s.ax = q[3]! + x; s.ay = q[4]! + y2; s.az = q[5]! + z; s.fov = q[6]!; };
    if (p === 'sea') { put(path(t < T.cliff ? SEA : WAVE, t), 0, 0, this.along); const k = smooth(36.9, 38.6, t); if (k > 0 && t < T.cliff) { s.ax = lerp(s.ax, CLIFF.x, k); s.ay = lerp(s.ay, CLIFF.high + 0.7, k); s.az = lerp(s.az, CLIFF.z - 5, k); } } else if (p === 'cliff') put(path(EDGE, t), CLIFF.x, CLIFF.high, CLIFF.z); else if (p === 'deep') { s.x = 0; s.y = 0; s.z = 1.5 - 0.05 * (t - T.drown); s.ax = s.ay = s.az = 0; s.fov = 40; }
    else { const q = path(SAND, t); put(q, 0, dune(q[0]!, q[2]!), 0, dune(q[3]!, q[5]!)); if (t > T.away) { const a = { ...s }, k = smooth(T.away, T.away + 3.4, t), b = path(AWAY, t), m = (u: number, v: number) => lerp(u, v, k); s.x = m(a.x, b[0]!); s.y = m(a.y, b[1]!); s.z = m(a.z, b[2]!); s.ax = m(a.ax, b[3]!); s.ay = m(a.ay, b[4]!); s.az = m(a.az, b[5]!); s.fov = m(a.fov, b[6]!); } s.y = Math.max(s.y, dune(s.x, s.z) + 0.2); }
  }
}

/** Height of the sea, here and in the shader: the same five waves, so that whatever floats is on the water and not near it. */
export const SWELL = [[0.021, 0.05, 0.62, 0.55], [-0.06, 0.071, 0.9, 0.3], [0.16, 0.11, 1.35, 0.13], [-0.09, 0.27, 1.75, 0.08], [0.41, 0.19, 2.3, 0.035]] as const;
export const sea = (x: number, z: number, t: number, storm: number, wall: { far: number; high: number }, along: number) => { let h = 0; for (const [a, b, w, k] of SWELL) h += k * Math.sin(a * x + b * z + w * t); return h * lerp(0.2, 1.9, storm) + ridge(z - along, wall); };
export const ridge = (d: number, w: { far: number; high: number }) => { const u = d - w.far; return w.high * Math.exp(-((u / (u < 0 ? 7 : 26)) ** 2)); };
