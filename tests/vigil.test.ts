import { describe, expect, it } from 'vitest';
import { Duel, type Act, type DuelEvent } from '../src/duel/duel';
import { LINES, PLACE, type Part } from '../src/duel/ending';
import type { Shot } from '../src/duel/entrance';
import { VIGIL, spot, type VigilPart } from '../src/duel/vigil';

const won = (x = 0, z = -0.7, summit = true) => { const d = new Duel(4); d.summit = summit; d.finale = true; d.begin(); d.wick.place(x, z, 0); d.keeper.place(x * 0.8, z + 1.6, Math.PI); d.keeper.hp = 0; d.events.length = 0; d.over('won'); return d; };
const at = spot(8.33, 0), tick = (d: Duel, hold: Act[] = [], x = 0, z = 0, press: Act[] = [], side = 0) => d.tick({ x, z, press, ago: 0, hold, side });
/** Plays the ending: parries, rings the bell three times, lets him go, knocks. */
const ends = (d: Duel, each: () => void = () => {}, most = 9000) => { let n = 0; while (d.ending && !d.ending.done && n++ < most) { const a = d.ending.asks(d); let x = 0, z = 0; if (a === 'walk') { x = PLACE.pole.x - d.wick.x; z = PLACE.pole.z - d.wick.z; const h = Math.hypot(x, z) || 1; x /= h; z /= h; } tick(d, [], x, z, a === 'parry' ? ['parry'] : a && a !== 'walk' && a !== 'steer' ? ['attack'] : []); each(); } return n; };
const lamp = () => { const d = won(); ends(d); return d; };
/** Walks to the dish and does what `keep` says there, until that part is over. */
const until = (d: Duel, part: VigilPart, keep: (n: number) => boolean = () => true, each: () => void = () => {}, most = 12000) => { let n = 0; while (d.vigil!.part !== part && n < most) { const V = d.vigil!, h = Math.hypot(at.x - d.wick.x, at.z - d.wick.z) || 1, go = V.part === 'walk' && !V.near(d); tick(d, !go && keep(n) ? ['attack'] : [], go ? (at.x - d.wick.x) / h : 0, go ? (at.z - d.wick.z) / h : 0); each(); n++; } return n; };
const told = (d: Duel) => d.events.filter((e): e is Extract<DuelEvent, { type: 'vigil' }> => e.type === 'vigil').map((e) => e.what), moments = (d: Duel) => d.events.flatMap((e) => (e.type === 'end' ? [e.what] : []));

describe("the combat test's ending, on the mountain", () => {
  it('is the same one, moment for moment', () => { const a = won(0, -0.7, false), b = won(); ends(a); ends(b); expect(moments(b)).toEqual(moments(a)); expect(moments(b)).toContain('gone'); expect(b.vigil).not.toBeNull(); expect(a.vigil).toBeNull(); expect(a.ending!.done).toBe(true); });
  it('has the same camera, frame for frame, and only the bell and the moth wait a little longer for him to speak', () => {
    const film = (summit: boolean) => { const d = won(0, -0.7, summit), o = {} as Shot, seen = new Map<string, string>(), long: Partial<Record<Part, number>> = {}; ends(d, () => { const E = d.ending; if (!E) return; E.shot(o, 1, d); if (E.part !== 'bell') seen.set(`${E.part} ${E.f}`, [o.x, o.y, o.z, o.ax, o.ay, o.az, o.fov].map((v) => v.toFixed(4)).join()); long[E.part] = E.f; }); return { seen, long }; };
    const a = film(false), b = film(true); let same = 0; for (const [k, v] of a.seen) if (b.seen.has(k)) { expect(b.seen.get(k), k).toBe(v); same++; } expect(same).toBeGreaterThan(1700); for (const p of ['fell', 'rise', 'blow', 'break', 'kneel', 'away', 'flight', 'last'] as const) expect(b.long[p], p).toBe(a.long[p]);
  });
  it('he says one line for each ring and the last with the moth on his hand, every word of each, once', () => {
    const d = won(), seen: { text: string; words: number; part: string }[] = []; ends(d, () => { const E = d.ending, s = E?.speech; if (!s?.on) return; const l = seen.at(-1); if (l?.text === s.text) l.words = s.words; else seen.push({ text: s.text, words: s.words, part: E!.part + E!.rung }); });
    expect(seen).toEqual(LINES.map((text, i) => ({ text, words: text.split(' ').length, part: i < 3 ? `bell${i + 1}` : 'moth3' })));
  });
  it('the combat test stays silent', () => { const d = won(0, -0.7, false); ends(d, () => expect(d.ending!.speech).toBeNull()); });
  it('no prompt is up while he speaks', () => { const d = won(); ends(d, () => { if (d.ending?.speech?.on) expect(d.ending.asks(d)).toBeNull(); }); });
  it('skipping it still leaves the lamp to light', () => { for (const n of [5, 200, 400, 700, 1300, 2000]) { const d = won(); ends(d, () => {}, n); d.ending!.skip(d); tick(d); tick(d); expect(d.vigil!.part).toBe('wake'); until(d, 'choose'); expect(d.vigil!.lit).toBe(true); } });
  it('plays out wherever the last blow landed', () => { for (const [x, z] of [[0, 7], [7, 0], [-6, -5], [3, 6]] as const) { const d = won(x, z); ends(d); until(d, 'choose'); expect(d.vigil!.lit).toBe(true); } });
});

