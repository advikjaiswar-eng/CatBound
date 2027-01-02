import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/story/quests';
import { look, news } from '../src/story/news';
import { freshStory } from '../src/story/state';
import { across, moves, rattle } from '../src/ui/motion';

describe('things on their way to where they belong', () => {
  it('starts where it was, upright, turned on its side, and drawn larger', () => {
    const a = { x: 10, y: 50, w: 20 }, b = { x: 110, y: 20, w: 40 };
    expect(across(a, b)).toEqual({ x: -100, y: 30, k: 0.5 }); expect(across(a, b, true)).toEqual({ x: 30, y: 100, k: 0.5 }); expect(across(a, b, false, 2)).toEqual({ x: -50, y: 15, k: 0.5 });
  });
  it('rattles less and less, and ends still', () => { const k = rattle().map((f) => Math.abs(Number(/rotate\((.+)deg/.exec(String(f.transform))?.[1] ?? 0))); expect(k.at(-1)).toBe(0); for (let i = 1; i < k.length; i++) expect(k[i]!).toBeLessThan(k[i - 1]!); });
  const was = (...k: string[]) => new Map(k.map((q) => [q, 0]));
  it('knows what was put on, what moved along, and what came off', () => {
    expect(moves(was('h:a', 'h:b'), ['h:a', 'h:b', 's:a'])).toEqual([{ id: 'a', how: 'on' }]);
    expect(moves(was('s:a', 's:b', 's:c', 'h:a', 'h:b', 'h:c', 'h:d'), ['s:b', 's:c', 's:d', 'h:a'])).toEqual([{ id: 'b', how: 'over' }, { id: 'c', how: 'over' }, { id: 'd', how: 'on' }, { id: 'a', how: 'off' }]);
  });
  it('says nothing when it is another page altogether', () => { expect(moves(was(), ['s:a', 'h:a'])).toEqual([]); expect(moves(was('s:x', 's:y'), ['s:a', 'h:a'])).toEqual([]); });
});
describe('what is new in the journal', () => {
  it('is a promise made, each bit done, and a keepsake, and only once', () => {
    const s = freshStory(), q = QUESTS.find((o) => o.parts.length > 1)!, a = look(s); s.quests[q.id] = 0; const b = look(s); expect(news(a, b).made).toEqual([q.id]); expect(news(b, look(s))).toEqual({ kept: [], made: [], done: [], feats: [] });
    s.quests[q.id] = 1; const c = look(s); expect(news(b, c).done).toEqual([{ id: q.id, n: 0 }]); s.quests[q.id] = q.parts.length; expect(news(c, look(s)).kept).toEqual([q.id]);
  });
});
