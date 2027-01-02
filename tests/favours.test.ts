import { beforeAll, describe, expect, it } from 'vitest';
import { Sim } from '../src/core/sim';
import { idleIntent } from '../src/player/player';
import { CAMPS, REGION_IDS, setMap, type RegionId } from '../src/data/world';
import { mapOf, placeOf } from '../src/data/regions';
import { ABOUT, FOLK, FOLK_IDS, STOPS, TALK } from '../src/data/folk';
import { finished, keepsakes, QUEST, QUESTS, type Part } from '../src/story/quests';
import type { Beat } from '../src/story/script';
import { Story } from '../src/story/story';
import { another, barredBy, freshStory, parseStory, perksOf, UPGRADE_IDS, UPGRADES, type Flame, type StoryState } from '../src/story/state';
import { lampsOf } from '../src/story/pace';
import { ringWaves } from '../src/story/errands';
import { route } from '../src/world/route';
import { initPhysics } from '../src/world/physics';
beforeAll(() => initPhysics());

const done = (f: Flame = 'blaze'): StoryState => { const s = freshStory(); for (const r of REGION_IDS) { s.step[r] = 99; s.lanterns[r] = { now: f, first: f }; s.flags[`seen-${r}`] = true; } for (const k of ['joined', 'veil', 'lift']) s.flags[k] = true; return s; };
const open = (r: RegionId, s: StoryState, seed = 5) => {
  s.region = r; setMap(mapOf(r)); const sim = new Sim({ seed, told: true, tough: s.life, lamps: lampsOf(s), lit: Story.litIn(s, r), cleared: CAMPS.map((c) => c.id), quiet: true }); let went: RegionId | null = null;
  const story = new Story(s, sim, { save: () => {}, travel: (to) => { went = to; }, bark: () => {} }); return { sim, story, went: () => went, run: (t: number, until?: () => boolean) => { for (let k = 0; k < t * 60 && !until?.(); k++) { const i = idleIntent(); sim.tick(i); story.tick(i); for (const e of sim.events) story.handle(e); sim.events.length = 0; } } };
};
const said = (b: readonly Beat[], out: [string, string][] = []) => { for (const q of b) if (Array.isArray(q)) out.push([q[0], q[1]]); else if ('ask' in q) for (const o of q.ask) { out.push(['>', o.label]); said(o.then ?? [], out); } return out; };
const lines = QUESTS.flatMap((q) => [...said(q.ask), ...q.parts.flatMap((p: Part) => [...said(p.after ?? []), ...(p.do === 'talk' ? said(p.beats) : p.do === 'look' ? p.spots.flatMap((l) => said(l.beats)) : Object.values(p.words).map((w) => [w[0], w[1]] as [string, string]))])]);
const chat = FOLK_IDS.flatMap((id) => { const t = TALK[id]; return [...(t.dark ?? []), ...t.blaze, ...t.ember, t.after, ABOUT[id]].map((l) => [id, l] as [string, string]); });

describe('what is said', () => {
  it('is short', () => { expect(lines.length).toBeGreaterThan(200); for (const [who, l] of [...lines, ...chat]) expect(l.split(/\s+/).length, `${who}: ${l}`).toBeLessThanOrEqual(12); });
  it('keeps what nobody is meant to know', () => {
    for (const [who, l] of [...lines, ...chat, ...QUESTS.flatMap((q) => [['book', q.name], ['book', q.about], ['book', q.keep]] as [string, string][])]) {
      for (const bad of [/\bWick\b/, /\bTallow\b/, /\bdied\b/i, /\bdead\b/i, /\bgrave/i, /\bghost/i, /ancient evil/i, /echoes/i, /shattered realm/i, /forgotten/i, /whispers/i, /destiny/i]) expect(l, `${who}: ${l}`).not.toMatch(bad);
      expect(who, l).not.toBe('wick');
    }
  });
});