describe('hold to light', () => {
  it('takes about eight seconds of holding', () => { const d = lamp(); until(d, 'hold'); const n = until(d, 'catch'); expect(n / 60).toBeGreaterThan(7.5); expect(n / 60).toBeLessThan(8.5); });
  it('letting go sinks the flame, slowly', () => { const d = lamp(); until(d, 'hold'); while (d.vigil!.flame < 0.55) tick(d, ['attack']); const full = d.vigil!.flame; for (let i = 0; i < 600; i++) tick(d); expect(d.vigil!.flame).toBeLessThan(full - 0.15); expect(d.vigil!.flame).toBeGreaterThan(0.2); });
  it('one frame short is not enough, and nothing breaks', () => { const d = lamp(); until(d, 'hold'); while (d.vigil!.flame < 0.99) tick(d, ['attack']); for (let i = 0; i < 4000; i++) tick(d); expect([d.vigil!.part, d.vigil!.lit]).toEqual(['hold', false]); expect(d.vigil!.flame).toBeCloseTo(0.03, 5); until(d, 'choose'); expect(d.vigil!.lit).toBe(true); });
  it('never holding waits for ever', () => { const d = lamp(); until(d, 'walk', () => false); for (let i = 0; i < 20000; i++) tick(d); expect(d.vigil!.part).toBe('walk'); expect(d.vigil!.asks(d)).toBe('lamp'); until(d, 'choose'); expect(d.vigil!.lit).toBe(true); });
  it('Wick can walk away from it and come back', () => { const d = lamp(); until(d, 'hold'); for (let i = 0; i < 200; i++) tick(d, ['attack']); for (let i = 0; i < 120; i++) tick(d, [], -0.4, -0.9); expect(d.vigil!.part).toBe('walk'); expect(d.wick.z).toBeLessThan(5); until(d, 'choose'); expect(d.vigil!.lit).toBe(true); });
  it('attacks do nothing', () => { const d = lamp(); until(d, 'walk'); d.events.length = 0; for (let i = 0; i < 300; i++) { tick(d, [], 0, -0.5, i % 9 ? [] : ['attack', 'heavy', 'flame', 'drink', 'jump']); expect(['move', 'scene']).toContain(d.wick.state); } expect(d.events.some((e) => ['swing', 'cast', 'jump', 'drink'].includes(e.type))).toBe(false); });
  it('can be tapped instead of held, and a second tap lets go', () => { const d = lamp(); d.tapHold = true; const start = () => until(d, 'hold', () => false, () => { if (d.vigil!.part === 'walk' && d.vigil!.near(d)) tick(d, [], 0, 0, ['attack']); }); start(); for (let i = 0; i < 100; i++) tick(d); expect(d.vigil!.on).toBe(true); tick(d, [], 0, 0, ['attack']); for (let i = 0; i < 60; i++) tick(d); expect(d.vigil!.on).toBe(false); tick(d, [], 0, 0, ['attack']); for (let i = 0; i < 700 && d.vigil!.part === 'hold'; i++) tick(d); expect(d.vigil!.part).toBe('catch'); });
  it('both shutters end it, and a finger that is still down chooses neither', () => {
    for (const [side, light] of [[-1, 'blaze'], [1, 'ember']] as const) { const d = lamp(); until(d, 'choose'); for (let i = 0; i < 200; i++) tick(d, ['attack'], 0, 0, i % 20 ? [] : ['attack']); expect(d.vigil!.part).toBe('choose'); tick(d, [], 0, 0, [], side); tick(d, [], 0, 0, ['attack']); expect(d.vigil!.light).toBe(light); for (let i = 0; i <= VIGIL.shut; i++) tick(d); expect(d.vigil!.done).toBe(true); expect(told(d).filter((q) => q === 'over')).toHaveLength(1); }
  });
  it('skips from any part to the shutters', () => { for (const n of [5, 150, 300, 450, 700, 900]) { const d = lamp(); let m = 0; until(d, 'choose', () => true, () => { if (++m === n) d.vigil!.skip(d); }); expect([d.vigil!.lit, d.vigil!.flame]).toEqual([true, 1]); expect(d.wick.x).toBeCloseTo(at.x, 0); expect(told(d).filter((q) => q === 'lit')).toHaveLength(1); } });
  it('coming back another day starts at the lamp and not in the fight', () => { const d = new Duel(2); d.summit = d.finale = true; d.resume(); expect(d.vigil!.part).toBe('wake'); expect(d.result).toBe('won'); expect(d.vigil!.gone).toBe(true); until(d, 'choose'); expect(d.vigil!.lit).toBe(true); });
  it('the music is told: one layer at a time, and all of it when the lamp takes', () => { const d = lamp(); until(d, 'choose'); expect(told(d).filter((q) => ['wake', 'spark', 'swell', 'full', 'run', 'lit'].includes(q))).toEqual(['wake', 'spark', 'swell', 'swell', 'full', 'run', 'lit']); });
});

