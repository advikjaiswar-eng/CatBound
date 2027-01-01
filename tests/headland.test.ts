import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setMap } from '../src/data/world';
import { REGIONS } from '../src/data/regions';
import { Headland } from '../src/world/headland';
import { Terrain } from '../src/world/terrain';

/** The island behind the harbour, which is what the boat and the mountain look back at. */
describe('the rest of the island', () => {
  let t: Terrain, h: Headland; beforeAll(() => { setMap(REGIONS.harbour); t = new Terrain(); h = new Headland(t); }); afterAll(() => { setMap(null); });
  it('joins the edge of the map without a step', () => {
    for (let f = -1; f <= 1; f += 0.02) for (const [x, z] of [[f, -1], [1, f], [-1, f], [f, 1]] as const) expect(Math.abs(h.at(x * (t.half + 0.05), z * (t.half + 0.05)) - t.heightAt(x * t.half, z * t.half))).toBeLessThan(0.3);
  });
  it('ends in the sea in every direction, and not at the same distance', () => {
    const out: number[] = []; for (let a = 0; a < Math.PI * 2; a += 0.05) { let r = 330; expect(h.at(Math.sin(a) * r, Math.cos(a) * r)).toBeLessThan(-2); while (r > 0 && h.at(Math.sin(a) * r, Math.cos(a) * r) < -0.3) r--; if (Math.cos(a) < -0.2) out.push(r); }
    expect(Math.max(...out) - Math.min(...out)).toBeGreaterThan(40);
  });
  it('stands its firs on dry land and its mesh on real numbers', () => {
    const firs = [...h.trees(480)]; expect(firs.length).toBeGreaterThan(300); for (const f of firs) expect(f.y).toBeGreaterThan(3); for (const v of h.land().getAttribute('position').array) expect(Number.isFinite(v)).toBe(true);
  });
  it('is quick to make', () => { const s = performance.now(); h.floor(); h.land(); [...h.trees(480)]; const ms = performance.now() - s; console.log('island made in', Math.round(ms), 'ms'); expect(ms).toBeLessThan(1500); });
});
