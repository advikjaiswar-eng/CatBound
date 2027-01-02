import { beforeAll, describe, expect, it } from 'vitest';
import { ART, CHARGED, MASTERY } from '../src/data/mastery';
import { WAY, WEAPON_IDS, WEAPONS, type WeaponId } from '../src/data/weapons';
import { initPhysics } from '../src/world/physics';
import { dummy, make } from './helpers';
beforeAll(() => initPhysics());

const with_ = (w: WeaponId, charged = 0, trick = 0) => { const g = make(); g.p.setWeapon(w); g.sim.arts[w] = [charged, trick]; return g; };
const swing = (g: ReturnType<typeof make>, secs = 1.9) => g.run(secs, (t) => ({ attackPressed: t === 0, attackHeld: t < 42 }));
const lost = (e: { hp: number }) => 1e6 - e.hp;
/** Put up with this much already, with somebody about. */
const sore = (g: ReturnType<typeof make>, e: Parameters<typeof g.sim.director.alertPack>[0], n: number) => { g.sim.director.alertPack(e); g.run(0.1); g.p.grudge = n; };

describe('the sword, taught', () => {
  it('Out and Back goes through everybody, twice', () => { const g = with_('sword', 1), a = dummy(g.sim, 'silkblade', 4), b = dummy(g.sim, 'silkblade', 7); swing(g, 2.4); expect(g.of('hit').filter((h) => h.enemy === a.index).length).toBe(2); expect(g.of('hit').filter((h) => h.enemy === b.index).length).toBe(2); expect(g.sim.combat.shots.some((s) => s.active)).toBe(false); });
  it('Straight Through comes out the other side, and nothing touches him', () => { const g = with_('sword', 2), a = dummy(g.sim, 'fluffmite', 2), b = dummy(g.sim, 'fluffmite', 4.5), z = g.p.pos.z; swing(g, 1.6); expect(g.p.pos.z - z).toBeGreaterThan(5.5); expect(lost(a)).toBeGreaterThan(0); expect(lost(b)).toBeGreaterThan(0); });
  it('Round and Round hits four times, and can be walked about in', () => { const g = with_('sword', 3), a = dummy(g.sim, 'silkblade', 1.7); g.run(0.8, (t) => ({ attackPressed: t === 0, attackHeld: t < 42 })); const x = g.p.pos.x; g.run(0.9, { moveX: 1, moveZ: 0 }); expect(g.of('hit').filter((h) => h.enemy === a.index).length).toBeGreaterThanOrEqual(3); expect(Math.abs(g.p.pos.x - x)).toBeGreaterThan(1.5); });
  const answer = (trick: number, far = 1.6) => { const g = with_('sword', 0, trick), a = dummy(g.sim, 'fluffmite', far); return { g, a }; };
  it('Return to Sender goes on to somebody a long way off', () => { for (const [n, k] of [[0, 0], [1, 1]] as const) { const { g, a } = answer(n, 12); g.p.riposteT = WAY.riposte; g.run(1.2, (t) => ({ attackPressed: t === 0 })); expect(lost(a) > 0 ? 1 : 0).toBe(k); } });
  it('Sit Down sits them down', () => { const { g, a } = answer(3); g.p.riposteT = WAY.riposte; g.run(0.35, (t) => ({ attackPressed: t === 0 })); expect(a.state).toBe('stagger'); });
  it('And Another Thing is three, and not four', () => {
    const count = (trick: number) => { const g = with_('sword', 0, trick), e = g.sim.spawn({ type: 'kettleback', x: 0, z: 2 }, g.p.pos.x, g.p.pos.z, -1, true)!; e.def = { ...e.def, hp: 1e5, poise: 1e6, moves: [e.def.moves[0]!] }; e.hp = 1e5; e.cooldown = 0; let met = false, since = 0;
      g.run(6, () => { const t = g.sim.telegraphs.pool.find((q) => q.active && q.tone === 'danger'); if (!met && t && t.left < 0.09) { met = true; return { parryPressed: true }; } return met && ++since % 6 === 0 ? { attackPressed: true } : {}; }, () => since > 130); return g.of('riposte').length; };
    expect(count(0)).toBe(1); expect(count(2)).toBe(3);
  });
});

