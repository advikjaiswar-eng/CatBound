import { beforeAll, describe, expect, it } from 'vitest';
import { Sim } from '../src/core/sim';
import { distXZ } from '../src/core/math';
import { idleIntent } from '../src/player/player';
import { CAMPS, REGION_IDS, setMap, type RegionId } from '../src/data/world';
import { mapOf } from '../src/data/regions';
import type { Mission } from '../src/story/missions';
import { LASTS, Race } from '../src/story/errands';
import { lampsOf } from '../src/story/pace';
import { finished, QUEST, QUESTS, type Quest } from '../src/story/quests';
import { STEPS } from '../src/story/script';
import { Story } from '../src/story/story';
import { freshStory, parseStory, type Flame, type StoryState } from '../src/story/state';
import { route } from '../src/world/route';
import { initPhysics } from '../src/world/physics';
beforeAll(() => initPhysics());

const all = (f: Flame): StoryState => { const s = freshStory(); for (const r of REGION_IDS) { s.step[r] = 99; s.lanterns[r] = { now: f, first: f }; s.flags[`seen-${r}`] = true; } for (const k of ['joined', 'veil', 'lift', 'journey', 'summit', 'spoke']) s.flags[k] = true; return s; };
/** The same road back into a place that the game uses: everything that is not in the save is gone. */
const open = (s: StoryState, r: RegionId) => {
  s.region = r; setMap(mapOf(r)); const sim = new Sim({ seed: 5, told: true, tough: 0, lamps: lampsOf(s), lit: Story.litIn(s, r), cleared: CAMPS.map((c) => c.id), quiet: true }); let saved = JSON.stringify(s); const story = new Story(s, sim, { save: () => { saved = JSON.stringify(s); }, travel: () => {}, bark: () => {} });
  const tick = () => { const i = idleIntent(); sim.player.hp = sim.player.maxHp; sim.tick(i); for (const e of sim.events) story.handle(e); sim.events.length = 0; story.tick(i); };
  return { sim, story, s, tick, saved: () => saved, close: () => sim.dispose() };
};
type Game = ReturnType<typeof open>;
const again = (g: Game, r: RegionId = g.s.region) => { const raw = g.saved(); g.close(); return open(parseStory(JSON.parse(raw)), r); };
/** Anything being said is read, and the first answer given. */
const read = (g: Game) => { for (let k = 0; k < 4000 && (g.story.talk || g.story.staging); k++) { const t = g.story.talk; if (t) { t.age += 1; if (t.options) g.story.advance(false, 0, 0); else g.story.advance(true); } else g.tick(); } };
/** Does a job the way somebody who knew the answer would, straight through the walls. Stops as soon as `until` says so. */
const work = (g: Game, until: () => boolean, mins = 6) => {
  const p = g.sim.player; for (let k = 0; k < 3600 * mins; k++) {
    if (until()) return; if (g.story.talk || g.story.staging) { read(g); continue; } const w = g.story.side.work; if (!w) { g.tick(); continue; }
    for (const e of g.sim.enemies) if (e.active && e.camp < 0) e.active = false;
    const h = w.helm, d = h ? distXZ(h, p.pos) : 0, v = (w instanceof Race ? 15 : w.kind === 'lead' ? 3.5 : w.kind === 'flock' ? 4.5 : 6) / 60; if (h && d > 0.3) { const q = Math.min(1, v / d); p.carry(p.pos.x + (h.x - p.pos.x) * q, p.pos.z + (h.z - p.pos.z) * q); }
    if (w.prompt && ('due' in w ? w.due : k % 20 === 0)) w.use(); g.tick();
  } throw new Error(`never finished: ${g.story.side.goal?.text} at ${JSON.stringify(p.pos)}`);
};
/** One whole part, whatever it is. */
const part = (g: Game, q: Quest): Game => {
  const n = g.s.quests[q.id]!, p = q.parts[n]!; if (p.at !== g.s.region) g = again(g, p.at); g.s.track = q.id; const over = () => g.s.quests[q.id]! > n;
  if (p.do === 'task') work(g, over); else if (p.do === 'talk') { g.tick(); const w = g.story.side.wordFor(p.who); expect(w?.q.id, `${q.id}: ${p.who} is waiting to hear`).toBe(q.id); expect(g.story.side.marks.length, `${q.id}: marked`).toBe(1); for (let k = 0; k < 1500 && !g.story.npcs.some((m) => m.id === p.who); k++) { const m = g.story.side.marks[0]!; g.sim.player.carry(m.x + 2, m.z); g.tick(); } expect(g.story.npcs.some((m) => m.id === p.who), `${q.id}: ${p.who} is in`).toBe(true); g.story.side.advance(q); }
  else for (const s of [...g.story.side.spots].filter((m) => m.q.id === q.id)) g.story.side.looked(s.id, q);
  expect(over(), `${q.id}.${n}`).toBe(true); return g;
};
const now = (g: Game) => (g.story.side.work as Mission | null)?.keep?.();
const left = (g: Game) => ([...g.story.side.stays] as Mission[]).filter((w) => LASTS.has(w.kind)).map((w) => `${w.kind} ${w.keep?.()} ${w.tally}`).sort();
const things = (g: Game) => g.story.relics.map((r) => `${r.id} ${r.x.toFixed(2)} ${r.z.toFixed(2)}`).sort();
const jobs = QUESTS.flatMap((q) => q.parts.flatMap((p, n) => (p.do === 'task' ? [{ name: `${q.id}.${n} ${p.task.do}`, q, n, p }] : [])));
const at = (q: Quest, n: number, f: Flame = 'blaze') => { const s = all(f); s.quests[q.id] = n; s.track = q.id; return open(s, q.parts[n]!.at); };

