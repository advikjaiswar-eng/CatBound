import { beforeAll, expect, it } from 'vitest';
import { initPhysics } from '../src/world/physics';
import { REGION_IDS } from '../src/data/world';
import { playStory } from './bot';

beforeAll(() => initPhysics());

it('Act 1 can be played start to finish: mixed', () => {
  const flame = (r: (typeof REGION_IDS)[number]) => (REGION_IDS.indexOf(r) % 2 ? 'ember' : 'blaze') as 'ember' | 'blaze';
  const r = playStory(3, { flame, jobs: true, choose: (o) => (o.some((q) => q.act) ? undefined : Math.min(2, o.length - 1)) });
  console.log(`mixed: ${r.minutes.toFixed(1)} min walking and fighting, ${r.lines.length} lines, deaths ${r.tally.death ?? 0}, petals left ${r.s.petals}, upgrades ${JSON.stringify(r.s.upgrades)}, moths killed ${r.s.moths}\n` + r.log.map((l) => `${l.region}/${l.step} ${l.secs}s${l.deaths ? ` died ${l.deaths}` : ''}`).join(', '));
  expect(r.s.flags['act-end']).toBe(true);
  for (const id of REGION_IDS) { expect(r.s.lanterns[id]?.now).toBe(flame(id)); expect(r.s.flags[`paid:${id}:${flame(id)}`]).toBe(true); }
}, 240000);
