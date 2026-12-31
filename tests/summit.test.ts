import { describe, expect, it } from 'vitest';
import { Duel, type Act, type DuelEvent } from '../src/duel/duel';
import type { Shot } from '../src/duel/entrance';
import { SUMMIT, WOKEN } from '../src/duel/summit';
import { spell } from '../src/duel/title';

const up = (seed = 3) => { const d = new Duel(seed); d.summit = true; d.finale = true; d.begin(); return d; };
const tick = (d: Duel, press: Act[] = [], x = 0, z = 0) => d.tick({ x, z, press, ago: 0, hold: [] });
/** A made-up player with habits: walks in, hits, parries, dodges and jumps on fixed frames, whatever he does. */
const ACTS: Act[] = ['attack', 'parry', 'attack', 'dodge', 'heavy', 'parry', 'jump', 'purr', 'attack', 'parry', 'drink', 'flame'];
const play = (d: Duel, n: number, until: () => boolean = () => false) => { d.events.length = 0; const log: DuelEvent[] = []; for (let i = 0; i < n && !until(); i++) { const dx = d.keeper.x - d.wick.x, dz = d.keeper.z - d.wick.z, h = Math.hypot(dx, dz) || 1, go = h > 1.7 ? 1 : 0; tick(d, i % 17 === 5 ? [ACTS[(i / 17 | 0) % ACTS.length]!] : [], (dx / h) * go, (dz / h) * go); log.push(...d.events); d.events.length = 0; } return log; };

describe('the fight at the summit', () => {
  it('is the combat test\'s fight, event for event, to the last decimal', () => {
    for (const seed of [1, 2, 3, 7, 42]) { const a = new Duel(seed), b = up(seed), n = 3600; a.finale = true; a.begin(); const A = play(a, n), B = play(b, n); expect(A.length).toBeGreaterThan(100); expect(A.some((e) => e.type === 'blow')).toBe(true); expect(JSON.stringify(B)).toBe(JSON.stringify(A)); expect([b.wick.hp, b.keeper.hp, b.result]).toEqual([a.wick.hp, a.keeper.hp, a.result]); }
  });
  it('and it is still that fight after the entrance has been skipped', () => {
    const a = new Duel(5), b = new Duel(5); b.summit = true; for (const d of [a, b]) { d.finale = true; d.begin(true); for (let i = 0; i < 60; i++) tick(d); tick(d, ['attack']); expect(d.entrance).toBeNull(); }
    // Which foot he happens to be on may differ, so footsteps and the exact point of contact are left out. Every blow, ruling and number is in.
    const same = (d: Duel) => play(d, 3000).filter((e) => e.type !== 'step').map((e) => JSON.stringify({ ...e, at: 0, damage: 'damage' in e ? Math.round(e.damage) : 0 })); expect(same(b)).toEqual(same(a)); expect([b.wick.hp, b.result]).toEqual([a.wick.hp, a.result]);
  });
});