describe('the table in Amberwood', () => {
  it('is still laid when Mabel is told, afterwards, and tomorrow', () => {
    let g = at(QUEST.table!, 0); work(g, () => g.s.quests.table === 1); const laid = () => { g.tick(); const w = g.story.side.stays.filter((q) => q.kind === 'place'); expect(w.length).toBe(1); expect(w[0]!.tally).toBe('5 of 5'); };
    laid(); g = part(g, QUEST.table!); laid(); g.sim.player.carry(20, 40); for (let k = 0; k < 120; k++) g.tick(); laid(); g = again(g); laid(); g = again(g, 'meadow'); g = again(g, 'amberwood'); laid(); g.close();
  });
  it('keeps the two plates already down when somebody leaves halfway', () => { let g = at(QUEST.table!, 0); work(g, () => g.story.side.work?.tally === '2 of 5'); g.tick(); g = again(g, 'hollows'); g = again(g, 'amberwood'); g.tick(); expect(g.story.side.work!.tally).toBe('2 of 5'); g.close(); });
  it('is gone round', () => { const s = all('blaze'); s.quests.table = 2; const g = open(s, 'amberwood'); g.tick(); const a = route(g.sim.terrain, { x: -3, z: -5 }, { x: -14.5, z: -15 }, 1.7)!; for (const p of a) expect(distXZ(p, { x: -9.8, z: -11 })).toBeGreaterThan(1.9); g.close(); });
  it('cannot be walked through, and lets go of whoever is inside it', () => { const s = all('blaze'); s.quests.table = 2; const g = open(s, 'amberwood'), p = g.sim.player; p.carry(-9.8, -10.8); for (let k = 0; k < 30; k++) g.tick(); expect(distXZ(p.pos, { x: -9.8, z: -10.8 })).toBeLessThan(0.3); p.carry(-9.8, -5); g.tick(); p.carry(-9.8, -9.6); g.tick(); expect(distXZ(p.pos, { x: -9.8, z: -10.9 })).toBeGreaterThan(2); g.close(); });
});

