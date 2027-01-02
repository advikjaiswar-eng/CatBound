import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BOSSES, EARS, mapOf, placeOf, RAFTERS } from '../src/data/regions';
import { LANTERN, REGION_IDS, setMap, type RegionId } from '../src/data/world';
import { Sim } from '../src/core/sim';
import { SIM } from '../src/data/tuning';
import { idleIntent, type Intent } from '../src/player/player';
import { initPhysics } from '../src/world/physics';
import { freshSave, parseSave } from '../src/save/save';
import { CHOOSE, CHOSEN, FIRST_STEPS, IDLE, JOBS, NOW, SECOND_HARBOUR, THIRD_HARBOUR, STEPS, type Beat } from '../src/story/script';
import { Story } from '../src/story/story';
import { freshStory, hasteOf, parseStory, powerOf, priceOf, type StoryState } from '../src/story/state';
import { climber, playStory, route, rower } from './bot';
import { Crossing, FAR, MOOR, STEP_OFF } from '../src/story/crossing';
import { EMOTES } from '../src/story/acting';

beforeAll(() => initPhysics());
afterEach(() => setMap(null));

const open = (r: RegionId, s = freshStory(), o: { empty?: boolean } = {}) => {
  s.region = r; setMap(mapOf(r));
  const barks: string[] = [], sim = new Sim({ seed: 4, told: true, lit: Story.litIn(s, r), quiet: s.lanterns[r]?.now === 'blaze', ...o });
  const hooks: ConstructorParameters<typeof Story>[2] = { save: () => {}, travel: () => {}, bark: (_, t) => barks.push(t) }, story = new Story(s, sim, hooks);
  const run = (secs: number, i: Partial<Intent> = {}, each?: () => boolean | void) => { for (let k = 0; k < secs / SIM.step; k++) { if (!story.talk && !story.film) sim.tick({ ...idleIntent(), ...i }); for (const e of sim.events) story.handle(e); sim.events.length = 0; story.tick({ ...idleIntent(), ...i }); if (each?.()) return; } };
  const read = () => { story.endFilm(); for (let k = 0; k < 400 && (story.talk || story.staging); k++) { if (!story.talk) { run(1 / 60); continue; } story.talk.age = 1; const o2 = story.talk.options; const none = o2?.findIndex((q) => q.act === 'none') ?? -1; story.advance(true, 0, o2 ? Math.max(0, none) : -1); } };
  return { s, sim, story, run, read, barks, hooks };
};

describe('every place can be reached', () => {
  for (const r of REGION_IDS) it(r, () => {
    setMap(mapOf(r)); const sim = new Sim({ empty: true, told: true }), t = sim.terrain, d = placeOf(r), from = sim.player.pos, miss: string[] = [];
    const want: [string, { x: number; z: number }, number][] = [['lantern', LANTERN, 3.3], ...d.npcs.map((n) => [n.id, n, 2.2] as [string, { x: number; z: number }, number]), ...d.spots.map((n) => [n.id, n, 1.8] as [string, { x: number; z: number }, number]), ...d.gates.map((n) => [n.to, n, 4] as [string, { x: number; z: number }, number])];
    if (r === 'amberwood') RAFTERS.forEach(([x, z], i) => want.push([`rafter${i}`, { x, z }, 2.6]));
    if (r === 'hollows') EARS.forEach((e) => want.push([e.id, e, 4]));
    for (const q of STEPS[r]) if ('x' in q) want.push([q.id, q, 2]);
    for (const c of mapOf(r)?.camps ?? []) for (const [i, e] of [...c.spawns].entries()) want.push([`${c.id}${i}`, { x: c.x + e.x, z: c.z + e.z }, 2.2]);
    for (const [name, at, slack] of want) if (!route(t, from, at, slack)) miss.push(name);
    expect(miss).toEqual([]); sim.dispose();
  });
});

