import { beforeAll, describe, expect, it } from 'vitest';
import { FixedLoop } from '../src/core/loop';
import { Sim } from '../src/core/sim';
import { distXZ } from '../src/core/math';
import type { SimEvent } from '../src/core/events';
import { AI, ATTACK, DODGE, HERO, HIT, MOVE, SIM } from '../src/data/tuning';
import { ENEMIES, type EnemyId } from '../src/data/enemies';
import { WEAPONS } from '../src/data/weapons';
import { CAMPS } from '../src/data/world';
import { idleIntent, type Intent } from '../src/player/player';
import { initPhysics } from '../src/world/physics';

beforeAll(() => initPhysics());

const make = () => {
  const sim = new Sim({ empty: true, seed: 5 });
  const seen: (SimEvent & { at: number })[] = [];
  const run = (secs: number, i: Partial<Intent> | ((t: number) => Partial<Intent>) = {}, each?: () => boolean | void) => {
    const n = Math.round(secs / SIM.step);
    for (let k = 0; k < n; k++) {
      sim.tick({ ...idleIntent(), ...(typeof i === 'function' ? i(k) : i) });
      for (const e of sim.events) seen.push({ ...e, at: sim.time });
      sim.events.length = 0;
      if (each?.()) break;
    }
  };
  run(0.1);
  return { sim, run, seen, p: sim.player, of: (t: string) => seen.filter((e) => e.type === t) };
};
/** Spawn an enemy in front of the hero that never acts on its own. */
const dummy = (sim: Sim, type: EnemyId, dist = 1.6, x = 0) => {
  const e = sim.spawn({ type, x, z: 0 }, sim.player.pos.x, sim.player.pos.z + dist, -1, true)!;
  e.cooldown = 1e9; e.def = { ...e.def, hp: 1e6, speed: 0, poise: 1e6 }; e.hp = 1e6; e.yaw = Math.PI;
  return e;
};

describe('terrain', () => {
  it('physics heightfield matches the rendered surface', () => {
    const { sim } = make();
    for (let k = 0; k < 400; k++) {
      const x = sim.rng.range(-76, 76), z = sim.rng.range(-76, 76);
      if (Math.hypot(x, z) < 4 || sim.terrain.props.some((q) => distXZ(q, { x, z }) < q.radius + 0.2)) continue;
      expect(Math.abs(sim.physics.groundRay(x, z)! - sim.terrain.heightAt(x, z))).toBeLessThan(0.01);
    }
  });
  it('every route from the start to the lantern and camps can be run at near full speed', () => {
    const { p, run } = make();
    for (const c of [{ x: 0, z: -2.6 }, ...CAMPS]) {
      p.spawn(0, -15, 0);
      // Aim along the trodden path: skirt the lantern, then head for the camp.
      const via = c.z > 0 ? [{ x: Math.sign(c.x || 1) * 4, z: 0 }, c] : [c];
      let need = 0, from: { x: number; z: number } = p.pos;
      for (const w of via) { need += distXZ(from, w) / MOVE.runSpeed; from = w; }
      let leg = 0;
      for (let k = 0; k < need * 1.3 * 60 && leg < via.length; k++) {
        const w = via[leg]!, d = distXZ(p.pos, w);
        if (d < 1) { leg++; continue; }
        run(SIM.step, { moveX: (w.x - p.pos.x) / d, moveZ: (w.z - p.pos.z) / d });
      }
      expect(leg).toBe(via.length);
    }
  });
  it('has no unclimbable ledges inside the meadow', () => {
    const { sim } = make(); let worst = 0;
    for (let x = -70; x <= 70; x += 1) for (let z = -70; z <= 70; z += 1) if (Math.hypot(x, z) < 72) worst = Math.max(worst, sim.terrain.slopeAt(x, z));
    expect(worst).toBeLessThan(1);
  });
  it('places its props', () => {
    const { sim } = make();
    for (const k of ['tree', 'yarn', 'post']) expect(sim.terrain.props.filter((p) => p.kind === k).length).toBeGreaterThan(12);
  });
});

