import { beforeAll, describe, expect, it } from 'vitest';
import { WAY } from '../src/data/weapons';
import { PARRY, SIM } from '../src/data/tuning';
import { initPhysics } from '../src/world/physics';
import type { EnemyId } from '../src/data/enemies';
import { dummy, make } from './helpers';
import { bout, STYLES } from './fighter';
beforeAll(() => initPhysics());

/** Something swinging at him, at a known moment. */
const swung = (weapon: 'sword' | 'claws' | 'hammer' | 'staff', type: EnemyId = 'kettleback') => { const g = make(); g.p.setWeapon(weapon); const e = g.sim.spawn({ type, x: 0, z: 2 }, g.p.pos.x, g.p.pos.z, -1, true)!; e.def = { ...e.def, hp: 1e5, poise: 1e6, moves: [e.def.moves[0]!] }; e.hp = 1e5; e.cooldown = 0; e.yaw = Math.PI; return { ...g, e, due: () => g.sim.telegraphs.pool.find((q) => q.active && q.tone === 'danger') }; };

describe('the sword wants a parry', () => {
  const met = (weapon: 'sword' | 'claws') => { const g = swung(weapon), two = dummy(g.sim, 'fluffmite', -1.8); let done = false; g.run(4, () => { const t = g.due(); if (!done && t && t.left < 0.09) { done = true; return { parryPressed: true }; } return {}; }, () => g.of('parry').length > 0); g.run(0.15); g.run(0.5, (t) => ({ attackPressed: t === 0 })); return { g, two }; };
  it('answers one all the way round, once', () => { const { g, two } = met('sword'); expect(g.of('riposte').length).toBe(1); expect(two.hp).toBeLessThan(1e6); expect(g.p.held[0]).toBe(0); });
  it('and nobody else does', () => { const { g, two } = met('claws'); expect(g.of('riposte').length).toBe(0); expect(two.hp).toBe(1e6); });
  it('only for a moment', () => { const g = make(); dummy(g.sim, 'fluffmite', 1.6); g.p.riposteT = WAY.riposte; g.run(WAY.riposte + 0.1); g.run(0.4, (t) => ({ attackPressed: t === 0 })); expect(g.of('riposte').length).toBe(0); });
});

describe('the claws want your back', () => {
  it('go out of a roll, past somebody, and end up behind them', () => {
    const g = make(); g.p.setWeapon('claws'); const e = dummy(g.sim, 'kettleback', 5); let front = true; g.run(0.9, (t) => ({ dodgePressed: t === 0, moveX: t < 20 ? 1 : 0, moveZ: t < 20 ? 0.3 : 0, camYaw: 0, attackPressed: t === 20 }), () => { if (g.of('hit').length) front = e.facesPoint(g.p.pos, 90); return g.of('hit').length > 0; });
    expect(g.of('rake').length).toBe(1); expect(front).toBe(false); expect(g.of('hit').length).toBeGreaterThan(0); expect(g.of('hit').every((h) => h.crit)).toBe(true); expect(g.of('blocked').length).toBe(0);
  });
  it('hurt more from there, and only they do', () => { const hit = (w: 'claws' | 'sword', yaw: number) => { const g = make(); g.p.setWeapon(w); const e = dummy(g.sim, 'silkblade', 1.6); e.yaw = yaw; g.run(0.5, (t) => ({ attackPressed: t === 0 })); return g.of('hit')[0]!; }; expect(hit('claws', 0).crit).toBe(true); expect(hit('claws', Math.PI).crit).toBe(false); expect(hit('sword', 0).crit).toBe(false); });
  it('do nothing with nobody there', () => { const g = make(); g.p.setWeapon('claws'); g.run(0.8, (t) => ({ dodgePressed: t === 0, moveZ: 1, attackPressed: t === 20 })); expect(g.of('rake').length).toBe(0); });
});

