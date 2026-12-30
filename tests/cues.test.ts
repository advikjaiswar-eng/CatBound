import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ATTACK, DODGE, FLOOR, grow, HOP, LANDED, LEAP, SCRAPE, LAND, MEET, STAGES, SWINGS, TELL, TELL_NEXT, TREAD, WHIFF, type Cue } from '../src/duel/cues';
import { fly } from '../src/duel/fxkit';
import { ALL as MOVES } from '../src/duel/keeper';

const kinds = (l: readonly Cue[]) => l.map((c) => c.kind), stages = (...l: (readonly Cue[])[]) => STAGES.filter((s) => l.some((x) => x.some((c) => c.stage === s)));
const every: Record<string, readonly Cue[]> = { ...ATTACK, ...MEET, light: LAND.light, heavy: LAND.heavy, quick1: SWINGS[0]!, quick2: SWINGS[1]!, big: SWINGS[2]!, whiff: WHIFF.cues, dodge: DODGE, tread: TREAD, snuffs: FLOOR.Snuff!, drops: FLOOR['Bell Drop']!, soft: SCRAPE.soft, hard: SCRAPE.hard, leap: LEAP, hop: HOP, landed: LANDED };
const all = Object.values(every).flat(), only = <K extends Cue['kind']>(l: readonly Cue[], k: K) => l.filter((c) => c.kind === k) as Extract<Cue, { kind: K }>[];

describe('every big attack has all six stages', () => {
  for (const a of MOVES) for (const end of ['sharp', 'hit', 'guard'] as const) if (end === 'hit' || a.blows[0]!.answer === 'parry') it(`${a.name}, ${end}`, () => { expect(stages(ATTACK[a.name], MEET[end])).toEqual([...STAGES]); });
  it('Knock into bare floor', () => { for (const n of ['Knock', 'Snuff', 'Bell Drop'] as const) expect(stages(ATTACK[n], FLOOR[n]!)).toEqual([...STAGES]); });
  it('Wick\'s big swing', () => expect(stages(SWINGS[2]!, LAND.heavy)).toEqual([...STAGES]));
});

describe('his warnings', () => {
  const says = (a: (typeof MOVES)[number]) => { const s = only(ATTACK[a.name], 'sound'); return new Set(s.map((q) => `${q.cut}${q.take}`)); };
  for (const a of MOVES) it(`${a.name}: one glint and one sound, always as long before the blow`, () => {
    const due = a.blows.map((b, i) => b.f - (i && a.name === 'Long Walk' && i === 3 ? TELL : i ? TELL_NEXT : TELL)), l = ATTACK[a.name];
    expect(only(l, 'glint').map((q) => q.f)).toEqual(due); expect(only(l, 'sound').map((q) => q.f)).toEqual(due); expect(says(a).size).toBe(1);
  });
  it('sound the same for the same answer and different for a different one', () => { const by: Record<string, Set<string>> = {}; for (const a of MOVES) for (const s of says(a)) (by[a.blows[0]!.answer] ??= new Set()).add(s); for (const s of Object.values(by)) expect(s.size).toBe(1); expect(new Set(Object.values(by).flatMap((s) => [...s])).size).toBe(3); });
  it('False Knock gives nothing away before a Knock would have warned you', () => { const b = (n: 'Knock' | 'False Knock') => ATTACK[n].filter((q) => q.f < 34 - TELL); expect(b('False Knock')).toEqual(b('Knock')); });
  it('leave time to see them and still press inside the window', () => { expect(TELL).toBeGreaterThanOrEqual(15); expect(TELL_NEXT).toBeGreaterThan(9); });
  for (const a of MOVES) if (a.name !== 'Shoulder') it(`${a.name}: a ribbon behind every blow, and none before it`, () => { const t = only(ATTACK[a.name], 'trail'); a.blows.forEach((b, i) => { expect(t[i]!.f).toBeLessThan(b.f); expect(t[i]!.f).toBeGreaterThan(b.f - 9); expect(t[i]!.till).toBeGreaterThanOrEqual(b.f + (b.on ?? 3) - 1); }); });
});