it('every line can be spoken, every job can be given, and nothing refers to something missing', () => {
  const words: string[] = [], check = (b: readonly Beat[]) => { for (const q of b) if (Array.isArray(q)) { expect(EMOTES).toContain(q[2]?.do ?? 'none'); expect(q[1].length).toBeGreaterThan(0); expect(q[1].length).toBeLessThan(230); words.push(q[1]); } else if ('ask' in q) { expect(q.ask.length).toBeGreaterThan(1); expect(q.ask.length).toBeLessThan(6); for (const o of q.ask) { words.push(o.label, o.note ?? ''); check(o.then ?? []); } } };
  const states: StoryState[] = [freshStory()]; for (const f of ['blaze', 'ember'] as const) { const s = freshStory(); for (const r of REGION_IDS) s.lanterns[r] = { now: f, first: f }; for (const k of ['joined', 'stood', 'sat', 'spoke', 'silent', 'sable-spared', 'gave-pages', 'ship-gone']) s.flags[k] = true; states.push(s); }
  for (const s of states) for (const r of REGION_IDS) {
    s.region = r; const d = placeOf(r), spot = new Set(d.spots.map((p) => p.id)), who = new Set(d.npcs.map((n) => n.id));
    check(CHOOSE(s)); for (const f of ['blaze', 'ember'] as const) { check(CHOSEN[f](s)); const j = JOBS[r][f]; check(j.ask); check(j.wait); check(j.done); for (const i of j.spots) expect(spot.has(i), i).toBe(true); s.lanterns[r] = { now: f, first: f }; expect(d.npcs.some((n) => n.id === j.npc && (!n.when || n.when(s))), `${r} ${f} ${j.npc}`).toBe(true); }
    for (const n of d.npcs) check(IDLE[n.id]?.(s) ?? []);
    for (const q of STEPS[r]) {
      if (q.do === 'scene' || q.do === 'chase') check(q.scene(s));
      if (q.do === 'boss') { check(q.before(s)); check(q.after(s)); expect(BOSSES[q.boss]).toBeDefined(); }
      if (q.do === 'talk') for (const n of q.npcs) { expect(who.has(n)).toBe(true); check(q.scenes[n]!(s)); }
      if (q.do === 'take') for (const i of q.spots) { expect(spot.has(i)).toBe(true); check(q.scenes[i]!(s)); }
      if (q.do === 'listen') for (const e of EARS) check(q.scenes[e.id]!(s));
      if (q.do === 'camps' && r !== 'meadow') for (const c of q.camps) expect(mapOf(r)!.camps.some((k) => k.id === c)).toBe(true);
    }
  }
  const all = words.join(' ').toLowerCase();
  for (const bad of ['ancient evil', 'echoes', 'shattered realm', 'forgotten', 'whispers', 'destiny']) expect(all).not.toContain(bad);
});

it('saves from before the story still load', () => {
  const old = (lit: boolean, camps: string[]) => { const { story: _, ...o } = freshSave(); o.progress = { lanternLit: lit, camps }; return parseSave(JSON.stringify(o)); };
  const a = old(true, ['lint']); expect(STEPS.meadow[a.story.step.meadow]!.do).toBe('choose'); expect(a.progress.lanternLit).toBe(true);
  const b = old(false, ['lint', 'warren']); expect(b.story.step.meadow).toBe(0); expect(b.story.camps.meadow).toEqual(['lint', 'warren']);
  // Old d-pad movement gives way to Flicker; a chosen key does not.
  const o = JSON.parse(JSON.stringify(freshSave())); delete o.story; for (const k of ['dazzle', 'veil', 'lift']) delete o.bindings[k]; o.bindings.forward.pad = 'Pad12'; o.bindings.jump.kb = 'Digit1';
  const c = parseSave(JSON.stringify(o)); expect(c.bindings.forward.pad).toBe(''); expect(c.bindings.dazzle).toEqual({ kb: '', pad: 'Pad12' });
  for (const bad of [null, 5, [], { region: 'moon', step: { meadow: -4, hollows: 'x' }, petals: 1e99, upgrades: { edge: 99 }, lanterns: { meadow: { now: 'dark' } }, taken: [1, 'a', 'a'] }]) { const s = parseStory(bad); expect(s.region).toBe('meadow'); expect(s.upgrades.edge).toBeLessThanOrEqual(5); expect(s.lanterns).toEqual({}); }
});

