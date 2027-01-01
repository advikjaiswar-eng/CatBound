import { beforeAll, describe, expect, it } from 'vitest';
import { Sim } from '../src/core/sim';
import { idleIntent } from '../src/player/player';
import { CAMPS, LANTERN, REGION_IDS, setMap, type RegionId } from '../src/data/world';
import { mapOf, placeOf } from '../src/data/regions';
import { cartWay, stopOf } from '../src/story/ride';
import { CRAFT, working, type Making } from '../src/story/bench';
import { Story } from '../src/story/story';
import { freshStory, MAKER_IDS, MAKERS, priceOf, UPGRADE_IDS, UPGRADES, type Flame, type StoryState, type UpgradeId } from '../src/story/state';
import { READ, value } from '../src/ui/stats';
import { everyPiece } from '../src/story/shop';
import { QUESTS } from '../src/story/quests';
import { initPhysics } from '../src/world/physics';
beforeAll(() => initPhysics());

const done = (f: Flame): StoryState => { const s = freshStory(); for (const r of REGION_IDS) { s.step[r] = 99; s.lanterns[r] = { now: f, first: f }; s.flags[`seen-${r}`] = true; } s.flags.joined = true; s.petals = 9999; return s; };
const open = (r: RegionId, s: StoryState) => {
  s.region = r; setMap(mapOf(r)); const sim = new Sim({ seed: 5, told: true, lit: Story.litIn(s, r), cleared: CAMPS.map((c) => c.id), quiet: true }); const made: [string, UpgradeId | undefined][] = [];
  const story = new Story(s, sim, { save: () => {}, travel: () => {}, bark: () => {}, bench: (a, u) => { made.push([a, u]); } }), step = () => { const i = idleIntent(); sim.tick(i); story.tick(i); sim.events.length = 0; }; return { sim, story, made, step };
};
const shapeOf = (u: string) => { const g = everyPiece().find(([id]) => id === u)![1]; g.computeBoundingBox(); const b = g.boundingBox!; return Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); };
const off = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('the benches', () => {
  for (const r of REGION_IDS) for (const f of ['blaze', 'ember'] as const) it(`${r}, ${f}: one each, clear of the road`, () => {
    const { sim, story } = open(r, done(f)), q = story.benches, who = q.map((b) => b.by);
    expect(who).toContain('marrow'); expect(who).toContain('hob'); if (f === 'ember') expect(who).toContain('moss'); for (const m of MAKER_IDS) if (MAKERS[m].home === r) expect(who, `${m} has nowhere to work`).toContain(m); expect(new Set(who).size).toBe(who.length); for (const a of q) for (const b of q) if (a !== b) expect(off(a, b), `${a.by} and ${b.by}`).toBeGreaterThan(2.4);
    const ways = placeOf(r).gates.map((g) => { const d = Math.hypot(g.x, g.z), k = (d - 4) / d; return cartWay(sim, stopOf(sim, r), { x: g.x * k, z: g.z * k }); });
    for (const b of q) { expect(off(b, LANTERN)).toBeGreaterThan(5); const near = Math.min(...story.npcs.filter((n) => n.id === b.by).map((n) => off(n, b))); expect(near, b.by).toBeLessThan(8); for (const w of ways) for (const p of w) expect(off(p, b), `${b.by} and the cart`).toBeGreaterThan(1.5); }
    sim.dispose();
  });
  for (const r of REGION_IDS) it(`${r}: Marrow makes it while Wick sits, and then it is yours`, () => {
    const s = done('blaze'), { sim, story, made, step } = open(r, s), m = story.npcs.find((n) => n.id === 'marrow')!; sim.player.spawn(m.x + 1, m.z + 1, 0); step(); const before = s.petals, cost = priceOf(s, 'edge');
    expect(story.make('edge')).toBe(true); expect(s.upgrades.edge).toBe(1); expect(s.petals).toBe(before - cost); expect(made).toEqual([]);
    for (let i = 0; i < 400 && !story.talk; i++) step(); expect(story.making?.by).toBe('marrow'); expect(off(sim.player.pos, story.making!.at.seat)).toBeLessThan(0.4); expect(story.talk!.cue.hero).toBe('sit'); expect(story.blocking.get('marrow')).toEqual(story.making!.at.worker);
    let forged = 0; for (let i = 0; i < 20 && story.talk; i++) { if (story.talk.cue.also?.marrow === 'forge') forged += story.talk.secs; story.next(); } expect(forged).toBeGreaterThan(5); expect(made).toEqual([['marrow', 'edge']]); expect(story.scene).toBe(false); expect(story.making).toBeNull(); expect(story.resting).toBe(false); sim.dispose();
  });
  it('sells nothing without somebody there to make it', () => { const s = done('blaze'), { sim, story } = open('hollows', s); sim.player.spawn(0, 40, 0); expect(story.make('edge')).toBe(false); expect(s.upgrades.edge).toBe(0); expect(story.make('well')).toBe(false); expect(s.petals).toBe(9999); sim.dispose(); });
  for (const r of REGION_IDS) it(`${r}: everybody who lives there can be watched at work`, () => {
    const s = done('ember'), { sim, story, made, step } = open(r, s); s.kept = QUESTS.map((q) => q.id);
    for (const by of MAKER_IDS.filter((m) => MAKERS[m].home === r || m === 'moss' || m === 'hob')) {
      const u = UPGRADE_IDS.find((q) => UPGRADES[q].by === by)!, m = story.npcs.find((n) => n.id === by)!; sim.player.spawn(m.x + 1, m.z + 1, 0); step(); expect(story.make(u), by).toBe(true); for (let i = 0; i < 400 && !story.talk; i++) step();
      let worked = 0; const seen = new Set<string>(); for (let i = 0; i < 20 && story.talk; i++) { const c = story.talk.cue; if (c.also?.[by as 'hob'] === CRAFT[by].work) worked += story.talk.secs; if (c.cam) seen.add(JSON.stringify(c.cam.slice(0, 3))); story.next(); } expect(worked, by).toBeGreaterThan(5); expect(seen.size, by).toBeGreaterThanOrEqual(4); expect(made.at(-1)).toEqual([by, u]); expect(story.scene).toBe(false); expect(s.upgrades[u]).toBe(1);
    } sim.dispose();
  });
  it('nobody works like anybody else, and every one of them has enough to do', () => { expect(new Set(MAKER_IDS.map((m) => CRAFT[m].work)).size).toBe(MAKER_IDS.length); for (const m of MAKER_IDS) expect(UPGRADE_IDS.filter((u) => UPGRADES[u].by === m).length, m).toBeGreaterThanOrEqual(2); });
  it('has something to hold up for every upgrade, every tool and every bench', () => { for (const [id, g] of everyPiece()) { g.computeBoundingBox(); const b = g.boundingBox!; expect(Number.isFinite(b.min.x + b.max.y), id).toBe(true); expect(g.getAttribute('position').count, id).toBeGreaterThan(20); } for (const u of UPGRADE_IDS) expect(shapeOf(u), u).toBeLessThan(0.9); });
  it('says little', () => { for (const by of MAKER_IDS) for (let n = 0; n < 5; n++) for (const b of working({ u: 'edge', by, at: { by, x: 0, z: 0, yaw: 0, sets: [0, 1, 2], worker: { x: 0, z: 0 }, seat: { x: 0, z: 0 } } } as Making, n, false)) if (Array.isArray(b)) expect(b[1].split(/\s+/).length).toBeLessThanOrEqual(12); });
});
describe('what the book says an upgrade does', () => {
  it('always gets better', () => { const s = done('blaze'); for (const u of UPGRADE_IDS) for (let k = 0; k < UPGRADES[u].max; k++) { const a = value(s, u, k), b = value(s, u, k + 1); if (READ[u].less) expect(b, u).toBeLessThan(a); else expect(b, u).toBeGreaterThan(a); } });
});
