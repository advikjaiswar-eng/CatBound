import { beforeAll, describe, expect, it } from 'vitest';
import { PARRY, SIM } from '../src/data/tuning';
import { ELITES } from '../src/data/elites';
import { ENEMIES, type EnemyDef, type EnemyId } from '../src/data/enemies';
import { BOILER, BOILER_LATE, MOVES, SABLE_LATE, type Move } from '../src/data/troupe';
import { LEAD, PRESS } from '../src/duel/warn';
import { closing, untilPress } from '../src/vfx/timing';
import { MEADOW_CAMPS } from '../src/data/world';
import { BOSSES, REGIONS } from '../src/data/regions';
import { WICK } from '../src/duel/wick';
import { initPhysics } from '../src/world/physics';
import { freshSave, parseSave } from '../src/save/save';
import { make } from './helpers';
beforeAll(() => initPhysics());

/** The five old ones, and what changes when they are half beaten. */
const OLD = Object.entries(ELITES).flatMap(([r, q]) => [[r, q.def, q.def.moves], [`${r}-late`, q.def, q.def.phase!.next.moves!.filter((m) => m.own)]] as const);
const BIG: Record<string, EnemyDef> = { boiler: BOSSES.boiler, sable: BOSSES.sable, ...Object.fromEntries(OLD.map(([k, d]) => [k, d])) }, EXTRA: Record<string, readonly Move[]> = { ...Object.fromEntries(OLD.map(([k, , m]) => [k, m])), boiler: [...BOILER, ...BOILER_LATE.filter((m) => !BOILER.some((q) => q.id === m.id))], sable: SABLE_LATE.filter((m) => m.id === 'dance' || m.id === 'there') };
const all = Object.entries({ ...MOVES, ...EXTRA }).flatMap(([who, list]) => list.map((m) => ({ who, m })));
/** One creature, told to do one thing, with Wick standing where it will land. */
const one = (who: string, id: string, dist: number) => {
  const big = BIG[who], g = make(), e = g.sim.spawn({ type: big?.id ?? who as EnemyId, x: 0, z: 0 }, g.p.pos.x, g.p.pos.z + dist, -1, true)!, m = (EXTRA[who] ?? MOVES[who as EnemyId]).find((q) => q.id === id)!; if (big) e.become(big);
  e.def = { ...e.def, moves: [{ ...m, when: undefined, from: 0 }], poise: 1e6, hp: 9999, phase: undefined, evade: 0 }; e.hp = 9999; e.cooldown = 0; e.yaw = Math.PI; return { ...g, e, m };
};
const reach = (who: string, m: Move) => { const a = m.strikes[0]!; return Math.max(m.near ?? 0, who in BIG && who !== 'sable' ? 3 : 0) ? Math.min(a.range - 0.5, Math.max((m.near ?? 0) + 1.5, who in BIG && who !== 'sable' ? 3 : 0)) : a.shape.kind === 'burrow' ? 6 : a.shape.kind === 'leap' ? 5 : 2; };

describe('what each of them can do', () => {
  it('is three or more things, in different rhythms, with fair warning and time to hit back', () => {
    for (const [who, list] of Object.entries({ ...MOVES, boiler: BOILER, late: BOILER_LATE, ...Object.fromEntries(Object.entries(ELITES).flatMap(([r, q]) => [[r, q.def.moves], [`${r}-late`, q.def.phase!.next.moves!]])) })) {
      expect(list.filter((m) => m.when !== 'angry').length, who).toBeGreaterThanOrEqual(3); expect(new Set(list.flatMap((m) => m.strikes.map((s) => s.answer))).size, who).toBe(3);
      expect(new Set(list.map((m) => m.strikes.map((s) => s.telegraph).join())).size, who).toBeGreaterThanOrEqual(3);
      for (const m of list) for (const s of m.strikes) { expect(s.answer, m.id).toBeTruthy(); expect(s.pose, m.id).toBeTruthy(); expect(s.telegraph).toBeGreaterThanOrEqual(0.5); expect(s.telegraph).toBeGreaterThan(PARRY.tell); if (s.shape.kind !== 'blast') expect(s.recover).toBeGreaterThanOrEqual(0.5); }
    }
  });
  it('is not more health further on', () => { expect(Object.fromEntries(Object.values(ENEMIES).map((d) => [d.id, d.hp]))).toEqual({ fluffmite: 42, dartmoth: 34, puffspitter: 38, kettleback: 110, dustbunny: 85, fizzbug: 24, snagmole: 58, hushbell: 40, knitwitch: 78, silkblade: 260 }); expect(BOSSES.boiler.hp).toBe(760); expect(BOSSES.sable.hp).toBe(620); });

  // Every blow: it lands if nothing is done, the right answer gets past it, and a jump or a parry at the wrong colour does not.
  for (const { who, m } of all) it(`${who} ${m.id}`, () => {
    const play = (how: 'none' | 'right' | 'parry' | 'jump' | 'dodge') => {
      const g = one(who, m.id, reach(who, m)); const used = new Set<number>();
      g.run(9, () => {
        const t = g.sim.telegraphs.pool.find((q) => q.active && q.tone === 'danger' && !used.has(q.id) && q.contains(g.p.pos) && q.left < { none: -1, parry: 0.1, jump: 0.28, dodge: 0.2 }[how === 'right' ? q.answer! : how]); if (!t) return {}; const answer = how === 'right' ? t.answer! : how;
        used.add(t.id); return answer === 'parry' ? { parryPressed: true } : answer === 'jump' ? { jumpPressed: true } : { dodgePressed: true, moveX: 1 };
      }, () => { g.p.hp = 100; return g.e.state === 'chase' && g.of('telegraph').length > 0 && g.e.lands.length === 0; });
      return { hurt: g.of('hurt').length, parry: g.of('parry').length, blows: g.of('telegraph').length };
    };
    expect(play('none').hurt, 'left alone').toBeGreaterThan(0); expect(play('right').hurt, 'the right answers').toBe(0); expect(play('dodge').hurt, 'dodge').toBe(0);
    for (const wrong of ['parry', 'jump'] as const) if (wrong === 'parry' ? m.strikes[0]!.answer !== 'parry' : m.strikes.some((q) => q.answer !== 'jump')) expect(play(wrong).hurt, `only ever a ${wrong}`).toBeGreaterThan(0);
  }, 20000);
});

