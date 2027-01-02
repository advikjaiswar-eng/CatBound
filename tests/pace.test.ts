import { beforeAll, describe, expect, it } from 'vitest';
import { Sim } from '../src/core/sim';
import { ENEMIES, FURTHER, harder } from '../src/data/enemies';
import { mapOf, placeOf } from '../src/data/regions';
import { REGION_IDS, setMap, type RegionId } from '../src/data/world';
import { nestsIn } from '../src/story/feats';
import { leftIn, settled, lampsOf } from '../src/story/pace';
import { QUESTS } from '../src/story/quests';
import { STEPS } from '../src/story/script';
import { freshStory, type Flame, type StoryState } from '../src/story/state';
import { Story } from '../src/story/story';
import { idleIntent } from '../src/player/player';
import { initPhysics } from '../src/world/physics';
beforeAll(() => initPhysics());

/** The lantern here is lit, and nobody has been helped. */
const at = (r: RegionId, f: Flame = 'ember'): StoryState => { const s = freshStory(); s.region = r; s.flags.joined = true; for (const q of REGION_IDS.slice(0, REGION_IDS.indexOf(r) + 1)) { s.step[q] = STEPS[q].length - 1; s.lanterns[q] = { now: f, first: f }; s.flags[`seen-${q}`] = true; } return s; };
const open = (s: StoryState) => { setMap(mapOf(s.region)); const titles: string[] = [], sim = new Sim({ seed: 2, told: true, lit: true, quiet: true }); return { sim, titles, story: new Story(s, sim, { save: () => {}, travel: () => {}, title: (a, b) => titles.push(a, b) }) }; };
const help = (s: StoryState, r: RegionId, n: number) => { for (const q of QUESTS.filter((o) => o.at === r).slice(0, n)) s.quests[q.id] = q.parts.length; };

describe('nobody is hurried along', () => {
  it.each(REGION_IDS.slice(0, 4))('%s says nothing of the next place until most of it is done', (r) => {
    const s = at(r), g = placeOf(r).gates.find((q) => !q.back)!, a = open(s), p = a.sim.player;
    expect(a.story.onRoad).toBe(false); expect(a.story.goal).toMatch(/^Help people in .+: 0 of \d$/); expect(a.story.onward).toBeNull(); expect(a.story.stops).not.toContain(g.to); expect(a.story.marks.length).toBeGreaterThan(0);
    expect(a.story.marks).not.toContainEqual({ x: g.x, z: g.z });
    const [, need] = leftIn(s, r).kind, quests = QUESTS.filter((q) => q.at === r).length; expect(need).toBeGreaterThan(2); expect(need).toBeLessThan(quests + 1);
    p.spawn(g.x * 0.96, g.z * 0.96, 0); a.story.tick(idleIntent()); expect(a.story.refusal).toMatch(/^Not yet\. Help/); expect(a.story.prompt).toBe('');
    const names = new RegExp(REGION_IDS.slice(REGION_IDS.indexOf(r) + 1).map((q) => placeOf(q).name.replace(/^The /, '')).concat(g.name).join('|'), 'i'), said: string[] = [];
    help(s, r, 9); expect(a.story.goal).toMatch(/^Clear the nests: 0 of \d$/); expect(a.story.onRoad).toBe(false);
    s.camps[r] = nestsIn(r).map((c) => c.id); expect(a.story.onRoad).toBe(true); expect(a.story.onward).toBe(g.to); expect(a.story.goal).toBe(a.story.step.goal); expect(a.story.marks).toEqual([{ x: g.x, z: g.z }]);
    for (let k = 0; k < 200; k++) a.story.tick(idleIntent()); a.story.tick(idleIntent()); said.push(a.story.goal, a.story.prompt, ...a.titles); expect(a.story.prompt).toBe('See where it goes'); for (const t of said) expect(t).not.toMatch(names); expect(a.titles.filter((t) => t.startsWith('The road is open'))).toHaveLength(1); a.sim.dispose(); setMap(null);
  });
  it('a favour or two can always be left', () => { for (const r of REGION_IDS.slice(0, 4)) { const s = at(r, 'blaze'), l = leftIn(s, r); help(s, r, l.kind[1]); expect(settled(s, r)).toBe(true); } });
  it('an old save that has been further is never shut in', () => { const s = at('hollows'); expect(settled(s, 'meadow')).toBe(true); expect(settled(s, 'amberwood')).toBe(true); expect(settled(s, 'hollows')).toBe(false); });
});

describe('the road gets harder', () => {
  it('with every lantern', () => { expect(lampsOf(freshStory())).toBe(0); const t = REGION_IDS.map((r) => lampsOf(at(r))); for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThan(t[i - 1]!);
    const e = ENEMIES.fluffmite, far = harder(e, 0, t[3]!); const a = e.moves[0]!.strikes[0]!, b = far.moves[0]!.strikes[0]!; expect(far.hp).toBe(e.hp); expect(b.damage / a.damage).toBeCloseTo(1 + 4 * FURTHER, 0); expect(b.telegraph).toBe(a.telegraph);
    // Further on they know more instead: two new things in every chapter after the first.
    for (const n of [1, 2, 3, 4]) expect(Object.values(ENEMIES).filter((d) => !d.elite && d.moves.some((m) => m.from === n)).length, `after ${n}`).toBeGreaterThanOrEqual(2); });
});
