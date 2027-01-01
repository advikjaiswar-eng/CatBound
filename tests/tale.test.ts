import { MILD } from '../src/duel/keeper';
import { describe, expect, it } from 'vitest';
import { Duel, type Act, type DuelEvent } from '../src/duel/duel';
import { SPOT, TALE } from '../src/duel/tale';
import { ENTER, type Shot } from '../src/duel/entrance';
import { WEAPON_IDS } from '../src/data/weapons';

const tick = (d: Duel, press: Act[] = [], x = 0, z = 0) => d.tick({ press, x, z } as Parameters<Duel['tick']>[0]);
const start = () => { const d = new Duel(3); d.story = true; d.begin(); return d; };
/** Runs until the phase asked for, or gives up. */
const until = (d: Duel, phase: string, max = 900) => { for (let i = 0; i < max && d.tale!.phase !== phase; i++) tick(d); expect(d.tale!.phase).toBe(phase); };
/** To the last of his health, then one more hit to take. */
const brink = () => { const d = start(); until(d, 'fight'); d.keeper.hp = TALE.at + 1; d.keeper.still = true; d.wick.place(d.keeper.x, d.keeper.z - 1.6, 0); return d; };
const hit = (d: Duel, max = 400) => { for (let i = 0; i < max && !d.result; i++) tick(d, i % 20 === 0 ? ['attack'] : []); };
const pinned = () => { const d = brink(); for (let i = 0; i < 300 && d.tale!.phase === 'fight'; i++) tick(d, i % 20 === 0 ? ['attack'] : []); until(d, 'pin'); return d; };

describe('the first meeting', () => {
  it('is off unless asked for', () => { const d = new Duel(3); d.begin(); expect(d.tale).toBeNull(); });
  it('he falters, says three words and comes on', () => { const d = start(); until(d, 'fight'); const s = d.events.filter((e) => e.type === 'say'); expect(s).toHaveLength(1); expect(s[0]).toMatchObject({ who: 'him', text: 'Leave it out.' }); expect(d.keeper.state).not.toBe('scene'); });
  it('nobody helps before she comes', () => { const d = start(); until(d, 'fight'); d.events.length = 0; for (const t of ['dazzle', 'veil', 'lift'] as const) { tick(d, [t]); for (let i = 0; i < 50; i++) tick(d); } expect(d.events.some((e) => e.type === 'trick')).toBe(false); });
  it('no weapon can finish him before the pin', () => { for (const arm of WEAPON_IDS) { const d = start(); until(d, 'fight'); tick(d, [arm]); expect(d.wick.arm.id).toBe(arm); d.keeper.hp = 1 + TALE.at; d.keeper.still = true; d.wick.place(d.keeper.x, d.keeper.z - 1.6, 0); for (let i = 0; i < 900 && d.tale!.phase === 'fight'; i++) tick(d, i % 20 === 0 ? ['attack'] : []); expect(d.result, arm).toBeNull(); expect(d.tale!.phase, arm).toBe('rush'); expect(d.keeper.hp).toBe(TALE.at); } });
  it('the pin costs no health, cannot be lost, and ignores every button', () => { const d = pinned(), hp = d.wick.hp; for (let i = 0; i < 400 && d.tale!.phase === 'pin'; i++) { tick(d, ['attack', 'dodge', 'parry'], 1, 1); expect(d.wick.state).toBe('scene'); } expect(d.tale!.phase).toBe('blind'); expect(d.wick.hp).toBe(hp); expect(d.result).toBeNull(); expect(d.events.filter((e) => e.type === 'knock')).toHaveLength(3); expect(d.events.filter((e) => e.type === 'save')).toHaveLength(1); });
  it('she saves him, and only the player ends it', () => { const d = pinned(); until(d, 'blind'); for (let i = 0; i < 3600; i++) tick(d); expect(d.result).toBeNull(); expect(d.keeper.state).toBe('scene'); expect(d.wick.state).toBe('move'); d.wick.place(d.keeper.x, d.keeper.z - 1.5, 0); hit(d); expect(d.result).toBe('won'); tick(d); expect(d.tale!.phase).toBe('after'); });
  it('then she speaks, and the lantern waits to be lit', () => {
    const d = pinned(); until(d, 'blind'); for (let i = 0; i < 40; i++) tick(d); d.wick.place(d.keeper.x, d.keeper.z - 1.5, 0); hit(d); d.events.length = 0; for (let i = 0; i < 1200; i++) tick(d); expect(d.events.filter((e) => e.type === 'say')).toMatchObject([{ who: 'moth', text: "Good. You're still in one piece." }]); expect(d.tale!.phase).toBe('after');
    tick(d, ['attack']); for (let i = 0; i < 60; i++) tick(d); expect(d.tale!.phase).toBe('after'); d.wick.place(SPOT.x, SPOT.z, 0); tick(d, ['attack']); expect(d.tale!.phase).toBe('lit'); for (let i = 0; i <= TALE.end + 1; i++) tick(d); expect(d.tale!.done).toBe(true); expect(d.events.filter((e) => e.type === 'lantern')).toHaveLength(1);
  });
  it('after a loss he wakes, and the fight is back inside four seconds', () => { const d = start(); until(d, 'fight'); d.wick.hp = 1; for (let i = 0; i < 4000 && !d.result; i++) tick(d); expect(d.result).toBe('dead'); d.begin(); expect(d.tale!.phase).toBe('wake'); let n = 0; while (d.tale!.phase === 'wake') { tick(d); n++; } expect(n).toBeLessThan(150); expect(d.events.filter((e) => e.type === 'say')).toHaveLength(1); });
  it('he can be caught in the air, by any road to the last of his health, and lands on the floor', () => { for (const a of ['jump', 'heavy', 'thunder', 'star', 'flame', 'mark'] as Act[]) { const d = brink(); d.wick.mana = 100; d.wick.sparks = 3; d.keeper.hp = TALE.at + 1; for (let i = 0; i < 900 && d.tale!.phase === 'fight'; i++) tick(d, i % 40 === 0 ? [a] : i % 40 === (a === 'jump' ? 8 : 30) ? ['attack'] : []); until(d, 'pin'); for (let i = 0; i < 30; i++) tick(d); expect(d.wick.y, a).toBeCloseTo(0, 3); expect(d.wick.state, a).toBe('scene'); until(d, 'blind'); expect(d.result, a).toBeNull(); } });
  it('is the same every time', () => { const go = () => { const d = pinned(); until(d, 'blind'); return JSON.stringify(d.events as DuelEvent[]); }; expect(go()).toBe(go()); });
});