describe('the parry', () => {
  it('has the numbers it has against the Snuffer', () => { expect(PARRY.windows.map((w) => Math.round(w * 60))).toEqual(WICK.parry.windows); expect(Math.round(PARRY.sharp * 60)).toBe(WICK.parry.sharp); expect(Math.round(PARRY.recover * 60)).toBe(WICK.parry.recover); });
  const at = (before: number, weapon?: 'sword' | 'claws' | 'hammer' | 'staff') => { const g = one('kettleback', 'shove', 2); if (weapon) g.p.setWeapon(weapon); let done = false; g.run(3, () => { const t = g.sim.telegraphs.pool.find((q) => q.active); if (!done && t && t.left <= before * SIM.step + 1e-6) { done = true; return { parryPressed: true }; } return {}; }, () => g.of('impact').length + g.of('parry').length > 0); return g; };
  it('is sharp, then clean, then half a blow, then nothing', () => {
    expect(at(4).of('parry')[0]?.sharp).toBe(true); expect(at(11).of('parry')[0]?.sharp).toBe(false); const g = at(19); expect(g.of('parry').length).toBe(0); expect(g.of('guard').length).toBe(1); expect(g.of('hurt').length).toBe(0); expect(at(29).of('hurt').length).toBe(1);
  });
  it('works with every weapon', () => { for (const w of ['sword', 'claws', 'hammer', 'staff'] as const) expect(at(5, w).of('parry').length, w).toBe(1); });
  it('takes the lid off when it is sharp, and not when it is only clean', () => { expect(at(4).e.shielded).toBe(false); expect(at(11).e.shielded).toBe(true); });
  it('sends a seed home', () => { const g = one('puffspitter', 'seed', 7); let done = false; g.run(4, () => { const t = g.sim.telegraphs.pool.find((q) => q.active); if (!done && t && t.left < 0.09) { done = true; return { parryPressed: true }; } return {}; }, () => g.of('hit').length > 0); expect(g.of('parry')[0]?.bolt).toBe(true); expect(g.e.hp).toBeLessThan(9999); });
});