describe('movement', () => {
  it('reaches run speed within 0.12 s and stops within 0.10 s', () => {
    const { p, run } = make();
    run(0.12, { moveZ: 1 });
    expect(p.speedXZ).toBeCloseTo(MOVE.runSpeed, 3);
    run(0.1);
    expect(p.speedXZ).toBeLessThan(0.02);
  });
  it('actually covers ground at 8 m/s and gallops at 14 m/s', () => {
    const { p, run } = make();
    run(0.3, { moveZ: 1 });
    const z = p.pos.z; run(0.5, { moveZ: 1 });
    expect(p.pos.z - z).toBeGreaterThan(3.8); expect(p.pos.z - z).toBeLessThan(4.05);
    run(0.3, { moveZ: -1, gallopHeld: true });
    run(0.5, { moveZ: -1, gallopHeld: true });
    expect(p.speedXZ).toBeCloseTo(MOVE.gallopSpeed, 2);
    run(0.1); expect(p.speedXZ).toBeLessThan(0.02);
  });
  it('keeps its speed and stays grounded across hills in 200 headings', () => {
    const { sim, p, run } = make(); let checked = 0;
    for (let q = 0; q < 200; q++) {
      const a = q * 2.4, r = 14 + ((q * 7) % 50), b = q * 1.7, i = { moveX: Math.sin(b), moveZ: Math.cos(b) };
      p.spawn(Math.sin(a) * r, Math.cos(a) * r, 0);
      run(0.2, i);
      const from = { ...p.pos }; let air = 0;
      run(0.5, i, () => { if (!p.grounded) air++; });
      if (Math.hypot(p.pos.x, p.pos.z) > 72 || sim.terrain.props.some((o) => distXZ(o, from) < o.radius + 6)) continue;
      checked++;
      expect(distXZ(from, p.pos)).toBeGreaterThan(3.7); expect(air).toBeLessThan(4);
    }
    expect(checked).toBeGreaterThan(30);
  });
  it('will not gallop in combat', () => {
    const { sim, p, run } = make();
    dummy(sim, 'fluffmite', 6);
    run(0.6, { moveZ: -1, gallopHeld: true });
    expect(sim.inCombat).toBe(true); expect(p.speedXZ).toBeCloseTo(8, 1);
  });
  it('jumps 2.2 m', () => {
    const { p, run } = make();
    const y = p.pos.y; let top = 0;
    run(1.2, (k) => ({ jumpPressed: k === 0 }), () => { top = Math.max(top, p.pos.y - y); });
    expect(top).toBeGreaterThan(2.15); expect(top).toBeLessThan(2.25); expect(p.grounded).toBe(true);
  });
  it('buffers a jump pressed 0.12 s before landing, not much earlier', () => {
    const air = make(); let ticks = 0;
    air.run(2, (k) => ({ jumpPressed: k === 0 }), () => { ticks++; return ticks > 5 && air.p.grounded; });
    const early = (lead: number) => {
      const g = make();
      g.run((ticks + 12) * SIM.step, (k) => ({ jumpPressed: k === 0 || k === ticks - lead }));
      return g.of('jump').length;
    };
    expect(early(6)).toBe(2); expect(early(12)).toBe(1);
  });
  it('allows a coyote jump just after leaving an edge', () => {
    const { p, run, of, sim } = make();
    // Hover the hero over nothing to emulate running off a ledge.
    p.pos.y += 3; sim.physics.teleport(p.pos);
    run(0.05); expect(p.grounded).toBe(false);
    run(SIM.step, { jumpPressed: true }); expect(of('jump').length).toBe(1);
    const late = make();
    late.p.pos.y += 3; late.sim.physics.teleport(late.p.pos);
    late.run(0.15); late.run(SIM.step, { jumpPressed: true }); expect(late.of('jump').length).toBe(0);
  });
  it('never leaves the world when sprinting at the cliffs in every direction', () => {
    const { sim, p, run } = make();
    for (let a = 0; a < 12; a++) {
      const x = Math.sin((a / 12) * 6.283), z = Math.cos((a / 12) * 6.283);
      p.spawn(x * 66, z * 66, 0);
      run(3, (k) => ({ moveX: x, moveZ: z, gallopHeld: true, jumpPressed: k % 30 === 0 }));
      expect(Math.hypot(p.pos.x, p.pos.z)).toBeLessThan(92);
      expect(p.pos.y).toBeGreaterThan(sim.terrain.heightAt(p.pos.x, p.pos.z) - 0.31);
    }
  });
});

