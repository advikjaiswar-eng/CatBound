import { clamp } from '../core/math';
import { open, type P } from '../world/route';
import type { Terrain } from '../world/terrain';
import type { Beat, Who } from './script';
import type { UpgradeId } from './state';
export type Smith = 'marrow' | 'moss' | 'hob';
export const isSmith = (id: string): id is Smith => id === 'marrow' || id === 'moss' || id === 'hob';
/** Where somebody works, which way they face over it, and where a cat can sit and watch. */
export interface Station { by: Smith; x: number; z: number; yaw: number; worker: P; seat: P }
/** What is being made, and where. */
export interface Making { u: UpgradeId; by: Smith; at: Station }

/** How far behind the work they stand. */
const BACK: Record<Smith, number> = { marrow: 1.05, moss: 0.62, hob: 0.72 }, ROOM = 1.75;
/** From the bench: so far to the worker's left, and so far out in front. */
export const from = (x: number, z: number, yaw: number, left: number, ahead: number): P => ({ x: x + Math.cos(yaw) * left + Math.sin(yaw) * ahead, z: z - Math.sin(yaw) * left + Math.cos(yaw) * ahead });
const EYES: readonly (readonly [number, number])[] = [[-1.5, 3.5], [-0.75, 1.5], [-0.3, 1.35], [1.2, 2.9]];
export const SEAT: readonly [number, number] = [1.3, 0.3];
const clear = (t: Terrain, a: P, b: P, r: number) => t.props.every((q) => { const dx = b.x - a.x, dz = b.z - a.z, k = clamp(((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(a.x + dx * k - q.x, a.z + dz * k - q.z) > q.radius + r; });
/** The nearest place to somebody with level ground, a way to it, and room for a camera. */
export function station(t: Terrain, by: Smith, home: P, free: (q: P, r: number) => boolean, /** Rougher ground, if there is no better. */ loose = false): Station | null {
  let best: Station | null = null, score = Infinity;
  const tol = loose ? 0.95 : 0.4; for (let r = 2.5; r < (loose ? 12 : 8); r += 0.6) for (let i = 0, n = Math.ceil(r * 4); i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = home.x + Math.sin(a) * r, z = home.z + Math.cos(a) * r; if (r + 0.01 > score || !open(t, x, z, loose ? 0.9 : 1.3) || !free({ x, z }, ROOM)) continue; const h = t.heightAt(x, z);
    for (let k = 0; k < 12; k++) {
      const yaw = (k / 12) * Math.PI * 2, worker = from(x, z, yaw, 0, -BACK[by]), seat = from(x, z, yaw, ...SEAT), eyes = EYES.map((e) => from(x, z, yaw, ...e)), all = [worker, seat, ...eyes]; if (all.some((q) => Math.abs(t.heightAt(q.x, q.z) - h) > tol) || !open(t, worker.x, worker.z, 0.5) || !open(t, seat.x, seat.z, 0.5) || !free(seat, 1.2) || !free(worker, 1) || !clear(t, home, worker, 0.3) || eyes.some((e) => !clear(t, e, { x, z }, 0.45))) continue;
      const s = r + 0.5 * all.reduce((m, q) => Math.max(m, Math.abs(t.heightAt(q.x, q.z) - h)), 0) + 0.15 * (k % 3); if (s < score) { score = s; best = { by, x, z, yaw, worker, seat }; }
    }
  }
  return best ?? (loose ? null : station(t, by, home, free, true));
}

const SAID: Record<Smith, readonly string[]> = {
  marrow: ['There. Mind your thumbs.', 'That\'ll hold.', 'Done. Still warm.', 'Good. Don\'t lend it out.'],
  moss: ['There. It smells worse than it is.', 'Don\'t sneeze for an hour.', 'Old recipe. Nearly as old as me.'],
  hob: ['Two stitches extra. I was enjoying myself.', 'Try that. Mind the left one.', 'Better than new. It was never new.'],
};
const LAST: Record<Smith, 'quench' | 'proud'> = { marrow: 'quench', moss: 'proud', hob: 'proud' };
/** Over they go, and down you sit, and nobody says anything until it is done. */
export function working(m: Making, n: number, again: boolean): Beat[] {
  const q = m.at, by = m.by as Who, low = by === 'moss' ? 0.12 : 0, cam = (e: number, up: number, left: number, ahead: number, lup: number, side: number, push: number, fov: number) => { const a = from(q.x, q.z, q.yaw, ...EYES[e]!), b = from(q.x, q.z, q.yaw, left, ahead), sx = Math.cos(q.yaw) * side - Math.sin(q.yaw) * push, sz = -Math.sin(q.yaw) * side - Math.cos(q.yaw) * push; return [a.x, up, a.z, b.x, lup, b.z, sx, 0, sz, fov] as const; };
  const job = by === 'marrow' ? 'forge' : by === 'moss' ? 'grind' : 'stitch', does = { also: { [by]: job }, hero: 'sit' } as const, said = SAID[m.by];
  return [
    { show: { ...does, cam: cam(0, 1.35, 0.25, -0.2, 0.72 - low, 0.1, 0.06, 42), secs: again ? 1.5 : 2.6 } },
    { show: { ...does, cam: cam(1, 1.15, 0, -0.1, 0.78 - low, 0.05, 0.03, 40), secs: 2.9 } },
    { show: { ...does, cam: cam(2, 0.85, 1.3, 0.3, 0.6, 0.03, 0.02, 40), secs: 2 } },
    { show: { also: { [by]: LAST[m.by] }, hero: 'sit', cam: cam(3, 1.25, 0.1, -0.35, 0.72 - low, -0.08, 0.05, 42), secs: 2 } },
    [by, said[n % said.length]!, { do: 'offer', hero: 'sit', cam: cam(0, 1.2, 0.35, -0.2, 0.72 - low, 0.08, 0.1, 36), secs: 2.4 }],
  ];
}