describe('the entrance', () => {
  const film = (story: boolean) => { const d = new Duel(3); d.story = story; d.begin(true); return d; };
  const all = (d: Duel, seen: (d: Duel) => void = () => undefined) => { let n = 0; while (d.entrance && n++ < 2000) { tick(d); seen(d); } return n; };
  it('only plays when it is asked for', () => { const d = new Duel(3); d.story = true; d.begin(); expect(d.entrance).toBeNull(); });
  for (const story of [true, false]) it(`leaves both of them where a ${story ? 'first meeting' : 'plain fight'} starts, unhurt`, () => {
    const d = film(story); expect(all(d)).toBe(ENTER.total); expect([d.wick.x, d.keeper.x, d.keeper.z, d.keeper.y, d.wick.y].map((v) => Math.round(v * 100) / 100 + 0)).toEqual([0, 0, 1.6, 0, 0]); expect(d.wick.z).toBeCloseTo(-2.6, 1); expect(d.wick.hp).toBe(125); expect(d.wick.state).toBe('move'); expect(d.tale?.phase).toBe(story ? 'falter' : undefined); expect(d.keeper.state).toBe(story ? 'scene' : 'stalk'); expect(Math.abs(d.keeper.pose.ba)).toBeLessThan(3);
  });
  it('any press ends it, and the fight is the same one', () => { for (const at of [30, 300, 610, 700, 820]) { const d = film(false); for (let i = 0; i < at; i++) tick(d); tick(d, ['attack']); expect(d.entrance).toBeNull(); expect([d.wick.x, d.wick.z, d.wick.y, d.keeper.x, d.keeper.z, d.keeper.y]).toEqual([0, -2.6, 0, 0, 1.6, 0]); expect(d.wick.state).toBe('move'); for (let i = 0; i < 400; i++) tick(d); expect(d.events.some((e) => e.type === 'wind')).toBe(true); } });
  it('he never goes through the floor, or anywhere all at once', () => { const d = film(true); let far = 0, low = 9; all(d, () => { if (!d.entrance) return; far = Math.max(far, Math.hypot(d.keeper.x - d.keeper.px, d.keeper.y - d.keeper.oy, d.keeper.z - d.keeper.pz)); low = Math.min(low, d.keeper.y); }); expect(far).toBeGreaterThan(0.3); expect(far).toBeLessThan(1.2); expect(low).toBe(0); });
  it('the camera is always above the stone and inside the cliffs', () => { const d = film(true), o = {} as Shot; all(d, () => { if (!d.entrance) return; for (const k of [0, 0.5, 1]) { d.entrance.shot(o, k, d); for (const v of Object.values(o)) expect(Number.isFinite(v)).toBe(true); expect(o.y).toBeGreaterThan(0.2); expect(Math.hypot(o.x, o.z)).toBeLessThan(13); } }); });
  it('puts out all twenty-four, two at a time, and knocks three times and once more', () => { const d = film(true); all(d); expect(d.events.filter((e) => e.type === 'puff')).toHaveLength(12); expect(d.events.filter((e) => e.type === 'knock')).toHaveLength(4); });
});

describe('the same night, in the story', () => {
  const first = (seed = 3) => { const d = new Duel(seed); d.story = true; d.keeper.mild = true; d.begin(); return d; };
  it('uses only the blows that teach something, and no magic', () => {
    const d = first(); until(d, 'fight'); expect(d.keeper.hp).toBe(MILD.hp); d.wick.mana = 100; d.events.length = 0; for (const a of ['purr', 'flame', 'star', 'mark'] as Act[]) tick(d, [a]); expect(d.events.some((e) => e.type === 'cast')).toBe(false);
    const seen = new Set<string>(); for (let i = 0; i < 6000; i++) { d.wick.hp = 125; tick(d); for (const n of d.keeper.mind.past) seen.add(n); } expect([...seen].sort()).toEqual([...MILD.moves].sort());
  });
  it('lets anybody through: even somebody who only ever presses attack', () => {
    for (let seed = 1; seed <= 4; seed++) { const d = first(seed); let lost = 0, i = 0; for (; i < 60 * 90 && d.tale!.phase !== 'pin'; i++) { const w = d.wick, k = d.keeper, h = Math.hypot(k.x - w.x, k.z - w.z) || 1; tick(d, i % 14 === 0 ? ['attack'] : [], h > 1.5 ? (k.x - w.x) / h : 0, h > 1.5 ? (k.z - w.z) / h : 0); if (d.result === 'dead' && d.ended > 60) { lost++; d.begin(); } } expect(d.tale!.phase).toBe('pin'); expect(lost).toBeLessThan(6); }
  });
  it('changes nothing about the fight anywhere else', () => { const d = new Duel(3); d.begin(); expect(d.keeper.hp).toBe(900); expect(d.keeper.slow).toBe(1.6); expect(d.keeper.soft).toBe(1); expect(d.keeper.mind.few).toBeNull(); });
});
