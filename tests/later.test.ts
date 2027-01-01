import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../src/world/physics';
import { REGION_IDS } from '../src/data/world';
import { finished, QUEST, QUESTS } from '../src/story/quests';
import { freshStory, type StoryState } from '../src/story/state';
import { KEEP_ART } from '../src/ui/art';
import { playStory } from './bot';
beforeAll(() => initPhysics());

const later = QUESTS.filter((q) => ['bees', 'amber', 'furnace', 'blue', 'dance'].includes(q.id) || q.from);
/** Everything lit, every favour done but these. */
const world = (left: readonly string[], more: Record<string, boolean> = {}): StoryState => { const s = freshStory(); for (const r of REGION_IDS) { s.step[r] = 99; s.lanterns[r] = { now: 'blaze', first: 'blaze' }; s.flags[`seen-${r}`] = s.flags[`paid:${r}:blaze`] = true; } for (const k of ['joined', 'veil', 'lift']) s.flags[k] = true; Object.assign(s.flags, more); for (const q of QUESTS) if (!left.includes(q.id)) s.quests[q.id] = q.parts.length; return s; };

describe('the same people, further down the road', () => {
  it.each(later.map((q) => [q.id, q.name] as const))('%s: %s can be done from start to finish', (id) => {
    const s = world([id], { journey: id === 'tight' }); s.region = QUEST[id]!.at; const r = playStory(4, { flame: () => 'blaze', quests: true, until: (q) => finished(q, id), minutes: 14 }, s);
    expect(finished(s, id), `${id} stopped at part ${s.quests[id]}`).toBe(true); expect(r.tally.death ?? 0).toBe(0); expect(r.favours).not.toEqual({});
  }, 60000);
  it('each goes on from something, and waits for it', () => { for (const q of later) if (q.from) { expect(QUEST[q.from], q.id).toBeDefined(); const s = world([q.id, q.from], { journey: true }); expect(q.when(s), `${q.id} before ${q.from}`).toBe(false); s.quests[q.from] = QUEST[q.from]!.parts.length; expect(q.when(s), q.id).toBe(true); } });
  it('grows up with the road: nothing later is offered before its chapter', () => {
    const at: Record<string, number> = { five: 1, onions: 2, ducks: 3, chairs: 4, dear: 4 };
    for (const [id, k] of Object.entries(at)) { const s = freshStory(); for (const q of QUESTS) if (q.id !== id) s.quests[q.id] = q.parts.length; s.step.harbour = 99; for (const [i, r] of REGION_IDS.entries()) { if (i <= k) { s.step[r] = 99; s.lanterns[r] = { now: 'ember', first: 'ember' }; } } expect(QUEST[id]!.when(s), id).toBe(true); delete s.lanterns[REGION_IDS[k]!]; s.step.harbour = 0; if (id !== 'onions') expect(QUEST[id]!.when(s), `${id} too soon`).toBe(false); }
    expect(QUEST.tight!.when(world(['tight']))).toBe(false);
  });
  it('can all be finished after the story is over, going about by cart', () => {
    const left = ['wont', 'round', 'book', 'grown', ...later.filter((q) => q.from).map((q) => q.id)], s = world(left, { journey: true, summit: true }); s.region = 'harbour'; const r = playStory(4, { flame: () => 'blaze', quests: true, until: (q) => QUESTS.every((o) => finished(q, o.id)), minutes: 40 }, s);
    expect(QUESTS.filter((q) => !finished(s, q.id)).map((q) => q.id)).toEqual([]); expect(r.rides).toBeGreaterThan(5); for (const f of ['later', 'laters', 'local', 'salt', 'post']) expect(s.feats, f).toContain(f);
  }, 60000);
  it('nobody asks for two things at once', () => { const s = world(QUESTS.map((q) => q.id)); for (const r of REGION_IDS) { const by = QUESTS.filter((q) => q.at === r && q.when(s)).map((q) => q.by); expect(new Set(by).size, `${r}: ${by.join()}`).toBe(by.length); } });
  it('every one of them gives you something that can be drawn', () => { for (const q of QUESTS) expect(KEEP_ART[q.id], q.id).toMatch(/<svg/); expect(new Set(QUESTS.map((q) => q.keep)).size).toBe(QUESTS.length); });
});
