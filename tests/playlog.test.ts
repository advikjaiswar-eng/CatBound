import { describe, expect, it } from 'vitest';
import { parseLog, PlayLog, type Now } from '../src/save/playlog';
const store = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
const now = (o: Partial<Now> = {}): Now => ({ region: 'meadow', place: 'Clover Vale', reached: ['meadow'], step: 'tansy', quest: null, done: [], fight: null, alive: true, kind: 'walking', x: 3.4, z: -9, ...o });
const go = (l: PlayLog, secs: number, o: Partial<Now> = {}) => { for (let k = 0; k < secs * 10; k++) { l.touch(); l.tick(0.1, now(o)); } };
describe('the play log', () => {
  it('times chapters, quests and fights, and counts deaths once', () => {
    const l = new PlayLog(store()); go(l, 30); go(l, 20, { quest: 'table' }); go(l, 10, { fight: 'The Burrow', kind: 'fighting' }); go(l, 3, { fight: null, alive: false }); go(l, 5, { fight: 'The Burrow', kind: 'fighting' }); go(l, 2, { region: 'amberwood', reached: ['meadow', 'amberwood'], done: ['table'] });
    const d = l.data; expect(d.chapters['1']!.t).toBeCloseTo(68); expect(d.chapters['1']!.deaths).toBe(1); expect(d.chapters['2']!.t).toBeCloseTo(2); expect(d.quests.table).toMatchObject({ n: 1, done: true }); expect(d.quests.table!.t).toBeCloseTo(20); expect(d.fights['The Burrow']).toMatchObject({ n: 2, won: 1, deaths: 1 });
  });
  it('does not count an empty chair', () => { const l = new PlayLog(store()); l.touch(); for (let k = 0; k < 3000; k++) l.tick(0.1, now()); expect(l.data.chapters['1']!.t).toBeLessThan(46); expect(l.data.idle).toBeGreaterThan(250); });
  it('remembers where each visit stopped', () => { const s = store(), a = new PlayLog(s); go(a, 5); go(a, 5, { step: 'yarn', x: 20 }); a.save(); const b = new PlayLog(s); go(b, 5, { step: 'free' }); b.save(); expect(new PlayLog(s).data.stops.map((q) => q.step)).toEqual(['yarn', 'free']); expect(b.report).toContain('Chapter 1'); });
  it('stays out of the save, and shrugs at nonsense', () => { const s = store(), l = new PlayLog(s); go(l, 1); l.save(); expect([...s.m.keys()]).toEqual(['whiskerbound.playlog']); for (const raw of [null, '', '{', '[]', '{"v":1,"chapters":{"1":"x"},"stops":[3]}', '{"v":9}']) expect(() => { const q = parseLog(raw); expect(q.v).toBe(1); }).not.toThrow(); expect(() => new PlayLog(null).save()).not.toThrow(); });
});
