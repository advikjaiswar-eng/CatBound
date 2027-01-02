import { beforeAll, describe, expect, it } from 'vitest';
import { MEADOW_CAMPS, type RegionId } from '../src/data/world';
import { REGIONS } from '../src/data/regions';
import { initPhysics } from '../src/world/physics';
import { bout, STYLES, type Style } from './fighter';

/** Every fight in the act, by bots, without an upgrade between them. Fairness only: none of this knows whether it is any fun. */
beforeAll(() => initPhysics());
const ORDER = ['meadow', 'amberwood', 'hollows', 'lowtide', 'harbour'] as const satisfies readonly RegionId[];
type Opts = NonNullable<Parameters<typeof bout>[2]>;
const all: { name: string; lamps: number; o: Opts }[] = ORDER.flatMap((r, n) => [...(r === 'meadow' ? MEADOW_CAMPS : REGIONS[r].camps).map((c) => c.id), 'night'].map((camp) => ({ name: `${r} ${camp}`, lamps: n, o: { in: r, camp, lamps: n } })));
const big: typeof all = [{ name: 'Sable', lamps: 2, o: { in: 'hollows', camp: 'rootknot', lamps: 2, boss: 'sable' } }, { name: 'the Boiler', lamps: 3, o: { in: 'lowtide', camp: 'dune', lamps: 3, boss: 'boiler' } }];
const go = (st: Style, n: number, o: Opts) => Array.from({ length: n }, (_, i) => bout(i + 1, st, o)), wins = (r: ReturnType<typeof go>) => r.filter((b) => b.won).length;

describe('every fight', () => {
  for (const { name, o } of [...all, ...big]) it(`${name} is fair to somebody ordinary with nothing bought`, () => {
    const r = go(STYLES.ordinary, 10, o); expect(wins(r), 'won').toBeGreaterThanOrEqual(8);
    expect(Math.max(...r.map((b) => b.most)), 'at once').toBeLessThanOrEqual(2); expect(Math.min(...r.map((b) => b.near)), 'apart').toBeGreaterThan(0.4); expect(r.reduce((a, b) => a + b.unseen, 0), 'from behind, unannounced').toBe(0); expect(Math.min(...r.map((b) => b.warn)), 'warning').toBeGreaterThanOrEqual(0.5);
  }, 60000);
  it('forgives hammering one button early on, and stops forgiving it', () => {
    const rate = (from: number, to: number) => { const l = all.filter((a) => a.lamps >= from && a.lamps <= to).map((a) => wins(go(STYLES.masher, 6, a.o)) / 6); return l.reduce((a, b) => a + b, 0) / l.length; };
    const early = rate(0, 1), late = rate(3, 4); expect(early).toBeGreaterThan(0.75); expect(late).toBeLessThan(0.45);
  }, 90000);
  it('no boss falls to one button', () => { for (const b of big) expect(wins(go(STYLES.masher, 8, b.o)), b.name).toBeLessThanOrEqual(1); }, 60000);
});