describe('the marker and the line in the corner', () => {
  it('belong to whoever is being followed, not to whoever else has work here', () => { const s = all('blaze'); s.quests.ribbon = 1; s.quests.wool = 0; s.track = 'ribbon'; const g = open(s, 'meadow'); g.tick(); expect(g.story.side.goal!.text).toBe('Tell Hazel it is done'); const h = g.story.npcs.find((n) => n.id === 'hazel')!; expect(g.story.side.marks).toEqual([{ x: h.x, z: h.z }]); g.close(); });
  it('whoever is waiting to be told is there, whatever else has been promised', () => { const s = all('blaze'); s.quests.rhyme = 1; s.quests.hide = 0; s.track = 'rhyme'; const g = open(s, 'amberwood'); g.tick(); expect(g.story.npcs.some((n) => n.id === 'lark')).toBe(true); g.s.track = 'hide'; g.tick(); expect(g.story.npcs.some((n) => n.id === 'lark')).toBe(false); g.close(); });
  it('nobody can take a sixth plate', () => { const g = at(QUEST.table!, 0); work(g, () => g.story.side.work?.tally === '5 of 5'); g.sim.player.carry(-15.8, -11.5); expect(g.story.side.work!.prompt).toBe(''); g.close(); });
});

describe('every job', () => {
  it.each(jobs)('$name: what it leaves behind stays', ({ q, n, p }) => {
    let g = at(q, n); work(g, () => g.s.quests[q.id]! > n); g.tick(); const was = left(g); expect(was.length, 'left behind').toBe(LASTS.has(p.task.do) ? 1 : 0);
    g = again(g, p.at); g.tick(); expect(left(g), 'after a reload').toEqual(was); g.close();
  });
  it.each(jobs.filter((j) => !['race', 'clear'].includes(j.p.task.do)))('$name: picked up where it was left', ({ q, n, p }) => {
    let g = at(q, n); const k0 = () => JSON.stringify(g.s.bits[`${q.id}.${n}`] ?? null); work(g, () => k0() !== 'null' || g.s.quests[q.id]! > n); if (g.s.quests[q.id]! > n) { g.close(); return; } // Over in one go: there is no halfway.
    const was = k0(), txt = now(g); g = again(g, p.at === 'meadow' ? 'harbour' : 'meadow'); g.tick(); g = again(g, p.at); expect(k0()).toBe(was); g.tick(); if (p.task.do !== 'carry' && g.story.side.work) expect(now(g)).toEqual(txt);
    work(g, () => g.s.quests[q.id]! > n); expect(g.s.bits[`${q.id}.${n}`]).toBeUndefined(); g.close();
  });
  it.each(jobs.filter((j) => !['race', 'clear'].includes(j.p.task.do)))('$name: following somebody else for a while costs nothing', ({ q, n, p }) => {
    const o = QUESTS.find((x) => x.id !== q.id && x.parts[0]!.at === p.at && x.parts[0]!.do === 'task')!; const g = at(q, n); work(g, () => !!g.s.bits[`${q.id}.${n}`] || g.s.quests[q.id]! > n); if (g.s.quests[q.id]! > n) { g.close(); return; }
    const was = now(g); g.s.quests[o.id] = 0; g.s.track = o.id; g.tick(); expect(g.story.side.job!.q.id).toBe(o.id); g.s.track = q.id; g.tick(); if (p.task.do !== 'carry' && g.story.side.work) expect(now(g)).toEqual(was); g.close();
  });
});

