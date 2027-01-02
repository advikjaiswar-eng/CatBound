import { beforeAll, describe, expect, it } from 'vitest';
import { ELITES } from '../src/data/elites';
import { ENEMIES } from '../src/data/enemies';
import { REGIONS } from '../src/data/regions';
import { REGION_IDS, setMap, type RegionId } from '../src/data/world';
import { initPhysics } from '../src/world/physics';
import { Sim } from '../src/core/sim';
import { idleIntent, type Intent } from '../src/player/player';
import { distXZ } from '../src/core/math';
import { Story } from '../src/story/story';
import { finished, QUEST, QUESTS } from '../src/story/quests';
import { another, freshStory, parseStory, perksOf, won, type StoryState } from '../src/story/state';
import { dummy, make } from './helpers';
import { bout, STYLES } from './fighter';
import { playStory } from './bot';
beforeAll(() => initPhysics());

/** One of them, told to do the thing only it does. */
const own = (r: RegionId, dist: number) => { const g = make(), e = g.sim.spawn({ type: ELITES[r].def.id, x: 0, z: dist }, g.p.pos.x, g.p.pos.z, -1, true)!; e.become(ELITES[r].def); e.def = { ...e.def, hp: 1e5, phase: undefined, moves: [e.def.moves.find((m) => m.own)!] }; e.hp = 1e5; e.cooldown = 0; e.yaw = Math.PI; return { ...g, e, due: () => g.sim.telegraphs.pool.filter((q) => q.active && q.tone === 'danger').sort((a, b) => a.left - b.left)[0] }; };
const parry = (g: ReturnType<typeof own>) => { const used = new Set<number>(); return () => { const t = g.sim.telegraphs.pool.find((q) => q.active && q.answer === 'parry' && !used.has(q.id) && q.left < 0.06 && q.contains(g.p.pos)); if (!t) return {}; used.add(t.id); return { parryPressed: true }; }; };

describe('the thing only one of them does', () => {
  it('marbles go out past him in rings, one after another', () => { const at = (d: number) => { const g = own('meadow', d); let t0 = 0, hit = 0; g.run(4, {}, () => { if (!t0 && g.of('telegraph').length) t0 = g.sim.time; if (g.of('hurt').length) hit = g.sim.time - t0; return hit > 0; }); return hit; }; const a = at(2.5), b = at(6.5); expect(a).toBeGreaterThan(0.9); expect(b - a).toBeGreaterThan(0.25); });
  it('dinner is everywhere but beside it', () => { const g = own('amberwood', 5); g.run(3, () => { const d = distXZ(g.e.pos, g.p.pos); return g.due() && d > 2.4 ? { moveX: (g.e.pos.x - g.p.pos.x) / d, moveZ: (g.e.pos.z - g.p.pos.z) / d } : {}; }, () => g.of('impact').length > 0); expect(g.of('impact').length).toBe(1); expect(g.of('hurt').length).toBe(0); const s = own('amberwood', 5); s.run(3, {}, () => s.of('impact').length > 0); expect(s.of('hurt').length).toBe(1); });
  it('the wool pulls whoever loses', () => { const a = own('hollows', 8.5); a.run(3, {}, () => a.of('hooked').length > 0); a.run(0.5); expect(a.of('hooked')[0]?.wick).toBe(true); expect(distXZ(a.p.pos, a.e.pos)).toBeLessThan(4); const b = own('hollows', 8.5), at = { ...b.p.pos }; b.run(3, parry(b), () => b.of('hooked').length > 0); b.run(0.5); expect(b.of('hooked')[0]?.wick).toBe(false); expect(b.e.state).toBe('stagger'); expect(distXZ(at, b.e.pos)).toBeLessThan(3.5); expect(distXZ(at, b.p.pos)).toBeLessThan(1); });
  it('the sand takes him with it, and a jump gets out', () => { const g = own('lowtide', 8), from = 8; g.run(1.9, {}, () => (g.due()?.left ?? 9) < 0.35); expect(distXZ(g.p.pos, g.e.pos)).toBeLessThan(from - 3); g.run(0.1); g.run(0.6, (t) => ({ jumpPressed: t === 0 })); expect(g.of('hurt').length).toBe(0); });
  it('the lid comes back, and there is nothing in front of it until it does', () => { const g = own('harbour', 7); expect(g.e.shielded).toBe(true); g.run(3, {}, () => g.of('telegraph').length > 0); expect(g.e.shielded).toBe(false); g.run(2.3, () => ({}), () => { g.p.hp = 100; return g.of('lidHome').length > 0; }); expect(g.e.shielded).toBe(true); expect(g.of('impact').length).toBe(2); });
  it('unless it is met properly both times', () => { const g = own('harbour', 7); g.run(3, parry(g), () => g.of('shieldBreak').length > 0); expect(g.of('parry').length).toBe(2); expect(g.e.shielded).toBe(false); g.run(1.5); expect(g.e.shielded).toBe(false); });
  it('leaves nothing in the air when it has gone', () => { const g = own('harbour', 7); g.run(3, {}, () => g.sim.telegraphs.pool.some((t) => t.active && t.back)); g.e.takeHit(1e6, 0, 0, 0); expect(g.sim.telegraphs.pool.some((t) => t.active)).toBe(false); });
});