it('an old save with the lantern lit is asked about the shutters and can go on', () => {
  const s = freshStory(); s.step.meadow = STEPS.meadow.findIndex((q) => q.do === 'choose');
  const r = playStory(7, { flame: () => 'ember', until: (q) => q.region === 'amberwood', minutes: 40 }, s);
  expect(r.s.region).toBe('amberwood'); expect(r.s.lanterns.meadow).toEqual({ now: 'ember', first: 'ember' });
});

it('both lantern settings are worth having, and neither makes fights trivial', () => {
  const s = freshStory(), b = freshStory(); for (const r of REGION_IDS) { s.lanterns[r] = { now: 'ember', first: 'ember' }; b.lanterns[r] = { now: 'blaze', first: 'blaze' }; }
  expect(powerOf(b)).toBeGreaterThan(1.08); expect(powerOf(b)).toBeLessThan(1.16); expect(powerOf(s)).toBe(1);
  expect(hasteOf(s)).toBeLessThan(0.8); expect(hasteOf(b)).toBeGreaterThan(1.05); expect(priceOf(b, 'edge')).toBeLessThan(priceOf(s, 'edge')); expect(priceOf(s, 'pouch')).toBeLessThan(priceOf(b, 'pouch'));
});

it('changing a lantern changes the place, and the first choice is remembered', () => {
  const s = freshStory(); s.step.meadow = 99; s.flags.joined = true; s.lanterns.meadow = { now: 'blaze', first: 'blaze' };
  const g = open('meadow', s); expect(g.sim.quiet).toBe(true); expect(g.story.npcs.some((n) => n.id === 'moss')).toBe(false);
  g.story.setFlame('ember');
  expect(s.lanterns.meadow).toEqual({ now: 'ember', first: 'blaze' }); expect(g.sim.quiet).toBe(false); expect(g.sim.calm.has('dartmoth')).toBe(true); expect(g.story.npcs.some((n) => n.id === 'moss')).toBe(true); expect(g.story.spots.map((p) => p.id)).toContain('m-cache');
  g.run(1); expect(g.sim.enemies.some((e) => e.active && e.camp === 90)).toBe(true);
});

it('moths near an Ember lantern leave the hero alone until they are hit', () => {
  const s = freshStory(); s.step.meadow = 99; s.lanterns.meadow = { now: 'ember', first: 'ember' };
  const g = open('meadow', s, { empty: true }), e = g.sim.spawn({ type: 'dartmoth', x: 0, z: -11 })!, f = g.sim.spawn({ type: 'dartmoth', x: 3, z: -11 })!;
  g.run(5); expect(e.engaged).toBe(false); expect(g.sim.player.hp).toBe(g.sim.player.maxHp);
  e.takeHit(1, 0, 0, 1); g.run(0.2); expect(e.engaged).toBe(true); expect(f.engaged).toBe(false);
});

describe('Flicker', () => {
  const fight = () => { const s = freshStory(); s.step.meadow = 99; s.lanterns.meadow = { now: 'blaze', first: 'blaze' }; for (const k of ['joined', 'veil', 'lift']) s.flags[k] = true; const g = open('meadow', s, { empty: true }); g.run(1.2); return g; };
  it('does nothing before she joins', () => { const g = open('meadow', freshStory(), { empty: true }); g.sim.spawn({ type: 'fluffmite', x: 0, z: -12 }); g.sim.tick({ ...idleIntent(), command: 0 }); expect(g.sim.events.some((e) => e.type === 'dazzle')).toBe(false); });
  it('Dazzle stops an attack that has started', () => {
    const g = fight(), e = g.sim.spawn({ type: 'dustbunny', x: 0, z: -13 }, 0, 0, -1, true)!; let wound = false;
    g.run(6, {}, () => (wound = g.sim.telegraphs.pool.some((m) => m.active))); expect(wound).toBe(true);
    g.sim.tick({ ...idleIntent(), command: 0 }); g.sim.tick(idleIntent());
    expect(g.sim.telegraphs.pool.some((m) => m.active)).toBe(false); expect(e.active).toBe(true); expect(g.sim.flicker.cooldown.dazzle).toBeGreaterThan(5);
  });
  it('Dust Veil leaves a decoy that enemies go for', () => {
    const g = fight(); g.sim.tick({ ...idleIntent(), command: 1 }); g.sim.tick({ ...idleIntent(), dodgePressed: true, moveZ: -1 }); g.sim.tick(idleIntent());
    expect(g.sim.flicker.decoy).not.toBeNull(); expect(g.sim.believed).not.toBe(g.sim.player); g.run(3); expect(g.sim.believed).toBe(g.sim.player);
  });
  it('Lift raises light enemies and brings them down again', () => {
    const g = fight(), e = g.sim.spawn({ type: 'fluffmite', x: 0, z: -12 }, 0, 0, -1, true)!; g.sim.tick({ ...idleIntent(), command: 2 }); let top = 0; g.run(1, {}, () => { top = Math.max(top, e.pos.y - g.sim.terrain.heightAt(e.pos.x, e.pos.z)); });
    expect(top).toBeGreaterThan(0.8); g.run(2); expect(e.pos.y - g.sim.terrain.heightAt(e.pos.x, e.pos.z)).toBeLessThan(0.1);
  });
});