describe('the hammer does not mind', () => {
  const held = (weapon: 'hammer' | 'sword') => { const g = swung(weapon); let t0 = -1; g.run(4, (t) => { const q = g.due(); if (t0 < 0 && q && q.left < 0.25) { t0 = t; return { attackPressed: true, attackHeld: true }; } return { attackHeld: t0 >= 0 }; }, () => g.of('hurt').length + g.of('shrug').length > 0); return g; };
  it('takes it, for less, and keeps hold of the swing', () => { const g = held('hammer'), s = held('sword'); expect(g.of('shrug').length).toBe(1); expect(g.p.state).toBe('charge'); expect(g.p.grudge).toBe(1); expect(g.p.hp).toBeGreaterThan(s.p.hp); expect(s.of('shrug').length).toBe(0); expect(s.p.state).toBe('hurt'); });
  it('gives it back, bigger for each, and is square again', () => { const blow = (n: number) => { const g = make(); g.p.setWeapon('hammer'); const e = dummy(g.sim, 'silkblade', 1.7); g.sim.director.alertPack(e); g.run(0.1); g.p.grudge = n; g.run(1.4, (t) => ({ attackPressed: t === 0, attackHeld: t < 40 })); return [1e6 - e.hp, g.p.grudge] as const; }; const a = blow(0), b = blow(2); expect(b[0] / a[0]).toBeCloseTo(1 + 2 * WAY.grudge.each, 1); expect(b[1]).toBe(0); });
  it('will not be held up to the last of his health', () => { const g = swung('hammer'); g.p.hp = 3; g.run(4, (t) => ({ attackPressed: t === 0, attackHeld: true }), () => !g.p.alive); expect(g.of('shrug').length).toBe(0); expect(g.p.alive).toBe(false); });
});

describe('the staff leaves things lying about', () => {
  it('and fetches them back through whoever is in between', () => {
    const g = make(); g.p.setWeapon('staff'); dummy(g.sim, 'silkblade', 6); g.run(2.4, (t) => ({ attackPressed: t % 20 === 0 })); const n = g.p.held[0]; expect(n).toBeGreaterThanOrEqual(3); expect(n).toBeLessThanOrEqual(WAY.sparks.most); const was = g.of('hit').length;
    g.run(1.8, (t) => ({ attackPressed: t === 0, attackHeld: t < 44 })); expect(g.of('fetch')[0]?.n).toBeGreaterThanOrEqual(n); expect(g.of('hit').length - was).toBeGreaterThanOrEqual(n); expect(g.p.held[0]).toBe(0);
  });
  it('but not for ever, and not for anybody else', () => { const g = make(); g.p.setWeapon('staff'); g.run(1.5, (t) => ({ attackPressed: t === 0 })); expect(g.p.held[0]).toBe(1); g.run(WAY.sparks.lie + 1); expect(g.p.held[0]).toBe(0); g.run(0.9, (t) => ({ attackPressed: t === 0 })); g.p.setWeapon('sword'); g.run(0.1); expect(g.sim.combat.lying).toBe(0); });
});

describe('each of them', () => {
  it('wins when played its own way, in every place, with nothing bought', () => {
    for (const weapon of ['sword', 'claws', 'hammer', 'staff'] as const) for (const [lamps, [at, camp]] of ([['meadow', 'kettle'], ['hollows', 'night'], ['harbour', 'night']] as const).entries()) { const r = Array.from({ length: 6 }, (_, k) => bout(k + 1, STYLES.knows, { in: at, camp, lamps: lamps * 2, weapon })); expect(r.filter((b) => b.won).length, `${weapon} ${at}`).toBeGreaterThanOrEqual(5); }
  }, 90000);
  it('can still parry', () => { expect(PARRY.sharp).toBeGreaterThan(SIM.step); for (const w of ['sword', 'claws', 'hammer', 'staff'] as const) { const g = swung(w); let done = false; g.run(4, () => { const t = g.due(); if (!done && t && t.left < 0.09) { done = true; return { parryPressed: true }; } return {}; }, () => g.of('parry').length > 0); expect(g.of('parry').length, w).toBe(1); } });
});
