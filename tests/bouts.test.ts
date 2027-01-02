import { beforeAll, describe, expect, it } from 'vitest';
import { GROUP } from '../src/data/troupe';
import { initPhysics } from '../src/world/physics';
import { bout, STYLES } from './fighter';
beforeAll(() => initPhysics());

/** Whole fights at Kettle Rise, by bots. They show that it is possible and fair. They cannot show that it is any fun. */
describe('the group', () => {
  for (const [name, seeds] of [['first', 0], ['second', 20], ['third', 40]] as const) it(`is fair, ${name} twenty`, () => {
    for (let s = seeds + 1; s <= seeds + 20; s++) for (const style of [STYLES.ordinary, STYLES.sharp]) { const r = bout(s, style); expect(r.most, `seed ${s}: attackers`).toBeLessThanOrEqual(GROUP.most); expect(r.near, `seed ${s}: blows apart`).toBeGreaterThan(GROUP.apart - 0.06); expect(r.unseen, `seed ${s}: from behind, unannounced`).toBe(0); }
  }, 60000);
  it('is won by somebody ordinary with no upgrades, and lost by mashing', () => {
    const wins = (q: keyof typeof STYLES) => Array.from({ length: 20 }, (_, i) => bout(i + 1, STYLES[q])).filter((r) => r.won).length;
    expect(wins('ordinary')).toBeGreaterThanOrEqual(18); expect(wins('slow')).toBeGreaterThanOrEqual(15); expect(wins('masher')).toBeLessThanOrEqual(8); expect(wins('parryMasher')).toBe(0);
  }, 60000);
});