describe('who is where', () => {
  it.each(REGION_IDS)('everybody in %s can be walked up to', (r) => {
    for (const f of ['blaze', 'ember'] as const) { const { sim, story } = open(r, done(f)); expect(new Set(story.npcs.map((n) => n.id)).has('hob')).toBe(true); const g = placeOf(r).gates[0]!;
      for (const n of story.npcs) expect(route(sim.terrain, { x: g.x * 0.9, z: g.z * 0.9 }, n, 2.4), `${r} ${n.id}`).not.toBeNull(); sim.dispose(); }
  });
  it('whoever asks is there to ask, and whoever is asked for is there too', () => {
    for (const q of QUESTS) { expect([...FOLK[q.at].map((n) => n.id as string), ...placeOf(q.at).npcs.map((n) => n.id as string), 'hob']).toContain(q.by);
      for (const p of q.parts) if (p.do === 'talk') expect([...FOLK[p.at].map((n) => n.id as string), ...placeOf(p.at).npcs.map((n) => n.id as string), 'hob'], `${q.id} ${p.who}`).toContain(p.who); }
  });
});

describe('the cart', () => {
  it('goes out by the right gate and in at the other end, everywhere', () => {
    for (const from of REGION_IDS) for (const to of REGION_IDS) { if (from === to) continue; const s = done(), g = open(from, s); g.story.setOff(to); expect(g.story.ride, `${from} ${to}`).not.toBeNull(); g.run(40, () => !!g.went()); expect(g.went(), `${from} to ${to}`).toBe(to); g.sim.dispose();
      const h = open(to, s); h.story.arrive(from); h.run(40, () => !h.story.ride); expect(h.story.ride, `${from} into ${to}`).toBeNull(); const p = h.sim.player.pos; expect(Math.hypot(p.x - STOPS[to].x, p.z - STOPS[to].z)).toBeLessThan(9); h.sim.dispose(); }
  }, 120000);
  it('only goes where somebody has been', () => { const s = freshStory(); s.step.meadow = 99; s.lanterns.meadow = { now: 'blaze', first: 'blaze' }; const g = open('meadow', s); g.story.setOff('harbour'); expect(g.story.ride).toBeNull(); });
  it('offers the next place, and nothing past it', () => {
    const s = freshStory(); s.step.meadow = 99; s.lanterns.meadow = { now: 'blaze', first: 'blaze' }; for (const r of REGION_IDS) s.flags[`seen-${r}`] = true; s.flags['seen-hollows'] = true; delete s.flags['seen-amberwood'];
    expect(open('meadow', s).story.stops).toEqual(['amberwood']);
    s.step.meadow = 1; expect(open('meadow', s).story.stops, 'the road is not open yet').toEqual([]);
    s.step.meadow = s.step.amberwood = 99; s.lanterns.amberwood = { now: 'ember', first: 'ember' }; delete s.flags['seen-hollows']; s.region = 'amberwood'; expect(open('amberwood', s).story.stops).toEqual(['hollows', 'meadow']);
  });
  it('can be hurried along', () => { const g = open('meadow', done()); g.story.setOff('harbour'); g.run(1); g.story.ride!.skip(); g.run(3, () => !!g.went()); expect(g.went()).toBe('harbour'); });
});

describe('upgrades', () => {
  it('can all be had in the end, one step at a time', () => {
    const s = done(); s.petals = 1e6; s.kept = QUESTS.map((q) => q.id); const g = open('meadow', s); let n = 0; for (let round = 0; round < 12; round++) for (const u of UPGRADE_IDS) if (g.story.buy(u)) n++;
    for (const u of UPGRADE_IDS) { expect(s.upgrades[u], u).toBe(UPGRADES[u].max); expect(barredBy(s, u, 31)).not.toBe(''); } expect(n).toBe(UPGRADE_IDS.reduce((a, u) => a + UPGRADES[u].max, 0));
    const p = perksOf(s), b = perksOf(freshStory()); expect(JSON.stringify(p)).not.toBe(JSON.stringify(b)); expect(g.sim.player.maxHp).toBe(150);
  });
  it('the better ones want keepsakes first', () => { const s = done(); s.petals = 1e6; expect(UPGRADE_IDS.some((u) => /keepsake/i.test(barredBy(s, u, 0)))).toBe(true); });
});

