import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { craft, LAYER } from '../assets/craft';
import { clamp, lerp, Rng, smooth } from '../core/math';
import { Climb, LEDGES, PIECE, WALLS, type Wall } from '../story/climb';
import { Kit } from './kit';
import { FACE, faceR, MOUNT, onFace, smoothFace } from './mount';
import { valueNoise as vn } from './terrain';

/** The climbing face from close to. The rock is one surface: the shelves grow out of it, and the holds are broken out of it.
 *  Everything is asked for in the flat map the climb uses, `u` to the right and `v` up. */
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** How far a shelf stands out, and how far below it the rock starts to lean out to meet it. */
export const DEEP = LEDGES.map((l, i) => (l.w !== undefined ? 1.55 : i === 0 ? 4.2 : l.rest ? 2.5 : 1.75));
const LEAN = LEDGES.map((l, i) => (l.w !== undefined ? 2.2 : i === 0 ? 3 : DEEP[i]! * 1.25 + 0.3));
/** How much of a shelf there is at a place along it: all of it, going to nothing raggedly past each end. */
const along = (i: number, u: number, v: number) => { const l = LEDGES[i]!, j = 0.5 * (vn(v * 0.9 + i * 7, 3) - 0.5); return smooth(-0.95, -0.12, Math.min(u - l.u0 + j, l.u1 - u - j)); };
/** Rock that stands out under the shelves. `lift` asks as if from that much lower down, for a body that hangs under what its paws are on. */
export const bulge = (u: number, v: number, lift = 0) => {
  let b = 0; for (let i = 0; i < LEDGES.length; i++) { const l = LEDGES[i]!; if (u < l.u0 - 1.3 || u > l.u1 + 1.3) continue; const d = Climb.floor(l, u) - v; if (d < -0.001 - (lift ? 0.06 : 0) || d > LEAN[i]! + lift + 0.1) continue; b = Math.max(b, DEEP[i]! * along(i, u, v) * (1 - smooth(l.w !== undefined ? 0.65 : 0, LEAN[i]!, Math.max(0, d - lift)) ** 0.8)); } return b;
};
const inside = (w: Wall, u: number, v: number, m: number) => smooth(-m, 0.1, Math.min(u - w.u0, w.u1 - u)) * smooth(-m, 0.1, Math.min(v - w.v0, w.v1 - v));
const lane = (u: number, v: number, kind?: string) => { let q = 0; for (const w of WALLS) if ((!kind || w.kind === kind) && u > w.u0 - 1.2 && u < w.u1 + 1.2 && v > w.v0 - 1.2 && v < w.v1 + 1.2) q = Math.max(q, inside(w, u, v, 1)); return q; };
/** Where somebody lived with their back to it: flat enough to write on, or to put a chair against. */
const flat = (u: number, v: number) => Math.max(smooth(-1, 0, Math.min(u + 4.9, 3.3 - u)) * smooth(-0.8, 0, Math.min(v - 25, 29.9 - v)), smooth(-1, 0, Math.min(u + 4.6, -0.4 - u)) * smooth(-0.8, 0, Math.min(v - 71, 74.2 - v)));
/** Hundreds of years of wax, run down from the lamp: none below the third rest, and most of the rock near the top. */
const wax = (u: number, v: number) => { const own = lane(u, v, 'wax'), high = smooth(46, 104, v), run = vn(u * 0.42 + 30, v * 0.018) * 0.72 + vn(u * 1.5 + 8, v * 0.05) * 0.28; return Math.max(own, smooth(0.8 - 0.34 * high, 0.9 - 0.34 * high, run) * smooth(43, 52, v) * (1 - lane(u, v, 'rock') * 0.75) * (1 - flat(u, v))); };

