import { beforeAll, describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { ATTACK, SIM } from '../src/data/tuning';
import { ENEMIES, type EnemyId } from '../src/data/enemies';
import { MAGIC, SPELL_IDS, SPELLS, type SpellId } from '../src/data/spells';
import { WEAPON_IDS, WEAPONS, type WeaponId } from '../src/data/weapons';
import { parseSave, freshSave } from '../src/save/save';
import { initPhysics } from '../src/world/physics';
import { dummy, make } from './helpers';

beforeAll(() => initPhysics());
const cast = (id: SpellId, crits = false) => { const g = make(crits); g.p.loadout[0] = id; return g; };

describe('weapons', () => {
  /** Damage per second from pure light mashing against one target. */
  const dps = (id: WeaponId, dist: number) => {
    const g = make(); g.p.setWeapon(id); const e = dummy(g.sim, 'silkblade', dist); const hp = e.hp;
    g.run(6, (k) => ({ attackPressed: k % 5 === 0, attackHeld: k % 5 < 2 }), () => { e.pos.x = g.p.pos.x; e.pos.z = g.p.pos.z + dist; g.p.guaranteedCrit = false; });
    return { dps: (hp - e.hp) / 6, hits: g.of('hit').length, blocked: g.of('blocked').length };
  };
  it('all four connect, and each fills its role', () => {
    const r = Object.fromEntries(WEAPON_IDS.map((w) => [w, dps(w, 1.4)])) as unknown as Record<WeaponId, { dps: number; hits: number }>;
    const far = dps('staff', 9);
    console.log('dps', Object.entries(r).map(([k, v]) => `${k} ${v.dps.toFixed(1)} (${v.hits} hits)`).join(', '), `staff at 9 m ${far.dps.toFixed(1)}`);
    expect(r.claws.hits).toBeGreaterThan(r.sword.hits * 1.3);
    expect(r.hammer.hits).toBeLessThan(r.sword.hits);
    expect(far.dps).toBeGreaterThan(r.staff.dps * 1.6);
    // No weapon may be useless or dominant: single-target output stays within a band.
    const all = [r.sword.dps, r.claws.dps, r.hammer.dps, far.dps];
    expect(Math.max(...all) / Math.min(...all)).toBeLessThan(1.7);
  });
  it('every weapon has a heavy worth 2.5x its light, and a working slam', () => {
    for (const id of WEAPON_IDS) {
      const total = (press: number) => { const g = make(); g.p.setWeapon(id); const e = dummy(g.sim, 'silkblade', id === 'staff' ? 7 : 1.7); g.run(1.8, (k) => ({ attackPressed: k === 0, attackHeld: k < press })); return 1e6 - e.hp; };
      const light = total(2), heavy = total(40);
      expect(light, id).toBeGreaterThan(0); expect(heavy / light, id).toBeGreaterThan(2.1); expect(heavy / light, id).toBeLessThan(2.9);
      const g = make(); g.p.setWeapon(id); dummy(g.sim, 'fluffmite', 1.5);
      g.run(1.2, (k) => ({ jumpPressed: k === 0, attackPressed: k === 15 })); expect(g.of('hit').length, id).toBe(1);
      for (const m of WEAPONS[id].light) expect(m.hitStart).toBeGreaterThan(ATTACK.holdThreshold);
    }
  });
  it('claws build critical chance, a crit spends it', () => {
    const g = make(); g.p.setWeapon('claws'); dummy(g.sim, 'silkblade', 1.3);
    g.run(1.2, (k) => ({ attackPressed: k % 5 === 0 })); expect(g.p.critStack).toBeGreaterThan(0.2);
    g.p.guaranteedCrit = true; const n = g.of('hit').length; g.run(1, (k) => ({ attackPressed: k % 5 === 0 }), () => g.of('hit').length > n); expect(g.p.critStack).toBe(0);
  });
  it('hammer staggers a Kettleback far sooner than the sword', () => {
    const t = (w: WeaponId) => { const g = make(); g.p.setWeapon(w); const e = g.sim.spawn({ type: 'kettleback', x: 0, z: 0 }, g.p.pos.x, g.p.pos.z + 1.8, -1, true)!; e.shielded = false; e.hp = 9999; e.cooldown = 99; g.run(8, (k) => ({ attackPressed: k % 5 === 0 }), () => g.of('stagger').length > 0); return g.of('stagger')[0]?.at ?? 99; };
    expect(t('hammer')).toBeLessThan(t('sword'));
  });
  it('the staff fires where the camera looks, even while backing away', () => {
    const g = make(); g.p.setWeapon('staff'); dummy(g.sim, 'fluffmite', -9);
    g.run(1.2, (k) => ({ attackPressed: k === 0, camYaw: Math.PI, moveZ: 1 })); expect(g.of('hit').length).toBe(1);
  });
  it('swap cycles through all four', () => {
    const g = make(); const got: string[] = [];
    for (let i = 0; i < 4; i++) { g.run(SIM.step, { swapPressed: true }); got.push(g.p.weapon.id); }
    expect(got).toEqual(['claws', 'hammer', 'staff', 'sword']);
  });
});

describe('mana', () => {
  it('light hits restore it, heavies and spells do not', () => {
    const g = make(); dummy(g.sim, 'silkblade', 1.6); g.p.mana = 10;
    g.run(0.5, (k) => ({ attackPressed: k === 0 })); expect(g.p.mana).toBeCloseTo(18, 0);
    g.run(1.4, (k) => ({ attackPressed: k === 0, attackHeld: k < 40 })); expect(g.of('hit').at(-1)!.heavy).toBe(true); expect(g.p.mana).toBeCloseTo(18, 0);
  });
  it('every spell costs its price once, then cools down', () => {
    for (const id of SPELL_IDS) {
      const g = cast(id); dummy(g.sim, 'silkblade', 4);
      g.run(1.5, { castSlot: 0 });
      expect(g.of('spell').length, id).toBe(1); expect(100 - g.p.mana, id).toBe(SPELLS[id].mana); expect(g.of('castFail').length, id).toBeGreaterThan(0);
    }
  });
  it('refuses without mana, and dodging out of a cast is free', () => {
    const g = cast('star'); g.p.mana = 79; g.run(1, (k) => ({ castSlot: k === 0 ? 0 : -1 })); expect(g.of('spell').length).toBe(0); expect(g.of('castFail')[0]!.reason).toBe('mana');
    g.p.mana = 100; g.run(0.4, (k) => ({ castSlot: k === 0 ? 0 : -1 })); expect(g.p.state).toBe('cast'); g.run(1.5, (k) => ({ dodgePressed: k === 0 }));
    expect(g.of('spell').length).toBe(0); expect(g.p.mana).toBe(100);
  });
});

describe('spells', () => {
  it('Flame Ring hits all round and burns', () => {
    const g = cast('flame'); const a = dummy(g.sim, 'fluffmite', 3), b = dummy(g.sim, 'fluffmite', -3);
    g.run(1.5, (k) => ({ castSlot: k === 0 ? 0 : -1 })); expect(g.of('hit').length).toBe(2); expect(a.burning && b.burning).toBe(true); expect(g.of('dot').length).toBeGreaterThan(2);
    g.run(4); expect(a.burning).toBe(false);
  });
  it('Frost Paw slows first, then freezes; heavy shatters and splashes', () => {
    const g = cast('frost'); const a = dummy(g.sim, 'fluffmite', 1.7), b = dummy(g.sim, 'fluffmite', 1.7, 2.6), behind = dummy(g.sim, 'fluffmite', -3);
    g.run(0.4, (k) => ({ castSlot: k === 0 ? 0 : -1 })); expect(a.timeScale).toBe(MAGIC.chill.scale); expect(a.frozen).toBe(false); expect(behind.chilled).toBe(false);
    g.run(0.8); expect(a.frozen).toBe(true);
    const n = g.of('hit').length; g.run(1.2, (k) => ({ attackPressed: k === 0, attackHeld: k < 40 }));
    const hits = g.of('hit').slice(n); expect(g.of('shatter').length).toBe(1); expect(hits.find((h) => h.enemy === a.index)!.damage).toBe(45); expect(hits.some((h) => h.enemy === b.index && h.element === 'ice')).toBe(true); expect(a.frozen).toBe(false);
  });
  it('a chilled attacker\'s marker slows with it, and still lands exactly when full', () => {
    const g = make(); const e = g.sim.spawn({ type: 'silkblade', x: 0, z: 2 }, g.p.pos.x, g.p.pos.z, -1, true)!; e.yaw = Math.PI;
    e.chill(); (e as unknown as { freezeIn: number }).freezeIn = 0;
    g.run(6, () => { (e as unknown as { chillT: number }).chillT = 5; return {}; }, () => { const m = g.sim.telegraphs.pool.find((q) => q.active); if (m) expect(m.fill).toBeCloseTo(e.windup, 5); return g.of('hurt').length > 0; });
    const took = g.of('hurt')[0]!.at - g.of('telegraph').at(-1)!.at; expect(e.def.moves.flatMap((m) => m.strikes).some((s) => Math.abs(s.telegraph / MAGIC.chill.scale - took) < 0.05), `${took}`).toBe(true);
  });
  it('Thunder Pounce crosses 11 m, hits, and chains to three more', () => {
    const g = cast('thunder'); const a = dummy(g.sim, 'fluffmite', 11); for (const x of [3, 6, 9, 12]) dummy(g.sim, 'fluffmite', 11, x);
    g.run(0.8, (k) => ({ castSlot: k === 0 ? 0 : -1 })); expect(distXZ(g.p.pos, a.pos)).toBeLessThan(3); expect(g.of('hit').filter((h) => h.element === 'bolt').length).toBe(4);
    const lone = cast('thunder'); const z = lone.p.pos.z; lone.run(0.8, (k) => ({ castSlot: k === 0 ? 0 : -1 })); expect(lone.p.pos.z - z).toBeGreaterThan(5);
  });
  it('Healing Purr heals 45 over 3 s, and a hit stops it', () => {
    const g = cast('purr'); dummy(g.sim, 'fluffmite', 8); g.p.hp = 20; g.run(3.6, (k) => ({ castSlot: k === 0 ? 0 : -1 })); expect(g.p.hp).toBeCloseTo(65, 0);
    const h = cast('purr'); dummy(h.sim, 'fluffmite', 8); h.p.hp = 50; h.run(1.2, (k) => ({ castSlot: k === 0 ? 0 : -1 })); h.p.takeHit(5, { x: 0, y: 0, z: 0 }); const hp = h.p.hp; h.run(1); expect(h.p.hp).toBeCloseTo(hp, 5); expect(h.of('purrStop')[0]!.broken).toBe(true);
  });
  it('Gale Tail gathers a spread group; burning turns it into a fire tornado', () => {
    const g = cast('gale'); const es = [-4, -1.5, 1.5, 4].map((x) => dummy(g.sim, 'fluffmite', 4, x));
    const spread = () => Math.max(...es.map((e) => e.pos.x)) - Math.min(...es.map((e) => e.pos.x)); const before = spread();
    g.run(1.5, (k) => ({ castSlot: k === 0 ? 0 : -1 })); expect(spread()).toBeLessThan(before * 0.45); expect(g.of('tornado').length).toBe(0);
    const f = cast('gale'); const ks = [-3, 0, 3].map((x) => dummy(f.sim, 'fluffmite', 4, x)); ks[0]!.ignite(); f.run(3, (k) => ({ castSlot: k === 0 ? 0 : -1 })); expect(f.of('tornado').length).toBe(1); expect(ks.every((e) => e.burning)).toBe(true);
  });
  it('Star Fall is slow and lands for 8x, breaking shields', () => {
    const g = cast('star'); const e = dummy(g.sim, 'kettleback', 8); g.run(3, (k) => ({ castSlot: k === 0 ? 0 : -1 }));
    expect(g.of('starLand')[0]!.at - g.of('castStart')[0]!.at).toBeCloseTo(SPELLS.star.cast + MAGIC.star.fall, 1); expect(g.of('hit')[0]!.damage).toBe(80); expect(e.shielded).toBe(false); expect(g.of('hurt').length).toBe(0);
  });
});

describe('new enemies', () => {
  const put = (g: ReturnType<typeof make>, type: EnemyId, z: number, x = 0) => g.sim.spawn({ type, x, z }, g.p.pos.x, g.p.pos.z, -1, true)!;
  it('Dust Bunny comes apart into two small Fluffmites, and they do not', () => {
    const g = make(); const e = put(g, 'dustbunny', 5); e.takeHit(999, 0, 0, 0); g.run(0.1);
    const kits = g.sim.enemies.filter((q) => q.targetable); expect(kits.map((k) => k.def.id)).toEqual(['fluffmite', 'fluffmite']); expect(kits.every((k) => k.hp === 16 && k.crumb)).toBe(true); for (const k of kits) k.takeHit(999, 0, 0, 0); g.run(0.1); expect(g.sim.enemies.some((q) => q.targetable)).toBe(false);
  });
  it('Fizzbug hurts its friends, and killing it first defuses it', () => {
    const g = make(); put(g, 'fizzbug', 3).angry = true; const pal = dummy(g.sim, 'fluffmite', 1.5, 1.5); g.run(12, {}, () => { g.p.hp = 100; return g.of('blast').length > 0; }); expect(g.of('blast').length).toBe(1); expect(g.of('hurt').at(-1)!.damage).toBe(22); expect(pal.hp).toBeLessThan(1e6); g.run(1.1); expect(g.sim.enemies.filter((q) => q.active && q.def.id === 'fizzbug').length).toBe(0);
    const h = make(); const f = put(h, 'fizzbug', 2); f.angry = true; h.run(5, {}, () => f.state === 'telegraph'); f.takeHit(99, 0, 0, 0); h.run(2); expect(h.of('blast').length + h.of('hurt').length).toBe(0);
  });
  it('Snagmole is untouchable underground, then exposed after erupting', () => {
    const g = make(); const e = put(g, 'snagmole', 9); e.def = { ...e.def, moves: e.def.moves.filter((m) => m.id === 'under') }; g.run(6, {}, () => e.buried); expect(e.buried).toBe(true); expect(g.sim.combat.inRadius(e.pos, 5)).toHaveLength(0);
    g.run(6, {}, () => g.of('emerge').length > 0); expect(e.hittable).toBe(true); expect(g.of('hurt').length).toBe(1); g.run(0.5); expect(e.state).toBe('recover');
  });
  it('Hushbell heals allies only if its marker completes', () => {
    const go = (interrupt: boolean) => { const g = make(); const pal = dummy(g.sim, 'fluffmite', 9, 2, 100); pal.hp = 20; const b = put(g, 'hushbell', 9); b.cooldown = 99; g.run(4, {}, () => { if (interrupt && b.state === 'telegraph') b.takeHit(1, 99, 0, 0); return g.of('enemyHeal').length > 0 || g.of('stagger').length > 0; }); return pal.hp; };
    expect(go(false)).toBe(45); expect(go(true)).toBe(20);
  });
  it('Knitwitch leaves wool that slows him, hurts nobody, and goes away', () => {
    const g = make(); const w = put(g, 'knitwitch', 8); w.def = { ...w.def, moves: w.def.moves.filter((m) => m.id === 'wool') }; w.cooldown = 0; g.run(8, {}, () => { g.p.hp = 100; return g.sim.telegraphs.tangled(g.p.pos); }); expect(g.sim.telegraphs.tangled(g.p.pos)).toBe(true); w.active = false;
    for (const m of g.sim.telegraphs.pool) if (m.tone !== 'web') m.active = false; const n = g.of('hurt').length, z = g.p.pos.z; g.run(0.5); const from = g.p.pos.z; g.run(0.4, { moveZ: -1 }); const slow = Math.abs(g.p.pos.z - from); expect(slow).toBeLessThan(8 * 0.4 * 0.6); expect(z).toBeDefined(); g.run(7); expect(g.of('hurt').length).toBe(n); expect(g.sim.telegraphs.pool.some((m) => m.active)).toBe(false);
  });
  it('a two-minute brawl with everything stays bounded and finite', () => {
    const g = make(true); (Object.keys(ENEMIES) as EnemyId[]).forEach((t, k) => put(g, t, Math.cos(k) * 9, Math.sin(k) * 9)); let m = 0, most = 0;
    g.run(120, (k) => ({ moveX: Math.sin(k / 50), moveZ: Math.cos(k / 70), attackPressed: k % 22 === 0, attackHeld: k % 88 < 40, dodgePressed: k % 95 === 0, castSlot: k % 130 === 0 ? (k / 130) % 4 : -1, swapPressed: k % 600 === 0 }), () => {
      g.p.hp = 100; g.p.mana = 100; for (const e of g.sim.enemies) if (e.targetable && !e.crumb) e.hp = e.def.hp;
      m = Math.max(m, g.sim.director.busy); most = Math.max(most, g.sim.enemies.filter((e) => e.active).length);
      for (const e of g.sim.enemies) if (e.active) expect(Number.isFinite(e.pos.x + e.pos.y + e.pos.z)).toBe(true);
    }); expect(m).toBe(2); expect(most).toBeLessThan(40); expect(g.of('telegraph').filter((e) => e.at > 100).length).toBeGreaterThan(3);
  });
});

it('old saves load, and new actions never steal a rebound key', () => {
  const old = JSON.parse(JSON.stringify(freshSave())); delete old.gear; delete old.progress.camps; for (const a of ['spell1', 'spell2', 'spell3', 'spell4', 'swap', 'loadout']) delete old.bindings[a]; old.bindings.jump.kb = 'KeyQ';
  const s = parseSave(JSON.stringify(old)); expect(s.bindings.jump.kb).toBe('KeyQ'); expect(s.bindings.spell1.kb).toBe(''); expect(s.bindings.spell2.kb).toBe('KeyE'); expect(s.gear.weapon).toBe('sword');
  const g = freshSave(); g.gear.weapon = 'hammer'; g.gear.spells = ['star', 'purr', 'gale', 'frost']; g.progress.camps = ['lint']; expect(parseSave(JSON.stringify(g))).toEqual(g);
});