describe('the claws, taught', () => {
  it('From Over There gets there', () => { const hit = (n: number) => { const g = with_('claws', n), a = dummy(g.sim, 'silkblade', 8); swing(g); return lost(a); }; expect(hit(0)).toBe(0); expect(hit(1)).toBeGreaterThan(0); });
  it('Up You Go puts light ones in the air', () => { const g = with_('claws', 2), a = dummy(g.sim, 'fluffmite', 1.5), y = a.pos.y; let top = 0; g.run(2, (t) => ({ attackPressed: t === 0, attackHeld: t < 42 }), () => { top = Math.max(top, a.pos.y - y); }); expect(top).toBeGreaterThan(0.8); });
  it('Hit and Run is somewhere else afterwards', () => { const g = with_('claws', 3), a = dummy(g.sim, 'silkblade', 1.5); swing(g, 1.7); expect(a.pos.z - g.p.pos.z).toBeGreaterThan(4); expect(g.of('hit').length).toBeGreaterThanOrEqual(4); });
  it('Next, Please goes from one to the next', () => {
    const go = (trick: number) => { const g = with_('claws', 0, trick); for (let k = 0; k < 4; k++) dummy(g.sim, 'silkblade', 4 + (k % 2) * 2.6, k * 2.4 - 3.6); g.run(3, (t) => ({ dodgePressed: t === 0, moveZ: t < 20 ? 1 : 0, attackPressed: t >= 20 && t % 8 === 4 })); return g.of('rake').length; };
    expect(go(0)).toBe(1); expect(go(1)).toBe(ART.chain);
  });
  it('Leave a Mark goes on hurting', () => { const go = (trick: number) => { const g = with_('claws', 0, trick), a = dummy(g.sim, 'silkblade', 1.6); a.yaw = 0; g.run(0.5, (t) => ({ attackPressed: t === 0 })); const was = a.hp; g.run(6); const mid = was - a.hp; g.run(2); return [mid, was - a.hp - mid] as const; }; expect(go(0)[0]).toBe(0); const [m, after] = go(2); expect(m).toBeGreaterThan(0); expect(after).toBe(0); });
  it('Not There leaves a cat behind', () => { const g = with_('claws', 0, 3); dummy(g.sim, 'silkblade', 5); g.run(0.6, (t) => ({ dodgePressed: t === 0, moveX: t < 20 ? 1 : 0, moveZ: t < 20 ? 0.3 : 0, attackPressed: t === 20 })); expect(g.of('rake').length).toBe(1); expect(g.sim.flicker.decoy).toBeTruthy(); g.run(3); expect(g.sim.flicker.decoy).toBeFalsy(); });
});