describe('everything looked at', () => {
  it.each(QUESTS.filter((q) => q.parts.some((p) => p.do === 'look')))('$id: is still there, and is not asked about twice', (q) => {
    const n = q.parts.findIndex((p) => p.do === 'look'); let g = at(q, n); const before = g.story.side.spots.map((s) => `${s.id} ${s.x.toFixed(2)} ${s.z.toFixed(2)}`).sort(); g = part(g, q); const mine = () => things(g).filter((t) => t.startsWith(`${q.id}.`)); expect(mine()).toEqual(before); expect(g.story.side.spots.filter((s) => s.q.id === q.id)).toEqual([]); g = again(g, q.parts[n]!.at); expect(mine()).toEqual(before); g.close();
  });
  it('on the main road too', () => { const s = all('blaze'); s.taken = ['jam1', 'jam2', 'jam3']; const g = open(s, 'amberwood'), ids = g.story.relics.map((r) => r.id); g.close(); const t = all('blaze'); t.taken = ['l-lamp1', 'l-net1']; const h = open(t, 'lowtide'); expect([...ids, ...h.story.relics.map((r) => r.id)].sort()).toEqual(expect.arrayContaining(['jam1', 'jam2', 'l-lamp1'])); expect(h.story.relics.some((r) => r.id === 'l-net1')).toBe(false); h.close(); });
});

describe('whole favours', () => {
  it.each(['blaze', 'ember'] as const)('each, start to finish, with a reload between every part, pays once: %s', (f) => {
    for (const q of QUESTS) {
      let g = at(q, 0, f); const petals = g.s.petals, folk = () => g.story.npcs.map((n) => n.id).sort(); while (!finished(g.s, q.id)) g = again(part(g, q)); const paid = g.s.petals - petals; expect(paid, q.id).toBe(q.petals);
      g = again(g, q.at); g.tick(); expect(g.s.petals - petals, q.id).toBe(paid); expect(g.s.bits, q.id).toEqual({}); expect(g.story.side.offers().some((o) => o.id === q.id), q.id).toBe(false); expect(g.story.side.marks, q.id).toEqual([]); expect(g.story.side.wordFor(q.by)?.q.id, q.id).not.toBe(q.id); expect(folk(), `${q.id}: who is home`).toContain(q.by); g.close();
    }
  }, 120000);
  it('all of a place at once, last asked first done', () => {
    for (const r of REGION_IDS) { const s = all('blaze'), mine = QUESTS.filter((q) => q.at === r); let g = open(s, r), n = 0; for (;;) { for (const q of g.story.side.offers(r)) g.story.side.accept(q.id); const q = [...mine].reverse().find((m) => g.s.quests[m.id] !== undefined && !finished(g.s, m.id)); if (!q) break; n++; while (!finished(g.s, q.id)) g = part(g, q); if (g.s.region !== r) g = again(g, r); } expect(n, r).toBe(mine.filter((q) => q.when(g.s)).length); g = again(g, r); g.tick(); const a = left(g), b = things(g); g = again(g, r); g.tick(); expect(left(g)).toEqual(a); expect(things(g)).toEqual(b); g.close(); }
  }, 120000);
});

describe('before the lantern is lit, and after', () => {
  /** Everything done but the lighting. */
  const dark = (r: RegionId) => { const s = all('blaze'), steps = STEPS[r]; for (const q of REGION_IDS.slice(REGION_IDS.indexOf(r))) { s.step[q] = 0; delete s.lanterns[q]; } s.step[r] = steps.findIndex((q) => q.do === 'kindle'); return s; };
  const early = REGION_IDS.flatMap((r) => QUESTS.filter((q) => q.at === r && q.when(dark(r))).map((q) => ({ id: q.id, r, q })));
  it('some can be asked for in the dark', () => { expect(early.length).toBeGreaterThan(0); });
  it.each(early)('$id: started in the dark, finished in the light', ({ q, r }) => {
    const s = dark(r); s.quests[q.id] = 0; s.track = q.id; let g = open(s, r); const p = q.parts[0]!; for (let k = 0; k < 90; k++) { g.tick(); read(g); }
    if (p.do === 'task' && !['race', 'clear'].includes(p.task.do)) work(g, () => !!g.s.bits[`${q.id}.0`] || g.s.quests[q.id]! > 0, 3); const n = g.s.quests[q.id]!, bits = JSON.stringify(g.s.bits);
    for (const f of ['blaze', 'ember'] as const) { const t = parseStory(JSON.parse(JSON.stringify(g.s))); for (const o of REGION_IDS) { t.step[o] = 99; t.lanterns[o] = { now: f, first: f }; } let h = open(t, r); if (n === 0 && q.parts[0]!.do === 'task' && q.parts[0]!.task.do !== 'catch') { h.tick(); expect(h.s.quests[q.id]).toBe(n); } if (h.s.quests[q.id] === 0) expect(JSON.stringify(h.s.bits)).toBe(bits); while (!finished(h.s, q.id)) h = part(h, q); h.tick(); if (q.parts.some((m) => m.do === 'task' && m.at === h.s.region && LASTS.has(m.task.do))) expect(left(h).length).toBeGreaterThan(0); h.close(); } g.close();
  });
  it.each(early)('$id: finished in the dark, still there in the light', ({ q, r }) => {
    const s = dark(r); s.quests[q.id] = q.parts.length; let g = open(s, r); g.tick(); const a = left(g), b = things(g); g.close(); const t = parseStory(JSON.parse(JSON.stringify(s))); t.step[r] = 99; t.lanterns[r] = { now: 'ember', first: 'ember' }; g = open(t, r); g.tick(); expect(left(g)).toEqual(a); expect(things(g)).toEqual(b); expect(g.story.side.offers().some((o) => o.id === q.id)).toBe(false); g.close();
  });
});

