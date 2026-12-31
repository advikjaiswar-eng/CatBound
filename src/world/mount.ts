import * as THREE from 'three';
import { shared } from '../assets/materials';
import { clamp, lerp, Rng, smooth, TAU } from '../core/math';
import { FAR } from '../story/crossing';
import { Climb, LEDGES, PIECE, WALLS, type Wall } from '../story/climb';
import { Kit } from './kit';
import { valueNoise as vn } from './terrain';

export const MOUNT = { x: FAR.x, z: FAR.z + 60, base: 58, top: 12, high: 118 };
/** How far out the rock is at a height (0 to 1) and an angle. Angle 0 looks back at the harbour. */
const reach = (h: number, a: number) => {
  // Broad at the foot, sheer above it, in shelves the sea and the weather have cut.
  const shelf = h + 0.022 * Math.sin(h * 47 + 2.4 * vn(a * 1.3 + 9, 2)), r = lerp(MOUNT.base, MOUNT.top, clamp(shelf, 0, 1) ** 0.56), ridge = (vn(Math.sin(a) * 2.6 + 20, Math.cos(a) * 2.6 + h * 1.6) - 0.5) * 2, fine = (vn(Math.sin(a) * 9 + 60, Math.cos(a) * 9 + h * 11) - 0.5) * 2;
  return r * (1 + 0.27 * ridge * (1 - h * 0.5) + 0.075 * fine) + 1.6 * fine;
};

/** The face that can be climbed is kept free of ridges, and stands in front of everything else there. */
const FACE = 0.8, smoothFace = (v: number) => lerp(MOUNT.base, MOUNT.top, clamp((v + 3) / (MOUNT.high * 0.985), 0, 1) ** 0.56);
export const faceR = (a: number, v: number) => { const u = a * smoothFace(v); return smoothFace(v) + 3.6 * (vn(u * 0.1 + 40, v * 0.075) - 0.5) + 1.1 * (vn(u * 0.33 + 4, v * 0.2) - 0.5) + 0.34 * (vn(u * 0.9 + 9, v * 0.75) - 0.5) - 4.5 * smooth(FACE * 0.8, FACE * 1.06, Math.abs(a)); };
/** From the flat map of the climb to the mountain: `out` metres off the rock. */
export const onFace = (u: number, v: number, out: number, to: THREE.Vector3) => { const a = u / smoothFace(v), r = faceR(a, v) + out; to.set(-Math.sin(a) * r, v, -Math.cos(a) * r); return a; };