describe('limits', () => {
  it('the bright shape lasts 2 or 3 frames, and a light no more than 10', () => { for (const c of only(all, 'flash')) { expect(c.frames).toBeGreaterThanOrEqual(2); expect(c.frames).toBeLessThanOrEqual(3); } for (const c of only(all, 'light')) expect(c.frames).toBeLessThanOrEqual(10); });
  it('at most one bright shape and one light for each contact', () => { for (const l of Object.values(every)) { expect(only(l, 'flash').length).toBeLessThanOrEqual(1); expect(only(l, 'light').length).toBeLessThanOrEqual(1); } });
  it('scars fade over 3 to 6 seconds', () => { const m = only(all, 'mark'); expect(m.length).toBeGreaterThan(5); for (const c of m) { expect(c.frames).toBeGreaterThanOrEqual(180); expect(c.frames).toBeLessThanOrEqual(360); } });
  it('20 to 40 sparks on a sharp parry, even the last and biggest', () => { const n = only(MEET.sharp, 'sparks')[0]!.n; for (const g of [grow(0, true, false), grow(0, false, true), grow(1, true, true)]) { expect(n * g).toBeGreaterThanOrEqual(20); expect(Math.round(n * g)).toBeLessThanOrEqual(40.5); } });
  it('each parry in a string is bigger, and the last is clearly the end', () => { const g = [0, 1, 2, 3].map((n) => grow(n, n === 3, true)); for (let i = 1; i < 4; i++) expect(g[i]!).toBeGreaterThan(g[i - 1]!); expect(g[3]! - g[2]!).toBeGreaterThan(2 * (g[2]! - g[1]!)); });
});

describe('one colour, one meaning', () => {
  it('only a sharp parry rings', () => { for (const [n, l] of Object.entries(every)) expect(only(l, 'ring').some((c) => c.look === 'bell'), n).toBe(n === 'sharp'); });
  it('a guard is dull: no ring, no light, nothing gold', () => { expect(kinds(MEET.guard)).not.toContain('ring'); expect(kinds(MEET.guard)).not.toContain('light'); for (const c of MEET.guard) if ('tint' in c) expect(c.tint).toBe('dull'); });
  it('red is only ever harm to Wick', () => { for (const [n, l] of Object.entries(every)) if (l.some((c) => 'tint' in c && c.tint === 'red')) expect(n).toBe('hit'); });
  it('violet-black only for what cannot be parried', () => { const cannot = new Set<string>([...MOVES.filter((m) => m.blows[0]!.answer !== 'parry').map((m) => m.name), 'snuffs', 'drops']); for (const [n, l] of Object.entries(every)) if (l.some((q) => 'tint' in q && q.tint === 'void')) expect(cannot.has(n), n).toBe(true); for (const m of MOVES) if (m.blows[0]!.answer !== 'parry') expect(ATTACK[m.name].some((q) => 'tint' in q && q.tint === 'void'), m.name).toBe(true); });
  it('a clean parry is gold too, and smaller in every way', () => { const n = (l: readonly Cue[]) => [only(l, 'flash')[0]!.size, only(l, 'sparks')[0]!.n, only(l, 'light')[0]!.power]; const a = n(MEET.sharp), b = n(MEET.clean); a.forEach((v, i) => expect(b[i]!).toBeLessThan(v * 0.75)); });
});

describe('sparks in flight', () => {
  it('land where a thousand small steps say they land, and never go through the floor', () => {
    const p = new THREE.Vector3(0, 1.2, 0), v = new THREE.Vector3(2, 1.5, -1), o = new THREE.Vector3(), g = 11, drag = 0.9, keep = 0.34, floor = 0; let x = 0, z = 0, vx = v.x, vz = v.z, y = p.y, vy = v.y; const dt = 1 / 24000;
    for (let i = 1; i <= 24000; i++) { x += vx * dt; z += vz * dt; vx -= vx * drag * dt; vz -= vz * drag * dt; y += vy * dt - 0.5 * g * dt * dt; vy -= g * dt; if (y < 0) { y = 0; vy = -vy * keep; } if (i % 2400 === 0) { fly(o, p, v, i * dt, g, drag, keep, floor); expect(o.x).toBeCloseTo(x, 2); expect(o.z).toBeCloseTo(z, 2); expect(o.y).toBeGreaterThanOrEqual(0); if (Math.abs(vy) > 0.4) expect(Math.abs(o.y - y)).toBeLessThan(0.02); } }
  });
});