describe('dodge', () => {
  it('covers 5 m in 0.45 s', () => {
    const { p, run } = make();
    const from = { ...p.pos };
    run(0.45, (k) => ({ dodgePressed: k === 0, moveX: k === 0 ? 1 : 0 }));
    expect(distXZ(from, p.pos)).toBeGreaterThan(4.85); expect(distXZ(from, p.pos)).toBeLessThan(5.05);
  });
  const hitAt = (t: number) => {
    const g = make();
    g.run(t + SIM.step, (k) => ({ dodgePressed: k === 0 }));
    const r = g.p.takeHit(10, { x: 0, y: 0, z: 0 });
    return { r, perfect: g.p.guaranteedCrit, sim: g.sim, run: g.run };
  };
  it('has i-frames from 0.05 to 0.30 s and a 0.15 s perfect window', () => {
    // 1 s spawn protection must have worn off for the misses to count.
    const late = (t: number) => {
      const g = make(); g.run(1.2);
      g.run(t + SIM.step, (k) => ({ dodgePressed: k === 0 }));
      return [g.p.takeHit(10, { x: 0, y: 0, z: 0 }), g.p.guaranteedCrit];
    };
    expect(late(0.0334)).toEqual(['hit', false]);
    expect(late(0.05)).toEqual(['dodged', true]);
    expect(late(0.1834)).toEqual(['dodged', true]);
    expect(late(0.2)).toEqual(['dodged', false]);
    expect(late(0.2834)).toEqual(['dodged', false]);
    expect(late(0.3)).toEqual(['hit', false]);
  });
  it('a perfect dodge slows enemies to 30% for 0.6 s and guarantees one crit', () => {
    const { sim, run } = hitAt(0.1);
    expect(sim.enemyScale).toBe(DODGE.slowScale);
    run(0.55); expect(sim.enemyScale).toBe(DODGE.slowScale);
    run(0.1); expect(sim.enemyScale).toBe(1);
    expect(sim.player.guaranteedCrit).toBe(true);
  });
  it('has a 0.6 s cooldown', () => {
    const { run, of } = make();
    run(0.55, { dodgePressed: true }); expect(of('dodge').length).toBe(1);
    run(0.1, { dodgePressed: true }); expect(of('dodge').length).toBe(2);
  });
});

