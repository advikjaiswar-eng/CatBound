import { beforeAll, expect, it } from 'vitest';
import { QUESTS } from '../src/story/quests';
import { initPhysics } from '../src/world/physics';
import { playStory } from './bot';
beforeAll(() => initPhysics());
/** Every favour, every road, every lantern shuttered. Also where the length of the game is measured. */
it('every favour can be finished in a game of Ember', () => {
  const r = playStory(3, { flame: () => 'ember', jobs: true, quests: true, minutes: 120 }); console.info('minutes', r.minutes, 'rides', r.rides, 'petals', r.s.petals, 'deaths', r.log.reduce((a, l) => a + l.deaths, 0));
  /* The last one waits until the journey has been seen: later.test.ts. */ for (const q of QUESTS) if (q.id !== 'tight') expect(r.s.quests[q.id], q.id).toBe(q.parts.length); expect(r.rides).toBeGreaterThan(3); expect(r.minutes).toBeGreaterThan(25);
}, 600000);
