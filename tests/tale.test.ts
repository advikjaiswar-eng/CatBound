import { describe, expect, it } from 'vitest';
import { Duel, type Act, type DuelEvent } from '../src/duel/duel';
import { SPOT, TALE } from '../src/duel/tale';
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