it('the sea carries the hero back to dry sand without hurting them', () => {
  const g = open('lowtide', freshStory(), { empty: true }), p = g.sim.player; g.read(); g.sim.setTide(75);
  p.carry(0, 4); g.sim.tick(idleIntent()); p.carry(-30, 40); let swept = false; for (let k = 0; k < 120; k++) { g.sim.tick(idleIntent()); swept ||= g.sim.events.some((e) => e.type === 'swept'); g.sim.events.length = 0; }
  expect(swept).toBe(true); expect(g.sim.terrain.heightAt(p.pos.x, p.pos.z)).toBeGreaterThan(g.sim.sea - 0.5); expect(p.hp).toBe(p.maxHp);
});

it('losing to a boss restarts the fight, not the conversation', () => {
  const s = freshStory(); s.step.hollows = STEPS.hollows.findIndex((q) => q.do === 'boss'); s.flags.joined = true;
  const g = open('hollows', s, { empty: true }); g.sim.player.carry(0, 44); g.run(0.3); expect(g.story.talk).not.toBeNull(); g.read(); expect(g.story.bossEnemy?.def.name).toContain('Sable');
  const pl = g.sim.player as unknown as { hp: number; mercyT: number };
  pl.hp = 1; pl.mercyT = 0; g.run(60, {}, () => !g.sim.player.alive); expect(g.sim.player.alive).toBe(false);
  g.run(8, {}, () => g.sim.player.alive); expect(g.story.bossEnemy).toBeNull(); g.run(5);
  g.sim.player.carry(0, 44); g.run(0.3); expect(g.story.talk).toBeNull(); expect(g.story.bossEnemy).not.toBeNull();
});

it('Marrow takes petals and sharpens the blade', () => {
  const s = freshStory(); s.step.meadow = 99; s.petals = 30; s.lanterns.meadow = { now: 'blaze', first: 'blaze' };
  const g = open('meadow', s, { empty: true }), n = g.story.npcs.find((q) => q.id === 'marrow')!; let bench = ''; g.hooks.bench = (b) => { bench = b; }; g.sim.player.carry(n.x, n.z + 1.6); g.run(1.2); g.run(0.02, { interactPressed: true }); g.run(2, {}, () => !!g.story.talk);
  for (let k = 0; k < 30 && g.story.talk; k++) { g.story.talk.age = 1; const o = g.story.talk.options; g.story.advance(true, 0, o ? Math.max(0, o.findIndex((q) => q.act === 'bench:marrow')) : -1); }
  expect(bench).toBe('marrow'); const before = g.sim.power, cost = priceOf(s, 'edge'); expect(g.story.buy('edge')).toBe(true); expect(s.upgrades.edge).toBe(1); expect(s.petals).toBe(30 - cost); expect(g.sim.power).toBeGreaterThan(before);
  s.petals = 0; expect(g.story.buy('edge')).toBe(false); expect(s.upgrades.edge).toBe(1);
});

