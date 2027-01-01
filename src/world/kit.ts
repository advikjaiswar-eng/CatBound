import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYER } from '../assets/craft';
import type { KitModel, SpotLook } from '../data/regions';
import { clamp, lerp, Rng, smooth, TAU } from '../core/math';
import { valueNoise as vn } from './terrain';

type V = [number, number, number];
type Layer = keyof typeof LAYER;
interface Put { p?: V; r?: V; s?: V | number }
/** `lit` is drawn separately, for windows and lamps. */
export interface Model { solid: THREE.BufferGeometry; lit?: THREE.BufferGeometry }

/** A box with one bevel all round: 24 corners, 44 triangles, and normals that make the bevel read as a curve. */
function softBox(w: number, h: number, d: number, b: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], half = [w / 2, h / 2, d / 2], at = (sx: number, sy: number, sz: number, face: number) => (((sx + 1) / 2) * 4 + ((sy + 1) / 2) * 2 + (sz + 1) / 2) * 3 + face;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (let f = 0; f < 3; f++) { const s = [sx, sy, sz]; for (let k = 0; k < 3; k++) pos.push(s[k]! * (half[k]! - (k === f ? 0 : b))); for (let k = 0; k < 3; k++) nor.push(k === f ? s[k]! : 0); }
  const tri = (i: number, j: number, k: number) => { const P = (q: number) => new THREE.Vector3(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]), a = P(i), c = P(j).sub(a).cross(P(k).sub(a)); idx.push(i, ...(c.dot(a.add(P(j)).add(P(k))) >= 0 ? [j, k] : [k, j])); }, quad = (i: number, j: number, k: number, l: number) => { tri(i, j, k); tri(i, k, l); };
  const mix = (f: number, u: number, v: number, s: number): [number, number, number] => { const o: [number, number, number] = [0, 0, 0]; o[f] = s; o[(f + 1) % 3] = u; o[(f + 2) % 3] = v; return o; };
  for (let f = 0; f < 3; f++) for (const s of [-1, 1]) quad(at(...mix(f, -1, -1, s), f), at(...mix(f, 1, -1, s), f), at(...mix(f, 1, 1, s), f), at(...mix(f, -1, 1, s), f));
  for (let f = 0; f < 3; f++) for (const u of [-1, 1]) for (const v of [-1, 1]) { const p = (f + 1) % 3, q = (f + 2) % 3; quad(at(...mix(f, u, v, -1), p), at(...mix(f, u, v, 1), p), at(...mix(f, u, v, 1), q), at(...mix(f, u, v, -1), q)); }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(at(x, y, z, 0), at(x, y, z, 1), at(x, y, z, 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

/** Gathers simple shapes, gives each a real surface, and paints wear on them: dark at the foot, pale on edges that get touched. */
export class Kit {
  private readonly list: THREE.BufferGeometry[] = []; private readonly lamps: THREE.BufferGeometry[] = [];
  constructor(readonly rng: Rng) {}

  add(geo: THREE.BufferGeometry, color: number, layer: Layer, o: Put & { rough?: number; relief?: number; vary?: number } = {}): this {
    const g = geo, r = o.r ?? [0, 0, 0], s: V = typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s ?? [1, 1, 1];
    if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...(o.p ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), new THREE.Vector3(...s)));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const pos = g.getAttribute('position'), n = pos.count, c = new THREE.Color(color), col = new Float32Array(n * 3), sf = new Float32Array(n * 4), k = 1 + (this.rng.next() - 0.5) * (o.vary ?? 0.16), metal = layer === 'metal' ? 0.75 : 0;
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), stain = 0.74 + 0.26 * smooth(-0.1, 0.7, y) + (vn(x * 2.3 + 7, y * 2.3 + z * 2.1) - 0.5) * 0.16;
      col.set([c.r * k * stain, c.g * k * stain, c.b * k * stain], i * 3);
      sf.set([LAYER[layer] / 16, o.rough ?? (layer === 'metal' ? 0.5 : 0.92), metal, o.relief ?? 0.9], i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('_surf', new THREE.BufferAttribute(sf, 4));
    this.list.push(g); return this;
  }
  /** A box with soft edges, never perfectly square. */
  box(w: number, h: number, d: number, color: number, layer: Layer, o: Put & { rough?: number; relief?: number; vary?: number; wonk?: number } = {}) {
    const g = softBox(w, h, d, Math.min(w, h, d) * 0.22), k = o.wonk ?? 0.025, pos = g.getAttribute('position'), a = this.rng.next() * 9;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); pos.setXYZ(i, x + (vn(y * 1.7 + a, z * 1.3) - 0.5) * k * 2, y + (vn(x * 1.1 + a, z * 1.7 + 4) - 0.5) * k * 2, z + (vn(x * 1.3 + 8, y * 1.9 + a) - 0.5) * k * 2); }
    return this.add(g, color, layer, o);
  }
  cyl(r0: number, r1: number, h: number, color: number, layer: Layer, o: Put & { seg?: number; open?: boolean; rough?: number; relief?: number } = {}) { return this.add(new THREE.CylinderGeometry(r1, r0, h, o.seg ?? 12, 3, o.open ?? false), color, layer, o); }
  ball(r: number, color: number, layer: Layer, o: Put & { rough?: number; relief?: number } = {}) { return this.add(new THREE.SphereGeometry(r, 14, 10), color, layer, o); }
  /** A round-section beam between two points. */
  pole(a: V, b: V, r: number, color: number, layer: Layer, taper = 1) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r * taper, r, d.length(), 8, 4);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    const m = A.add(B).multiplyScalar(0.5); return this.add(g, color, layer, { p: [m.x, m.y, m.z] });
  }
  /** A bent tube through points. */
  tube(pts: V[], r: number | ((t: number) => number), color: number, layer: Layer, o: { seg?: number; sides?: number; relief?: number } = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg = o.seg ?? pts.length * 4, sides = o.sides ?? 7, g = new THREE.TubeGeometry(curve, seg, 1, sides), pos = g.getAttribute('position'), nor = g.getAttribute('normal'), c = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { const t = Math.floor(i / (sides + 1)) / seg; curve.getPointAt(Math.min(1, t), c); const q = typeof r === 'number' ? r : r(t); pos.setXYZ(i, c.x + nor.getX(i) * q, c.y + nor.getY(i) * q, c.z + nor.getZ(i) * q); }
    return this.add(g, color, layer, o);
  }
  /** Something that gives light: a window, a wick. */
  lamp(geo: THREE.BufferGeometry, o: Put = {}) {
    const s: V = typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s ?? [1, 1, 1]; geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...(o.p ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r ?? [0, 0, 0]), 'YXZ')), new THREE.Vector3(...s)));
    geo.deleteAttribute('uv'); this.lamps.push(geo.index ? geo.toNonIndexed() : geo); return this;
  }

  /** Overlapping shingles down one slope of a roof. The ridge runs along x. */
  shingles(len: number, slope: number, pitch: number, ridgeY: number, side: 1 | -1, color: number, p: V = [0, 0, 0]) {
    const rows = Math.max(3, Math.round(slope / 0.34)), step = slope / rows, cols = Math.max(4, Math.round(len / 0.52)), w = len / cols;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols + (r % 2 ? 1 : 0); c++) {
      const d = (r + 0.5) * step, x = -len / 2 + (c + (r % 2 ? 0 : 0.5)) * w, sag = 0.1 * Math.cos((x / len) * Math.PI), y = ridgeY - d * Math.sin(pitch) - sag, z = side * d * Math.cos(pitch), tone = new THREE.Color(color).multiplyScalar(this.rng.range(0.8, 1.14)).getHex();
      this.box(w * this.rng.range(0.9, 1), 0.07, step * 1.5, tone, 'wood', { p: [p[0] + x, p[1] + y + 0.05 + 0.012 * (r % 2), p[2] + z], r: [side * pitch - side * 0.1, 0, this.rng.range(-0.02, 0.02)], wonk: 0.012, relief: 0.7 });
    }
  }
  /** Turf, leaves or moss as many small folded leaves over a lump. Normals follow the lump, so it shades as one soft mass. */
  leaves(at: V, r: V, n: number, size: number, colors: readonly number[], under: number) {
    const lump = new THREE.IcosahedronGeometry(1, 2), lp = lump.getAttribute('position');
    for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), y = lp.getY(i), z = lp.getZ(i), k = 0.86 + 0.22 * vn(x * 2 + at[0], y * 2 + z * 2 + at[1]); lp.setXYZ(i, x * k, y * k, z * k); }
    { const ln = lump.getAttribute('normal'); for (let i = 0; i < lp.count; i++) { d0.set(lp.getX(i), lp.getY(i) + 0.25, lp.getZ(i)).normalize(); ln.setXYZ(i, d0.x, d0.y, d0.z); } }
    this.add(lump, under, 'fur', { p: at, s: [r[0] * 0.86, r[1] * 0.86, r[2] * 0.86], relief: 1, vary: 0 }); n = Math.round(n * 2.1); size *= 0.86;
    const pos: number[] = [], nor: number[] = [], col: number[] = [], sf: number[] = [], c = new THREE.Color(), d = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const e = this.rng.range(-0.75, 1), a = this.rng.next() * TAU, h = Math.sqrt(1 - Math.min(1, e * e)); d.set(Math.sin(a) * h, e, Math.cos(a) * h);
      const k = this.rng.range(0.82, 1.1), x = at[0] + d.x * r[0] * k, y = at[1] + d.y * r[1] * k, z = at[2] + d.z * r[2] * k, L = size * this.rng.range(0.7, 1.35);
      u.set(this.rng.range(-1, 1), this.rng.range(-1, 0.2), this.rng.range(-1, 1)).addScaledVector(d, 0.35).normalize(); v.crossVectors(u, d).normalize().multiplyScalar(L * 0.27); u.multiplyScalar(L); q.copy(d).multiplyScalar(L * 0.16);
      c.set(colors[Math.floor(this.rng.next() * colors.length)]!).multiplyScalar((0.72 + 0.34 * smooth(-0.6, 0.8, e)) * this.rng.range(0.88, 1.1));
      const P = [[x, y, z], [x + u.x * 0.45 + v.x + q.x, y + u.y * 0.45 + v.y + q.y, z + u.z * 0.45 + v.z + q.z], [x + u.x, y + u.y, z + u.z], [x + u.x * 0.45 - v.x + q.x, y + u.y * 0.45 - v.y + q.y, z + u.z * 0.45 - v.z + q.z]] as const;
      for (const t of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { pos.push(...P[t]!); nor.push(d.x * 0.85, d.y * 0.85 + 0.35, d.z * 0.85); col.push(c.r, c.g, c.b); sf.push(LAYER.fur / 16, 0.95, 0, 0.35); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('_surf', new THREE.Float32BufferAttribute(sf, 4));
    g.setIndex(pos.length / 3 ? Array.from({ length: pos.length / 3 }, (_, i) => i) : []); this.list.push(g); return this;
  }

  /** A part built apart, already placed. */
  push(g: THREE.BufferGeometry) { this.list.push(g); return this; }
  get empty() { return !this.list.length; }
  done(): Model { return { solid: mergeGeometries(this.list)!, lit: this.lamps.length ? mergeGeometries(this.lamps)! : undefined }; }
}