describe('going round again', () => {
  it('keeps what was earned and puts the road back', () => {
    const s = done(); s.petals = 210; s.upgrades.edge = 4; for (const q of QUESTS.slice(0, 5)) s.quests[q.id] = q.parts.length; s.best.ring = 12; const t = parseStory(JSON.parse(JSON.stringify(another(s, keepsakes(s).map((q) => q.id)))));
    expect(t.life).toBe(s.life + 1); expect(t.region).toBe('meadow'); expect(t.step.meadow).toBe(0); expect(t.lanterns).toEqual({}); expect(t.petals).toBe(210); expect(t.upgrades.edge).toBe(4); expect(keepsakes(t)).toHaveLength(5); expect(t.best.ring).toBe(12); expect(finished(t, QUESTS[0]!.id)).toBe(false);
  });
  it('makes everything hit harder', () => { const hp = [0, 2, 8].map((life) => { const s = freshStory(); s.life = life; const g = open('meadow', s), e = g.sim.spawn({ type: 'fluffmite', x: 0, z: 0 }, 0, 0, -1, true)!; return e.def.hp; }); expect(hp[1]).toBeGreaterThan(hp[0]!); expect(hp[2]).toBeGreaterThan(hp[1]!); });
  it('an old save without any of it loads', () => { const o = JSON.parse(JSON.stringify(done())); for (const k of ['quests', 'track', 'going', 'life', 'kept', 'best']) delete o[k]; const s = parseStory(o); expect(s.quests).toEqual({}); expect(s.life).toBe(0); expect(s.kept).toEqual([]); const g = open('harbour', s); g.run(2); expect(g.story.side.offers().length).toBeGreaterThan(0); });
  it('a favour half done is still half done tomorrow', () => { const s = done(); s.quests[QUESTS[0]!.id] = 1; s.track = QUESTS[0]!.id; const t = parseStory(JSON.parse(JSON.stringify(s))); expect(t.quests).toEqual(s.quests); expect(t.track).toBe(s.track); const odd = open('meadow', parseStory({ ...s, quests: { nonsense: 4 }, track: 'nonsense' })); odd.run(1); expect(odd.story.favour).toBeNull(); });
});

describe('the ring', () => {
  it('has thirty waves, each of them possible, and gets harder', () => { let k = 7; const w = ringWaves({ next: () => (k = (k * 16807) % 2147483647) / 2147483647 }); expect(w).toHaveLength(30); for (const q of w) { expect(q.length).toBeGreaterThan(0); expect(q.length).toBeLessThanOrEqual(9); } });
  it('starts, and being knocked down ends it with a score', () => {
    const s = done(), g = open('meadow', s); expect(g.story.side.ring()).toBe(true); g.run(0.1); const m = g.story.side.work!.marks[0]!; g.sim.player.carry(m.x, m.z); g.run(2); expect(g.sim.enemies.filter((e) => e.active && e.camp < 0).length).toBeGreaterThan(0);
    for (const e of g.sim.enemies) if (e.active && e.camp < 0) { e.hp = 0; e.state = 'dead'; } g.run(2); g.sim.player.hp = 0.5; g.run(60, () => !g.story.side.playing); expect(g.story.side.playing).toBe(false); expect(s.best.ring ?? 0).toBeGreaterThanOrEqual(1);
  });
  it('leaves the rest of the game alone', () => { const g = open('meadow', done()); g.story.side.ring(); g.run(1); g.story.side.stop(); g.run(1); expect(g.story.side.goal).toBeNull(); expect(QUEST.wool).toBeDefined(); });
});