describe('the hammer, taught', () => {
  it('The Floor Goes Too reaches further each time', () => { const far = (n: number) => { const g = with_('hammer', n), a = dummy(g.sim, 'silkblade', 7.6); swing(g, 2.4); return lost(a); }; expect(far(0)).toBe(0); expect(far(1)).toBeGreaterThan(0); });
  it('Merry-Go-Round drags them in, and cannot be stopped', () => { const g = with_('hammer', 2), a = dummy(g.sim, 'fluffmite', 4.6), was = a.pos.z; g.run(1, (t) => ({ attackPressed: t === 0, attackHeld: t < 42 })); expect(g.p.stubborn).toBe(true); g.run(0.9); expect(a.pos.z).toBeLessThan(was - 1); expect(lost(a)).toBeGreaterThan(0); });
  it('Loose Cobbles trips whoever is on them, and then stops', () => { const g = with_('hammer', 3); dummy(g.sim, 'fluffmite', 2); swing(g, 9); expect(g.of('trip').length).toBeGreaterThanOrEqual(3); expect(g.sim.combat.grounds.length).toBe(0); });
  it('Say That Again needs no charging', () => { const g = with_('hammer', 0, 1), e = g.sim.spawn({ type: 'kettleback', x: 0, z: 2 }, g.p.pos.x, g.p.pos.z, -1, true)!; e.def = { ...e.def, hp: 1e5, poise: 1e6, moves: [e.def.moves[0]!] }; e.hp = 1e5; g.run(0.1); g.p.grudge = WAY.grudge.most - 1; let was = 0; g.run(6, (t) => ({ attackPressed: t === 0, attackHeld: true }), () => { was = g.p.quickT; return g.of('shrug').length > 0; }); expect(was).toBeGreaterThan(0); });
  it('Personal Space throws them back', () => { const go = (trick: number) => { const g = with_('hammer', 0, trick), e = g.sim.spawn({ type: 'kettleback', x: 0, z: 2 }, g.p.pos.x, g.p.pos.z, -1, true)!, o = dummy(g.sim, 'fluffmite', -2); e.def = { ...e.def, hp: 1e5, poise: 1e6, moves: [e.def.moves[0]!] }; e.hp = 1e5; g.run(6, (t) => ({ attackPressed: t === 0, attackHeld: true }), () => g.of('shrug').length > 0); return lost(o); }; expect(go(0)).toBe(0); expect(go(2)).toBeGreaterThan(0); });
  it('Feel Better Now pays by the hit, once, and only if it lands', () => { const go = (trick: number, n: number, there = true) => { const g = with_('hammer', 0, trick), e = dummy(g.sim, 'silkblade', there ? 1.7 : 12); sore(g, e, n); g.p.hp = 30; g.p.regenDelay = 1e9; swing(g, 1.6); return g.p.hp - 30; }; expect(go(0, 3)).toBe(0); expect(go(3, 0)).toBe(0); expect(go(3, 2)).toBe(ART.better * 2); expect(go(3, 2, false)).toBe(0); });
});

describe('the staff, taught', () => {
  it('Three at Once is three', () => { const g = with_('staff', 1), a = [-3, 0, 3].map((x) => dummy(g.sim, 'silkblade', 7, x)); swing(g); expect(a.filter((e) => lost(e) > 0).length).toBe(3); });
  it('Wait There stays, and then does not', () => { const g = with_('staff', 2), a = dummy(g.sim, 'silkblade', 8.5); swing(g, 2.2); const mid = lost(a); expect(mid).toBeGreaterThan(0); g.run(1.5); expect(lost(a)).toBeGreaterThan(mid); g.run(2); const end = lost(a); g.run(1); expect(lost(a)).toBe(end); });
  it('Loud One takes the rest with it', () => { const go = (n: number) => { const g = with_('staff', n); dummy(g.sim, 'silkblade', 6); const b = dummy(g.sim, 'silkblade', 6, 3.4); swing(g); return lost(b); }; expect(go(0)).toBe(0); expect(go(3)).toBeGreaterThan(0); });
  it('Mind the Step waits for feet', () => { const g = with_('staff', 0, 1); g.run(2.8, (t) => ({ attackPressed: t === 0 })); const q = g.sim.combat.parked[0]!; expect(q).toBeTruthy(); const e = g.sim.spawn({ type: 'silkblade', x: q.x - g.p.pos.x, z: q.z - g.p.pos.z }, g.p.pos.x, g.p.pos.z, -1, true)!; const was = e.hp; g.run(0.3); expect(e.hp).toBeLessThan(was); expect(g.sim.combat.parked.length).toBe(0); });
  it('Round You Go stings whoever comes close, for six seconds', () => { const g = with_('staff', 0, 2); g.run(1.9, (t) => ({ attackPressed: t % 20 === 0 })); expect(g.p.held[0]).toBeGreaterThan(2); g.run(1.3, (t) => ({ attackPressed: t === 0, attackHeld: t < 58 })); expect(g.sim.combat.ring.t).toBeGreaterThan(4); const a = dummy(g.sim, 'silkblade', 1.8); g.run(2); expect(lost(a)).toBeGreaterThan(0); g.run(5); expect(g.sim.combat.ring.n).toBe(0); });
  it('Fetch Them goes to them, wherever he is', () => { const g = with_('staff', 0, 3); g.run(1.9, (t) => ({ attackPressed: t % 20 === 0 })); const a = dummy(g.sim, 'silkblade', 3, 9); g.run(2.6, (t) => ({ attackPressed: t === 0, attackHeld: t < 58 })); expect(lost(a)).toBeGreaterThan(0); });
});