const LIME = 0xb09cc0, PLASTER = 0xf1e2c4, BEAM = 0x7a5444, PALE = 0xb98f68, IRON = 0x6a6c80, INK = 0x4a3a50, SILK = 0xb9dcc6, ROPE = 0xcdb083;

function house(k: Kit, w: number, d: number, roof: number, wall: number) {
  const h = 1.75, pitch = 0.86, over = 0.42, ridge = h + 0.35 + Math.tan(pitch) * (d / 2), slope = (d / 2 + over) / Math.cos(pitch);
  // Stone foot, one course, each stone its own size.
  for (const [ax, L, z] of [[0, w, d / 2], [0, w, -d / 2], [1, d, w / 2], [1, d, -w / 2]] as const) for (let x = -L / 2; x < L / 2 - 0.05;) { const s = Math.min(k.rng.range(0.36, 0.7), L / 2 - x); const m = x + s / 2; k.box(s * 0.97, 0.52, 0.26, LIME, 'rock', { p: ax ? [z, 0.2, m] : [m, 0.2, z], r: [0, ax ? Math.PI / 2 : 0, 0], wonk: 0.05 }); x += s; }
  k.box(w - 0.1, h, d - 0.1, wall, 'linen', { p: [0, h / 2 + 0.38, 0], relief: 0.55, wonk: 0.03 });
  // Gable ends.
  const g = new THREE.BufferGeometry(), y0 = h + 0.3, hw = w / 2 - 0.05, hd = d / 2 - 0.05, top = ridge - 0.12;
  g.setAttribute('position', new THREE.Float32BufferAttribute([hw, y0, hd, hw, y0, -hd, hw, top, 0, -hw, y0, -hd, -hw, y0, hd, -hw, top, 0], 3)); g.computeVertexNormals(); k.add(g, wall, 'linen', { relief: 0.55 });
  for (const x of [-w / 2, w / 2]) { for (const z of [-d / 2, d / 2]) k.box(0.2, h + 0.1, 0.2, BEAM, 'wood', { p: [x, h / 2 + 0.42, z] }); k.box(0.17, 0.2, d + 0.1, BEAM, 'wood', { p: [x, h + 0.38, 0] }); k.box(0.15, top - y0, 0.17, BEAM, 'wood', { p: [x, (top + y0) / 2, 0] }); }
  for (const z of [-d / 2, d / 2]) k.box(w + 0.12, 0.2, 0.17, BEAM, 'wood', { p: [0, h + 0.36, z] });
  k.shingles(w + 0.7, slope, pitch, ridge, 1, roof); k.shingles(w + 0.7, slope, pitch, ridge, -1, roof);
  k.tube([[-w / 2 - 0.38, ridge + 0.05, 0], [0, ridge - 0.04, 0], [w / 2 + 0.38, ridge + 0.05, 0]], 0.11, BEAM, 'bark');
  // Every ridge on these islands ends in ears.
  for (const x of [-w / 2 - 0.3, w / 2 + 0.3]) for (const z of [-0.17, 0.17]) k.add(new THREE.ConeGeometry(0.15, 0.42, 4), BEAM, 'wood', { p: [x, ridge + 0.26, z], r: [z > 0 ? 0.28 : -0.28, 0.78, 0] });
  return { h, ridge };
}
function door(k: Kit, x: number, z: number, color: number, w = 0.82, h = 1.3) {
  for (let i = 0; i < 4; i++) { const px = x - w / 2 + (i + 0.5) * (w / 4), arch = Math.cos(((i - 1.5) / 4) * 2.2) * 0.2; k.box(w / 4 - 0.015, h - 0.2 + arch, 0.09, color, 'wood', { p: [px, (h - 0.2 + arch) / 2 + 0.08, z] }); }
  k.tube([[x - w / 2 - 0.08, 0.05, z], [x - w / 2 - 0.08, h * 0.72, z], [x, h + 0.14, z], [x + w / 2 + 0.08, h * 0.72, z], [x + w / 2 + 0.08, 0.05, z]], 0.085, LIME, 'rock');
  for (const y of [0.42, 0.86]) k.box(0.34, 0.06, 0.07, IRON, 'metal', { p: [x + 0.2, y, z + 0.06] });
  k.box(w + 0.35, 0.16, 0.5, LIME, 'rock', { p: [x, 0.04, z + 0.22] });
}
function glass(k: Kit, x: number, y: number, z: number, yaw: number, w = 0.56, h = 0.6) {
  const c = Math.cos(yaw), n = Math.sin(yaw), P = (dx: number, dy: number, dz: number): V => [x + dx * c + dz * n, y + dy, z + dz * c - dx * n];
  k.lamp(new THREE.PlaneGeometry(w, h), { p: P(0, 0, 0.02), r: [0, yaw, 0] });
  for (const dx of [-w / 2, 0, w / 2]) k.box(dx ? 0.09 : 0.04, h + 0.12, 0.09, BEAM, 'wood', { p: P(dx, 0, 0.05), r: [0, yaw, 0] });
  for (const dy of [-h / 2, 0, h / 2]) k.box(w + 0.16, dy ? 0.09 : 0.04, dy < 0 ? 0.2 : 0.09, BEAM, 'wood', { p: P(0, dy, 0.05), r: [0, yaw, 0] });
  for (const s of [-1, 1]) k.box(0.27, h + 0.06, 0.05, 0x5f8f8a, 'wood', { p: P(s * (w / 2 + 0.22), 0, 0.09), r: [0, yaw + s * 0.25, 0] });
}
/** `full` is how many leaves it has, out of one. Trees nobody can walk up to have fewer and larger ones. */
function tree(k: Kit, seed: number, leaf: readonly number[], under: number, full = 1) {
  const big = 0.3 / Math.sqrt(full);
  const r = new Rng(seed), lean = r.range(-0.25, 0.25), H = r.range(2, 2.5);
  k.tube([[0, -0.3, 0], [lean * 0.3, 0.7, 0.04], [lean * 1.1, H * 0.66, -0.05], [lean * 1.6, H + 0.7, 0.05]], (t) => lerp(0.3, 0.1, t ** 0.6) + 0.13 * Math.max(0, 1 - t * 7), 0x8a6a62, 'bark', { sides: 9, seg: 12 });
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + r.next(), R = r.range(0.8, 1.15), y = H + r.range(-0.2, 0.8); k.tube([[lean, H * 0.62, 0], [lean + Math.sin(a) * R * 0.5, y - 0.35, Math.cos(a) * R * 0.5], [lean + Math.sin(a) * R, y, Math.cos(a) * R]], (t) => lerp(0.1, 0.04, t), 0x8a6a62, 'bark', { sides: 5, seg: 5 }); k.leaves([lean + Math.sin(a) * R * 1.05, y + 0.2, Math.cos(a) * R * 1.05], [r.range(0.8, 1.05), r.range(0.55, 0.72), r.range(0.8, 1.05)], Math.round(70 * full), big, leaf, under); }
  k.leaves([lean * 1.6, H + 1.15, 0], [1.05, 0.8, 1], Math.round(95 * full), big, leaf, under);
}
/** Planks bent round ribs. `skip` leaves holes. */
function hull(k: Kit, L: number, W: number, H: number, color: number, skip = 0, stern = 1.5) {
  const rows = 5, cols = 9;
  for (const s of [-1, 1]) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (k.rng.next() < skip) continue;
    const at = (u: number, v: number): V => { const z = lerp(-L / 2, L / 2, u), w = W / 2 * (1 - Math.abs(u * 2 - 1) ** 2.4) ** 0.8, y = v * H + 0.24 * H * Math.abs(u * 2 - 1) ** 2; return [s * w * Math.sin(lerp(0.5, 1.42, v)), y, z]; };
    const a = at(c / cols, (r + 0.5) / rows), b = at((c + 1) / cols, (r + 0.5) / rows), A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), m = A.clone().addScaledVector(d, 0.5);
    k.box(0.07, (H / rows) * 1.12, d.length() * 1.03, color, 'wood', { p: [m.x, m.y, m.z], r: [-Math.asin(d.y / d.length()), Math.atan2(d.x, d.z), s * lerp(-0.8, -0.1, r / rows)] });
  }
  k.tube([[0, H * stern, -L / 2 - 0.08], [0, H * 0.35, -L / 2 + 0.05], [0, 0, -L * 0.36], [0, -0.03, 0], [0, 0, L * 0.36], [0, H * 0.35, L / 2 - 0.05], [0, H * 1.6, L / 2 + 0.12]], 0.075 + L * 0.008, BEAM, 'wood', { seg: 26 });
}
function crate(k: Kit, x = 0, y = 0, z = 0, s = 0.82, color = PALE) {
  k.box(s * 0.9, s * 0.9, s * 0.9, color, 'wood', { p: [x, y + s / 2, z] });
  for (const a of [0, 1, 2, 3]) { const c = Math.cos(a * Math.PI / 2), n = Math.sin(a * Math.PI / 2), h = s / 2 - 0.02; for (const v of [0.06, s - 0.06]) k.box(s, 0.12, 0.06, BEAM, 'wood', { p: [x + n * h, y + v, z + c * h], r: [0, a * Math.PI / 2, 0] }); k.box(0.11, s, 0.08, BEAM, 'wood', { p: [x + c * h + n * h, y + s / 2, z + c * h - n * h] }); }
}
function barrel(k: Kit, x = 0, z = 0, h = 0.92, color = 0xa87c5a) {
  for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; k.tube([[0.27, 0, 0], [0.35, h * 0.5, 0], [0.27, h, 0]].map(([q, y]) => [x + Math.sin(a) * q!, y!, z + Math.cos(a) * q!] as V), 0.1, color, 'wood', { sides: 5, seg: 5 }); }
  k.cyl(0.29, 0.29, 0.05, BEAM, 'wood', { p: [x, h - 0.06, z] }); for (const y of [0.18, 0.74]) k.add(new THREE.TorusGeometry(0.4, 0.028, 5, 20), IRON, 'metal', { p: [x, y * h / 0.92, z], r: [Math.PI / 2, 0, 0] });
}

