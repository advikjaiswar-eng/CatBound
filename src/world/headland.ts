import * as THREE from 'three';
import { clamp, lerp, Rng, smooth, TAU } from '../core/math';
import { Kit } from './kit';
import { valueNoise as vn, type Terrain } from './terrain';

const fbm = (x: number, y: number) => vn(x, y) * 0.55 + vn(x * 2.1 + 9, y * 2.1) * 0.3 + vn(x * 4.3, y * 4.3 + 17) * 0.15;
/** How much of the sea floor is mapped once there is more than the harbour to look at, and how finely. */
export const WIDE = { span: 720, cells: 360 } as const;

/**
 * The rest of the island. The map is a square with the town in it, which nobody can tell from inside. From the boat and
 * from the mountain it is a slab with its sides cut off, so this carries the hills on behind it and down to a shore.
 */
export class Headland {
  private readonly half: number;
  constructor(private readonly t: Terrain) { this.half = t.half - 0.01; }
  /** How far the land goes on past the edge of the map, by direction. 0 is out to sea, and it is longest inland. */
  private reach(a: number) { const back = (1 - Math.cos(a)) / 2, u = Math.sin(a) * 2.3 + 20, v = Math.cos(a) * 2.3 + 20; return (lerp(46, 150, smooth(0.3, 1, back)) + 46 * smooth(0.3, 0.04, Math.abs(Math.abs(a) - 1.45) / 1.6)) * (0.62 + 0.76 * fbm(u, v)) + 26 * (fbm(u * 3.1, v * 3.1) - 0.5); }
  /** Height anywhere. Inside the map it is the map. */
  at(x: number, z: number) {
    const H = this.half, k = Math.max(Math.abs(x), Math.abs(z)) / H; if (k <= 1) return this.t.heightAt(x, z);
    const ex = x / k, ez = z / k, e = this.t.heightAt(ex, ez), r = Math.hypot(x, z), d = r - r / k, a = Math.atan2(x, z), s = d / this.reach(a);
    const land = smooth(1.5, 14, e), back = smooth(0.35, 0.95, (1 - Math.cos(a)) / 2), hump = Math.sin(Math.PI * clamp(s * 1.05, 0, 1)) ** 1.4;
    const point = smooth(0.34, 0.06, Math.abs(Math.abs(a) - 1.45) / 1.6); const peaks = hump * (12 + 52 * back) * (0.25 + 1.2 * fbm(x / 62 + 5, z / 62)), rough = (fbm(x / 19, z / 19 + 30) - 0.5) * 11 * smooth(0, 0.16, s);
    // Down to the water in a slope with a cliff in it, never in a line.
    const high = e * (1 - smooth(lerp(0.12, 0.0, point), lerp(0.92, 0.55, point), s)) + peaks * (1 - 0.55 * point) + rough * (1 + 0.6 * point) + point * 9 * smooth(0, 0.2, s) * (1 - s) * fbm(x / 13 + 90, z / 13), shore = smooth(0.7, 1.04, s);
    return lerp(lerp(e, e - 7 * smooth(0, 60, d), smooth(0, 30, d)), lerp(high, -9, shore), land);
  }
  /** The floor as the water sees it: falling away from the beach with no square in it. */
  bed(x: number, z: number) { return this.at(x, z) - 9 * smooth(42, 104, z + 26 * (fbm(x / 34 + 3, z / 34) - 0.5) + 0.0016 * x * x); }

  floor() {
    const n = WIDE.cells, h = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = this.bed(((i + 0.5) / n - 0.5) * WIDE.span, ((j + 0.5) / n - 0.5) * WIDE.span);
    const map = new THREE.DataTexture(h, n, n, THREE.RedFormat, THREE.FloatType); map.magFilter = map.minFilter = THREE.NearestFilter; map.needsUpdate = true; return map;
  }
  /** From just under the edge of the map, outwards, close together where it joins. */
  land() {
    const side = 72, N = side * 4, rings = [-4, 0, 3, 7, 12, 18, 25, 33, 42, 52, 63, 75, 88, 102, 117, 133, 150, 168, 187, 207, 228], pos: number[] = [], idx: number[] = [], H = this.half;
    for (const d of rings) for (let i = 0; i < N; i++) {
      const q = Math.floor(i / side), f = ((i % side) / side) * 2 - 1, [x, z] = ([[f, 1], [1, -f], [-f, -1], [-1, f]] as const)[q]!, l = Math.hypot(x, z) * H, k = (l + d) / l; const X = x * H * k, Z = z * H * k;
      pos.push(X, d < 0 ? this.at(X, Z) - 1.5 : d === 0 ? this.t.heightAt(X, Z) : this.at(X, Z), Z);
    }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N, c = a + N, d = b + N; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  /** A fir for the far side of the water, in forty triangles. Nobody gets near one. */
  static fir() { const k = new Kit(new Rng(77)); for (const [r, h, y, c] of [[1.15, 1.9, 1.1, 0x35544c], [0.88, 1.8, 2.2, 0x3d6052], [0.56, 1.7, 3.3, 0x476c58]] as const) { const g = new THREE.ConeGeometry(r, h, 6, 1, true).toNonIndexed(); g.computeVertexNormals(); k.add(g, c, 'bark', { p: [0, y + 0.3, 0], r: [0.05 * (y - 2), y * 1.7, 0] }); } return k.done().solid; }
  /** Stacks the sea has cut off, past both ends of the beach, and what is left of older ones. */
  rocks() {
    const rng = new Rng(903), out: { x: number; z: number; w: number; h: number; yaw: number }[] = [];
    for (const [cx, cz, n, big] of [[150, 30, 8, 1], [176, 62, 6, 0.6], [-150, 34, 8, 1], [-182, 74, 7, 0.55], [205, -40, 5, 0.8]] as const) for (let i = 0; i < n; i++) { const a = rng.next() * TAU, d = Math.sqrt(rng.next()) * 26, w = rng.range(3, 9) * big * (i ? 0.65 : 1.3); out.push({ x: cx + Math.sin(a) * d * 1.4, z: cz + Math.cos(a) * d, w, h: w * rng.range(0.7, i ? 1.3 : 2.3), yaw: rng.next() * TAU }); }
    return out;
  }
  /** Where firs stand on it: in woods, on the gentler ground. */
  *trees(n: number) {
    const rng = new Rng(611); for (let i = 0, k = 0; i < n * 14 && k < n; i++) {
      const a = rng.next() * TAU, r = rng.range(97, 250), x = Math.sin(a) * r, z = Math.cos(a) * r, y = this.at(x, z); const shelf = Math.max(Math.abs(x), Math.abs(z)) < this.half + 6; if (y < (shelf ? 20 : 4) || fbm(x / 30 + 60, z / 30) < (shelf ? 0.36 : 0.44)) continue;
      if (Math.hypot(this.at(x + 2, z) - y, this.at(x, z + 2) - y) > 2.4) continue; k++; yield { x, y, z, yaw: rng.next() * TAU, s: rng.range(1.5, 2.9) };
    }
  }
}