describe('his entrance at the summit', () => {
  const film = () => { const d = up(); d.events.length = 0; d.begin(true); return d; };
  it('takes 12 to 15 seconds, and leaves them where every fight starts', () => {
    const d = film(); let n = 0; while (d.entrance && n++ < 2000) tick(d); expect(n).toBe(SUMMIT.total); expect(n / 60).toBeGreaterThanOrEqual(12); expect(n / 60).toBeLessThanOrEqual(15);
    expect([d.wick.x, d.wick.z, d.wick.y, d.keeper.x, d.keeper.y].map((v) => +v.toFixed(3) + 0)).toEqual([0, -2.6, 0, 0, 0]); expect(d.keeper.z).toBeCloseTo(1.6, 1); expect(Math.cos(d.keeper.yaw)).toBeCloseTo(-1, 3); expect(d.wick.hp).toBe(125);
    const last = d.events.slice(-4).map((e) => e.type); expect(last).toContain('clang'); expect(last).toContain('entered'); expect(d.keeper.state).toBe('stalk'); tick(d, ['attack']); tick(d); expect(d.wick.state).toBe('attack');
  });
  it('tells it in order: three knocks, his line, the flames, then ten letters', () => {
    const d = film(); while (d.entrance) tick(d); const e = d.events.filter((q) => ['knock', 'say', 'name', 'clang'].includes(q.type)).map((q) => (q.type === 'name' ? q.n : q.type === 'knock' ? `k${q.ring}` : q.type)); expect(e).toEqual(['k0', 'k1', 'k2', 'say', -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 'clang']);
    expect(d.events.some((q) => q.type === 'scrape')).toBe(true); expect(d.events.filter((q) => q.type === 'say').map((q) => (q.type === 'say' ? q.text : ''))).toEqual(['Leave it out.']);
  });
  it('any press ends it, at any time', () => { for (let at = SUMMIT.skip + 1; at < SUMMIT.total; at += 23) { const d = film(); for (let i = 0; i < at; i++) tick(d); tick(d, ['parry']); expect(d.entrance).toBeNull(); expect([d.wick.x, d.wick.z, d.keeper.x, d.keeper.z, d.keeper.fixed, d.keeper.strides]).toEqual([0, -2.6, 0, 1.6, false, false]); expect(Math.cos(d.keeper.yaw)).toBeCloseTo(-1, 2); } });
  it('is one camera move: above the stone, out of both of them, and never a jump', () => {
    const d = film(), o = {} as Shot; let was: number[] | null = null; while (d.entrance) { tick(d); if (!d.entrance || d.entrance.f > SUMMIT.black) continue; for (const k of [0.5, 1]) { d.entrance.shot(o, k, d); const now = [o.x, o.y, o.z]; for (const v of Object.values(o)) expect(Number.isFinite(v)).toBe(true); expect(o.y).toBeGreaterThan(0.2); if (was) expect(Math.hypot(now[0]! - was[0]!, now[1]! - was[1]!, now[2]! - was[2]!)).toBeLessThan(0.09); was = now; expect(Math.hypot(o.x - d.wick.x, o.z - d.wick.z)).toBeGreaterThan(0.55); expect(Math.hypot(o.x - d.keeper.x, o.z - d.keeper.z)).toBeGreaterThan(1.2); } }
  });
  it('nobody jumps from place to place, and it is black before the eyes open', () => { const d = film(); while (d.entrance) { tick(d); if (!d.entrance) break; expect(Math.hypot(d.keeper.x - d.keeper.px, d.keeper.z - d.keeper.pz)).toBeLessThan(0.07); const e = d.entrance; if (e.eyes! > 0) expect(e.dark).toBe(1); } });
  it('spells ten letters, and every one has flames in it', () => { const p = spell(); expect(new Set(p.map((q) => q.n)).size).toBe(10); for (const q of p) { expect(q.x).toBeGreaterThanOrEqual(0); expect(q.x).toBeLessThanOrEqual(1); } expect(p.length).toBeLessThan(900); });
});

describe('after a loss at the summit', () => {
  const lost = () => { const d = up(); d.over('dead'); for (let i = 0; i < 60; i++) tick(d); d.events.length = 0; d.begin(); return d; };
  it('he wakes under the coat on the last ledge, never at the entrance, and fights again in under 4 seconds', () => {
    const d = lost(); expect(d.entrance?.coat).toBeTruthy(); expect(d.wick.z).toBeLessThan(-15); let n = 0; while (d.entrance && n++ < 500) tick(d); expect(n).toBe(WOKEN.total); expect(n / 60).toBeLessThan(4); expect(d.events.some((e) => e.type === 'name' || e.type === 'say')).toBe(false); expect([d.wick.x, d.wick.z, d.wick.y, d.keeper.x]).toEqual([0, -2.6, 0, 0]); expect(d.keeper.z).toBeCloseTo(1.6, 1);
  });
  it('a press skips it, and he can lose again and again', () => { const d = lost(); for (let k = 0; k < 4; k++) { for (let i = 0; i < 9; i++) tick(d); tick(d, ['jump']); expect(d.entrance).toBeNull(); expect(d.wick.hp).toBe(125); d.over('dead'); d.begin(); expect(d.entrance?.coat).toBeTruthy(); } });
  it('starting over by hand is not a loss', () => { const d = up(); for (let i = 0; i < 50; i++) tick(d); d.begin(); expect(d.entrance).toBeNull(); });
  it('the combat test does not have it', () => { const d = new Duel(3); d.over('dead'); d.begin(); expect(d.entrance).toBeNull(); });
});
