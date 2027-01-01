import { describe, expect, it } from 'vitest';
import { SIM } from '../src/data/tuning';
import type { Intent } from '../src/player/player';
import { Climb, LEDGES } from '../src/story/climb';
import { climber } from './bot';

const run = (c: Climb, f: (c: Climb, t: number) => Partial<Intent>, secs: number, until: (c: Climb) => boolean = (q) => q.over) => { let t = 0; const signs: Record<string, number> = {}; for (; t < secs && !until(c); t += SIM.step) { c.tick(f(c, t), SIM.step); for (const s of c.signs.splice(0)) signs[s] = (signs[s] ?? 0) + 1; expect(Number.isFinite(c.u + c.v)).toBe(true); } return { t, signs }; };
const last = LEDGES.reduce((a, l, i) => (l.rest ? i : a), 0);

describe('the climb', () => {
  it('can be climbed, in a couple of minutes', () => {
    const c = new Climb(), r = run(c, climber, 400);
    expect(c.over).toBe(true); expect(r.t).toBeGreaterThan(75); expect(r.t).toBeLessThan(200); expect(c.falls).toBeLessThan(5); expect(c.rest).toBe(last); expect(r.signs.gust).toBeGreaterThan(2); expect(r.signs.trickle).toBeGreaterThan(2); expect(r.signs.crumble).toBeGreaterThan(0); expect(r.signs.knock).toBeGreaterThan(8);
  });
  it('can be climbed from every rest', () => { LEDGES.forEach((l, i) => { if (!l.rest) return; const c = new Climb(i); run(c, climber, 300); expect(c.over, `from ${i}`).toBe(true); }); });
  it('blows off anyone who does not hold on, and nobody who does', () => {
    for (const hold of [true, false]) { const c = new Climb(5); c.u = c.pu = -2.6; c.v = c.pv = 30; c.state = 'climb'; const r = run(c, () => ({ braceHeld: hold }), 14); expect(r.signs.gust).toBeGreaterThan(0); expect(c.falls > 0).toBe(!hold); if (hold) expect(c.v).toBeCloseTo(30, 1); }
  });
  it('a fall costs under two seconds and one stretch at most', () => {
    const c = new Climb(6); c.u = c.pu = 3; c.v = c.pv = 46; c.state = 'climb'; run(c, () => ({ jumpPressed: true, moveX: 1 }), 5, (q) => q.state === 'fell'); expect(c.state).toBe('fell'); const r = run(c, () => ({}), 5, (q) => q.state === 'stand'); expect(r.t).toBeLessThan(1.8); expect(c.rest).toBe(6); expect(c.v).toBe(41);
  });
  it('is safe to stand on any rest for as long as you like', () => { LEDGES.forEach((l, i) => { if (!l.rest) return; const c = new Climb(i); run(c, () => ({}), 60); expect(c.falls).toBe(0); expect(c.state).toBe('stand'); }); });
  it('never gets stuck, whatever is pressed', () => {
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let g = 0; g < 12; g++) { const c = new Climb([0, 5, 6, 7, 8, 9, 10][g % 7]!); let k: Partial<Intent> = {}, n = 0; run(c, () => { if (n++ % 24 === 0) k = { moveX: rnd() * 2 - 1, moveZ: rnd() * 2 - 0.7, jumpPressed: rnd() < 0.3, braceHeld: rnd() < 0.2 }; const q = k; k = { ...k, jumpPressed: false }; return q; }, 90); expect(c.v).toBeGreaterThan(-3); const was = c.falls; run(c, climber, 300); expect(c.over, `seed ${g} after ${was} falls at ${c.u.toFixed(1)},${c.v.toFixed(1)} ${c.state}`).toBe(true); }
  });
  it('can be skipped, one rest at a time', () => { const c = new Climb(); for (let k = 0; k < 9 && c.state !== 'top'; k++) c.skip(); run(c, () => ({}), 4); expect(c.over).toBe(true); });
  it('one hold breaks, once, and nobody falls for it', () => {
    for (const keys of [{}, { moveZ: 1 }, { jumpPressed: true }]) { const c = new Climb(6); c.u = c.pu = 3.4; c.v = c.pv = 44; c.state = 'climb'; run(c, () => ({ moveZ: 1 }), 3, (q) => q.state === 'dangle'); expect(c.state).toBe('dangle'); const r = run(c, () => keys, 5, (q) => q.state !== 'dangle'); expect(c.state).toBe('climb'); expect(r.t).toBeLessThan(3.4); expect(c.falls).toBe(0); c.v = c.pv = 44; run(c, () => ({ moveZ: 1 }), 2); expect(c.signs.length).toBe(0); expect(c.snapped).toBe(true); expect(c.state).not.toBe('dangle'); }
  });
  it('gets over an edge in under a second', () => { const c = new Climb(5); c.u = c.pu = 4; c.v = c.pv = 40.2; c.state = 'climb'; run(c, () => ({ moveZ: 1 }), 3, (q) => q.state === 'haul'); const r = run(c, () => ({}), 3, (q) => q.state === 'stand'); expect(r.t).toBeLessThan(1); expect(c.v).toBe(41); });
});
