import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REGIONS } from '../src/data/regions';
import { MAP, setMap } from '../src/data/world';
import { Bells } from '../src/story/missions';
import { STEPS } from '../src/story/script';
import { Terrain } from '../src/world/terrain';
import type { Sim } from '../src/core/sim';

const step = STEPS.lowtide.find((q) => q.id === 'bells')!, task = step.do === 'task' && step.task.do === 'bells' ? step.task : null!;
let ground: Terrain; beforeAll(() => { setMap(REGIONS.lowtide); ground = new Terrain(); }); afterAll(() => { setMap(null); });

const start = () => {
  const said: string[] = [], pos = { x: 7.4, y: 0, z: -14 }, m = new Bells({ player: { pos }, terrain: ground, emit: () => {} } as unknown as Sim, task, (id) => { said.push(id); });
  const run = (secs: number) => { let over = false; for (let i = 0; i < secs * 60 && !over; i++) over = m.tick(1 / 60); return over; };
  const ring = (i: number) => { Object.assign(pos, { x: task.bells[i]!.x, z: task.bells[i]!.z - 1 }); m.use(); };
  return { m, said, run, ring, pos };
};

describe('the harbour bells', () => {
  it('are rung by following the order on the screen', () => {
    const { m, run, ring, said } = start(); let over = false;
    for (const tune of task.tunes) { run(6); expect(m.phase).toBe('play'); for (const b of tune) ring(b); over = run(2); }
    expect(over).toBe(true); expect(said).toEqual(['bells-1', 'bells-2', 'bells-done']);
  });
  it('keep what was rung when a wrong one is rung, and the right one glows', () => {
    const { m, run, ring } = start(), [a, b] = task.tunes[1]!; run(6); for (const q of task.tunes[0]!) ring(q); run(7);
    ring(a!); expect(m.at).toBe(1); ring((b! + 1) % 4); expect([m.at, m.hint, m.phase]).toEqual([1, b, 'play']); ring(b!); expect(m.at).toBe(2);
  });
  it('can be rung without waiting for the humming', () => { const { m, run, ring } = start(); run(1.8); expect(m.phase).toBe('show'); ring(task.tunes[0]![0]!); expect([m.phase, m.at]).toEqual(['play', 1]); });
  it('do not count one press too many as a mistake', () => { const { m, run, ring } = start(); run(6); for (const q of task.tunes[0]!) ring(q); m.use(); expect([m.round, m.at, m.phase]).toEqual([1, 0, 'wait']); });
  it('stand clear of everything, in order from left to right as seen from the land', () => {
    for (const b of task.bells) for (const p of ground.props) expect(Math.hypot(p.x - b.x, p.z - b.z) - p.radius).toBeGreaterThan(1);
    expect(task.bells.map((b) => b.x)).toEqual(task.bells.map((b) => b.x).sort((a, b) => b - a));
  });
});

describe('the sea at Saltwhisker', () => {
  it('is there at low tide, close behind the wreck and out to both sides', () => {
    const low = MAP!.sea!.low; for (const [x, z] of [[8, 84], [-20, 72], [40, 72], [-92, 50], [92, 50]] as const) expect(low - ground.heightAt(x, z)).toBeGreaterThan(1);
  });
  it('leaves everything that has to be reached dry at low tide', () => {
    for (const s of REGIONS.lowtide.spots) expect(MAP!.sea!.low - ground.heightAt(s.x, s.z), s.id).toBeLessThan(0.5);
  });
});