describe('each of them', () => {
  for (const [n, r] of REGION_IDS.entries()) it(`${ELITES[r].def.name} is fair to somebody ordinary with nothing bought, and not to somebody hammering`, () => {
    const go = (k: number, st: (typeof STYLES)[keyof typeof STYLES], weapon: 'sword' | 'claws' | 'hammer' | 'staff') => Array.from({ length: k }, (_, i) => bout(i + 1, st, { in: r, elite: true, lamps: n + 1, secs: 120, weapon }));
    const a = go(10, STYLES.ordinary, 'sword'); expect(a.filter((b) => b.won).length).toBeGreaterThanOrEqual(8); expect(a.every((b) => (b.used[`${ELITES[r].def.id}:${ELITES[r].own}`] ?? 0) >= 1), 'its own move, every time').toBe(true); expect(Math.min(...a.map((b) => b.near))).toBeGreaterThan(0.4); expect(a.reduce((q, b) => q + b.unseen, 0)).toBe(0);
    for (const w of ['claws', 'hammer', 'staff'] as const) expect(go(5, STYLES.knows, w).filter((b) => b.won).length, w).toBeGreaterThanOrEqual(3);
    if (n > 1) expect(go(6, STYLES.masher, 'sword').filter((b) => b.won).length, 'hammering').toBeLessThanOrEqual(1);
  }, 60000);
  it('has less to it than the favour used to say, and more to do', () => { const was: Record<RegionId, number> = { meadow: 620, amberwood: 460, hollows: 480, lowtide: 560, harbour: 640 }; for (const r of REGION_IDS) { const q = ELITES[r]; expect(q.def.hp, r).toBeLessThanOrEqual(was[r]); expect(q.def.phase!.next.hp).toBeUndefined(); expect(q.def.moves.length, r).toBeGreaterThanOrEqual(4); expect(q.def.moves.filter((m) => m.own).map((m) => m.id)).toEqual([q.own]); expect(ENEMIES[q.def.id].moves.some((m) => m.own)).toBe(false); } });
  it('is spoken of in a few words', () => { for (const q of Object.values(ELITES)) for (const t of [q.hint, q.near, q.find, q.flicker, q.prize.does]) expect(t.split(/\s+/).length, t).toBeLessThanOrEqual(12); });
});

