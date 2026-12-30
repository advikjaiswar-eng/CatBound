import * as THREE from 'three';
import { craft, type CraftMaterial } from '../assets/craft';
import { clamp, smooth } from '../core/math';
import type { Limb } from './limb';

/** How finely the push is worked out: directions round the body, and heights. */
const DIRS = 64 /* a power of two */, ROWS = 18, QUARTER = DIRS / 4, TURN = Math.PI * 2, /** Metres. */ STILL = 0.0005, /** How far the folds of a skirt stand out, and how gently what lies over it starts to move. */ FOLD = 0.045, SOFT = 0.02;
const COS = Array.from({ length: DIRS }, (_, i) => Math.cos((i / DIRS) * TURN)), FAR = Array.from({ length: QUARTER * 2 - 1 }, (_, i) => 1 / Math.cos(((i + 1 - QUARTER) / DIRS) * TURN)), SIN = Array.from({ length: DIRS }, (_, i) => Math.sin((i / DIRS) * TURN));
/** How far out an outline is in direction `a`: the nearest of the straight lines that close it in. */
const reach = (lines: Float32Array, row: number, a: number) => { let o = 1e9; for (let k = 0, n = a + 1 - QUARTER + DIRS; k < FAR.length; k++, n++) { const q = lines[row + (n & (DIRS - 1))]! * FAR[k]!; if (q < o) o = q; } return o; };
/** The skirt before anything touches it. A fold or a pouch that stands out from it does not count. */
export interface Hang { /** Where it leaves the belt, and how far down it goes from there. */ top: number; drop: number; /** How wide it is this far down, and how it is squashed. */ radius: (down: number) => number; wide: number; deep: number; /** Cloth this far off the skin. */ clear: number; /** The furthest it will be pushed. */ give: number }

interface Layer { geometry: THREE.BufferGeometry; pos: THREE.BufferAttribute; nor: THREE.BufferAttribute; made: Float32Array; faced: Float32Array; /** Which points hang below the belt, and where each is on the grid. */ low: number[]; cell: number[] }

/** The same surface with no edge below `top` longer than `most`. An edge is only ever cut in half, so two sides of one always agree. */
export function finer(g: THREE.BufferGeometry, top: number, most: number): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g, names = Object.keys(src.attributes), sizes = names.map((n) => src.getAttribute(n).itemSize), at = names.indexOf('position'), out: number[][] = names.map(() => []); type P = number[][];
  const point = (i: number): P => names.map((n, k) => Array.from({ length: sizes[k]! }, (_, c) => src.getAttribute(n).getComponent(i, c))), far = (a: P, b: P) => Math.hypot(a[at]![0]! - b[at]![0]!, a[at]![1]! - b[at]![1]!, a[at]![2]! - b[at]![2]!), half = (a: P, b: P): P => a.map((q, k) => q.map((x, c) => (x + b[k]![c]!) / 2));
  const cut = (a: P, b: P, c: P) => {
    const ab = far(a, b), bc = far(b, c), ca = far(c, a), long = Math.max(ab, bc, ca);
    if (long <= most || Math.min(a[at]![1]!, b[at]![1]!, c[at]![1]!) >= top) { for (const q of [a, b, c]) q.forEach((x, k) => out[k]!.push(...x)); return; }
    if (long === ab) { const m = half(a, b); cut(a, m, c); cut(m, b, c); } else if (long === bc) { const m = half(b, c); cut(a, b, m); cut(a, m, c); } else { const m = half(c, a); cut(a, b, m); cut(m, b, c); }
  };
  for (let i = 0; i < src.getAttribute('position').count; i += 3) cut(point(i), point(i + 1), point(i + 2));
  const o = new THREE.BufferGeometry(); names.forEach((n, k) => o.setAttribute(n, new THREE.BufferAttribute(new Float32Array(out[k]!), sizes[k]!))); return o;
}

/**
 * A skirt that legs cannot come through. At every height it is pulled tight round its own shape and whatever is inside
 * it, and below a knee it hangs straight down from the knee. Where nothing touches it, it is exactly as it was made.
 * What is worn over it moves only where the skirt would otherwise come through.
 */
