import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ATTACK, DODGE, grow, LAND, MEET, STAGES, SWINGS, TELL, TELL_NEXT, TREAD, WHIFF, type Cue } from '../src/duel/cues';
import { fly } from '../src/duel/fxkit';
import { ATTACKS } from '../src/duel/keeper';

const kinds = (l: readonly Cue[]) => l.map((c) => c.kind), stages = (...l: (readonly Cue[])[]) => STAGES.filter((s) => l.some((x) => x.some((c) => c.stage === s)));
const every: Record<string, readonly Cue[]> = { ...ATTACK, ...MEET, light: LAND.light, heavy: LAND.heavy, quick1: SWINGS[0]!, quick2: SWINGS[1]!, big: SWINGS[2]!, whiff: WHIFF.cues, dodge: DODGE, tread: TREAD };
const all = Object.values(every).flat(), only = <K extends Cue['kind']>(l: readonly Cue[], k: K) => l.filter((c) => c.kind === k) as Extract<Cue, { kind: K }>[];

describe('every big attack has all six stages', () => {
  for (const a of ATTACKS) for (const end of ['perfect', 'hit', 'guard'] as const) it(`${a.name}, ${end}`, () => { expect(stages(ATTACK[a.name], MEET[end])).toEqual([...STAGES]); });
  it('Knock into bare floor', () => expect(stages(ATTACK.Knock, MEET.floor)).toEqual([...STAGES]));
  it('Wick\'s big swing', () => expect(stages(SWINGS[2]!, LAND.heavy)).toEqual([...STAGES]));
});

describe('his warnings', () => {
  for (const a of ATTACKS) it(`${a.name}: one glint and one chime, always as long before the blow`, () => {
    const due = a.blows.map((b, i) => b.f - (i ? TELL_NEXT : TELL)), l = ATTACK[a.name];
    expect(only(l, 'glint').map((c) => c.f)).toEqual(due); const s = only(l, 'sound'); expect(s.map((c) => c.f)).toEqual(due); expect(new Set(s.map((c) => `${c.cut}${c.take}`)).size).toBe(1);
  });
  it('leave time to see them and still press inside the window', () => { expect(TELL).toBeGreaterThanOrEqual(15); expect(TELL_NEXT).toBeGreaterThan(9); });
  for (const a of ATTACKS) it(`${a.name}: a ribbon behind every blow, and dark before it`, () => { const t = only(ATTACK[a.name], 'trail'); a.blows.forEach((b, i) => { expect(t[i]!.f).toBeLessThan(b.f); expect(t[i]!.f).toBeGreaterThan(b.f - 8); expect(t[i]!.till).toBeGreaterThanOrEqual(b.f + a.on - 1); }); });
});

describe('limits', () => {
  it('the bright shape lasts 2 or 3 frames, and a light no more than 10', () => { for (const c of only(all, 'flash')) { expect(c.frames).toBeGreaterThanOrEqual(2); expect(c.frames).toBeLessThanOrEqual(3); } for (const c of only(all, 'light')) expect(c.frames).toBeLessThanOrEqual(10); });
  it('at most one bright shape and one light for each contact', () => { for (const l of Object.values(every)) { expect(only(l, 'flash').length).toBeLessThanOrEqual(1); expect(only(l, 'light').length).toBeLessThanOrEqual(1); } });
  it('scars fade over 3 to 6 seconds', () => { const m = only(all, 'mark'); expect(m.length).toBeGreaterThan(5); for (const c of m) { expect(c.frames).toBeGreaterThanOrEqual(180); expect(c.frames).toBeLessThanOrEqual(360); } });
  it('20 to 40 sparks on a perfect parry, even the last and biggest', () => { const n = only(MEET.perfect, 'sparks')[0]!.n; for (const g of [grow(0, true, false), grow(0, false, true), grow(1, true, true)]) { expect(n * g).toBeGreaterThanOrEqual(20); expect(Math.round(n * g)).toBeLessThanOrEqual(40.5); } });
  it('each parry in a string is bigger, and the last is clearly the end', () => { const g = [0, 1, 2, 3].map((n) => grow(n, n === 3, true)); for (let i = 1; i < 4; i++) expect(g[i]!).toBeGreaterThan(g[i - 1]!); expect(g[3]! - g[2]!).toBeGreaterThan(2 * (g[2]! - g[1]!)); });
});

describe('one colour, one meaning', () => {
  it('only a perfect parry rings', () => { for (const [n, l] of Object.entries(every)) expect(only(l, 'ring').some((c) => c.look === 'bell'), n).toBe(n === 'perfect'); });
  it('a guard is dull: no ring, no light, nothing gold', () => { expect(kinds(MEET.guard)).not.toContain('ring'); expect(kinds(MEET.guard)).not.toContain('light'); for (const c of MEET.guard) if ('tint' in c) expect(c.tint).toBe('dull'); });
  it('red is only ever harm to Wick', () => { for (const [n, l] of Object.entries(every)) if (l.some((c) => 'tint' in c && c.tint === 'red')) expect(n).toBe('hit'); });
  it('violet-black waits for the blow that cannot be parried', () => { for (const c of all) if ('tint' in c) expect(c.tint).not.toBe('void'); });
});

describe('sparks in flight', () => {
  it('land where a thousand small steps say they land, and never go through the floor', () => {
    const p = new THREE.Vector3(0, 1.2, 0), v = new THREE.Vector3(2, 1.5, -1), o = new THREE.Vector3(), g = 11, drag = 0.9, keep = 0.34, floor = 0; let x = 0, z = 0, vx = v.x, vz = v.z, y = p.y, vy = v.y; const dt = 1 / 24000;
    for (let i = 1; i <= 24000; i++) { x += vx * dt; z += vz * dt; vx -= vx * drag * dt; vz -= vz * drag * dt; y += vy * dt - 0.5 * g * dt * dt; vy -= g * dt; if (y < 0) { y = 0; vy = -vy * keep; } if (i % 2400 === 0) { fly(o, p, v, i * dt, g, drag, keep, floor); expect(o.x).toBeCloseTo(x, 2); expect(o.z).toBeCloseTo(z, 2); expect(o.y).toBeGreaterThanOrEqual(0); if (Math.abs(vy) > 0.4) expect(Math.abs(o.y - y)).toBeLessThan(0.02); } }
  });
});
