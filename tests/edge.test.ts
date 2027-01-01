import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mapOf } from '../src/data/regions';
import { REGION_IDS, setMap, WORLD } from '../src/data/world';
import { Sim } from '../src/core/sim';
import { initPhysics } from '../src/world/physics';
import { idleIntent } from '../src/player/player';

/** Gallop and jump at the edge of the world, all the way round, and lean along it. */
describe('nobody climbs out of the world', () => {
  beforeAll(() => initPhysics()); afterEach(() => setMap(null));
  for (const r of REGION_IDS) it(r, () => {
    setMap(mapOf(r)); const sim = new Sim({ seed: 5, told: true, lit: true, quiet: true }), p = sim.player; for (const e of sim.enemies) e.active = false; let far = 0, high = -99, stuck = 0;
    for (let k = 0; k < 24; k++) for (const lean of [0, 0.9]) {
      const a = (k / 24) * Math.PI * 2; p.spawn(Math.sin(a) * 70, Math.cos(a) * 70, a); const from = Math.atan2(p.pos.x, p.pos.z);
      for (let i = 0; i < 260; i++) { const b = Math.atan2(p.pos.x, p.pos.z) + lean, t = idleIntent(); t.moveX = Math.sin(b); t.moveZ = Math.cos(b); t.gallopHeld = true; if (i % 40 === 5) t.dodgePressed = true; if (i % 22 === 0) t.jumpPressed = true; sim.tick(t); sim.events.length = 0; far = Math.max(far, Math.hypot(p.pos.x, p.pos.z)); if (p.grounded) high = Math.max(high, sim.terrain.heightAt(p.pos.x, p.pos.z) - sim.terrain.heightAt(p.pos.x * 0.9, p.pos.z * 0.9)); }
      if (lean && Math.abs(Math.atan2(Math.sin(Math.atan2(p.pos.x, p.pos.z) - from), Math.cos(Math.atan2(p.pos.x, p.pos.z) - from))) < 0.02) stuck++;
    }
    sim.dispose(); expect({ far: far <= WORLD.rimStart - 0.99, v: far.toFixed(1), high: high.toFixed(1), stuck }).toMatchObject({ far: true, stuck: 0 });
  });
});