export class Drape {
  private readonly layers: Layer[];
  private readonly own = new Float32Array(ROWS * DIRS); private readonly bare = new Float32Array(ROWS * DIRS); private readonly held = new Float32Array(ROWS * DIRS); /** Push outward, and how it changes round the body and downward. */ private readonly push = [0, 1, 2].map(() => new Float32Array(ROWS * DIRS)); private readonly v = new THREE.Vector3(); private moved = false;
  /** Where everything inside was when the cloth was last worked out. */ private last = new Float32Array(0);
  /** The cloth to draw, in the order it was given. */ get cloth() { return this.layers.map((l) => l.geometry); }

  /** `made` hangs round its own upright axis, the skirt first and then what goes over it. All of it needs normals. */
  constructor(private readonly hang: Hang, ...made: THREE.BufferGeometry[]) {
    const { top, drop, radius, wide, deep } = hang;
    this.layers = made.map((m) => {
      const geometry = m.clone(), pos = geometry.getAttribute('position') as THREE.BufferAttribute, nor = geometry.getAttribute('normal') as THREE.BufferAttribute, l: Layer = { geometry, pos, nor, made: Float32Array.from(pos.array), faced: Float32Array.from(nor.array), low: [], cell: [] };
      pos.setUsage(THREE.DynamicDrawUsage); nor.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute('rest', new THREE.BufferAttribute(l.made.slice(), 3));
      for (let i = 0; i < pos.count; i++) { const down = top - pos.getY(i); if (down <= 0) continue; l.low.push(i); l.cell.push(((Math.atan2(pos.getZ(i), pos.getX(i)) / TURN + 1) % 1) * DIRS, clamp(down / drop, 0, 1) * (ROWS - 1)); }
      return l;
    });
    for (let r = 0; r < ROWS; r++) for (let n = 0; n < DIRS; n++) this.own[r * DIRS + n] = radius((r / (ROWS - 1)) * drop) * Math.hypot(wide * COS[n]!, deep * SIN[n]!);
    for (let r = 0; r < ROWS; r++) for (let a = 0; a < DIRS; a++) this.bare[r * DIRS + a] = reach(this.own, r * DIRS, a);
  }

