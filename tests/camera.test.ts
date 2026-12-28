import { beforeAll, expect, it } from 'vitest';
import { CameraRig } from '../src/camera/rig';
import { Sim } from '../src/core/sim';
import { SIM } from '../src/data/tuning';
import { idleIntent } from '../src/player/player';
import { initPhysics } from '../src/world/physics';

beforeAll(() => initPhysics());

it('camera never enters terrain or solid props and always sees the hero', () => {
  const sim = new Sim({ empty: true, seed: 4 }), rig = new CameraRig(sim), rng = sim.rng;
  let checks = 0, blocked = 0;
  for (let run = 0; run < 40; run++) {
    const a = rng.range(0, 6.28), r = rng.range(8, 74);
    sim.player.spawn(Math.sin(a) * r, Math.cos(a) * r, 0);
    rig.snap(sim.player.pos, rng.range(0, 6.28));
    let h = rng.range(0, 6.28), target = null as { x: number; y: number; z: number } | null, look = 0, tilt = 0;
    for (let k = 0; k < 240; k++) {
      if (k % 40 === 0) { h = rng.range(0, 6.28); look = rng.range(-0.12, 0.12); tilt = rng.range(-0.03, 0.03); }
      sim.tick({ ...idleIntent(), moveX: Math.sin(h), moveZ: Math.cos(h), gallopHeld: true, jumpPressed: k % 70 === 0 });
      sim.events.length = 0;
      if (k % 50 === 0) rig.shake(0.6);
      if (run % 2 && k % 60 === 0) { const q = sim.player.pos, b = rng.range(0, 6.28); target = { x: q.x + Math.sin(b) * 7, y: q.y + 0.5, z: q.z + Math.cos(b) * 7 }; }
      rig.update(SIM.step, sim.player.pos, target, look, tilt);
      const c = rig.camera.position, p = sim.player.pos;
      expect(Number.isFinite(c.x + c.y + c.z)).toBe(true);
      expect(c.y).toBeGreaterThan(sim.terrain.heightAt(c.x, c.z) + 0.2);
      for (const o of sim.terrain.props) if (o.kind === 'yarn') expect(Math.hypot(c.x - o.x, c.y - (o.y + o.radius * 0.7), c.z - o.z)).toBeGreaterThan(o.radius);
      if (!sim.physics.clearView({ x: p.x, y: p.y + 1.1, z: p.z }, c)) blocked++;
      checks++;
    }
  }
  expect(checks).toBe(9600);
  expect(blocked).toBe(0);
});