describe('nothing jumps', () => {
  /** Metres the camera and what it looks at really move on screen between two ticks, and how sharply that changes. */
  const watch = (d: Duel, run: (see: () => void) => void) => { const o = {} as Shot; let was: number[] | null = null, step: number[] | null = null; run(() => { const f = d.ending && !d.ending.done ? d.ending : d.vigil; if (!f) return; for (const k of [0.5, 1]) { f.shot(o, k, d); const v = [o.x, o.y, o.z, o.ax, o.ay, o.az], q = 1 - o.own, name = `${f.part} ${f.f} ${k}`; expect([...v, o.fov, o.own].every(Number.isFinite), name).toBe(true); expect(o.y, name).toBeGreaterThan(0.25);
    if (f === d.vigil && was) { const m = v.map((x, i) => x - was![i]!); expect(Math.hypot(m[0]!, m[1]!, m[2]!) * q, name).toBeLessThan(0.11); expect(Math.abs(o.own - was[6]!), name).toBeLessThan(0.05); if (step) expect(Math.hypot(m[0]! - step[0]!, m[1]! - step[1]!, m[2]! - step[2]!) * q, `${name}, a jerk`).toBeLessThan(0.02); step = m; } was = [...v, o.own]; } }); };
  it('from the last picture of the ending to the lamp and through all of it', () => { const d = won(); watch(d, (see) => { ends(d, see); until(d, 'choose', () => true, see); }); });
  it('when the player lets go and holds again', () => { const d = lamp(); watch(d, (see) => { until(d, 'choose', (n) => n % 400 < 260, see); }); });
  it('when he steps away and straight back', () => { const d = lamp(); until(d, 'hold'); for (let i = 0; i < 300; i++) tick(d, ['attack']); watch(d, (see) => { for (let i = 0; i < 26; i++) { tick(d, [], -0.4, -0.9); see(); } until(d, 'choose', () => true, see); }); });
  it('Wick does not snap from the last pose of it to the first of the next', () => { const d = won(); ends(d, () => {}); const p = { ...d.wick.pose }; let most = 0; for (let i = 0; i < 100; i++) { const q = { ...d.wick.pose }; tick(d); for (const k of ['py', 'lean', 'hx', 'hy', 'ga', 'gy', 'la', 'ly', 'eye'] as const) most = Math.max(most, Math.abs(d.wick.pose[k] - q[k])); } expect(p.hx).toBeGreaterThan(0.3); expect(most).toBeLessThan(0.12); });
});
