import { beforeAll, describe, expect, it } from 'vitest';
import { Sim } from '../src/core/sim';
import { CHARM_IDS, CHARMS, type Charm } from '../src/data/charms';
import { MASTERY } from '../src/data/mastery';
import { mapOf } from '../src/data/regions';
import { CAMPS, LANTERN, START, REGION_IDS, setMap, type RegionId } from '../src/data/world';
import { idleIntent } from '../src/player/player';
import { owns } from '../src/story/pockets';
import { another, freshStory, parseStory, type StoryState } from '../src/story/state';
import { Story } from '../src/story/story';
import { route } from '../src/world/route';
import { initPhysics } from '../src/world/physics';
beforeAll(() => initPhysics());

const free = (): StoryState => { const s = freshStory(); for (const r of REGION_IDS) { s.step[r] = 99; s.lanterns[r] = { now: 'blaze', first: 'blaze' }; s.flags[`seen-${r}`] = true; } s.flags.joined = true; return s; };
const open = (r: RegionId, s: StoryState) => {
  s.region = r; setMap(mapOf(r)); const sim = new Sim({ seed: 5, told: true, lit: Story.litIn(s, r), cleared: CAMPS.map((c) => c.id), quiet: true }), titles: string[] = [], got: string[][] = [];
  const story = new Story(s, sim, { save: () => {}, travel: () => {}, bark: () => {}, title: (a, b) => { titles.push(`${a}|${b}`); }, charm: (c) => { got.push([...c]); } });
  const step = (n = 1, use = false) => { for (let k = 0; k < n; k++) { const i = idleIntent(); if (use && k === 0) i.interactPressed = true; sim.tick(i); story.tick(i); for (const e of sim.events) story.handle(e); sim.events.length = 0; } }; return { sim, story, titles, got, step };
};

describe('charms on the ground', () => {
  for (const r of REGION_IDS) it(`${r}: two, where he can get to, off the road and not in anybody's way`, () => {
    const { sim, story, step, titles } = open(r, free()), list = story.charms; expect(list.length).toBe(2); const from = mapOf(r)?.start ?? START;
    for (const c of list) {
      const f = CHARMS[c.charm].from as Extract<Charm['from'], { at: RegionId }>; expect(Math.hypot(c.x - f.x, c.z - f.z), c.id).toBeLessThan(4);
      expect(Math.hypot(c.x - LANTERN.x, c.z - LANTERN.z), c.id).toBeGreaterThan(30);
      const way = route(sim.terrain, from, c); expect(way, c.id).toBeTruthy(); const end = way!.at(-1)!; expect(Math.hypot(end.x - c.x, end.z - c.z), c.id).toBeLessThan(2.3);
      for (const n of story.npcs) expect(Math.hypot(n.x - c.x, n.z - c.z), `${c.id} ${n.id}`).toBeGreaterThan(3);
      // Somebody standing there can stand there.
      sim.player.spawn(c.x, c.z + 1, 0); step(60); expect(Math.hypot(sim.player.pos.x - c.x, sim.player.pos.z - c.z), c.id).toBeLessThan(2.2); expect(sim.player.alive, c.id).toBe(true);
      expect(story.marks.some((m) => m.x === c.x && m.z === c.z)).toBe(false);
      step(2, true); for (let k = 0; k < 30 && !owns(story.s, c.charm); k++) { step(40); if (story.talk) story.next(); }
      expect(owns(story.s, c.charm), c.id).toBe(true); expect(titles.some((t) => t.startsWith(CHARMS[c.charm].name))).toBe(true);
    }
    for (let k = 0; k < 10 && story.talk; k++) story.next(); expect(story.charms).toEqual([]); expect(story.s.worn).toEqual([]); sim.dispose();
  });
  it('say what was found in twelve words or fewer, a line at a time', () => { for (const c of CHARM_IDS) { const f: Charm['from'] = CHARMS[c].from; if ('at' in f) for (const q of f.line.split(/(?<=[.!?])\s/)) expect(q.split(' ').length, f.line).toBeLessThanOrEqual(12); } });
});

describe('in his pockets', () => {
  it('there is room for three, and none of it moves in a fight', () => {
    const s = free(); s.feats.push('flop', 'ice', 'big1', 'dodge50'); const { sim, story } = open('meadow', s);
    for (const c of ['spring', 'globe', 'bead'] as const) story.wear(c); expect([...sim.worn]).toEqual(['spring', 'globe', 'bead']); story.wear('boat'); expect([...sim.worn]).toEqual(['globe', 'bead', 'boat']); story.wear('bead'); expect([...sim.worn]).toEqual(['globe', 'boat']);
    story.wear('match'); expect(sim.worn.has('match')).toBe(false); sim.inCombat = true; story.wear('globe'); expect(sim.worn.has('globe')).toBe(true); sim.dispose();
  });
  it('what was earned is mentioned once', () => { const s = free(); s.feats.push('flop'); const g = open('meadow', s); g.step(200); expect(g.got).toEqual([['spring']]); g.step(200); expect(g.got.length).toBe(1); g.sim.dispose(); const again = open('hollows', parseStory(JSON.parse(JSON.stringify(s)))); again.step(200); expect(again.got).toEqual([]); again.sim.dispose(); });
  it('another life takes nothing away', () => { const s = free(); s.tally['c:match'] = 1; s.kept.push('saucer'); s.tally['m:sword'] = 20; s.styles.sword = [2, 3]; s.worn = ['match', 'saucer']; const n = parseStory(JSON.parse(JSON.stringify(another(s, [])))); expect(n.worn).toEqual(['match', 'saucer']); expect(n.styles.sword).toEqual([2, 3]); expect(owns(n, 'match') && owns(n, 'saucer')).toBe(true); });
});

describe('what a weapon has taught', () => {
  it('opens a row at a time, says so, and can be changed', () => {
    const { sim, story, titles, step } = open('meadow', free()), teach = (n: number) => { for (let k = 0; k < n; k++) { sim.emit({ type: 'lesson', weapon: 'claws', n: 1, pos: { ...sim.player.pos } }); } for (const e of sim.events) story.handle(e); sim.events.length = 0; };
    story.choose('claws', 0, 1); expect(sim.arts.claws).toEqual([0, 0]); teach(MASTERY.claws.rows[0].at - 1); expect(titles).toEqual([]); teach(1); expect(titles.length).toBe(1); expect(story.fresh).toBe(true);
    story.choose('claws', 0, 2); expect(sim.arts.claws).toEqual([2, 0]); story.choose('claws', 1, 1); expect(sim.arts.claws).toEqual([2, 0]); story.choose('claws', 0, 3); expect(sim.arts.claws).toEqual([3, 0]); story.choose('claws', 0, 3); expect(sim.arts.claws).toEqual([0, 0]);
    teach(MASTERY.claws.rows[1].at - MASTERY.claws.rows[0].at); expect(titles.length).toBe(2); story.choose('claws', 1, 2); expect(sim.arts.claws).toEqual([0, 2]); void step; sim.dispose();
  });
});