  /** `balls` are what is inside: centre and size, close enough together to be a leg. `into` takes them to the skirt's own space. At `hold` 0 the cloth lets go of them. */
  update(into: THREE.Matrix4, balls: readonly THREE.Vector4[], hold = 1) {
    const { own, bare, held, v } = this, [push, round, along] = this.push as [Float32Array, Float32Array, Float32Array], { top, drop, clear, give } = this.hang, step = drop / (ROWS - 1);
    // Someone standing still costs nothing: under half a millimetre, the cloth stays as it is.
    if (this.last.length !== balls.length * 4) this.last = new Float32Array(balls.length * 4).fill(1e9); let far = 0; const { last } = this, here = (b: THREE.Vector4) => { v.set(b.x, b.y, b.z).applyMatrix4(into); v.x *= hold; v.z *= hold; return b.w * hold; };
    balls.forEach((b, i) => { const w = here(b); far = Math.max(far, Math.abs(v.x - last[i * 4]!), Math.abs(v.y - last[i * 4 + 1]!), Math.abs(v.z - last[i * 4 + 2]!), Math.abs(w - last[i * 4 + 3]!)); }); if (far < STILL) return;
    balls.forEach((b, i) => { const w = here(b); last.set([v.x, v.y, v.z, w], i * 4); }); held.set(own); let any = false;
    for (const b of balls) {
      const size = here(b) + clear;
      for (let r = 0; r < ROWS; r++) {
        const up = v.y - top + r * step, flat = size * size - up * up; if (flat <= 0) continue; const w = Math.sqrt(flat);
        for (let n = 0; n < DIRS; n++) { const o = v.x * COS[n]! + v.z * SIN[n]! + w, j = r * DIRS + n; if (o > held[j]!) { held[j] = o; any = true; } }
      }
    }
    if (!any && !this.moved) return; this.moved = any;
    for (let j = DIRS; j < ROWS * DIRS; j++) held[j] = Math.max(held[j]!, held[j - DIRS]!);
    for (let r = 0; r < ROWS; r++) { const near = smooth(0, 0.05, r * step); for (let a = 0; a < DIRS; a++) {
      const j = r * DIRS + a, o = Math.max(0, reach(held, r * DIRS, a) - bare[j]!) * near; push[j] = o < give / 2 ? o : give - (give * give) / (4 * o);
    } }
    for (let r = 0; r < ROWS; r++) for (let a = 0; a < DIRS; a++) { const j = r * DIRS + a, u = Math.max(0, r - 1), d = Math.min(ROWS - 1, r + 1); round[j] = ((push[r * DIRS + ((a + 1) % DIRS)]! - push[r * DIRS + ((a + DIRS - 1) % DIRS)]!) * DIRS) / (2 * TURN); along[j] = (push[u * DIRS + a]! - push[d * DIRS + a]!) / ((d - u) * step); }
    this.layers.forEach(({ pos, nor, made, faced, low, cell }, layer) => {
      low.forEach((i, q) => {
        const a = cell[q * 2]!, h = cell[q * 2 + 1]!, a0 = Math.floor(a) % DIRS, a1 = (a0 + 1) % DIRS, r0 = Math.floor(h), r1 = Math.min(ROWS - 1, r0 + 1), ka = a - Math.floor(a), kh = h - r0, at = (f: Float32Array) => (f[r0 * DIRS + a0]! * (1 - ka) + f[r0 * DIRS + a1]! * ka) * (1 - kh) + (f[r1 * DIRS + a0]! * (1 - ka) + f[r1 * DIRS + a1]! * ka) * kh;
        const x = made[i * 3]!, y = made[i * 3 + 1]!, z = made[i * 3 + 2]!, far = Math.hypot(x, z) || 1, cx = x / far, cz = z / far; let o = at(push), lean = 1;
        if (layer && o > 0) { const t = at(bare) + FOLD + o - far, soft = t <= -SOFT ? 0 : t >= SOFT ? t : (t + SOFT) ** 2 / (4 * SOFT); if (soft < o) { o = soft; lean = clamp((t + SOFT) / (2 * SOFT), 0, 1); } }
        const k = 1 + o / far;
        pos.setXYZ(i, x * k, y, z * k);
        // The cloth leans where the push grows, and its face leans with it. The folds it was made with stay.
        const nx = faced[i * 3]!, ny = faced[i * 3 + 1]!, nz = faced[i * 3 + 2]!; if (o <= 0) { nor.setXYZ(i, nx, ny, nz); return; }
        const out = nx * cx + nz * cz, side = (nz * cx - nx * cz - ((at(round) * lean) / far) * out) / k; v.set(cx * out - cz * side, ny - at(along) * lean * out, cz * out + cx * side).normalize(); nor.setXYZ(i, v.x, v.y, v.z);
      });
      pos.needsUpdate = nor.needsUpdate = true;
    });
  }
}

/** The tunic every cat wears, Wick's own or a dyed copy of it, from the middle of the torso. The pouch and the folds stand out from this, and do not count. */
const TUNIC: Hang = { top: -0.12, drop: 0.13, radius: (d) => 0.182 + d * 0.14, wide: 1, deep: 1.05, clear: 0.02, give: 0.16 };
export class Tunic {
  readonly material: CraftMaterial; private readonly drape: Drape; private readonly thighs: THREE.Vector4[]; private readonly m = new THREE.Matrix4();
  /** Puts cloth that moves on `torso` and on whatever is worn `over` it. */
  constructor(private readonly body: THREE.Object3D, private readonly torso: THREE.Mesh, legs: readonly Limb[], over: readonly THREE.Mesh[] = []) {
    this.drape = new Drape(TUNIC, torso.geometry, ...over.map((o) => finer(o.geometry, TUNIC.top, 0.04))); this.material = craft({ rest: true }); torso.material = this.material;
    [torso, ...over].forEach((o, i) => { o.geometry = this.drape.cloth[i]!; o.frustumCulled = false; });
    // Down to just below the knee: the rest of a leg is out from under it.
    this.thighs = legs.flatMap((l) => l.line.slice(0, 8));
  }
  /** After the legs have been put where they go. `hold` 0 is for sitting: a lap comes out from under a tunic. */
  update(hold = 1) { this.body.updateMatrix(); this.torso.updateMatrix(); this.drape.update(this.m.multiplyMatrices(this.body.matrix, this.torso.matrix).invert(), this.thighs, hold); }
}