interface Spot { r: number; wax: number; crack: number; tone: number }
/** The rock itself: beds lying one on another, split by upright joints into blocks that have shifted, each broken again. */
const cut = (a: number, u: number, v: number): Spot => {
  const calm = Math.max(lane(u, v) * 0.8, flat(u, v) * 0.96), W = wax(u, v), vv = v + 1.5 * (vn(u * 0.11 + 5, v * 0.05) - 0.5) + 0.05 * u;
  // Beds, thick and thin.
  const bed = Math.floor(vv / 1.62), fv = vv / 1.62 - bed, wide = 1.7 + 1.5 * hash(bed, 3), uu = u + hash(bed, 9) * 7 + 0.5 * (vn(v * 0.8, bed + 0.5) - 0.5), col = Math.floor(uu / wide), fu = uu / wide - col, h = hash(bed, col), h2 = hash(col + 40, bed), h3 = hash(bed + 90, col);
  const edge = Math.min(Math.min(fu, 1 - fu) * wide, Math.min(fv, 1 - fv) * 1.62);
  let out = (h - 0.5) * 1.05 + (fu - 0.5) * (h2 - 0.5) * 0.7 + (fv - 0.5) * (h3 - 0.66) * 0.75;
  // And each block into smaller ones.
  const sb = Math.floor(vv / 0.56 + h), sc = Math.floor(uu / 0.83 + hash(sb, 1)), gv = vv / 0.56 + h - sb, gu = uu / 0.83 + hash(sb, 1) - sc, fine = Math.min(Math.min(gu, 1 - gu) * 0.83, Math.min(gv, 1 - gv) * 0.56);
  out += (hash(sb, sc) - 0.5) * 0.3 + (gv - 0.5) * (hash(sc, sb) - 0.7) * 0.22;
  const gap = 1 - smooth(0.02, 0.17, edge), chip = (1 - smooth(0, 0.1, fine)) * (0.35 + 0.65 * hash(sb + 7, sc)); out -= 0.3 * gap + 0.08 * chip;
  out = lerp(out, out * 0.24, calm); out += 0.1 * (vn(u * 2.3, v * 2.3) - 0.5);
  // Wax lies over all that in folds, thick at the bottom of each run.
  const fold = 0.34 * vn(u * 1.9 + 3, v * 0.1) + 0.2 * vn(u * 4.6 + 9, v * 0.16) + 0.1 * vn(u * 9, v * 0.5);
  return { r: faceR(a, v) + bulge(u, v) + lerp(out, 0.06 + fold * 0.9 + out * 0.1, W) * (1 - 0.3 * clamp(bulge(u, v) / 2, 0, 1)), wax: W, crack: Math.max(gap, chip * 0.5) * (1 - W), tone: h };
};
/** How far out the rock really is, for paws. */
export const skin = (u: number, v: number) => { const a = u / smoothFace(v); return cut(a, u, v).r - faceR(a, v); };

export interface Grip { u: number; v: number; /** Off the smooth rock. */ out: number; kind: Wall['kind']; piece: string }

export class Crag {
  readonly root = new THREE.Group(); readonly grips: Grip[] = []; readonly pieces = new Map<string, { o: THREE.Group; n: THREE.Vector3 }>();
  private readonly mat = craft({ key: 'crag', fragment: 'diffuseColor.rgb *= 0.74 + 0.52 * grain(vCP * 0.21 + 1.7, normalize(vCN), 5.0);' }); private readonly at = new THREE.Vector3(); private readonly g = new Rng(19);
  constructor() {
    this.holds(); this.face(); const k = new Kit(new Rng(71)); this.shelves(k); this.lived(k); const m = new THREE.Mesh(k.done().solid, this.mat); m.castShadow = m.receiveShadow = true; this.root.add(m);
    this.root.position.set(MOUNT.x, 0, MOUNT.z); this.root.visible = false;
  }
  private put(u: number, v: number, out: number): { p: [number, number, number]; a: number } { const a = onFace(u, v, out, this.at); return { p: [this.at.x, this.at.y, this.at.z], a }; }