describe('player attacks', () => {
  const tapEvery = (n: number) => (k: number) => ({ attackPressed: k % n === 0, attackHeld: k % n < 4 });
  it('light combo deals 1.0 / 1.0 / 1.6 and the third hit launches', () => {
    const { sim, run, of } = make();
    const e = dummy(sim, 'fluffmite');
    const base = sim.rng.next; sim.rng.next = () => 0.99; // no random crits
    let far = 0;
    run(1.3, tapEvery(6), () => { far = distXZ(e.pos, sim.player.pos); return of('hit').length >= 3; });
    sim.rng.next = base;
    expect(of('hit').slice(0, 3).map((h) => (h as { damage: number }).damage)).toEqual([10, 10, 16]);
    run(0.3); expect(distXZ(e.pos, sim.player.pos)).toBeGreaterThan(far + 0.6);
  });
  it('a click swings immediately; a hold charges for 0.6 s and hits for 2.5x', () => {
    const { sim, run, of, seen } = make();
    dummy(sim, 'fluffmite'); sim.rng.next = () => 0.99;
    const t0 = sim.time;
    run(1.2, (k) => ({ attackPressed: k === 0, attackHeld: k < 40 }));
    const ready = seen.find((e) => e.type === 'chargeReady')!;
    expect(ready.at - t0).toBeGreaterThan(0.58); expect(ready.at - t0).toBeLessThan(0.64);
    expect(of('hit').map((h) => (h as { damage: number }).damage)).toEqual([25]);
  });
  it('releasing a charge early still produces a light attack', () => {
    const { sim, run, of } = make();
    dummy(sim, 'fluffmite'); sim.rng.next = () => 0.99;
    run(0.8, (k) => ({ attackPressed: k === 0, attackHeld: k < 20 }));
    expect(of('hit').map((h) => (h as { damage: number }).damage)).toEqual([10]);
  });
  it('light bounces off a shield, heavy breaks it', () => {
    const { sim, run, of } = make();
    const e = dummy(sim, 'kettleback', 2);
    run(0.6, (k) => ({ attackPressed: k === 0 }));
    expect(of('blocked').length).toBe(1); expect(of('hit').length).toBe(0); expect(e.shielded).toBe(true);
    run(1.2, (k) => ({ attackPressed: k === 0, attackHeld: k < 40 }));
    expect(e.shielded).toBe(false); expect(of('hit').length).toBe(1); expect(e.state).toBe('stagger');
  });
  it('air attack slams everything around the landing point', () => {
    const { sim, run, of } = make();
    dummy(sim, 'fluffmite', 2); dummy(sim, 'fluffmite', -2);
    run(1, (k) => ({ jumpPressed: k === 0, attackPressed: k === 15 }));
    expect(of('slamLand').length).toBe(1); expect(of('hit').length).toBe(2);
  });
  it('steers toward a target 50 degrees off, but not 90', () => {
    const aim = (deg: number) => {
      const { sim, run, of } = make(); const a = (deg * Math.PI) / 180;
      const e = dummy(sim, 'dartmoth');
      e.pos.x = sim.player.pos.x + Math.sin(a) * 2.6; e.pos.z = sim.player.pos.z + Math.cos(a) * 2.6;
      run(0.5, (k) => ({ attackPressed: k === 0 }));
      return [of('hit').length, sim.player.yaw];
    };
    expect(aim(50)[0]).toBe(1); expect(aim(50)[1]).toBeCloseTo((50 * Math.PI) / 180, 1);
    expect(aim(90)[1]).toBeCloseTo(0, 2);
  });
  it('dodge cancels recovery', () => {
    const { sim, run } = make();
    run(0.25, (k) => ({ attackPressed: k === 0 })); expect(sim.player.state).toBe('attack');
    run(SIM.step, { dodgePressed: true }); expect(sim.player.state).toBe('dodge');
  });
  it('every light move resolves the hold before its hit frame', () => {
    for (const w of Object.values(WEAPONS)) for (const m of w.light) expect(m.hitStart).toBeGreaterThan(ATTACK.holdThreshold);
  });
});