/** Saltwhisker Mount, and the lamp nobody has lit. Its own haze, so it can be seen from the town. */
export class Mount {
  readonly root = new THREE.Group(); private readonly mat: THREE.ShaderMaterial;
  constructor(sun: THREE.Vector3, haze: THREE.Color) {
    const A = 150, H = 84, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), dark = new THREE.Color(0x332f52), pale = new THREE.Color(0x5f5880), worn = new THREE.Color(0x8d7f9a);
    for (let j = 0; j <= H; j++) for (let i = 0; i <= A; i++) {
      const h = (j / H) ** 1.08, a = (i / A) * TAU, off = Math.min(a, TAU - a), y0 = h * MOUNT.high * 0.985 - 3, raw = j === H ? 0 : reach(h, i === A ? 0 : a), r = j === H ? 0 : off < FACE * 1.02 ? lerp(raw, Math.min(raw, smoothFace(y0) - 1.6), 1 - smooth(FACE * 0.84, FACE * 1.02, off)) : raw, y = j === H ? MOUNT.high : h * MOUNT.high * 0.985 - 3; pos.push(-Math.sin(a) * r, y, -Math.cos(a) * r);
      c.copy(dark).lerp(pale, smooth(0.3, 0.75, vn(h * 38 + vn(a * 4, h * 5) * 2.4, 3))); col.push(c.r, c.g, c.b);
      if (i < A && j < H) { const k = j * (A + 1) + i; idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.deleteAttribute('uv');
    this.mat = new THREE.ShaderMaterial({
      vertexColors: true, uniforms: { uTime: shared.uTime, uSun: { value: sun }, uSunC: { value: new THREE.Color() }, uAir: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uHaze: { value: haze }, uSea: { value: 0 }, uLow: { value: new THREE.Color() } },
      vertexShader: `varying vec3 vW, vN, vC, vL; attribute float aWax; varying float vWax; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix) * normal); vC = color; vWax = aWax; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vW, vN, vC, vL; varying float vWax; uniform vec3 uSun, uSunC, uAir, uGround, uHaze, uLow; uniform float uTime, uSea;
        float hs(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(hs(i), hs(i+vec3(1,0,0)), f.x), mix(hs(i+vec3(0,1,0)), hs(i+vec3(1,1,0)), f.x), f.y), mix(mix(hs(i+vec3(0,0,1)), hs(i+vec3(1,0,1)), f.x), mix(hs(i+vec3(0,1,1)), hs(i+vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){
          float d = distance(vW, cameraPosition), near = 1.0 - smoothstep(20.0, 90.0, d); vec3 v = normalize(cameraPosition - vW);
          float g1 = n(vL * 0.42), g2 = n(vL * vec3(1.9, 3.1, 1.9)), g3 = near > 0.01 ? n(vL * 6.3) : 0.5;
          vec3 nn = normalize(vN + (vec3(g1, g2, n(vL * 0.6 + 7.0)) - 0.5) * vec3(0.7, 0.9, 0.7));
          vec3 c = vC * (0.66 + 0.4 * g1 + 0.24 * g2 + near * 0.42 * (g3 - 0.5));
          // Grain and small breaks, for when a paw is on it.
          float by = 1.0 - smoothstep(5.0, 26.0, d); if (by > 0.01) { float f1 = n(vL * vec3(15.0, 21.0, 15.0)), f2 = n(vL * vec3(4.2, 9.5, 4.2) + 3.0), e = 0.06; c *= 1.0 + by * (0.34 * (f1 - 0.5) + 0.3 * (f2 - 0.5)); c *= 1.0 - by * 0.1 * smoothstep(0.075, 0.0, abs(f2 - 0.5)) * (1.0 - max(0.0, vWax)); nn = normalize(nn + by * 0.7 * (vec3(f1, n(vL * 11.0 + 5.0), n(vL * 13.0 + 9.0)) - 0.5)); }
          // Beds of rock, and ribs the rain has cut.
          c *= 0.8 + 0.42 * n(vL * vec3(0.16, 0.85, 0.16) + 2.0) * (1.0 - max(0.0, vWax)) + 0.1 * max(0.0, vWax);
          // Cracks along the beds.
          c *= 1.0 - 0.4 * smoothstep(0.42, 0.5, abs(fract(vL.y * 0.21 + g1 * 0.9) - 0.5)) * step(-0.5, vWax) * (1.0 - vWax);
          // Hundreds of years of wax, run down from the lamp.
          float a = atan(vL.x, -vL.z), h = vL.y / ${MOUNT.high.toFixed(1)}, run = n(vec3(a * 9.0, 1.0, 4.0)) * 0.62 + n(vec3(a * 31.0, 2.0, 8.0)) * 0.3, wax = max(vWax, smoothstep(-0.012, 0.02, h - 1.0 + run * 0.62) * step(vWax, 0.5) * step(-1.0, vWax));
          c = mix(c, vec3(0.58, 0.50, 0.46) * (0.74 + 0.36 * n(vec3(a * 60.0, vL.y * 0.25, 1.0))), wax * 0.82);
          float wet = smoothstep(2.4, 0.2, vW.y - uSea - g2 * 1.2); c *= 1.0 - 0.52 * wet;
          float up = nn.y * 0.5 + 0.5, sun = max(0.0, dot(nn, uSun)), rim = pow(1.0 - max(0.0, dot(v, normalize(vN))), 3.0) * smoothstep(-0.1, 0.7, dot(-v, uSun));
          c = c * (mix(uGround, uAir, up) * 0.62 + uSunC * sun * 0.7) + uSunC * rim * (0.1 + 0.1 * wax);
          // Water breaking on the foot of it.
          float beat = 0.32 + 0.3 * n(vec3(vW.xz * 0.7, uTime * 0.5)) + 0.14 * sin(uTime * 0.9 + vW.x * 0.4); c = mix(c, uAir * 0.9, smoothstep(beat, beat - 0.24, vW.y - uSea) * 0.72);
          float air = 1.0 - exp(-max(0.0, d - 12.0) / 620.0); c = mix(c, mix(uHaze, uLow, 0.25), air * mix(1.0, 0.7, smoothstep(0.0, 0.7, h)));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const wax = (q: THREE.BufferGeometry, v: number) => q.setAttribute('aWax', new THREE.Float32BufferAttribute(new Float32Array(q.getAttribute('position').count).fill(v), 1));
    wax(g, 0); this.root.add(new THREE.Mesh(g, this.mat));
    // The climbing face, finely cut.
    { const N = 112, M = 232, p: number[] = [], cc: number[] = [], ix: number[] = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const v = (j / M) * 118 - 3, a = (i / N - 0.5) * 2 * FACE * 1.04, R = faceR(a, v); p.push(-Math.sin(a) * R, v, -Math.cos(a) * R); c.copy(dark).lerp(pale, smooth(0.3, 0.75, vn((v + 3) * 0.33 + vn(a * 4, v * 0.04) * 2.4, 3))); { const u = a * smoothFace(v); let q = 0; for (const w of WALLS) q = Math.max(q, Math.min(1, 1.6 + Math.min(u - w.u0, w.u1 - u) + (vn(u * 2, v * 2) - 0.5)) * Math.min(1, 1.2 + Math.min(v - w.v0, w.v1 - v))); c.lerp(worn, 0.62 * clamp(q, 0, 1)); } cc.push(c.r, c.g, c.b); if (i < N && j < M) { const k = j * (N + 1) + i; ix.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); } }
      const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); f.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); f.setIndex(ix); f.computeVertexNormals(); wax(f, 0); this.root.add(new THREE.Mesh(f, this.mat)); }
    const built = this.stones(); this.root.add(new THREE.Mesh(wax(built.stone, -2), this.mat), new THREE.Mesh(wax(built.wax, 1), this.mat));
    this.root.add(new THREE.Mesh(wax(this.cloth.done().solid, -2), this.mat)); this.root.position.set(MOUNT.x, 0, MOUNT.z); this.root.traverse((o) => { o.frustumCulled = true; });
  }

  /** Pieces of loose hold, by the same names the climb gives them. */
  readonly pieces = new Map<string, { o: THREE.Mesh; at: THREE.Vector3 }>();
  /** Ledges, holds, and what somebody left behind. */
  private way(k: Kit, w: Kit) {
    const S = 0xa89cb2, D = 0x75698c, P = 0xc9bfce, at = new THREE.Vector3(), g = new Rng(19);
    const put = (u: number, v: number, out: number): { p: [number, number, number]; a: number } => { const a = onFace(u, v, out, at); return { p: [at.x, at.y, at.z], a }; };
    LEDGES.forEach((l, n) => {
      if (l.w !== undefined) { // Steps, worn hollow by one pair of feet.
        const N = Math.round((l.u1 - l.u0) / 0.42); for (let i = 0; i < N; i++) { const u = l.u0 + ((i + 0.5) / N) * (l.u1 - l.u0), v = Climb.floor(l, u); for (const s of [0, 1]) { const q = put(u, v - 0.2, s ? 1.42 : 0.3); k.box(0.47, 0.4, s ? 0.5 : 0.62, i % 5 ? S : P, 'rock', { p: q.p, r: [s ? 0.16 : -0.16, q.a, 0], wonk: 0.04 }); } const q = put(u, v - 0.27, 0.85); k.box(0.46, 0.4, 0.62, S, 'rock', { p: q.p, r: [0, q.a, 0], wonk: 0.03 }); } return; }
      const N = Math.max(2, Math.round((l.u1 - l.u0) / 1.15)), deep = n === 0 ? 4.4 : l.rest ? 2.5 : 1.7; for (let i = 0; i < N; i++) { const W = (l.u1 - l.u0) / N, u = l.u0 + (i + 0.5) * W, q = put(u, l.v - 0.3, deep / 2 - 0.5); k.box(W * 1.05, 0.6, deep + (g.next() - 0.5) * 0.4, i % 3 === 1 ? P : S, 'rock', { p: q.p, r: [0, q.a, 0], wonk: 0.07 }); const b = put(u + (g.next() - 0.5) * 0.4, l.v - 0.95, deep * 0.2); k.box(W * 0.9, 0.9, deep * 0.7, D, 'rock', { p: b.p, r: [0.4, q.a, 0], wonk: 0.14 }); }
      // Candle ends, more of them the higher it is.
      if (l.rest) for (let i = 0; i < 2 + n; i++) { const q = put(i % 2 ? l.u0 + 0.25 + g.next() * 0.5 : l.u1 - 0.25 - g.next() * 0.5, l.v, 0.15 + g.next() * 0.5), h = 0.1 + g.next() * 0.3; w.cyl(0.1, 0.07, h, 0xd9c6a2, 'linen', { p: [q.p[0], q.p[1] + h / 2, q.p[2]] }); w.ball(0.17, 0xcdb995, 'linen', { p: [q.p[0], q.p[1] + 0.02, q.p[2]], s: [1, 0.3, 1] }); }
    });
    // --- holds: pale where paws have been, round where it is wax, red where it cannot be trusted ---
    const rung = (into: Kit, r: Wall, u: number, v: number, n: number) => { const q = put(u, v, 0.06); if (r.kind === 'wax') { into.ball(0.3 + g.next() * 0.16, [0xdccaa8, 0xcbb48e][n % 2]!, 'linen', { p: q.p, s: [1.35, 0.6, 0.75] }); return; } { const W = 0.4 + g.next() * 0.55, tint = r.kind === 'loose' ? [0xa86a58, 0x8f584d][n % 2]! : [0xb3a6bb, 0xa395ae, 0x998ba6][n % 3]!; into.add(new THREE.IcosahedronGeometry(0.5, 1), tint, 'rock', { p: q.p, s: [W * 1.25, 0.24 + g.next() * 0.2, 0.62], r: [0.3 + g.next() * 0.2, q.a, (g.next() - 0.5) * 0.7] }); if (n % 2) into.box(W * 0.8, 0.16, 0.36, tint, 'rock', { p: [q.p[0], q.p[1] + 0.06, q.p[2]], r: [0.2, q.a, (g.next() - 0.5) * 0.4], wonk: 0.09 }); } };
    WALLS.forEach((r, n) => {
      const wide = r.u1 - r.u0, cols = Math.max(2, Math.round(wide / 1.15)); let i = 0;
      const fill = (into: Kit, lo: number, hi: number) => { for (let v = lo + 0.3; v < hi; v += 0.56) for (let c = 0; c < cols; c++) { const u = r.u0 + ((c + 0.5 + (i % 2 ? 0.22 : -0.22)) / cols) * wide + (g.next() - 0.5) * 0.24; rung(into, r, u, v + (g.next() - 0.5) * 0.18, i + c); if (c === cols - 1) i++; } };
      if (r.kind === 'loose') { const N = Math.ceil((r.v1 - r.v0) / PIECE); for (let q = 0; q < N; q++) { const kit = new Kit(new Rng(300 + n * 20 + q)), lo = r.v0 + q * PIECE, hi = Math.min(r.v1, lo + PIECE); for (let c = 0; c < cols; c++) { const s = put(r.u0 + ((c + 0.5) / cols) * wide, (lo + hi) / 2, -0.12); kit.box((wide / cols) * 0.96, (hi - lo) * 0.92, 0.4, 0x84554e, 'rock', { p: s.p, r: [0.16, s.a, (g.next() - 0.5) * 0.06], wonk: 0.1 }); } fill(kit, lo, hi); const m = new THREE.Mesh(this.dress(kit.done().solid, -2), this.mat); this.root.add(m); this.pieces.set(`${n}:${q}`, { o: m, at: put((r.u0 + r.u1) / 2, (lo + hi) / 2, 0) && at.clone() }); } }
      else { fill(r.kind === 'wax' ? w : k, r.v0, r.v1); if (r.kind === 'wax') for (let c = 0; c < 9; c++) { const u = r.u0 + ((c + 0.5) / 9) * wide, top = r.v1 + 0.6 + g.next(), len = (r.v1 - r.v0) * (0.5 + g.next() * 0.6), pts: [number, number, number][] = []; for (let j = 0; j < 7; j++) pts.push(put(u + 0.12 * Math.sin(j * 1.7 + c), top - (j / 6) * len, 0.02).p); w.tube(pts, (t) => 0.17 + 0.16 * t, [0xcdb995, 0xdfcfae, 0xbfa883][c % 3]!, 'linen', { sides: 6 }); } }
    });
    // Wax down the rock above the shelf where it begins, and older than anybody.
    for (let c = 0; c < 26; c++) { const u = -7 + g.next() * 16, top = 58 + g.next() * 44, pts: [number, number, number][] = []; if (WALLS.some((r) => u > r.u0 - 0.6 && u < r.u1 + 0.6 && top > r.v0 - 1 && top - 7 < r.v1)) continue; for (let j = 0; j < 6; j++) pts.push(put(u + 0.2 * Math.sin(j + c), top - j * (0.8 + g.next() * 0.6), -0.05).p); w.tube(pts, (t) => 0.1 + 0.2 * t, [0xb8a27e, 0xcdb995][c % 2]!, 'linen', { sides: 6 }); w.ball(0.36, 0xc4ae88, 'linen', { p: pts[5]!, s: [1.2, 0.5, 0.8] }); }
    // --- nights, counted in fives on the wall behind the second rest. There is no end to them ---
    const mark = (u: number, v: number, tilt: number, len: number) => { const q = put(u, v, 0.05); k.box(0.035, len, 0.06, 0xf2e8ee, 'rock', { p: q.p, r: [0.35, q.a, tilt], wonk: 0.004 }); };
    for (let row = 0; row < 9; row++) for (let q = 0; q < 11; q++) { const u = -4.4 + q * 0.64 + 0.05 * Math.sin(row * 3 + q), v = 25.55 + row * 0.42; if (u > -4.1 && u < -1.3 && row > 4) continue; for (let i = 0; i < 4; i++) mark(u + i * 0.1, v, (g.next() - 0.5) * 0.16, 0.24 + g.next() * 0.07); mark(u + 0.15, v, 1.05, 0.44); }
    // --- one chair, facing the sea, and one tiny blanket ---
    { const l = LEDGES[8]!, c = put(-2.3, l.v, 0.75), n = [-Math.sin(c.a), -Math.cos(c.a)], r = [Math.cos(c.a), -Math.sin(c.a)], o = (x: number, y: number, z: number): [number, number, number] => [c.p[0] - r[0]! * x + n[0]! * z, c.p[1] + y, c.p[2] - r[1]! * x + n[1]! * z], wood = 0x8a6a56;
      for (const x of [-0.3, 0.3]) { k.pole(o(x, 0, 0.27), o(x, 0.46, 0.27), 0.035, wood, 'wood'); k.pole(o(x, 0, -0.27), o(x, 1.2, -0.36), 0.035, wood, 'wood'); } k.box(0.72, 0.07, 0.64, 0xa8836a, 'wood', { p: o(0, 0.48, 0), r: [0, c.a, 0] }); for (const y of [0.78, 1.04]) k.box(0.68, 0.13, 0.05, 0xa8836a, 'wood', { p: o(0, y, -0.33), r: [0, c.a, 0] });
      const b = this.cloth; for (let i = 0; i < 4; i++) b.box(0.36 - i * 0.012, 0.055, 0.28 - i * 0.01, i % 2 ? 0xf0d8a0 : 0xd97f86, 'linen', { p: o(0, 0.545 + i * 0.052, 0.02), r: [0, c.a + 0.06, 0], wonk: 0.012 });
      // A roof over it: one long stone, propped by somebody patient.
      for (const u of [-1.55]) { const q = put(u, l.v + 1.15, 1.35); k.cyl(0.26, 0.2, 2.4, D, 'rock', { p: q.p, seg: 8 }); } for (let i = 0; i < 2; i++) { const q = put(-2.7 + i * 0.95, l.v + 2.5, 0.75); k.box(1.05, 0.34, 2.6, i ? S : D, 'rock', { p: q.p, r: [0.08, q.a, 0.03], wonk: 0.09 }); } }
  }
  private readonly cloth = new Kit(new Rng(73));
  private dress(q: THREE.BufferGeometry, v: number) { return q.setAttribute('aWax', new THREE.Float32BufferAttribute(new Float32Array(q.getAttribute('position').count).fill(v), 1)); }

  /** The landing, the first of the steps, the broken ring at the top and the dead lamp in it. */
  private stones() {
    const k = new Kit(new Rng(71)), w = new Kit(new Rng(72)), foot = -(MOUNT.z - FAR.z), S = 0x9a8ea6, D = 0x6d6284;
    // A slab to step out on, and a post with an old rope groove.
    k.box(5.4, 1.5, 3.4, D, 'rock', { p: [0.4, -0.55, foot + 3.6], wonk: 0.12 }); k.box(3.4, 0.5, 2.2, S, 'rock', { p: [0.2, 0.3, foot + 4.4], wonk: 0.08 }); k.cyl(0.16, 0.13, 1.1, S, 'rock', { p: [-1.6, 0.7, foot + 2.5] });
    // The way up from it.
    for (let i = 0; i < 6; i++) k.box(3.4 - i * 0.12, 0.7, 1.5, i % 2 ? S : D, 'rock', { p: [0.3 + 0.25 * Math.sin(i * 2), 0.32 + i * 0.09, foot + 5.6 + i * 1.12], r: [0, 0.1 * Math.sin(i * 3), 0], wonk: 0.1 });
    this.way(k, w);
    const T = MOUNT.high; k.cyl(12.4, 11.2, 2.4, D, 'rock', { p: [0, T - 1.4, 0], seg: 26 });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.35, h = [6.4, 9.2, 3.2, 8.4, 5, 9.6, 2.4, 7.6, 8.8][i]!, X = Math.sin(a) * 10, Z = Math.cos(a) * 10; k.box(1.5, h, 1.3, i % 2 ? S : D, 'rock', { p: [X, T + h / 2 - 0.3, Z], r: [0, a, (i % 3 - 1) * 0.05], wonk: 0.16 }); if (i === 3 || i === 7) { const b = a + TAU / 9, X2 = Math.sin(b) * 10, Z2 = Math.cos(b) * 10; k.tube([[X, T + h - 0.5, Z], [lerp(X, X2, 0.3), T + h + 1.4, lerp(Z, Z2, 0.3)], [lerp(X, X2, 0.72), T + h + 1.6, lerp(Z, Z2, 0.72)]], 0.62, S, 'rock', { sides: 7 }); } }
    // The lamp: tall, empty, and black inside.
    k.cyl(2.5, 1.7, 5, S, 'rock', { p: [0, T + 2.3, 0], seg: 12 }); k.cyl(2.3, 2.5, 0.6, D, 'rock', { p: [0, T + 5, 0], seg: 12 }); k.cyl(1.35, 1.35, 3.8, 0x17131f, 'rock', { p: [0, T + 7.1, 0], seg: 12 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.pole([Math.sin(a) * 1.8, T + 5.2, Math.cos(a) * 1.8], [Math.sin(a) * 1.75, T + 9.1, Math.cos(a) * 1.75], 0.2, D, 'rock'); }
    k.add(new THREE.ConeGeometry(2.7, 2.4, 10), D, 'rock', { p: [0, T + 10.2, 0] }); k.ball(0.45, S, 'rock', { p: [0, T + 11.6, 0] });
    return { stone: k.done().solid, wax: w.done().solid };
  }
  /** A mountain does not grow when you row at it, but it should feel as if it does. The landing stays where it is. */
  loom(k: number) { this.root.scale.setScalar(k); this.root.position.z = FAR.z + (MOUNT.z - FAR.z) * k; }
  /** The same light everything else stands in. */
  light(sun: THREE.Color, sunI: number, air: THREE.Color, ground: THREE.Color, hemi: number, low: THREE.Color, sea: number) { const u = this.mat.uniforms; u.uSunC!.value.copy(sun).multiplyScalar(sunI * 0.32); u.uAir!.value.copy(air).multiplyScalar(hemi * 0.42); u.uGround!.value.copy(ground).multiplyScalar(hemi * 0.34); u.uLow!.value.copy(low); u.uSea!.value = sea; }
}