/** Trees the regions swap in for the amber ones. */
type Extra = 'oakFar' | 'oakA' | 'oakB' | 'oakC' | 'skiff' | 'tealA' | 'tealB' | 'saltA';
export type ModelName = KitModel | Extra | `spot-${SpotLook}`;
const BUILD: Partial<Record<KitModel | Extra, (k: Kit) => void>> = {
  oakFar: (k) => tree(k, 11, [0x6a9a3c, 0x84b04a, 0x4f8636, 0xa0bf58], 0x3f6a30, 0.4), oakA: (k) => tree(k, 11, [0x6a9a3c, 0x84b04a, 0x4f8636, 0xa0bf58], 0x3f6a30, 0.72), oakB: (k) => tree(k, 29, [0xe8a4b4, 0xf2c2c8, 0xd98a9e, 0xf7dad6], 0xa86f7c, 0.72), oakC: (k) => tree(k, 17, [0xd8a83e, 0xe6c25a, 0xc98f3a, 0xa9ae4a], 0x94702e, 0.72),
  tealA: (k) => tree(k, 11, [0x5fb088, 0x7cc48c, 0x4f9f92, 0xa9cf86], 0x4a8a72), tealB: (k) => tree(k, 29, [0x8f8fd6, 0xa8a2e2, 0x7fa6cc, 0xc4b2e6], 0x6a6aa8), saltA: (k) => tree(k, 17, [0xa6c26a, 0xc6d286, 0x86b078], 0x7a9a58),
  cottage: (k) => { const { ridge } = house(k, 5, 3.4, 0x96607c, PLASTER); door(k, 0.9, 1.72, 0x4f8f8c); glass(k, -1.1, 1.25, 1.68, 0); glass(k, 2.5, 1.25, 0.1, Math.PI / 2); glass(k, -0.4, 1.25, -1.68, Math.PI);
    for (let i = 0; i < 9; i++) k.box(0.5 - i * 0.012, 0.34, 0.5 - i * 0.012, LIME, 'rock', { p: [-1.6, 1.6 + i * 0.3, -0.85], r: [0, i * 0.2 - 0.7, 0], wonk: 0.05 }); k.cyl(0.13, 0.16, 0.34, 0xa9765e, 'soil', { p: [-1.6, ridge + 0.75, -0.85] }); },
  cottageB: (k) => { house(k, 4.6, 3.6, 0x4f7d86, 0xe9d6bb); door(k, -0.8, 1.82, 0xb8697a); glass(k, 1.05, 1.25, 1.78, 0); glass(k, -2.3, 1.25, 0, -Math.PI / 2); glass(k, 0.5, 1.25, -1.78, Math.PI);
    k.box(1.7, 0.1, 0.34, BEAM, 'wood', { p: [1.05, 0.72, 1.95] }); for (let i = 0; i < 5; i++) k.leaves([0.4 + i * 0.32, 0.86, 1.97], [0.17, 0.15, 0.15], 16, 0.1, [0xe98aa6, 0xf6d56a, 0x79b35a], 0x4d7a45); },
  barn: (k) => { const { h, ridge } = house(k, 6.6, 4.6, 0x7a6a94, 0xc98f7c); k.box(2.5, 2, 0.16, INK, 'wood', { p: [0, 1.05, 2.27], relief: 0.4 });
    for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) k.box(0.25, 1.95, 0.08, 0x9a6257, 'wood', { p: [s * 1.95 + (i - 2) * 0.26, 1.08, 2.44] }); k.pole([s * 1.4, 0.3, 2.52], [s * 2.5, 1.85, 2.52], 0.06, PALE, 'wood'); }
    k.pole([0, ridge - 0.7, 1.4], [0, ridge - 0.7, 3.3], 0.1, BEAM, 'wood'); k.tube([[0, ridge - 0.75, 3.1], [0.03, h + 0.3, 3.1], [0, h - 0.2, 3.14]], 0.025, ROPE, 'linen'); k.box(1.1, 0.75, 0.1, INK, 'wood', { p: [0, ridge - 1.35, 1.32], relief: 0.4 }); for (let i = 0; i < 3; i++) k.leaves([2.9 - i * 0.5, 0.3, 2.9], [0.42, 0.32, 0.34], 46, 0.24, [0xe0c069, 0xcfa953], 0xb08c46); },
  forge: (k) => { for (const [x, z] of [[-1.9, 1.4], [1.9, 1.4], [-1.9, -1.5], [1.9, -1.5]] as const) { k.box(0.24, 2.3, 0.24, BEAM, 'wood', { p: [x, 1.1, z] }); k.box(0.44, 0.24, 0.44, LIME, 'rock', { p: [x, 0.06, z] }); }
    for (const z of [1.4, -1.5]) k.box(4.4, 0.2, 0.2, BEAM, 'wood', { p: [0, 2.3, z] }); k.shingles(4.9, 2.35, 0.62, 3.42, 1, 0x6b6f8c); k.shingles(4.9, 2.35, 0.62, 3.42, -1, 0x6b6f8c);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) k.box(0.5, 0.33, 0.95, 0xa58fae, 'rock', { p: [-1.9 + x * 0.5 + (y % 2) * 0.12, 0.17 + y * 0.32, -1.25], wonk: 0.06 }); for (let i = 0; i < 8; i++) k.box(0.62, 0.3, 0.62, 0x8a7596, 'rock', { p: [-1.3, 1.75 + i * 0.29, -1.3], wonk: 0.05 });
    k.lamp(new THREE.CircleGeometry(0.3, 14), { p: [-1.15, 0.78, -0.76] }); k.add(new THREE.TorusGeometry(0.34, 0.09, 6, 16), INK, 'rock', { p: [-1.15, 0.78, -0.78] });
    // The anvil on its stump, and what hangs behind it.
    k.cyl(0.36, 0.32, 0.5, 0x8c6a55, 'bark', { p: [0.5, 0.22, 0.3] }); k.box(0.42, 0.14, 0.24, IRON, 'metal', { p: [0.5, 0.52, 0.3] }); k.box(0.7, 0.18, 0.28, IRON, 'metal', { p: [0.5, 0.72, 0.3], rough: 0.35 }); k.add(new THREE.ConeGeometry(0.12, 0.36, 8), IRON, 'metal', { p: [1, 0.74, 0.3], r: [0, 0, -Math.PI / 2] });
    k.box(1.9, 0.09, 0.12, BEAM, 'wood', { p: [1, 1.8, -1.42] }); for (let i = 0; i < 5; i++) k.pole([0.35 + i * 0.32, 1.75, -1.33], [0.35 + i * 0.32, 1.25 - (i % 3) * 0.12, -1.33], 0.03, i % 2 ? IRON : PALE, i % 2 ? 'metal' : 'wood'); k.box(0.5, 0.42, 0.7, 0x7c5a48, 'wood', { p: [1.7, 0.2, -0.95] }); },
  stall: (k) => { for (const x of [-1.15, 1.15]) for (const z of [-0.42, 0.42]) k.pole([x, 0, z], [x, z > 0 ? 1.95 : 2.2, z], 0.055, BEAM, 'wood'); k.box(2.5, 0.1, 0.95, PALE, 'wood', { p: [0, 0.86, 0] }); for (let i = 0; i < 8; i++) k.box(0.29, 0.72, 0.06, 0x9c7458, 'wood', { p: [-1.05 + i * 0.3, 0.42, 0.42] });
    for (let i = 0; i < 8; i++) { const g = new THREE.PlaneGeometry(0.35, 1.55, 1, 6), p = g.getAttribute('position'); for (let j = 0; j < p.count; j++) { const v = p.getY(j) / 1.55 + 0.5; p.setXYZ(j, p.getX(j), 2.24 - v * 0.34 - Math.sin(v * 3.1) * 0.1 - (v > 0.95 ? 0.16 : 0), -0.62 + v * 1.4); } g.computeVertexNormals(); k.add(g, i % 2 ? 0xf2e6cd : 0x56978f, 'linen', { p: [-1.2 + i * 0.345, 0, 0] }); const b = g.clone(); b.index!.array.reverse(); k.add(b, i % 2 ? 0xd9ccb4 : 0x3f7a74, 'linen'); } },
  jars: (k) => { [[-0.8, 0, 0x8c3b5e], [-0.5, 0.12, 0xa2405c], [-0.2, -0.06, 0x8c3b5e], [0.15, 0.1, 0xd99a3a], [0.48, -0.02, 0x8c3b5e], [0.8, 0.12, 0xa2405c]].forEach(([x, z, c], i) => { k.cyl(0.1, 0.1, 0.2, c!, 'metal', { p: [x!, 1.02, z!], rough: 0.25, relief: 0.1 }); k.cyl(0.115, 0.1, 0.05, [0xf2e6cd, 0x9ec3b0, 0xe3a6b4][i % 3]!, 'linen', { p: [x!, 1.14, z!] }); }); },
  sign: (k) => { k.tube([[0, -0.3, 0], [0.03, 0.9, 0.01], [-0.02, 1.9, 0]], (t) => 0.1 - 0.03 * t, BEAM, 'bark'); k.box(1.25, 0.34, 0.09, PALE, 'wood', { p: [0.28, 1.55, 0.09], r: [0, 0, 0.06] }); k.add(new THREE.ConeGeometry(0.24, 0.34, 4), PALE, 'wood', { p: [1.04, 1.6, 0.09], r: [0, 0, -1.5], s: [1, 1, 0.24] }); for (const x of [-0.06, 0.06]) k.add(new THREE.ConeGeometry(0.07, 0.18, 4), BEAM, 'wood', { p: [x, 2, 0] }); },
  hollow: (k) => {
    // Split, dead at the heart, and still in leaf.
    const N = 26, M = 16, g = new THREE.CylinderGeometry(1, 1, 1, N, M, true), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), v = p.getY(i) + 0.5, flare = 0.85 * Math.exp(-v * 7) * (0.55 + 0.45 * Math.cos(a * 5 + 1)), r = lerp(1.18, 0.62, smooth(0, 1, v)) + flare + (vn(a * 2.2 + 9, v * 5) - 0.5) * 0.34, dent = 0.55 * Math.exp(-((a / 0.36) ** 2)) * smooth(0.04, 0.12, v) * (1 - smooth(0.42, 0.58, v)); p.setXYZ(i, Math.sin(a) * (r - dent) + 0.25 * v * v, v * 4.4 - 0.35, Math.cos(a) * (r - dent)); }
    g.computeVertexNormals(); k.add(g, 0x8d7078, 'bark', { relief: 1 });
    const o = new THREE.CircleGeometry(1, 18); k.add(o, 0x2c2038, 'bark', { p: [0.02, 1.25, 0.83], s: [0.3, 0.78, 1], relief: 0.3, r: [-0.1, 0, 0] });
    k.tube([[-0.34, 0.45, 0.88], [-0.36, 1.3, 0.92], [0, 2.12, 0.86], [0.38, 1.3, 0.92], [0.34, 0.45, 0.88]], 0.1, 0xa1848a, 'bark');
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4, R = 1.7 + (i % 3) * 0.5, y = 4.5 + (i % 2) * 0.9; k.tube([[Math.sin(a) * 0.4 + 0.2, 3.7, Math.cos(a) * 0.4], [Math.sin(a) * R * 0.6, y - 0.5, Math.cos(a) * R * 0.6], [Math.sin(a + 0.3) * R, y, Math.cos(a + 0.3) * R]], (t) => lerp(0.28, 0.07, t), 0x8d7078, 'bark', { seg: 8 }); k.leaves([Math.sin(a + 0.3) * R, y + 0.25, Math.cos(a + 0.3) * R], [1.15, 0.62, 1.1], 90, 0.32, [0x6aa06a, 0x8fbf74, 0x5a8f7a, 0xb0a8d6], 0x3f6a5c); }
    for (let i = 0; i < 5; i++) { const a = 1.2 + i * 1.05; k.leaves([Math.sin(a) * 1.5, 0.12, Math.cos(a) * 1.5], [0.42, 0.2, 0.36], 26, 0.16, [0x7fae62, 0x9cc26a], 0x4f7f50); } },
  amber: (k) => tree(k, 11, [0xe4b83e, 0xd89a44, 0xefd060, 0xe08a5a], 0xb9803c), amberB: (k) => tree(k, 29, [0xd06f64, 0xdc8f58, 0xe6b04c, 0xc9607a], 0xa8584e),
  sapling: (k) => { k.leaves([0, 0.34, 0], [0.5, 0.4, 0.46], 60, 0.22, [0x86b654, 0xa9c65a, 0x6fa058], 0x4f7f48); k.leaves([0.42, 0.22, 0.2], [0.3, 0.25, 0.3], 30, 0.18, [0xa9c65a, 0xc4cf68], 0x4f7f48); },
  reeds: (k) => { for (let i = 0; i < 15; i++) { const a = k.rng.next() * TAU, r = k.rng.next() * 0.3, h = k.rng.range(0.6, 1.35), x = Math.sin(a) * r, z = Math.cos(a) * r; k.tube([[x, -0.1, z], [x * 1.3, h * 0.6, z * 1.3], [x * 2.1 + 0.14, h, z * 2.1]], (t) => 0.02 * (1 - t * 0.8), i % 3 ? 0xb9b066 : 0x93a65a, 'linen', { sides: 3, seg: 4 }); if (i % 4 === 0) k.tube([[x * 1.7 + 0.08, h * 0.82, z * 1.7], [x * 2.1 + 0.14, h, z * 2.1]], 0.045, 0xa9825e, 'fur', { sides: 5, seg: 2 }); } },
  stump: (k) => { const g = new THREE.CylinderGeometry(0.42, 0.62, 0.62, 16, 3), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), q = 1 + 0.12 * Math.cos(a * 5) * (0.5 - p.getY(i)); p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); } k.add(g, 0x8a6a62, 'bark', { p: [0, 0.22, 0] }); k.cyl(0.36, 0.36, 0.03, 0xd9b48a, 'wood', { p: [0, 0.54, 0], seg: 18 }); k.leaves([0.4, 0.08, 0.3], [0.26, 0.14, 0.24], 20, 0.13, [0x7fae62], 0x4f7f50); },
  crate: (k) => crate(k), barrel: (k) => barrel(k),
  net: (k) => { for (const x of [-1.1, 1.1]) k.tube([[x, -0.2, 0], [x * 1.02, 1, 0], [x, 1.75, 0]], 0.07, BEAM, 'bark'); k.pole([-1.25, 1.62, 0], [1.25, 1.62, 0], 0.045, PALE, 'wood');
    for (let i = 0; i <= 12; i++) { const x = -1.05 + i * 0.175, sag = 1.05 + 0.2 * Math.cos(x * 1.4); k.tube([[x, 1.62, 0], [x + 0.09, 1.1, 0.06], [x - 0.02, 1.62 - sag, 0.13]], 0.011, ROPE, 'linen', { sides: 3, seg: 5 }); } for (let j = 1; j < 7; j++) k.tube([[-1.05, 1.62 - j * 0.19, 0.02 * j], [0, 1.58 - j * 0.2, 0.024 * j], [1.05, 1.62 - j * 0.19, 0.02 * j]], 0.011, ROPE, 'linen', { sides: 3, seg: 10 }); for (let i = 0; i < 5; i++) k.ball(0.09, [0xe6d9bd, 0x6aa39c][i % 2]!, 'wood', { p: [-0.9 + i * 0.45, 1.6, 0.06] }); },
  boat: (k) => { hull(k, 3.6, 1.7, 0.66, 0x5d9a98); for (const z of [-0.75, 0.55]) k.box(1.36, 0.07, 0.28, PALE, 'wood', { p: [0, 0.5, z] }); k.pole([0.3, 0.62, -1.3], [-0.42, 0.72, 1.5], 0.035, PALE, 'wood'); },
  // Captain Bristle's own, painted once a year until she stopped.
  skiff: (k) => { hull(k, 4.1, 1.95, 0.72, 0xb4584a, 0, 1.08); { const g = new THREE.SphereGeometry(1, 20, 10, 0, TAU, Math.PI / 2, Math.PI / 2); g.index!.array.reverse(); k.add(g, 0x7d4238, 'wood', { p: [0, 0.62, 0], s: [0.86, 0.6, 1.9] }); } k.box(0.94, 0.5, 0.08, 0xa04c40, 'wood', { p: [0, 0.56, -1.76], r: [-0.22, 0, 0] }); k.box(0.62, 0.34, 0.07, 0xa04c40, 'wood', { p: [0, 0.26, -1.68], r: [-0.3, 0, 0] }); for (const [z, w] of [[-1.42, 1.2], [-0.5, 1.72], [1.3, 1.16]] as const) k.box(w, 0.08, 0.34, PALE, 'wood', { p: [0, 0.36 + (z > 1 ? 0.3 : 0), z] }); for (const s of [-1, 1]) { k.box(0.1, 0.13, 0.26, BEAM, 'wood', { p: [s * 0.86, 0.68, 0.02] }); for (const z of [-0.07, 0.11]) k.cyl(0.02, 0.02, 0.17, IRON, 'metal', { p: [s * 0.86, 0.8, z] }); }
    for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.2 - i * 0.012, 0.028, 5, 16), ROPE, 'linen', { p: [0.36, 0.13 + i * 0.045, 0.78], r: [Math.PI / 2, 0, 0] }); k.box(1.1, 0.03, 2.5, 0x8a6a5c, 'wood', { p: [0, 0.07, 0] }); },
  wreck: (k) => {
    // Lying on her side with her ribs showing.
    const roll = 0.5; const part = new Kit(k.rng); hull(part, 13, 5, 3, 0x7d6a74, 0.42); for (let i = 0; i < 9; i++) { const u = (i + 1) / 10, w = 2.45 * (1 - Math.abs(u * 2 - 1) ** 2.4) ** 0.8, z = lerp(-6.5, 6.5, u), y0 = 0.72 * Math.abs(u * 2 - 1) ** 2; for (const s of [-1, 1]) part.tube([[0, y0, z], [s * w * 0.72, y0 + 0.7, z], [s * w, y0 + 2, z], [s * w * 0.94, y0 + (s > 0 && i % 3 ? 2.5 : 3.4), z]], (t) => 0.15 - 0.05 * t, 0x6a5662, 'wood', { seg: 8, sides: 6 }); }
    for (let i = 0; i < 7; i++) part.box(2.7 + 0.4 * (i % 2), 0.09, 0.36, 0x8d7a78, 'wood', { p: [-0.5, 1.95, -3 + i * 0.85], r: [0, 0, 0.05] }); part.tube([[0, 0.4, 1], [0.1, 3.5, 1.1], [0.25, 5.2, 1.3]], (t) => 0.2 - 0.05 * t, 0x7a6468, 'wood');
    part.leaves([-1.9, 0.5, -2], [0.8, 0.35, 1.5], 60, 0.24, [0x5a8f7a, 0x79a86a], 0x3f6a5c); part.leaves([1.6, 1.1, 2.6], [0.5, 0.3, 1.2], 40, 0.22, [0x5a8f7a, 0x86b27a], 0x3f6a5c);
    const g = part.done().solid; g.applyMatrix4(new THREE.Matrix4().makeRotationZ(roll).setPosition(0.6, -0.75, 0)); k.push(g); },
  mast: (k) => { k.tube([[0, -0.5, 0], [0.03, 2.6, 0], [0, 5.4, 0]], (t) => 0.2 - 0.09 * t, 0x8a6f6a, 'wood'); k.pole([-1.5, 3.7, 0.12], [1.5, 3.9, 0.12], 0.08, 0x8a6f6a, 'wood'); const g = new THREE.PlaneGeometry(2.4, 1.7, 8, 8), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x * (1 - 0.1 * (0.85 - y)), y + 0.12 * Math.sin(x * 4) * (y < 0 ? 1 : 0), 0.24 * Math.cos(x * 1.3) * Math.cos(y)); } g.computeVertexNormals(); const b = g.clone(); b.index!.array.reverse(); k.add(g, SILK, 'linen', { p: [0, 2.9, 0.16] }); k.add(b, 0x9cc0ac, 'linen', { p: [0, 2.9, 0.15] }); },
  mothship: (k) => {
    hull(k, 9.5, 3.6, 1.9, 0x8f86a4); for (let i = 0; i < 11; i++) k.box(3 * (1 - Math.abs((i - 5) / 6.4) ** 2.4), 0.09, 0.7, 0xc7b496, 'wood', { p: [0, 1.55, -3.7 + i * 0.74] });
    k.tube([[0, 0.3, 0.3], [0.04, 3.8, 0.35], [0, 6.6, 0.5]], (t) => 0.17 - 0.08 * t, 0x9a8078, 'wood');
    // The sails are wings, given one at a time and stitched together.
    const hullKit = k; k = new Kit(hullKit.rng);
    for (const s of [-1, 1]) for (const [y0, y1, w, c] of [[2.4, 4.7, 2.5, SILK], [4.6, 6.5, 1.6, 0xd2ead8]] as const) { const N = 10, M = 6, g = new THREE.PlaneGeometry(1, 1, N, M), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, reach = w * (0.62 + 0.38 * Math.sin(v * 2.6)) + 0.12 * Math.cos(v * 22) * u; p.setXYZ(i, s * (0.12 + u * reach), lerp(y0, y1, v) + u * 0.45, 0.5 + Math.sin(u * 2.6) * 0.55); } if (s < 0) g.index!.array.reverse(); g.computeVertexNormals(); const b = g.clone(); b.index!.array.reverse(); b.computeVertexNormals(); k.add(g, c, 'linen', { relief: 0.5 }); k.add(b, c, 'linen', { relief: 0.5 }); for (const v of [0.12, 0.45, 0.78]) k.tube([[s * 0.1, lerp(y0, y1, v), 0.52], [s * w * 0.5, lerp(y0, y1, v) + 0.24, 1.06], [s * w * 0.86, lerp(y0, y1, v) + 0.4, 0.98]], 0.022, 0x8aa796, 'linen', { sides: 4 }); k.add(new THREE.CircleGeometry(0.2, 14), 0x6f8f9a, 'linen', { p: [s * w * 0.55, (y0 + y1) / 2 + 0.25, 1.1] }); }
    { const g = k.done().solid; g.rotateY(1.15); k = hullKit; k.push(g); }
    k.box(1.8, 1.05, 1.7, 0xa99cba, 'wood', { p: [0, 2.05, -2.7] }); k.shingles(2.1, 1.1, 0.5, 3, 1, 0x6f7f98, [0, 0, -2.7]); k.shingles(2.1, 1.1, 0.5, 3, -1, 0x6f7f98, [0, 0, -2.7]); for (const z of [-1.8, 1.9, 2.6]) crate(k, z > 0 ? 0.8 : -0.9, 1.6, z, 0.5); },
  pier: (k) => { for (let i = 0; i < 20; i++) k.box(3.4 + 0.24 * (i % 3), 0.12, 0.46, i % 4 ? 0xb9977a : 0xa5866e, 'wood', { p: [0.05 * (i % 2), 0.3, -4.7 + i * 0.5], r: [0, (k.rng.next() - 0.5) * 0.03, 0] }); for (let i = 0; i < 5; i++) for (const s of [-1.6, 1.6]) { k.tube([[s, -3.2, -4.2 + i * 2.2], [s * 1.02, 0, -4.2 + i * 2.2], [s, 0.95, -4.2 + i * 2.2]], 0.13, BEAM, 'bark'); if (i < 4) k.tube([[s, 0.8, -4.2 + i * 2.2], [s, 0.52, -3.1 + i * 2.2], [s, 0.8, -2 + i * 2.2]], 0.035, ROPE, 'linen'); } },
  winch: (k) => { for (const x of [-0.6, 0.6]) { k.pole([x, 0, -0.35], [x, 1, 0], 0.075, BEAM, 'wood'); k.pole([x, 0, 0.35], [x, 1, 0], 0.075, BEAM, 'wood'); } k.add(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 14), PALE, 'wood', { p: [0, 0.94, 0], r: [0, 0, Math.PI / 2] }); for (let i = 0; i < 9; i++) k.add(new THREE.TorusGeometry(0.25, 0.04, 5, 14), ROPE, 'linen', { p: [-0.36 + i * 0.09, 0.94, 0], r: [0, Math.PI / 2, 0] }); for (const s of [-1, 1]) { k.box(0.07, 0.75, 0.1, IRON, 'metal', { p: [s * 0.74, 0.94, 0], r: [s * 0.6, 0, 0] }); k.pole([s * 0.72, 1.24, s * 0.21], [s * 1, 1.24, s * 0.21], 0.04, PALE, 'wood'); } k.tube([[0.2, 1.1, 0.2], [0.9, 0.7, 2], [2.6, 0.75, 5]], 0.04, ROPE, 'linen'); },
  kiln: (k) => { for (let y = 0; y < 9; y++) { const r = 1.72 * Math.sqrt(Math.max(0.03, 1 - (y / 9.4) ** 2)), n = Math.max(5, Math.round(r * 9)); for (let i = 0; i < n; i++) { const a = ((i + (y % 2) / 2) / n) * TAU; if (y < 4 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.42) continue; k.box((r * TAU) / n * 0.95, 0.27, 0.34, y % 3 ? 0xb98a86 : 0xa97a80, 'rock', { p: [Math.sin(a) * r, 0.14 + y * 0.265, Math.cos(a) * r], r: [-y * 0.09, a, 0], wonk: 0.04 }); } } k.cyl(1.2, 1.2, 1.9, 0x2c2038, 'rock', { p: [0, 0.8, 0], relief: 0.3 }); k.cyl(0.36, 0.26, 0.6, 0xa97a80, 'rock', { p: [0, 2.6, 0] }); },
  mothdoor: (k) => {
    // A frame with no wall. It only looks like a door in the evening.
    for (const s of [-1, 1]) k.tube([[s * 1.1, -0.3, 0], [s * 1.25, 1, 0.04], [s * 0.95, 2.1, 0], [s * 0.1, 2.9, 0], [s * -0.35, 2.66, 0.05]], (t) => 0.13 - 0.07 * t, 0x9aa79a, 'bark', { seg: 16 }); for (let i = 0; i < 7; i++) { const a = -1.15 + i * 0.38; k.tube([[a, 2.55 - Math.abs(a) * 0.75, 0], [a + 0.03, 2, 0.04], [a, 1.62 - (i % 3) * 0.2, 0]], 0.012, 0xc9ddcf, 'linen', { sides: 3 }); k.ball(0.07, SILK, 'linen', { p: [a, 1.56 - (i % 3) * 0.2, 0] }); } for (const s of [-1, 1]) k.leaves([s * 1.15, 0.1, 0.1], [0.34, 0.2, 0.32], 26, 0.14, [0x8fbf9a, 0xb7d6b0], 0x4f7f60); },
};
const SPOT: Record<SpotLook, (k: Kit) => void> = {
  jam: (k) => { for (const [x, z, r] of [[0, 0, 0.2], [0.25, 0.1, 0.09], [0.36, 0.22, 0.05], [-0.18, 0.14, 0.07]] as const) k.ball(r, 0x8f2f52, 'metal', { p: [x, 0.02, z], s: [1, 0.14, 1], rough: 0.2, relief: 0.1 }); k.cyl(0.12, 0.12, 0.24, 0xd7cfe0, 'metal', { p: [-0.12, 0.12, -0.22], r: [0, 0, 1.45], rough: 0.2, relief: 0.1 }); },
  page: (k) => { const g = new THREE.BoxGeometry(0.62, 0.02, 0.46, 8, 1, 6), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.06 + 0.07 * Math.sin(p.getX(i) * 5 + 1) + 0.05 * p.getZ(i)); g.computeVertexNormals(); k.add(g, 0xf4e8c8, 'linen', { relief: 0.4, vary: 0 }); for (let i = 0; i < 6; i++) k.box(0.4 - (i % 3) * 0.06, 0.012, 0.022, 0x5a5078, 'linen', { p: [-0.02, 0.115 + 0.02 * Math.sin(i), -0.16 + i * 0.06], r: [0, 0, 0.12] }); },
  ear: () => {}, door: () => {},
  herb: (k) => { for (let i = 0; i < 7; i++) { const a = i * 0.9, h = 0.34 + (i % 3) * 0.09; k.tube([[0, 0, 0], [Math.sin(a) * 0.08, h * 0.6, Math.cos(a) * 0.08], [Math.sin(a) * 0.19, h, Math.cos(a) * 0.19]], 0.014, 0x7fa88a, 'linen', { sides: 4 }); k.ball(0.075, 0xdcefe2, 'linen', { p: [Math.sin(a) * 0.2, h + 0.03, Math.cos(a) * 0.2], s: [0.8, 1.3, 0.4], r: [0.4, a, 0] }); } },
  cache: (k) => { k.box(0.5, 0.26, 0.34, 0x8f98ad, 'metal', { p: [0, 0.12, 0] }); k.box(0.52, 0.1, 0.36, 0xa7b0c2, 'metal', { p: [0, 0.29, 0] }); k.box(0.12, 0.38, 0.38, SILK, 'linen', { p: [0.04, 0.17, 0] }); k.box(0.9, 0.16, 0.7, LIME, 'rock', { p: [-0.55, 0.08, -0.25], r: [0, 0.4, 0.16] }); },
  parcel: (k) => { crate(k, 0, 0, 0, 0.44, 0xc9a27c); k.tube([[-0.22, 0.45, 0], [0, 0.6, 0.02], [0.22, 0.45, 0]], 0.025, ROPE, 'linen'); },
  rope: (k) => { for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.26 - i * 0.012, 0.05, 6, 20), ROPE, 'linen', { p: [0.01 * i, 0.05 + i * 0.075, 0], r: [Math.PI / 2, 0, 0] }); k.tube([[0.24, 0.2, 0], [0.5, 0.05, 0.1], [0.75, 0.04, -0.05]], 0.045, ROPE, 'linen'); },
  wick: (k) => { k.cyl(0.13, 0.12, 0.2, 0xf1e2c4, 'linen', { p: [0, 0.1, 0] }); for (let i = 0; i < 3; i++) k.add(new THREE.TorusGeometry(0.13, 0.022, 5, 16), 0xfaf3e0, 'knit', { p: [0, 0.05 + i * 0.05, 0], r: [Math.PI / 2, 0, 0] }); k.tube([[0.1, 0.18, 0], [0.2, 0.3, 0.02], [0.14, 0.42, 0]], 0.02, 0xfaf3e0, 'knit'); },
};

const d0 = new THREE.Vector3();
const cache = new Map<string, Model | null>();
export function kitModel(id: ModelName): Model | null {
  let m = cache.get(id);
  if (m === undefined) {
    const f = id.startsWith('spot-') ? SPOT[id.slice(5) as SpotLook] : BUILD[id as KitModel | Extra];
    if (!f) m = null; else { const k = new Kit(new Rng(clamp(id.length * 97 + id.charCodeAt(0), 1, 99999))); f(k); m = k.empty ? null : k.done(); }
    cache.set(id, m);
  }
  return m;
}