describe('enemies', () => {
  it('telegraphs last 0.5-1.0 s', () => {
    for (const d of Object.values(ENEMIES)) { expect(d.attack.telegraph).toBeGreaterThanOrEqual(0.5); expect(d.attack.telegraph).toBeLessThanOrEqual(1); }
  });
  for (const type of (Object.keys(ENEMIES) as EnemyId[]).filter((t) => ENEMIES[t].role !== 'support')) {
    it(`${type} damages exactly when its marker fills`, () => {
      const { sim, run, of } = make(); run(1.2);
      sim.spawn({ type, x: 0, z: 5 }, sim.player.pos.x, sim.player.pos.z, -1, true);
      run(8, {}, () => of('hurt').length > 0);
      const start = of('telegraph').at(-1)!, hurt = of('hurt')[0]!;
      expect(hurt.at - start.at).toBeCloseTo(ENEMIES[type].attack.telegraph, 5);
      expect((hurt as { damage: number }).damage).toBe(ENEMIES[type].attack.damage);
    });
  }
  it('moving out of the marker avoids the hit', () => {
    const { sim, run, of } = make(); run(1.2);
    const e = sim.spawn({ type: 'fluffmite', x: 0, z: 2 }, sim.player.pos.x, sim.player.pos.z, -1, true)!;
    e.yaw = Math.PI;
    run(4, () => ({ moveZ: e.attacking ? -1 : 0 }), () => of('impact').length > 0);
    expect(of('impact').length).toBe(1); expect(of('hurt').length).toBe(0);
  });
  it('never exceeds 2 melee + 1 ranged attackers in a 90 s brawl, and never deadlocks', () => {
    const { sim, run, of } = make();
    const types: EnemyId[] = ['fluffmite', 'fluffmite', 'fluffmite', 'dartmoth', 'dartmoth', 'kettleback', 'puffspitter', 'puffspitter', 'puffspitter'];
    types.forEach((type, k) => sim.spawn({ type, x: Math.sin(k) * 7, z: Math.cos(k) * 7 }, sim.player.pos.x, sim.player.pos.z, -1, true));
    let m = 0, r = 0;
    run(90, (k) => ({ moveX: Math.sin(k / 50), moveZ: Math.cos(k / 70), attackPressed: k % 25 === 0, attackHeld: k % 25 < 3, dodgePressed: k % 90 === 0 }), () => {
      sim.player.hp = HERO.maxHp;
      for (const e of sim.enemies) if (e.targetable) e.hp = e.def.hp;
      m = Math.max(m, sim.director.count('melee')); r = Math.max(r, sim.director.count('ranged'));
      const lobs = sim.telegraphs.pool.filter((t) => t.active && t.lob).length;
      expect(lobs).toBeLessThanOrEqual(AI.maxRanged);
      expect(sim.telegraphs.pool.filter((t) => t.active && !t.lob && t.tone === 'danger').length).toBeLessThanOrEqual(AI.maxMelee);
      expect(Number.isFinite(sim.player.pos.x + sim.player.pos.y)).toBe(true);
    });
    expect(m).toBe(2); expect(r).toBe(1);
    const late = of('telegraph').filter((e) => e.at > 75) as { lob: boolean }[];
    expect(late.some((e) => e.lob)).toBe(true); expect(late.some((e) => !e.lob)).toBe(true);
  });
});

describe('objective', () => {
  it('camps -> kindle -> ambush -> lit, and death restores an unfinished ambush', () => {
    const sim = new Sim({ seed: 2 });
    const go = (s: number, i: Partial<Intent> = {}) => { for (let k = 0; k < s * 60; k++) sim.tick({ ...idleIntent(), ...i }); };
    const wipe = () => { for (const e of sim.enemies) if (e.targetable) e.takeHit(1e9, 0, 0, 0); };
    expect(sim.campsLeft).toBe(CAMPS.length);
    wipe(); go(3); expect(sim.objective).toBe('kindle');
    sim.player.spawn(0, -2.8, 0); go(0.1, { interactPressed: true }); expect(sim.objective).toBe('ambush');
    go(2); for (let k = 0; k < 120 && sim.player.takeHit(1e9, { x: 0, y: 0, z: 0 }) !== 'hit'; k++) go(1 / 60); go(HERO.respawnTime + 0.1);
    expect(sim.objective).toBe('kindle'); expect(sim.player.hp).toBe(HERO.maxHp);
    go(3); sim.player.spawn(0, -2.8, 0); go(0.1, { interactPressed: true });
    wipe(); go(1); expect(sim.objective).toBe('lit');
  });
});

describe('hit-stop', () => {
  it('freezes the simulation for exactly the requested real time', () => {
    for (const s of [HIT.stopLight, HIT.stopHeavy, HIT.stopCrit]) {
      let ticks = 0; const loop = new FixedLoop(() => { if (++ticks === 1) loop.hitStop(s); });
      const dt = 1 / 1000; let t = 0, first = 0;
      while (ticks < 2) { loop.advance(dt); t += dt; if (ticks === 1 && !first) first = t; }
      expect(t - first).toBeCloseTo(s + SIM.step, 2);
    }
  });
  it('light, heavy and crit request the specified values', () => {
    const { sim, run } = make(); dummy(sim, 'fluffmite'); const got: number[] = [];
    sim.onHitStop = (s) => got.push(s); sim.rng.next = () => 0.99;
    run(0.5, (k) => ({ attackPressed: k === 0 }));
    run(1.3, (k) => ({ attackPressed: k === 0, attackHeld: k < 40 }));
    sim.player.guaranteedCrit = true; run(0.5, (k) => ({ attackPressed: k === 0 }));
    expect(got).toEqual([0.04, 0.09, 0.12]);
  });
});