  // --- the rock ---
  private face() {
    const rows: { v: number; cap?: number }[] = [], flats = LEDGES.map((l, i) => ({ v: l.v, i, f: l.w === undefined })).filter((q) => q.f).sort((a, b) => a.v - b.v), vs = [...new Set(flats.map((f) => f.v))];
    for (let v = -3; v < 117.6; v += 0.19) if (!vs.some((q) => Math.abs(q - v) < 0.1)) rows.push({ v }); for (const v of vs) rows.push({ v: v - 0.002, cap: 1 }, { v: v + 0.002, cap: 2 }); rows.sort((a, b) => a.v - b.v);
    // Close together where somebody is going to put a paw, and far apart round the side.
    const SIDE = 20, MID = 142, cols = SIDE * 2 + MID + 1, edgeA = FACE * 1.05, M = rows.length, R = new Float32Array(cols * M), P = new Float32Array(cols * M * 3), N = new Float32Array(cols * M * 3), K = new Float32Array(cols * M * 3), F = new Float32Array(cols * M * 4);
    const dark = new THREE.Color(0x4a3c40), rock = [0x9c8478, 0x8a7470, 0xb0937c, 0x7c6a6c].map((q) => new THREE.Color(q)), worn = new THREE.Color(0xd8b894), ochre = new THREE.Color(0xc98a3a), moss = new THREE.Color(0x7c8450), cream = new THREE.Color(0xe8cfa0), honey = new THREE.Color(0xc89858), wet = new THREE.Color(0x4c4450), c = new THREE.Color();
    for (let j = 0; j < M; j++) {
      const v = rows[j]!.v, big = smoothFace(v), lo = -Math.min(10, 0.68 * big), hi = Math.min(14.6, 0.68 * big), end = edgeA * big;
      for (let i = 0; i < cols; i++) {
        const u = i < SIDE ? lerp(-end, lo, (i / SIDE) ** 0.8) : i >= SIDE + MID ? lerp(hi, end, ((i - SIDE - MID) / SIDE) ** 1.25) : lerp(lo, hi, (i - SIDE) / MID), a = u / big, q = cut(a, u, v), k = j * cols + i; R[k] = q.r; P[k * 3] = -Math.sin(a) * q.r; P[k * 3 + 1] = v; P[k * 3 + 2] = -Math.cos(a) * q.r;
        const L = lane(u, v), big1 = vn(u * 0.3 + 9, v * 0.22), sm = vn(u * 1.3, v * 1.3 + 4); c.copy(rock[Math.floor(q.tone * 3.99)]!).lerp(rock[0]!, 0.35).multiplyScalar(0.82 + 0.36 * sm);
        c.lerp(ochre, 0.62 * smooth(0.62, 0.8, vn(u * 0.55 + 50, v * 0.5)) * smooth(0.3, 0.7, sm) * (1 - smooth(70, 100, v))); c.lerp(moss, 0.5 * smooth(0.64, 0.82, vn(u * 0.4 + 11, v * 0.3 + 70)) * (1 - smooth(20, 62, v)));
        c.lerp(dark, 0.34 * smooth(0.5, 0.8, big1)); c.lerp(worn, L * 0.4 * smooth(0.3, 0.7, vn(u * 1.9 + 3, v * 1.7))); c.lerp(dark, 0.72 * q.crack);
        if (lane(u, v, 'loose') > 0.5) c.lerp(dark, 0.55);
        c.lerp(wet, 0.72 * smooth(3.4, 0.6, v + sm)); if (q.wax > 0.01) { const y = vn(u * 3, v * 0.12); c.lerp(tmp.copy(cream).lerp(honey, smooth(0.35, 0.75, y)).multiplyScalar(0.8 + 0.3 * vn(u * 7, v * 0.4)), q.wax); }
        K[k * 3] = c.r; K[k * 3 + 1] = c.g; K[k * 3 + 2] = c.b; F.set([LAYER.rock / 16, lerp(0.95, 0.46, q.wax), 0, lerp(1, 0.25, q.wax)], k * 4);
      }
    }
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), from = (v: THREE.Vector3, a: number, b: number) => v.set(P[b * 3]! - P[a * 3]!, P[b * 3 + 1]! - P[a * 3 + 1]!, P[b * 3 + 2]! - P[a * 3 + 2]!);
    for (let j = 0; j < M; j++) { const cap = rows[j]!.cap, d = j === 0 || cap === 2 ? j : j - 1, t = j === M - 1 || cap === 1 ? j : j + 1; for (let i = 0; i < cols; i++) { const k = j * cols + i; from(e1, j * cols + Math.max(0, i - 1), j * cols + Math.min(cols - 1, i + 1)); from(e2, d * cols + i, t * cols + i); e1.cross(e2).normalize(); if (e1.x * P[k * 3]! + e1.z * P[k * 3 + 2]! < 0) e1.negate(); N[k * 3] = e1.x; N[k * 3 + 1] = e1.y; N[k * 3 + 2] = e1.z; } }
    // In lengths, so that what is out of sight costs nothing.
    const LEN = 64; for (let s = 0; s < M - 1; s += LEN) {
      const e = Math.min(M - 1, s + LEN), idx: number[] = []; for (let j = s; j < e; j++) { if (rows[j]!.cap === 1) continue; for (let i = 0; i < cols - 1; i++) { const k = (j - s) * cols + i; idx.push(k, k + 1, k + cols, k + 1, k + cols + 1, k + cols); } }
      const g = new THREE.BufferGeometry(), part = (q: Float32Array, n: number) => new THREE.BufferAttribute(q.slice(s * cols * n, (e + 1) * cols * n), n); g.setAttribute('position', part(P, 3)); g.setAttribute('normal', part(N, 3)); g.setAttribute('color', part(K, 3)); g.setAttribute('_surf', part(F, 4)); g.setIndex(idx); const m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; this.root.add(m);
    }
    // The tops of the shelves.
    const pos: number[] = [], nor: number[] = [], col: number[] = [], sf: number[] = [], ix: number[] = []; LEDGES.forEach((l, n) => {
      if (l.w !== undefined) return; const S = 9, U = Math.ceil((l.u1 - l.u0 + 2) / 0.2), base = pos.length / 3, top = new THREE.Color(0xd8b898);
      for (let i = 0; i <= U; i++) { const u = l.u0 - 1 + (i / U) * (l.u1 - l.u0 + 2), a = u / smoothFace(l.v), r0 = cut(a, u, l.v + 0.004).r - 0.1, r1 = Math.max(r0, cut(a, u, l.v - 0.002).r);
        for (let s = 0; s <= S; s++) { const k = s / S, r = lerp(r0, r1, k), y = l.v + 0.05 * (vn(u * 1.7 + n, r * 1.7) - 0.5) - 0.1 * smooth(0.86, 1, k); pos.push(-Math.sin(a) * r, y, -Math.cos(a) * r); nor.push(-Math.sin(a) * 0.5 * smooth(0.8, 1, k) + 0.25 * (vn(u * 2, r * 2) - 0.5), 1, -Math.cos(a) * 0.5 * smooth(0.8, 1, k) + 0.25 * (vn(u * 2 + 5, r * 2) - 0.5)); const walk = smooth(0.25, 0.5, k) * (1 - smooth(0.7, 0.95, k)); c.copy(rock[1]!).lerp(top, 0.35 + 0.5 * walk).multiplyScalar(0.84 + 0.42 * vn(u * 1.4, r * 1.9) + 0.25 * (vn(u * 5, r * 5) - 0.5)).lerp(dark, 0.6 * (1 - smooth(0, 0.16, k))); if (l.v < 3) c.lerp(wet, 0.35); col.push(c.r, c.g, c.b); sf.push(LAYER.rock / 16, 0.95, 0, 1); if (i < U && s < S) { const q = base + i * (S + 1) + s; ix.push(q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2); } } }
    });
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('_surf', new THREE.Float32BufferAttribute(sf, 4)); g.setIndex(ix); g.normalizeNormals(); const m = new THREE.Mesh(g, this.mat); (m.material as THREE.Material).side = THREE.DoubleSide; m.castShadow = m.receiveShadow = true; this.root.add(m); }
  }

  // --- what paws go on: broken edges, scattered the way breaking scatters them, never in rows ---
  private holds() {
    const solid = new Kit(new Rng(72)), g = this.g, WAX = [0xe8cfa0, 0xdcbc86, 0xd6b27a]; const flake = (k: Kit, q: Grip, n: number) => {
      const o = this.put(q.u, q.v, q.out - 0.05);
      // A run of wax that set before it got to the bottom: the shoulder of it is what there is to hold.
      if (q.kind === 'wax') { const shelf = LEDGES.reduce((m, l) => (l.w === undefined && l.v < q.v && l.v > m ? l.v : m), -9), L = Math.max(0.12, Math.min(0.5 + g.next() * 1.3, q.v - shelf - 0.25)), r = 0.11 + g.next() * 0.07, w = (g.next() - 0.5) * 0.12, P = (x: number, y: number, z: number): [number, number, number] => { const e = this.put(q.u + x, q.v + y, skin(q.u + x, q.v + y) + z); return e.p; }; k.tube([P(0, 0.12, -0.16), P(0, 0.02, 0.0), P(w * 0.5, -L * 0.45, -0.03), P(w, -L, -0.02), P(w, -L - 0.09, -0.05)], (t) => r * (t < 0.12 ? 0.45 + 4.6 * t : t > 0.72 ? 0.62 + 0.14 * Math.sin((t - 0.72) * 9) : lerp(1, 0.62, (t - 0.12) / 0.6)) * (t > 0.97 ? 0.3 : 1), WAX[1 + n % 2]!, 'linen', { sides: 7, seg: 12, relief: 0.2 }); return; }
      // A flake: flush at the foot, standing away from the rock at the top, with a broken edge.
      const big = g.next() ** 2, W = 0.24 + 0.36 * big, H = 0.3 + g.next() * 0.35 + 0.4 * big, D = 0.14 + g.next() * 0.08, N = 6, p: number[] = [], ring = (i: number) => { const x = (i / N) * 2 - 1, j = () => (g.next() - 0.5) * 0.09, e = Math.sqrt(Math.max(0, 1 - 0.8 * x * x)), y = j(); return [[x * W, y + 0.02, -0.16], [x * W + j(), y, D * e + j() * 0.6], [x * W * 0.92 + j(), y - 0.34 * H + j(), D * 0.72 * e + j()], [x * W * 0.66 + j(), y - H * (0.75 + 0.5 * g.next()) * e, -0.1]]; }, rings = Array.from({ length: N + 1 }, (_, i) => ring(i)), quad = (A: number[], B: number[], C: number[], E: number[]) => p.push(...A, ...B, ...C, ...A, ...C, ...E);
      for (let i = 0; i < N; i++) for (let s = 0; s < 3; s++) quad(rings[i]![s]!, rings[i]![s + 1]!, rings[i + 1]![s + 1]!, rings[i + 1]![s]!); for (const [i, f] of [[0, 1], [N, 0]] as const) { const [A, B, C, E] = rings[i]! as [number[], number[], number[], number[]]; if (f) quad(A, E, C, B); else quad(A, B, C, E); }
      const f0 = new THREE.BufferGeometry(); f0.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const f = mergeVertices(f0, 0.004); f.computeVertexNormals(); k.add(f, q.kind === 'loose' ? [0x96654e, 0x845844][n % 2]! : [0xa88c78, 0x9c8478, 0xb0947e, 0x947c70][n % 4]!, 'rock', { p: o.p, r: [Math.atan((bulge(q.u, q.v + 0.1) - bulge(q.u, q.v - 0.5)) / 0.6), o.a + Math.PI + (g.next() - 0.5) * 0.3, (g.next() - 0.5) * 0.5] });
    };
    WALLS.forEach((w, n) => {
      const own: Grip[] = [], N = Math.ceil((w.v1 - w.v0) / PIECE); for (let tries = 0; tries < (w.u1 - w.u0 + 0.4) * (w.v1 - w.v0) * 30; tries++) { const u = lerp(w.u0 - 0.18, w.u1 + 0.18, g.next()), v = lerp(w.v0 + 0.1, w.v1 - 0.06, g.next()); if (own.some((q) => Math.hypot((q.u - u) * 0.9, (q.v - v) * 1.15) < (w.kind === 'wax' ? 0.5 : 0.56))) continue; const q: Grip = { u, v, out: skin(u, v) + 0.05, kind: w.kind, piece: w.kind === 'loose' ? `${n}:${clamp(Math.floor((v - w.v0) / PIECE), 0, N - 1)}` : '' }; if (LEDGES.some((l) => l.w === undefined && u > l.u0 - 0.3 && u < l.u1 + 0.3 && v - l.v > -0.14 && v - l.v < 0.3)) continue; own.push(q); }
      // A piece that can go: slabs already parted from the rock, with the dark showing round them.
      const kits = new Map<string, Kit>(); if (w.kind === 'loose') for (let p = 0; p < N; p++) { const k = new Kit(new Rng(300 + n * 20 + p)), lo = w.v0 + p * PIECE, hi = Math.min(w.v1, lo + PIECE); kits.set(`${n}:${p}`, k); let u = w.u0; while (u < w.u1 - 0.2) { const W = Math.min(w.u1 - u, 0.6 + g.next() * 0.9), split = lo + (hi - lo) * (0.35 + 0.3 * g.next()); for (const [a, b] of [[lo, split], [split, hi]] as const) { const s = this.put(u + W / 2, (a + b) / 2, skin(u + W / 2, (a + b) / 2) - 0.06 + g.next() * 0.1); k.box(W - 0.07, b - a - 0.07, 0.34, [0x8f6450, 0x7c5646, 0x9c7058][Math.floor(g.next() * 3)]!, 'rock', { p: s.p, r: [(g.next() - 0.5) * 0.14, s.a + (g.next() - 0.5) * 0.12, (g.next() - 0.5) * 0.12], wonk: 0.16 }); } u += W; } }
      own.forEach((q, i) => flake(q.piece ? kits.get(q.piece)! : solid, q, i)); this.grips.push(...own);
      for (const [key, k] of kits) { const o = new THREE.Group(), m = new THREE.Mesh(k.done().solid, this.mat), p = Number(key.split(':')[1]); m.castShadow = m.receiveShadow = true; o.add(m); this.root.add(o); const a = (w.u0 + w.u1) / 2 / smoothFace(w.v0 + p * PIECE); this.pieces.set(key, { o, n: new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)) }); }
    });
    const m = new THREE.Mesh(solid.done().solid, this.mat); m.castShadow = m.receiveShadow = true; this.root.add(m);
  }

  // --- what lies on the shelves, and grows where nobody treads ---
  private shelves(k: Kit) {
    const g = this.g; LEDGES.forEach((l, n) => {
      if (l.w !== undefined) { // Steps, worn hollow by one pair of feet.
        const N = Math.round((l.u1 - l.u0) / 0.46); for (let i = 0; i < N; i++) { const u = l.u0 + ((i + 0.5) / N) * (l.u1 - l.u0), v = Climb.floor(l, u); for (const s of [0, 1]) { const q = this.put(u, v - 0.45 + 0.015 * s, s ? 1.18 : 0.38); k.box(0.56, 0.9, s ? 0.86 : 1.0, [0xb0937c, 0xa08878, 0xbc9e84][(i + s) % 3]!, 'rock', { p: q.p, r: [s ? 0.07 : -0.07, q.a + (g.next() - 0.5) * 0.08, (g.next() - 0.5) * 0.05], wonk: 0.06 }); } } return; }
      for (let i = 0; i < (l.u1 - l.u0) * 3.5; i++) { const q = this.put(lerp(l.u0, l.u1, g.next()), l.v, g.next() < 0.6 ? 0.15 + g.next() * 0.3 : DEEP[n]! - 0.2 - g.next() * 0.4), s = 0.06 + g.next() * 0.17; k.box(s * 1.4, s, s * 1.1, [0xa08878, 0x8a7470][i % 2]!, 'rock', { p: [q.p[0], q.p[1] + s * 0.3, q.p[2]], r: [g.next(), g.next() * 3, g.next()], wonk: s * 0.3 }); }
      // Candle ends, more of them the higher it is.
      if (l.rest) for (let i = 0; i < 3 + n * 1.6; i++) { const q = this.put(i % 2 ? l.u0 + 0.1 + g.next() * 0.9 : l.u1 - 0.1 - g.next() * 0.9, l.v, 0.22 + g.next() * 0.55), h = 0.07 + g.next() * 0.3; k.cyl(0.085, 0.06, h, 0xe8cfa0, 'linen', { p: [q.p[0], q.p[1] + h / 2, q.p[2]], seg: 8, rough: 0.5, relief: 0.2 }); k.ball(0.16, 0xd6b27a, 'linen', { p: [q.p[0], q.p[1] + 0.01, q.p[2]], s: [1.1, 0.3, 1], rough: 0.5, relief: 0.2 }); k.pole([q.p[0], q.p[1] + h, q.p[2]], [q.p[0] + 0.01, q.p[1] + h + 0.05, q.p[2]], 0.008, 0x2a2024, 'linen'); }
    });
    // Thrift and dry grass, in cracks, less of it the higher it is.
    for (let i = 0, made = 0; i < 900 && made < 74; i++) { const u = lerp(-9, 14, g.next()), v = 2.5 + 76 * g.next() ** 1.5; if (Math.abs(u / smoothFace(v)) > 0.66 || lane(u, v) > 0 || flat(u, v) > 0 || wax(u, v) > 0.1 || bulge(u, v) > 0.15) continue; made++; const q = this.put(u, v, skin(u, v) + 0.02), s = 0.16 + g.next() * 0.22; k.leaves(q.p, [s * 1.2, s * 0.7, s], 22, 0.17, [0xb09a4c, 0x8a8c4a, 0xc8a850], 0x5c5434); if (made % 3 === 0) for (let f = 0; f < 5; f++) k.ball(0.045, 0xf09aa8, 'fur', { p: [q.p[0] + (g.next() - 0.5) * s * 2, q.p[1] + s * (0.7 + g.next() * 0.5), q.p[2] - g.next() * s] }); }
  }
  // --- what somebody left behind ---
  private lived(k: Kit) {
    const g = this.g, mark = (u: number, v: number, tilt: number, len: number) => { const q = this.put(u, v, skin(u, v) + 0.015); k.box(0.035, len, 0.05, 0xf4e4d4, 'rock', { p: q.p, r: [0, q.a, tilt], wonk: 0.004 }); };
    // Nights, counted in fives. There is no end to them.
    for (let row = 0; row < 9; row++) for (let q = 0; q < 11; q++) { const u = -4.4 + q * 0.64 + 0.05 * Math.sin(row * 3 + q), v = 25.55 + row * 0.42; if (u > -4.1 && u < -1.3 && row > 4) continue; for (let i = 0; i < 4; i++) mark(u + i * 0.1, v, (g.next() - 0.5) * 0.16, 0.24 + g.next() * 0.07); mark(u + 0.15, v, 1.05, 0.44); }
    // One chair, facing the sea, and one tiny blanket.
    const l = LEDGES[8]!, c = this.put(-2.3, l.v, 0.75), n = [-Math.sin(c.a), -Math.cos(c.a)], r = [Math.cos(c.a), -Math.sin(c.a)], o = (x: number, y: number, z: number): [number, number, number] => [c.p[0] - r[0]! * x + n[0]! * z, c.p[1] + y, c.p[2] - r[1]! * x + n[1]! * z], wood = 0x8a6a4c;
    for (const x of [-0.3, 0.3]) { k.pole(o(x, 0, 0.27), o(x, 0.46, 0.27), 0.035, wood, 'wood'); k.pole(o(x, 0, -0.27), o(x, 1.2, -0.36), 0.035, wood, 'wood'); } k.box(0.72, 0.07, 0.64, 0xa8835a, 'wood', { p: o(0, 0.48, 0), r: [0, c.a, 0] }); for (const y of [0.78, 1.04]) k.box(0.68, 0.13, 0.05, 0xa8835a, 'wood', { p: o(0, y, -0.33), r: [0, c.a, 0] });
    for (let i = 0; i < 4; i++) k.box(0.36 - i * 0.012, 0.055, 0.28 - i * 0.01, i % 2 ? 0xf0d8a0 : 0xd97f86, 'linen', { p: o(0, 0.545 + i * 0.052, 0.02), r: [0, c.a + 0.06, 0], wonk: 0.012 });
    // A roof over it: one long stone, propped by somebody patient.
    { const q = this.put(-1.55, l.v + 1.15, 1.35); k.cyl(0.26, 0.2, 2.4, 0x8a7470, 'rock', { p: q.p, seg: 8 }); } for (let i = 0; i < 2; i++) { const q = this.put(-2.7 + i * 0.95, l.v + 2.5, 0.75); k.box(1.05, 0.34, 2.6, i ? 0xa08878 : 0x8a7470, 'rock', { p: q.p, r: [0.08, q.a, 0.03], wonk: 0.09 }); }
  }
}
const tmp = new THREE.Color();