describe('what they leave', () => {
  it('marbles: a perfect dodge trips whoever is near', () => { const go = (on: boolean) => { const g = make(); g.sim.perks.marbles = on; const e = dummy(g.sim, 'fluffmite', 2.5); g.run(0.1, (t) => ({ dodgePressed: t === 0, moveX: 1 })); g.p.takeHit(10, e.pos); g.run(0.05); return [g.of('perfectDodge').length, e.state] as const; }; expect(go(true)).toEqual([1, 'stagger']); expect(go(false)[1]).not.toBe('stagger'); });
  it('the clapper: a sharp parry mends him', () => { const g = own('harbour', 2); g.e.def = { ...g.e.def, moves: [ELITES.harbour.def.moves[0]!] }; g.sim.perks.clapper = 6; g.p.hp = 50; g.run(3, parry(g), () => g.of('parry').length > 0); expect(g.of('parry')[0]?.sharp).toBe(true); expect(g.p.hp).toBeGreaterThanOrEqual(56); });
  it('the loose end: whoever threw it comes too', () => { const go = (on: boolean) => { const g = own('meadow', 9); g.e.become(ENEMIES.puffspitter); g.e.def = { ...g.e.def, hp: 1e5, moves: [ENEMIES.puffspitter.moves[0]!], speed: 0 }; g.e.hp = 1e5; g.sim.perks.loose = on; g.run(4, parry(g), () => g.of('parry').length > 0); g.run(0.4); return distXZ(g.p.pos, g.e.pos); }; expect(go(true)).toBeLessThan(3.5); expect(go(false)).toBeGreaterThan(5); });
  it('the plug: a slam drags them in, and one blow is still one blow', () => { const go = (on: boolean) => { const g = make(); g.sim.perks.plug = on; dummy(g.sim, 'fluffmite', 4.6); g.run(1.2, (t) => ({ jumpPressed: t === 0, attackPressed: t === 15 })); return g.of('hit').length; }; expect(go(true)).toBe(1); expect(go(false)).toBe(0); });
  it('the copper lid: too early costs nothing', () => { const g = make(); g.sim.perks.lid = true; g.p.guard(20, { x: 0, y: 0, z: 0 }); expect(g.p.hp).toBe(g.p.maxHp); g.sim.perks.lid = false; g.run(0.5); g.p.guard(20, { x: 0, y: 0, z: 0 }); expect(g.p.hp).toBe(g.p.maxHp - 10); });
});

/** Everything lit and nothing promised. */
const lit = (r: RegionId, upTo = 5): StoryState => { const s = freshStory(); for (const q of REGION_IDS.slice(0, upTo)) { s.step[q] = 99; s.lanterns[q] = { now: 'blaze', first: 'blaze' }; s.flags[`seen-${q}`] = s.flags[`paid:${q}:blaze`] = s.flags[`ask:${q}:blaze`] = true; } for (const k of ['joined', 'veil', 'lift']) s.flags[k] = true; for (const q of QUESTS) s.quests[q.id] = q.parts.length; delete s.quests.grown; s.region = r; return s; };
const visit = (s: StoryState) => {
  setMap(s.region === 'meadow' ? null : REGIONS[s.region]!); const sim = new Sim({ seed: 3, told: true, lit: true, quiet: true, lamps: 5 }), said: string[] = [], titles: string[] = [], story: Story = new Story(s, sim, { save: () => {}, travel: () => {}, bark: (_, t) => said.push(t), title: (a) => titles.push(a) });
  const run = (secs: number, i: Partial<Intent> = {}, stop?: () => boolean) => { for (let k = 0; k < secs * 60; k++) { const q = { ...idleIntent(), ...i }; story.tick(q); if (!story.talk) sim.tick(q); for (const e of sim.events) story.handle(e); sim.events.length = 0; if (stop?.()) return true; } return false; };
  return { sim, story, said, titles, run };
};
describe('where they live', () => {
  it('is somewhere Wick can stand, with room to fight, and not on top of anything', () => { for (const r of REGION_IDS) { const g = visit(lit(r)), q = ELITES[r]; const at = { x: q.x, z: q.z }; g.sim.terrain.resolveCircle(at, 1.2); expect(Math.hypot(at.x - q.x, at.z - q.z), r).toBeLessThan(6); expect(Math.hypot(q.x, q.z), r).toBeLessThan(75); } });
  it('not always, but never more than four goes', () => { let first = 0; for (let k = 0; k < 60; k++) { const s = lit('hollows'); s.petals = k * 3; const g = visit(s); g.run(27); if (g.story.lair.home) first++; } expect(first).toBeGreaterThan(5); expect(first).toBeLessThan(30); const s = lit('hollows'); s.tally['dry:hollows'] = 3; const g = visit(s); g.run(27); expect(g.story.lair.home).toBe(true); expect(s.tally['dry:hollows'] ?? 0).toBe(0); }, 60000);
  it('not before the lantern is lit', () => { const s = lit('hollows', 2); s.step.hollows = 1; s.tally['dry:hollows'] = 3; const g = visit(s); g.run(30); expect(g.story.lair.home).toBe(false); });
  it('gives a hint, then itself, then what it kept, and then it is gone for good', () => {
    for (const r of REGION_IDS) {
      const s = lit(r); s.tally[`dry:${r}`] = 3; const g = visit(s), q = ELITES[r]; g.run(30); expect(g.said, r).toContain(q.hint); g.sim.player.carry(q.x + 9, q.z); g.run(0.3); const e = g.story.lair.foe!; expect(e?.def.name, r).toBe(q.def.name); expect(g.said).toContain(q.near);
      g.sim.player.carry(q.x + 5, q.z); g.run(4, {}, () => { g.sim.player.hp = 100; return !!g.story.bossEnemy; }); expect(g.story.bossEnemy, r).toBe(e); const petals = s.petals; e.takeHit(1e6, 0, 0, 0); g.run(4, {}, () => !!g.story.talk); expect(g.story.talk, r).toBeTruthy(); g.story.skip(); expect(won(s, r), r).toBe(true); expect(s.petals).toBeGreaterThan(petals); expect(g.titles).toContain(q.prize.name); expect(s.flags[`big-${r}`]).toBe(true); const h = visit(s); s.tally[`dry:${r}`] = 3; h.run(30); expect(h.story.lair.home, r).toBe(false);
    }
  }, 60000);
  it('is back where it was if he loses', () => { const s = lit('harbour'); s.tally['dry:harbour'] = 3; const g = visit(s); g.run(30); const q = ELITES.harbour; g.sim.player.carry(q.x + 9, q.z); g.run(2); g.sim.player.hp = 1; g.sim.player.takeHit(50, { x: 0, y: 0, z: 0 }); g.run(4); expect(g.sim.player.alive).toBe(true); expect(g.sim.enemies.some((e) => e.active && e.def.elite && e.engaged)).toBe(false); expect(g.story.lair.home).toBe(true); });
});

