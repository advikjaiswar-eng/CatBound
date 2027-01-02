import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../src/world/physics';
import { REGIONS } from '../src/data/regions';
import { MEADOW_CAMPS, REGION_IDS } from '../src/data/world';
import { FEAT, FEATS, hang, KINDS, nestsIn, part, PARTS, PEOPLE, review, SHELVES, type Shelf, whole } from '../src/story/feats';
import { QUESTS } from '../src/story/quests';
import { STEPS } from '../src/story/script';
import { another, freshStory, parseStory, UPGRADE_IDS, UPGRADES, type StoryState } from '../src/story/state';
import { artOf } from '../src/ui/book';
import { playStory } from './bot';
beforeAll(() => initPhysics());

const shelves = Object.keys(SHELVES) as Shelf[];
/** Somebody who has done the lot. */
const all = (): StoryState => { const s = freshStory(); for (const r of REGION_IDS) { s.step[r] = STEPS[r].length - 1; s.lanterns[r] = { now: 'blaze', first: 'ember' }; s.trod[r] = [-1]; s.camps[r] = nestsIn(r).map((c) => c.id); s.tally[`r:${r}`] = s.tally[`big:${r}`] = 1; } for (const q of QUESTS) s.quests[q.id] = q.parts.length; for (const u of UPGRADE_IDS) s.upgrades[u] = UPGRADES[u].max; for (const p of PEOPLE) s.flags[`met-${p}`] = true; for (const k of ['felled', 'faced', 'journey']) s.flags[k] = true; s.petals = 300; for (const k of ['watched', 'won', 'yield', 'perfect', 'slam', 'shatter', 'healed', 'decoy', 'lift', 'calm', 'lost', 'ride', 'jump', 'wet', ...KINDS.map((q) => `k:${q}`), 'w:sword', 'w:claws', 'w:hammer', 'w:staff', ...['flame', 'frost', 'thunder', 'purr', 'gale', 'star'].map((q) => `s:${q}`)]) s.tally[k] = 999; return s; };

describe('advancements', () => {
  it('are well named, and there are plenty', () => { expect(FEATS.length).toBeGreaterThanOrEqual(50); expect(new Set(FEATS.map((f) => f.id)).size).toBe(FEATS.length); expect(new Set(FEATS.map((f) => f.name)).size).toBe(FEATS.length);
    for (const f of FEATS) { expect(f.name.length, f.name).toBeLessThanOrEqual(28); expect(f.how.length, f.how).toBeLessThanOrEqual(80); expect(f.how, f.id).not.toMatch(/\.$/); expect(`${f.name} ${f.how}`).not.toMatch(/\b(Wick|Tallow|died|dead|grave|ghost|ancient evil|echoes|shattered realm|forgotten|whispers|destiny)\b/i); expect(artOf(f.art), `${f.id}: ${f.art}`).toMatch(/<svg|<i class="face/); } });
  it('hang from one another without two in one place', () => { for (const k of shelves) { const h = hang(k); expect(h.length).toBe(FEATS.filter((f) => f.shelf === k).length); expect(new Set(h.map((q) => `${q.x},${q.y}`)).size).toBe(h.length); for (const q of h) if (q.f.from) expect(FEAT[q.f.from]!.shelf).toBe(k); } });
  it('a new game has nothing, and the whole of it is a hundred', () => {
    const s = freshStory(); expect(review(s)).toEqual([]); expect(whole(s)).toBe(0); expect(PARTS.reduce((n, p) => n + p.weight, 0)).toBe(100);
    const d = all(); review(d); for (const r of REGION_IDS) d.lanterns[r]!.now = 'ember'; review(d); expect(FEATS.filter((f) => !f.extra && !d.feats.includes(f.id)).map((f) => f.id)).toEqual([]); review(d); expect(whole(d)).toBe(100);
  });
  it('are given once, kept in the save, and credited to an old one', () => { const s = all(); s.tally = {}; s.feats = []; const got = review(s); expect(got.length).toBeGreaterThan(20); expect(review(s)).toEqual([]); const t = parseStory(JSON.parse(JSON.stringify(s))); expect(t.feats).toEqual(s.feats); expect(whole(t)).toBe(whole(s)); expect(review(t)).toEqual([]); });
  it('another life takes nothing off', () => { const s = all(); review(s); const was = whole(s), t = another(s, QUESTS.map((q) => q.id)); review(t); expect(whole(t)).toBeGreaterThanOrEqual(was); expect(t.feats).toContain('again'); for (const p of PARTS) expect(part(t, p), p.id).toBeGreaterThanOrEqual(part(s, p) - 0.002); });
  it('everything that has to be met can be met', () => { const seen = new Set<string>([...MEADOW_CAMPS, ...REGION_IDS.filter((r) => r !== 'meadow').flatMap((r) => REGIONS[r].camps)].flatMap((c) => c.spawns.map((q) => q.type as string))); for (const k of KINDS) expect(seen, k).toContain(k); });
  it('comes along by itself as the game is played', () => {
    const r = playStory(4, { flame: () => 'ember', quests: true }), s = r.s; for (const id of ['wake', 'scruff', 'first', 'second', 'third', 'fourth', 'fifth', 'deed1', 'deed10', 'deed25', 'sheep', 'hit1', 'nest1', 'when', 'map1']) expect(s.feats, id).toContain(id);
    expect(whole(s)).toBeGreaterThan(40); expect(whole(s)).toBeLessThan(90);
  }, 110000);
});