describe('lessons', () => {
  it('come from doing it properly, once from each, three from the old ones', () => {
    const back = (n: number, elite = false) => { const g = with_('claws'), a = dummy(g.sim, 'snagmole', 1.6); a.yaw = 0; if (elite) a.def = { ...a.def, elite: true }; g.run(n, (t) => ({ attackPressed: t % 24 === 0 }), () => { a.yaw = 0; }); return g.of('lesson'); };
    expect(back(0.5).length).toBe(1); expect(back(6).length).toBe(1); expect(back(20, true).length).toBe(3); expect(back(0.5)[0]!.weapon).toBe('claws');
  });
  it('the hammer learns from two at once, and not from one', () => { const go = (n: number) => { const g = with_('hammer'); for (let k = 0; k < n; k++) dummy(g.sim, 'fluffmite', 1.8, k); swing(g); return g.of('lesson').length; }; expect(go(1)).toBe(0); expect(go(2)).toBe(2); });
  it('and never from mashing', () => { for (const w of WEAPON_IDS) { const g = with_(w); dummy(g.sim, 'silkblade', w === 'staff' ? 5 : 1.6); g.run(6, (t) => ({ attackPressed: t % 10 === 0 })); expect(g.of('lesson').length, w).toBe(0); } });
  it('from the hammer and the staff as well', () => {
    const g = with_('hammer'), e = dummy(g.sim, 'silkblade', 1.7); sore(g, e, 1); swing(g); expect(g.of('lesson').length).toBe(1);
    const s = with_('staff'); dummy(s.sim, 'silkblade', 6); s.run(2, (t) => ({ attackPressed: t % 20 === 0 })); expect(s.of('lesson').length).toBe(0); s.run(2.6, (t) => ({ attackPressed: t === 0, attackHeld: t < 58 })); expect(s.of('lesson').length).toBe(1);
    const k = with_('sword'); dummy(k.sim, 'fluffmite', 1.6); k.p.riposteT = WAY.riposte; k.run(0.5, (t) => ({ attackPressed: t === 0 })); expect(k.of('lesson').length).toBe(1);
  });
});

describe('the choices', () => {
  it('are three, twice, for each weapon, in few words', () => { for (const w of WEAPON_IDS) { const m = MASTERY[w]; expect(m.rows.length).toBe(2); for (const r of m.rows) { expect(new Set(r.picks.map((p) => p.name)).size).toBe(3); for (const p of r.picks) { expect(p.does.length).toBeLessThan(92); expect(p.does + p.name).not.toMatch(/%|\+\d/); } } } });
  // One in front of him is the only fair place to compare them: none may be simply more of everything.
  it('do not beat the ordinary charge on a single one, by much', () => { for (const w of WEAPON_IDS) { const one = (n: number) => { const g = with_(w, n), a = dummy(g.sim, 'silkblade', w === 'staff' ? 5 : 1.7); swing(g, 5); return lost(a); }; const plain = one(0); for (const n of [1, 2, 3]) expect(one(n) / plain, `${w} ${MASTERY[w].rows[0].picks[n - 1]!.name}`).toBeLessThan(1.35); } });
  it('leave the plain ones exactly as they were', () => { for (const w of WEAPON_IDS) { const g = with_(w); expect(g.p.heavy).toBe(WEAPONS[w].heavy); g.sim.arts[w] = [2, 0]; expect(g.p.heavy).toBe(CHARGED[w][1]); } });
});