it('half a table does not vanish because the lantern is ready to be lit', () => {
  const s = all('blaze'); s.step.amberwood = STEPS.amberwood.findIndex((q) => q.id === 'kindle'); delete s.lanterns.amberwood; s.quests.table = 0; s.track = 'table'; const g = open(s, 'amberwood'); g.tick(); expect(g.story.step.do).toBe('kindle'); work(g, () => g.story.side.work?.tally === '2 of 5'); expect(g.story.mission?.kind).toBe('place'); g.close();
  const k = all('blaze'); k.quests.table = 0; k.track = 'table'; const h = open(k, 'amberwood'); work(h, () => h.story.side.work?.tally === '2 of 5'); const w = h.story.side.work; (h.story as unknown as { boss: unknown }).boss = {}; h.story.side.tick(1 / 60, false); expect(h.story.mission).toBeNull(); expect(h.story.side.stays).toContain(w); h.story.side.tick(1 / 60, true); expect(h.story.side.work).toBe(w); h.close();
});

describe('jobs on the main road', () => {
  it.each(REGION_IDS.flatMap((r) => STEPS[r].flatMap((q, k) => (q.do === 'task' ? [{ name: `${r} ${q.id}`, r, k, id: q.id }] : []))))('$name: picked up where it was left', ({ r, k, id }) => {
    const s = all('blaze'); for (const q of REGION_IDS.slice(REGION_IDS.indexOf(r))) { s.step[q] = 0; delete s.lanterns[q]; } s.step[r] = k; let g = open(s, r); const key = `${r}/${id}`, p = g.sim.player; const go = (until: () => boolean) => { for (let n = 0; n < 3600 * 5 && !until(); n++) { if (g.story.talk || g.story.staging) { read(g); continue; } const w = g.story.mission as Mission | null; if (!w) { g.tick(); continue; } const h = w.helm, d = h ? distXZ(h, p0().pos) : 0; if (h && d > 0.3) { const v = Math.min(1, 3.6 / 60 / d); p0().carry(p0().pos.x + (h.x - p0().pos.x) * v, p0().pos.z + (h.z - p0().pos.z) * v); } if (w.prompt && n % 20 === 0) w.use(); g.tick(); } expect(until(), `${key}: ${g.story.goal}`).toBe(true); }, p0 = () => g.sim.player; void p;
    go(() => !!g.s.bits[key]); const was = [...g.s.bits[key]!]; g = again(g); expect(g.s.bits[key]).toEqual(was); g.tick(); go(() => g.s.step[r] > k); expect(g.s.bits[key]).toBeUndefined(); g.close();
  });
});
