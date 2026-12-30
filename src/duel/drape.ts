import * as THREE from 'three';
import { clamp, smooth } from '../core/math';

/** How finely the push is worked out: directions round the body, and heights. */
const DIRS = 64 /* a power of two */, ROWS = 18, QUARTER = DIRS / 4, TURN = Math.PI * 2;
const COS = Array.from({ length: DIRS }, (_, i) => Math.cos((i / DIRS) * TURN)), FAR = Array.from({ length: QUARTER * 2 - 1 }, (_, i) => 1 / Math.cos(((i + 1 - QUARTER) / DIRS) * TURN)), SIN = Array.from({ length: DIRS }, (_, i) => Math.sin((i / DIRS) * TURN));
/** How far out an outline is in direction `a`: the nearest of the straight lines that close it in. */
const reach = (lines: Float32Array, row: number, a: number) => { let o = 1e9; for (let k = 0, n = a + 1 - QUARTER + DIRS; k < FAR.length; k++, n++) { const q = lines[row + (n & (DIRS - 1))]! * FAR[k]!; if (q < o) o = q; } return o; };
/** The skirt before anything touches it. A fold or a pouch that stands out from it does not count. */
export interface Hang { /** Where it leaves the belt, and how far down it goes from there. */ top: number; drop: number; /** How wide it is this far down, and how it is squashed. */ radius: (down: number) => number; wide: number; deep: number; /** Cloth this far off the skin. */ clear: number; /** The furthest it will be pushed. */ give: number }

/**
 * A skirt that legs cannot come through. At every height it is pulled tight round its own shape and whatever is inside
 * it, and below a knee it hangs straight down from the knee. Where nothing touches it, it is exactly as it was made.
 */
export class Drape {
  readonly geometry: THREE.BufferGeometry;
  private readonly pos: THREE.BufferAttribute; private readonly nor: THREE.BufferAttribute; private readonly made: Float32Array; private readonly faced: Float32Array;
  /** Which points hang below the belt, and where each is on the grid. */ private readonly low: number[] = []; private readonly cell: number[] = [];
  private readonly own = new Float32Array(ROWS * DIRS); private readonly bare = new Float32Array(ROWS * DIRS); private readonly held = new Float32Array(ROWS * DIRS); /** Push outward, and how it changes round the body and downward. */ private readonly push = [0, 1, 2].map(() => new Float32Array(ROWS * DIRS)); private readonly v = new THREE.Vector3(); private moved = false;

  /** `made` hangs round its own upright axis. It needs normals. */
  constructor(made: THREE.BufferGeometry, private readonly hang: Hang) {
    const g = this.geometry = made.clone(), { top, drop, radius, wide, deep } = hang; this.pos = g.getAttribute('position') as THREE.BufferAttribute; this.nor = g.getAttribute('normal') as THREE.BufferAttribute; this.made = Float32Array.from(this.pos.array); this.faced = Float32Array.from(this.nor.array);
    this.pos.setUsage(THREE.DynamicDrawUsage); this.nor.setUsage(THREE.DynamicDrawUsage); g.setAttribute('rest', new THREE.BufferAttribute(this.made.slice(), 3));
    for (let i = 0; i < this.pos.count; i++) { const down = top - this.pos.getY(i); if (down <= 0) continue; this.low.push(i); this.cell.push(((Math.atan2(this.pos.getZ(i), this.pos.getX(i)) / TURN + 1) % 1) * DIRS, clamp(down / drop, 0, 1) * (ROWS - 1)); }
    for (let r = 0; r < ROWS; r++) for (let n = 0; n < DIRS; n++) this.own[r * DIRS + n] = radius((r / (ROWS - 1)) * drop) * Math.hypot(wide * COS[n]!, deep * SIN[n]!);
    for (let r = 0; r < ROWS; r++) for (let a = 0; a < DIRS; a++) this.bare[r * DIRS + a] = reach(this.own, r * DIRS, a);
  }

  /** `balls` are what is inside: centre and size, close enough together to be a leg. `into` takes them to the skirt's own space. */
  update(into: THREE.Matrix4, balls: readonly THREE.Vector4[]) {
    const { own, bare, held, v } = this, [push, round, along] = this.push as [Float32Array, Float32Array, Float32Array], { top, drop, clear, give } = this.hang, step = drop / (ROWS - 1); held.set(own); let any = false;
    for (const b of balls) {
      v.set(b.x, b.y, b.z).applyMatrix4(into); const size = b.w + clear;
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
    this.low.forEach((i, q) => {
      const a = this.cell[q * 2]!, h = this.cell[q * 2 + 1]!, a0 = Math.floor(a) % DIRS, a1 = (a0 + 1) % DIRS, r0 = Math.floor(h), r1 = Math.min(ROWS - 1, r0 + 1), ka = a - Math.floor(a), kh = h - r0, at = (f: Float32Array) => (f[r0 * DIRS + a0]! * (1 - ka) + f[r0 * DIRS + a1]! * ka) * (1 - kh) + (f[r1 * DIRS + a0]! * (1 - ka) + f[r1 * DIRS + a1]! * ka) * kh;
      const x = this.made[i * 3]!, y = this.made[i * 3 + 1]!, z = this.made[i * 3 + 2]!, far = Math.hypot(x, z) || 1, o = at(push), k = 1 + o / far, cx = x / far, cz = z / far;
      this.pos.setXYZ(i, x * k, y, z * k);
      // The cloth leans where the push grows, and its face leans with it. The folds it was made with stay.
      const nx = this.faced[i * 3]!, ny = this.faced[i * 3 + 1]!, nz = this.faced[i * 3 + 2]!; if (o <= 0) { this.nor.setXYZ(i, nx, ny, nz); return; }
      const out = nx * cx + nz * cz, side = (nz * cx - nx * cz - (at(round) / far) * out) / k; v.set(cx * out - cz * side, ny - at(along) * out, cz * out + cx * side).normalize(); this.nor.setXYZ(i, v.x, v.y, v.z);
    });
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}
