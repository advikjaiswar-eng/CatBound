import { beforeAll, expect, it } from 'vitest';
import { Sim } from '../src/core/sim';
import { distXZ } from '../src/core/math';
import { CAMPS } from '../src/data/world';
import { WEAPON_IDS, type WeaponId } from '../src/data/weapons';
import { idleIntent, type Intent } from '../src/player/player';
import { initPhysics } from '../src/world/physics';

beforeAll(() => initPhysics());

/** A mediocre player: walks up, mashes, charges at shields, rolls out of most markers. */
function play(seed: number, weapon: WeaponId, magic = false) {
  const sim = new Sim({ seed }); sim.player.setWeapon(weapon); const tally: Record<string, number> = {};
  let hold = 0, k = 0, stuck = 0; const last = { x: 0, z: 0 };
  for (; k < 60 * 60 * 9 && sim.objective !== 'lit'; k++) {
    const p = sim.player, i: Intent = idleIntent();
    const camp = CAMPS.find((_, n) => !sim.campDone[n]);
    let e = null, best = 22;
    for (const q of sim.enemies) if (q.targetable && distXZ(q.pos, p.pos) < best) { best = distXZ(q.pos, p.pos); e = q; }
    const goal = e ? e.pos : sim.objective === 'camps' && camp ? camp : { x: 0, z: 0 };
    const d = distXZ(goal, p.pos) || 1; let mx = (goal.x - p.pos.x) / d, mz = (goal.z - p.pos.z) / d;
    if (k % 60 === 0) { stuck = distXZ(last, p.pos) < 0.5 && !e && d > 3.4 ? 45 : 0; last.x = p.pos.x; last.z = p.pos.z; }
    if (stuck-- > 0) [mx, mz] = [mz, -mx];
    const danger = sim.telegraphs.pool.find((m) => m.active && m.fill > 0.72 && m.contains(p.pos));
    i.camYaw = Math.atan2(mx, mz); // looks at what it is fighting
    if (danger && p.dodgeReady && sim.rng.next() < 0.12) { i.dodgePressed = true; mx = -mz; mz = mx; hold = 0; }
    const reach = e ? e.def.radius + (weapon === 'staff' ? 7 : weapon === 'claws' ? 1.1 : 1.6) : 2.6;
    if (d > reach) { i.moveX = mx; i.moveZ = mz; }
    if (e && d < reach + 0.5) {
      if (hold > 0) { hold--; i.attackHeld = hold > 0; }
      else if (e.shielded) { hold = 44; i.attackPressed = i.attackHeld = true; }
      else if (k % 16 === 0) i.attackPressed = true;
    } else hold = 0;
    if (magic && e && d < 6 && k % 50 === 0) i.castSlot = Math.floor(k / 50) % 4;
    i.interactPressed = sim.canKindle;
    sim.tick(i);
    for (const v of sim.events) tally[v.type] = (tally[v.type] ?? 0) + 1;
    sim.events.length = 0;
  }
  return { sim, tally, secs: Math.round(k / 60) };
}

for (const [weapon, magic] of [...WEAPON_IDS.map((w) => [w, false] as const), ['sword', true] as const]) {
  it(`can be finished using only player inputs: ${weapon}${magic ? ' and spells' : ''}`, () => {
    const runs = [1, 2, 3].map((s) => play(s, weapon, magic));
    console.log(weapon, magic ? 'and spells' : '', runs.map((r) => `${r.secs}s deaths ${r.tally.death ?? 0} hurt ${r.tally.hurt ?? 0} spells ${r.tally.spell ?? 0}`).join(' | '));
    for (const r of runs) expect(r.sim.objective).toBe('lit');
  }, 60000);
}

it('one simulation tick costs far less than a 16.7 ms frame', () => {
  const sim = new Sim({ seed: 3 });
  for (const e of sim.enemies) if (e.active) e.noticeHero();
  sim.player.spawn(-40, 18, 0);
  const t = performance.now();
  for (let k = 0; k < 1200; k++) { sim.player.hp = 100; sim.tick({ ...idleIntent(), moveX: Math.sin(k / 40), moveZ: Math.cos(k / 40) }); sim.events.length = 0; }
  const ms = (performance.now() - t) / 1200;
  console.log(`tick ${ms.toFixed(3)} ms`);
  expect(ms).toBeLessThan(2);
});