describe('the group', () => {
  const camp = (luck = 0) => { const g = make(luck > 0); for (let k = 0; k < luck; k++) g.sim.rng.next(); const c = MEADOW_CAMPS.find((q) => q.id === 'kettle')!; for (const s of c.spawns) g.sim.spawn(s, 6, 58, 4); g.p.carry(6, 46); g.p.loadout[3] = 'purr'; g.sim.director.alertPack(g.sim.enemies.find((e) => e.active)!); const who = (id: string) => g.sim.enemies.find((e) => e.active && e.def.id === id)!; return { ...g, who }; };
  it('puts the blocker between him and the archer', () => {
    const g = camp(); let n = 0, between = 0; g.run(9, {}, () => { g.p.hp = 100; const k = g.who('kettleback'), a = g.who('puffspitter'); if (g.sim.time < 4 || !k || !a || k.state !== 'chase') return; n++; const x = a.pos.x - g.p.pos.x, z = a.pos.z - g.p.pos.z, l = Math.hypot(x, z), kx = k.pos.x - g.p.pos.x, kz = k.pos.z - g.p.pos.z; if ((kx * x + kz * z) / l < l && Math.abs(kx * z - kz * x) / l < 2.5) between++; });
    expect(n).toBeGreaterThan(30); expect(between / n).toBeGreaterThan(0.7);
  });
  it('loses its temper when the archer goes, and its nerve when the blocker does', () => {
    const a = camp(); a.run(2); a.p.hp = 100; a.who('puffspitter').takeHit(999, 0, 0, 0); a.run(0.1); expect(a.of('rage').length).toBe(1); expect(a.who('kettleback').shielded).toBe(false); expect(a.who('kettleback').angry).toBe(true);
    const b = camp(); b.run(2); const s = b.who('puffspitter'), d = Math.hypot(s.pos.x - b.p.pos.x, s.pos.z - b.p.pos.z); b.who('kettleback').takeHit(9999, 0, 0, 0); b.run(1.2, {}, () => { b.p.hp = 100; }); expect(b.of('panic').length).toBe(1); expect(Math.hypot(s.pos.x - b.p.pos.x, s.pos.z - b.p.pos.z)).toBeGreaterThan(d);
  });
  it('sends the ambusher when he stops to heal', () => {
    let came = 0, healed = 0; for (let k = 0; k < 16; k++) { const g = camp(k + 1); g.run(2 + k * 0.4, {}, () => { g.p.hp = 100; }); g.seen.length = 0; g.p.mana = 100; const slot = g.p.loadout.indexOf('purr'); expect(slot).toBeGreaterThanOrEqual(0); g.run(3.5, (t) => ({ castSlot: t % 30 === 0 && t < 90 ? slot : -1 }), () => { g.p.hp = Math.max(g.p.hp, 60); }); if (g.p.purrT > 0 || g.of('purrStop').length) { healed++; if (g.of('telegraph').some((e) => g.sim.enemies[e.enemy]!.def.id === 'snagmole')) came++; } }
    expect(healed).toBeGreaterThanOrEqual(8); expect(came / healed).toBeGreaterThanOrEqual(0.7);
  });
  it('looks for him when it loses him, and goes home', () => {
    const g = camp(); g.run(2, {}, () => { g.p.hp = 100; }); g.p.carry(6, 24); g.run(1); expect(g.of('lost').length).toBeGreaterThan(0); expect(g.sim.enemies.some((e) => e.active && e.state === 'search')).toBe(true); g.run(14); expect(g.sim.enemies.filter((e) => e.active).every((e) => ['idle', 'patrol'].includes(e.state))).toBe(true);
  });
  it('is in every fight, a mixture and not a crowd', () => { for (const c of [...MEADOW_CAMPS, ...Object.values(REGIONS).flatMap((r) => r?.camps ?? [])]) { const kinds = new Set(c.spawns.map((s) => s.type)).size; expect(c.spawns.length, c.id).toBeLessThanOrEqual(4); if (c.id !== 'lint') expect(kinds, c.id).toBeGreaterThanOrEqual(2); } });
});

describe('the closing ring', () => {
  it('says press at the moment pressing works, for every blow there is', () => {
    for (const { who, m } of all) {
      if (m.strikes[0]!.shape.kind === 'blast') continue;
      const g = one(who, m.id, reach(who, m)), used = new Set<number>(); let rings = 0;
      g.run(9, () => { const q = closing(g.sim).find((t) => !used.has(t.id) && untilPress(t) <= 0.5); if (!q) return {}; used.add(q.id); rings++; return q.answer === 'parry' ? { parryPressed: true } : q.answer === 'jump' ? { jumpPressed: true } : { dodgePressed: true, moveX: 1 }; }, () => { g.p.hp = 100; return g.e.state === 'chase' && g.of('telegraph').length > 0 && g.e.lands.length === 0; });
      expect(rings, `${who} ${m.id}: rings`).toBeGreaterThan(0); expect(g.of('hurt').length, `${who} ${m.id}`).toBe(0); expect(g.of('parry').every((p) => p.sharp), `${who} ${m.id}: sharp`).toBe(true);
    }
  }, 60000);
  it('is the same ring as the Snuffer\'s', () => { expect(LEAD).toBe(36); expect(PRESS).toEqual({ parry: 4, jump: 10, dodge: 7 }); });
  it('is only there for a blow that would land', () => { const g = one('kettleback', 'shove', 2); g.run(3, {}, () => g.sim.telegraphs.pool.some((t) => t.active && t.left < 0.3)); expect(closing(g.sim).length).toBe(1); g.p.carry(g.p.pos.x + 12, g.p.pos.z); expect(closing(g.sim).length).toBe(0); });
});

describe('controls', () => {
  it('gives parry a button in an old save, and never takes one somebody chose', () => {
    const old = JSON.parse(JSON.stringify(freshSave())); delete old.bindings.parry; old.bindings.spell1.pad = 'Pad4'; let b = parseSave(JSON.stringify(old)).bindings; expect(b.parry).toEqual({ kb: 'Mouse2', pad: 'Pad4' }); expect(b.spell1.pad).toBe('Pad13');
    old.bindings.lift.kb = 'Mouse2'; old.bindings.lock.pad = 'Pad13'; b = parseSave(JSON.stringify(old)).bindings; expect(b.lift.kb).toBe('Mouse2'); expect(b.parry.kb).toBe(''); expect(b.spell1.pad).toBe('Pad4'); expect(b.parry.pad).toBe('');
  });
});
