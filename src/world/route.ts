import { LANTERN, MAP } from '../data/world';
import type { Terrain } from './terrain';

export type P = { x: number; z: number };
/** Ways round things, on a 1.25 m grid. Carts, companions and the test player all ask here. */
const CELL = 1.25, N = 128, idx = (v: number) => Math.min(N - 1, Math.max(0, Math.round(v / CELL) + N / 2)), pos = (i: number) => (i - N / 2) * CELL;
const grids = new WeakMap<Terrain, Map<number, Uint8Array>>();
/** What cannot be crossed by something this wide. */
function blocked(t: Terrain, wide: number) {
  let all = grids.get(t); if (!all) grids.set(t, (all = new Map())); const had = all.get(wide); if (had) return had;
  const low = MAP?.sea?.low ?? -99, block = new Uint8Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (Math.hypot(pos(x), pos(z)) > 76.5 || t.heightAt(pos(x), pos(z)) < low - 0.6 || t.slopeAt(pos(x), pos(z)) > 1.1) block[z * N + x] = 1;
  const solid = [...t.props.map((p) => [p.x, p.z, p.radius] as const), [LANTERN.x, LANTERN.z, 1.9] as const];
  for (const [px, pz, r] of solid) { const m = r + wide; for (let z = idx(pz - m); z <= idx(pz + m); z++) for (let x = idx(px - m); x <= idx(px + m); x++) if (Math.hypot(pos(x) - px, pos(z) - pz) < m) block[z * N + x] = 1; }
  all.set(wide, block); return block;
}
const furniture = new WeakMap<Terrain, Uint8Array>();
/** Things people have put down since. Ways go round them, but nothing else is moved to make room. */
export function furnish(t: Terrain, list: readonly (P & { r: number })[]) {
  const on = new Uint8Array(N * N); for (const o of list) { const m = o.r + 0.15; for (let z = idx(o.z - m); z <= idx(o.z + m); z++) for (let x = idx(o.x - m); x <= idx(o.x + m); x++) if (Math.hypot(pos(x) - o.x, pos(z) - o.z) < m) on[z * N + x] = 1; } furniture.set(t, on);
}
/** Shortest dry way there. Nothing when there is none. */
export function route(t: Terrain, from: P, to: P, slack = 1.6, wide = 0.55): P[] | null {
  const block = blocked(t, wide), put = furniture.get(t), start = idx(from.z) * N + idx(from.x), prev = new Int32Array(N * N).fill(-1), q = [start]; prev[start] = start;
  let end = -1;
  for (let h = 0; h < q.length; h++) {
    const c = q[h]!, x = c % N, z = (c / N) | 0;
    if (Math.hypot(pos(x) - to.x, pos(z) - to.z) < slack) { end = c; break; }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
      const k = nz * N + nx; if (prev[k] !== -1 || block[k] || put?.[k] && !put[c] || dx && dz && (block[z * N + nx] || block[nz * N + x])) continue;
      prev[k] = c; q.push(k);
    }
  }
  if (end < 0) return null;
  const out = []; for (let c = end; c !== start; c = prev[c]!) out.push({ x: pos(c % N), z: pos((c / N) | 0) });
  return out.reverse();
}
export const open = (t: Terrain, x: number, z: number, wide: number) => !blocked(t, wide)[idx(z) * N + idx(x)];
/** The same place, or the nearest one with room to stand. */
export function clearing(t: Terrain, p: P, wide = 0.9, also: (q: P) => boolean = () => true): P {
  const low = (MAP?.sea?.low ?? -99) - 0.3, ok = (x: number, z: number) => open(t, x, z, wide) && t.heightAt(x, z) > low && t.slopeAt(x, z) < 0.8 && also({ x, z });
  for (let r = 0; r < 16; r += 0.7) for (let i = 0, n = r ? Math.ceil(r * 5) : 1; i < n; i++) { const a = (i / n) * Math.PI * 2, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (ok(x, z)) return { x, z }; }
  return { x: p.x, z: p.z };
}
/** A walked way with its corners taken off, a point about every metre. */
export function smoothed(pts: readonly P[], rounds = 3): P[] {
  let a = pts.map((p) => ({ ...p }));
  for (let k = 0; k < rounds; k++) a = a.map((p, i) => (i === 0 || i === a.length - 1 ? p : { x: (a[i - 1]!.x + 2 * p.x + a[i + 1]!.x) / 4, z: (a[i - 1]!.z + 2 * p.z + a[i + 1]!.z) / 4 }));
  return a;
}
/** Something that goes along a way at its own pace. */
export class Walker {
  x = 0; z = 0; yaw = 0; gone = 0; readonly length: number; private i = 0; private into = 0;
  constructor(readonly way: readonly P[]) { const a = way[0]!; this.x = a.x; this.z = a.z; this.length = way.reduce((l, p, k) => (k ? l + Math.hypot(p.x - way[k - 1]!.x, p.z - way[k - 1]!.z) : 0), 0); const b = way[1]; if (b) this.yaw = Math.atan2(b.x - a.x, b.z - a.z); }
  get over() { return this.i >= this.way.length - 1; }
  get left() { return Math.max(0, this.length - this.gone); }
  step(d: number) {
    while (d > 0 && !this.over) {
      const a = this.way[this.i]!, b = this.way[this.i + 1]!, l = Math.hypot(b.x - a.x, b.z - a.z), can = Math.min(d, l - this.into); this.into += can; this.gone += can; d -= can;
      if (l > 1e-4) { const k = Math.min(1, this.into / l); this.x = a.x + (b.x - a.x) * k; this.z = a.z + (b.z - a.z) * k; this.yaw = Math.atan2(b.x - a.x, b.z - a.z); }
      if (this.into >= l - 1e-6) { this.i++; this.into = 0; }
    }
  }
}
/** Through several places in order. Anything that cannot be reached is walked at in a straight line. */
export function wayThrough(t: Terrain, stops: readonly P[], wide = 0.55): P[] {
  const out: P[] = [{ x: stops[0]!.x, z: stops[0]!.z }]; for (let i = 1; i < stops.length; i++) { const a = out[out.length - 1]!, b = stops[i]!; out.push(...(route(t, a, b, 1.3, wide) ?? []), { x: b.x, z: b.z }); } return smoothed(out);
}