it('saves from before the new missions open at the same step', () => {
  for (const r of REGION_IDS) FIRST_STEPS[r].forEach((id, i) => {
    const s = parseSave(JSON.stringify({ version: 1, story: { region: r, step: { [r]: i } } })).story; expect(STEPS[r][s.step[r]]!.id, `${r} ${id}`).toBe(NOW[`${r}:${id}`] ?? id);
    // And only once: a save written now keeps its number.
    expect(parseSave(JSON.stringify({ version: 1, story: s })).story.step[r]).toBe(s.step[r]);
  });
  expect(STEPS.meadow[parseSave(JSON.stringify({ version: 1, story: { region: 'meadow', step: { meadow: 99 } } })).story.step.meadow]!.id).toBe('free');
  // From before there was a boat: whoever had not lit the harbour lantern is sent across, and whoever had keeps it.
  SECOND_HARBOUR.forEach((id, i) => { const s = parseSave(JSON.stringify({ version: 1, story: { v: 2, region: 'harbour', step: { meadow: 3, harbour: i } } })).story; expect(STEPS.harbour[s.step.harbour]!.id, id).toBe(NOW[`harbour:${id}`] ?? id); expect(s.step.meadow).toBe(3); });
  THIRD_HARBOUR.forEach((id, i) => { const s = parseSave(JSON.stringify({ version: 1, story: { v: 3, region: 'harbour', step: { meadow: 3, harbour: i } } })).story; expect(STEPS.harbour[s.step.harbour]!.id, id).toBe(NOW[`harbour:${id}`] ?? id); expect(s.step.meadow).toBe(3); });
});

it('Wick stands clear and face to face before anyone speaks, from any side', () => {
  for (const r of REGION_IDS) {
    const g = open(r, freshStory(), { empty: true }); g.read(); g.s.step[r] = 99;
    for (const n of g.story.npcs) for (const a of [0, 1.6, 3.1, 4.7]) {
      const p = g.sim.player; p.spawn(n.x + Math.sin(a) * 2.2, n.z + Math.cos(a) * 2.2, a); g.run(0.1); if (g.story.reach?.kind !== 'npc' || Math.hypot(p.pos.x - n.x, p.pos.z - n.z) > 2.7) continue;
      const who = g.story.reach.npc; g.run(0.02, { interactPressed: true }); g.run(3, {}, () => !!g.story.talk); expect(g.story.talk, `${r} ${n.id} ${a}`).toBeTruthy();
      const d = Math.hypot(p.pos.x - who.x, p.pos.z - who.z), off = Math.atan2(who.x - p.pos.x, who.z - p.pos.z) - p.yaw;
      expect(d, `${r} ${who.id} ${a}`).toBeGreaterThan(0.85); expect(d).toBeLessThan(2.3); expect(Math.cos(off), `${r} ${who.id} ${a}`).toBeGreaterThan(0.99); g.read();
    }
    g.sim.dispose();
  }
});