describe('keeping them', () => {
  it('lasts into another life, and the old thing comes back with it', () => { const s = lit('harbour'); s.flags['big-harbour'] = true; s.tally['big:harbour'] = 1; const t = parseStory(JSON.parse(JSON.stringify(another(s, [])))); expect(won(t, 'harbour')).toBe(true); expect(perksOf(t).lid).toBe(true); expect(t.flags['big-harbour']).toBeUndefined(); });
  it('is nothing at all in an old save', () => { const s = JSON.parse(JSON.stringify(lit('harbour'))); const t = parseStory(s); for (const r of REGION_IDS) expect(won(t, r)).toBe(false); const p = perksOf(t); expect([p.marbles, p.clapper, p.loose, p.plug, p.lid]).toEqual([false, 0, false, false, false]); });
  it('comes to whoever had already seen to them for Marrow', () => { const s = lit('harbour'); s.quests.grown = 3; visit(s); expect(REGION_IDS.filter((r) => won(s, r))).toEqual(['hollows', 'lowtide', 'harbour']); });
  it('Marrow does not ask for one that has been seen to', () => { const s = lit('harbour'); for (const r of REGION_IDS) { s.flags[`big-${r}`] = true; s.tally[`big:${r}`] = 1; } s.quests.grown = 0; s.track = 'grown'; const g = visit(s); g.run(1); expect(s.quests.grown).toBe(1); });
  it('the favour can be done from start to finish, and gives all five', () => { const s = lit('harbour'); const r = playStory(4, { flame: () => 'blaze', quests: true, until: (q) => finished(q, 'grown'), minutes: 25 }, s); expect(finished(s, 'grown'), `stopped at ${s.quests.grown}`).toBe(true); expect(r.tally.death ?? 0).toBeLessThanOrEqual(2); expect(REGION_IDS.every((q) => won(s, q))).toBe(true); expect(s.feats).toContain('bigs'); expect(QUEST.grown!.parts.length).toBe(6); }, 60000);
});
