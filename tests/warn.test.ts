import { describe, expect, it } from 'vitest';
import { fighting, mix } from '../src/duel/battle';
import { Duel, type DuelEvent } from '../src/duel/duel';
import { ALL, KEEPER, type Name } from '../src/duel/keeper';
import { HUE, LEAD, PRESS, warning, type Warning } from '../src/duel/warn';

type Blow = Extract<DuelEvent, { type: 'blow' }>;
const ready = (seed = 5) => { const d = new Duel(seed); d.story = false; d.begin(); d.events.length = 0; return d; };
/** Somebody who knows nothing but the ring: presses what it asks for, on the tick it closes. */
const follow = (d: Duel, n: number, off = 0, each: (w: Warning | null) => void = () => undefined) => {
  const out: Blow[] = []; for (let i = 0; i < n; i++) { const w = warning(d); each(w); d.tick({ x: 0, z: 0, press: w && w.left === off ? [w.answer] : [] }); for (const e of d.events) if (e.type === 'blow') out.push(e); d.events.length = 0; } return out;
};
describe('his warnings', () => {
  for (const m of ALL) for (const off of [0, 1, -1]) it(`${m.name}: pressing ${off ? `${Math.abs(off)} ${off > 0 ? 'early' : 'late'}` : 'when the ring closes'} is always enough`, () => {
    const d = ready(); d.keeper.only = m.name; d.wick.place(0, -m.range[2] / 2, 0); d.keeper.place(0, m.range[2] / 2, Math.PI); d.keeper.strike(d, m.name); const b = follow(d, 230, off);
    if (m.name !== 'Snuff') expect(b.length, 'he reached him').toBeGreaterThan(0); for (const x of b) expect(['sharp', 'clean', 'dodged', 'jumped'], `${x.attack} ${x.n} ${x.answer}`).toContain(x.ruling); expect(d.wick.hp).toBe(125);
  });
  // A dodge carries Wick clear of a Snuff altogether, so make sure it was coming for him.
  for (const m of ALL) it(`${m.name}: doing nothing is not enough`, () => { const d = ready(); d.keeper.only = m.name; d.wick.place(0, -m.range[2] / 2, 0); d.keeper.place(0, m.range[2] / 2, Math.PI); d.keeper.strike(d, m.name); follow(d, 200, 999); expect(d.wick.hp).toBeLessThan(125); });
  it('the colour never lies: it is the answer the blow really wants, from the first frame he winds up', () => { for (const m of ALL) { const d = ready(); d.keeper.strike(d, m.name); expect(warning(d)!.answer).toBe(m.blows[0]!.answer); } });
  it('False Knock and Knock look the same until the ring, which only comes for the real blow', () => {
    const look = (n: Name) => { const d = ready(); d.keeper.strike(d, n); const l: (number | null)[] = []; for (let i = 0; i < 90; i++) { const w = warning(d); l.push(w && w.left <= LEAD ? w.left : null); d.tick({ x: 0, z: 0, press: [] }); } return l; };
    const a = look('Knock').findIndex((x) => x !== null), b = look('False Knock').findIndex((x) => x !== null); expect(b - a).toBe(Math.round(58 * KEEPER.slow) - Math.round(34 * KEEPER.slow));
  });
  it('once the ring is up he goes through with it', () => {
    let rings = 0; for (const seed of [1, 2, 3, 4, 5, 6]) { const d = ready(seed); d.wick.hp = 1e9; let was: Warning | null = null; for (let i = 0; i < 3600; i++) { const w = warning(d); if (was && was.from !== 'wave' && was.left <= LEAD && was.due > 1 && d.keeper.state === 'attack') { expect(w, `seed ${seed} tick ${i}`).not.toBeNull(); if (w!.from !== 'wave') expect(w!.due).toBe(was.due - 1); } if (w && w.left === LEAD) rings++; was = w; d.tick({ x: 0, z: 0, press: i % 23 === 0 ? ['attack'] : [] }); d.events.length = 0; } } expect(rings).toBeGreaterThan(60);
  });
  it('nothing is shown during his entrance, after a win, or after a loss', () => { const d = ready(); d.begin(true); expect(warning(d)).toBeNull(); const e = ready(); e.keeper.strike(e); expect(warning(e)).not.toBeNull(); e.over('dead'); expect(warning(e)).toBeNull(); });
  it('leaves room before each press', () => { for (const a of ['parry', 'jump', 'dodge'] as const) { expect(LEAD).toBeGreaterThanOrEqual(24); expect(PRESS[a]).toBeGreaterThan(1); } expect(new Set(Object.values(HUE).map(String)).size).toBe(3); });
});
describe('the music of the fight', () => {
  it('plays while they fight and at no other time', () => { const d = ready(); expect(fighting(d)).toBe(true); d.begin(true); expect(fighting(d)).toBe(false); d.entered(); expect(fighting(d)).toBe(true); d.over('dead'); expect(fighting(d)).toBe(false); const t = new Duel(3); t.story = true; t.begin(); expect(t.tale!.phase).toBe('falter'); expect(fighting(t)).toBe(false); t.tale!.hurry(t); expect(fighting(t)).toBe(true); });
  it('adds the tune when he is hurt, and everything when it is nearly over for either of them', () => { const d = ready(), n = () => Object.values(mix(d)).join(''); expect(n()).toBe('1100'); d.keeper.hp = KEEPER.hp * 0.7; expect(n()).toBe('1110'); d.keeper.hp = KEEPER.hp * 0.3; expect(n()).toBe('1111'); d.keeper.hp = KEEPER.hp; d.wick.hp = 20; expect(n()).toBe('1111'); });
});