describe('the crossing', () => {
  type Push = (c: Crossing, t: number) => Partial<Intent>;
  const row = (push: Push, each: (c: Crossing) => void = () => {}) => {
    const c = new Crossing(), signs: Record<string, number> = {}; let t = 0, steer = 0;
    for (; t < 900 && !c.over; t += SIM.step) { c.tick({ moveX: 0, moveZ: 0, ...push(c, t) }, SIM.step); if (c.steering) steer += SIM.step; for (const s of c.signs.splice(0)) signs[s] = (signs[s] ?? 0) + 1; expect(Math.abs(c.x - MOOR.x)).toBeLessThan(26); expect(Number.isFinite(c.x + c.z + c.yaw)).toBe(true); each(c); }
    return { c, t, steer, signs };
  };
  it('can be rowed well: under two minutes, afloat, with something to do most of the way', () => {
    let busy = 0; const r = row(rower, (c) => { if (c.busy) busy += SIM.step; }); expect(r.c.over).toBe(true); expect(r.steer).toBeGreaterThan(55); expect(r.steer).toBeLessThan(115); expect(r.signs.wash ?? 0).toBe(0);
    expect(r.signs.whack! + r.signs['sunk-foe']!).toBeGreaterThan(5); expect(r.signs.ride).toBe(3); expect(r.signs.gust).toBe(3); expect(r.signs.smash).toBeGreaterThan(0); expect(busy).toBeGreaterThan(r.steer * 0.55);
    expect(r.signs.knock).toBe(3); expect(r.signs.under).toBe(1); expect(r.signs.afloat).toBeGreaterThanOrEqual(1); expect(Math.hypot(r.c.x - FAR.x, r.c.z - FAR.z)).toBeLessThan(1.5);
  });
  it('leaves the middle alone, for the knock and what swims under', () => { row(rower, (c) => { if (c.heard >= 0 && c.along < 0.66) { expect(c.foes.filter((f) => f.state !== 'sink').length).toBe(0); expect(c.rollers.length).toBe(0); expect(c.gustT).toBe(-1); } }); });
  it('knocks a careless boat about, puts it back at the buoy, and still lets everyone arrive', () => {
    const ways: Push[] = [() => ({}), () => ({ moveZ: 1 }), () => ({ moveX: 1, moveZ: 0.2 }), () => ({ moveX: -1, moveZ: 1 }), (_, t) => ({ moveX: Math.sin(t) * 0.8, moveZ: 1, dodgePressed: Math.floor(t * 60) % 90 === 0 })];
    let washed = 0; for (const p of ways) { const r = row(p); expect(r.c.over).toBe(true); washed += r.signs.wash ?? 0; expect(r.signs.wash ?? 0).toBeLessThanOrEqual(6); expect(r.signs.knock).toBe(3); } expect(washed).toBeGreaterThan(0);
  });
  it('can be skipped from any point', () => { for (const at of [3, 20, 40, 60]) { let done = false; const r = row((c, t) => { if (t > at && !done) { done = true; c.skip(); } return rower(c); }); expect(r.c.over).toBe(true); expect(r.t).toBeLessThan(at + 8); } });
  it('goes from the quay to the mountain, keeps every rest, and comes home from the top', () => {
    const s = freshStory(); s.step.harbour = STEPS.harbour.findIndex((q) => q.do === 'cross'); s.flags.joined = true; s.flags['ship-gone'] = true;
    for (let go = 0; go < 2; go++) {
      const g = open('harbour', s, { empty: true }); g.sim.player.carry(STEP_OFF.x, STEP_OFF.z - 1.5); g.run(0.5); expect(g.story.reach?.kind).toBe('boat'); g.run(0.02, { interactPressed: true }); g.run(4, {}, () => !!g.story.cross); expect(g.story.cross).not.toBeNull();
      if (!go) { g.run(20, { moveZ: 1 }); expect(parseSave(JSON.stringify({ version: 1, story: s })).story.step.harbour).toBe(s.step.harbour); g.sim.dispose(); continue; }
      for (let k = 0; k < 60 * 200 && !g.story.climb; k++) g.story.tick({ ...idleIntent(), ...rower(g.story.cross!) }); expect(s.flags.crossed).toBe(true); expect(g.story.step.id).toBe('climb');
      for (let k = 0; k < 60 * 200 && g.story.climb!.rest < 6; k++) g.story.tick({ ...idleIntent(), ...climber(g.story.climb!) }); g.sim.dispose();
      const h = open('harbour', parseSave(JSON.stringify({ version: 1, story: s })).story, { empty: true }); h.run(0.2); expect(h.story.climb?.rest).toBe(6);
      for (let k = 0; k < 60 * 300 && h.story.climb; k++) h.story.tick({ ...idleIntent(), ...climber(h.story.climb) }); expect(h.story.step.id).toBe('free'); expect(h.story.scene).toBe(false); expect(h.sim.terrain.heightAt(h.sim.player.pos.x, h.sim.player.pos.z)).toBeGreaterThan(0); h.sim.dispose();
    }
  });
  it('leaves the fight at the top for whoever runs it, and a loss goes back to the last ledge', () => {
    const s = freshStory(); s.step.harbour = STEPS.harbour.findIndex((q) => q.do === 'climb'); let asked = 0; const g = open('harbour', s, { empty: true }); (g.story as unknown as { hooks: { summit: () => void } }).hooks.summit = () => { asked++; };
    g.run(0.2); for (let k = 0; k < 12 && g.story.climb; k++) g.story.climb.skip(); g.run(3); expect(asked).toBe(1); expect(g.story.scene).toBe(true); expect(g.story.step.id).toBe('climb');
    g.story.fought(false); expect(g.story.climb!.v).toBe(105); g.story.climb!.skip(); g.run(3); expect(asked).toBe(2); g.story.fought(true); expect(g.story.step.id).toBe('free');
  });
});

describe('how they meet', () => {
  const at = (id: string, r: RegionId = 'meadow') => STEPS[r].findIndex((q) => q.id === id);
  /** Up to the lantern, hand on it, and everything comes out of the dark. */
  const night = () => { const s = freshStory(); s.step.meadow = at('kindle'); const g = open('meadow', s, { empty: true }); g.sim.player.spawn(LANTERN.x, LANTERN.z - 2.4, 0); g.run(0.5); g.run(0.05, { interactPressed: true }); expect(g.sim.objective).toBe('ambush'); return g; };
  const strays = (g: ReturnType<typeof night>) => g.sim.enemies.filter((e) => e.targetable && e.camp < 0);
  const after = (g: ReturnType<typeof night>) => {
    expect(g.story.talk).toBeTruthy(); expect(g.s.flags.saved).toBeUndefined(); expect(strays(g).length).toBe(3); g.read(); expect(g.s.flags.saved).toBe(true); expect(g.story.friend).toBe(true); expect(g.sim.flicker.known).toBe(1); expect(g.sim.player.hp).toBeGreaterThan(g.sim.player.maxHp * 0.6);
    // They cannot see, and finishing them is the player's.
    const hp = g.sim.player.hp; g.run(2); expect(g.sim.player.hp).toBeGreaterThanOrEqual(hp); expect(g.sim.objective).toBe('ambush'); for (const e of strays(g)) e.active = false; g.run(0.2); expect(g.sim.objective).toBe('lit');
    g.run(6, {}, () => !!g.story.talk); expect(g.s.flags.friends).toBeUndefined(); g.read(); expect(g.s.flags.friends).toBe(true); g.run(6, {}, () => !!g.story.talk || g.story.step.id !== 'choose'); g.read(); expect(g.story.step.id).toBe('snow'); g.run(0.1); expect(g.story.friend).toBe(false);
  };
  it('he is nearly finished off, and she saves him', () => { const g = night(), p = g.sim.player; g.run(0.5); p.hp = 2; p.takeHit(40, { x: p.pos.x + 1, y: p.pos.y, z: p.pos.z }); expect(p.alive).toBe(true); g.run(2, {}, () => !!g.story.talk); after(g); });
  it('a player who is winning sees it too, even if everything falls at once', () => { const g = night(); g.run(0.3); for (const e of strays(g)) e.active = false; g.run(1, {}, () => !!g.story.talk); after(g); });
  it('once saved, losing is only losing, and it does not happen twice', () => { const g = night(); for (const e of strays(g)) e.active = false; g.run(1, {}, () => !!g.story.talk); g.read(); expect(g.sim.fated).toBe(false); g.sim.player.hp = 1; for (const e of strays(g).slice(1)) e.active = false; g.run(0.2); expect(g.story.talk).toBeFalsy(); });
  it('the Snuffer is nowhere before the top of the mountain', () => { for (const r of REGION_IDS) for (const q of STEPS[r]) expect('guarded' in q, `${r} ${q.id}`).toBe(false); });
  it('she keeps out of sight of the villages until the jam catches up with her', () => {
    for (const [r, id, here] of [['meadow', 'marrow', false], ['meadow', 'free', true], ['amberwood', 'jam', false], ['amberwood', 'trail', false], ['amberwood', 'chase', false], ['amberwood', 'camps', true], ['hollows', 'arrive', true]] as [RegionId, string, boolean][]) { const s = freshStory(); if (r !== 'meadow') s.step.meadow = 99; if (r === 'hollows') s.step.amberwood = 99; s.flags.joined = true; s.step[r] = at(id, r); expect(open(r, s, { empty: true }).story.friend, `${r} ${id}`).toBe(here); setMap(null); }
  });
  it('a save from before this has her with it, wherever it stopped', () => { for (const [r, id] of [['meadow', 'choose'], ['meadow', 'free'], ['amberwood', 'trail'], ['hollows', 'arrive']] as [RegionId, string][]) { const s = freshStory(); if (r !== 'meadow') s.step.meadow = 99; s.step[r] = at(id, r); open(r, s, { empty: true }); expect(s.flags.joined).toBe(true); setMap(null); } });
});
