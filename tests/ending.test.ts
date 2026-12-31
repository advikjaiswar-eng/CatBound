import { describe, expect, it } from 'vitest';
import { Duel, type Act } from '../src/duel/duel';
import { END, LIGHTS, PLACE } from '../src/duel/ending';
import type { Shot } from '../src/duel/entrance';
import { WEAPON_IDS } from '../src/data/weapons';

type Who = 'player' | 'nobody' | 'masher';
const won = (arm: (typeof WEAPON_IDS)[number] = 'sword', x = 0, z = 1.6) => { const d = new Duel(3); d.finale = true; d.begin(); d.tick({ press: [arm], x: 0, z: 0 }); d.keeper.still = true; d.keeper.hp = 1; d.keeper.place(x, z, Math.PI); d.wick.place(x, z - 1.3, 0); for (let i = 0; i < 400 && !d.result; i++) d.tick({ press: i % 20 ? [] : ['attack'], x: 0, z: 0 }); expect(d.result).toBe('won'); return d; };
const play = (d: Duel, who: Who, seen: (d: Duel) => void = () => undefined) => {
  let n = 0; while (!d.ending!.done && n++ < 20000) { const E = d.ending!, a = E.asks(d); let press: Act[] = [], x = 0, z = 0;
    if (who === 'masher') press = ['attack', 'parry', 'dodge', 'star', 'purr', 'dazzle', 'jump', 'drink']; else if (who === 'player') press = a === 'parry' ? ['parry'] : a && a !== 'walk' && a !== 'steer' ? ['attack'] : [];
    if (who !== 'nobody' && E.part === 'bell') { x = PLACE.pole.x - d.wick.x; z = PLACE.pole.z - d.wick.z; const h = Math.hypot(x, z) || 1; x /= h; z /= h; } if (who === 'nobody' && E.part === 'bell' && n > 5000) return n;
    d.tick({ press, x, z }); seen(d); } return n;
};
const moments = (d: Duel) => d.events.flatMap((e) => (e.type === 'end' ? [e.what] : []));

describe('how he dies', () => {
  it('only plays when it is asked for, and never in the first meeting', () => { const d = new Duel(3); d.begin(); d.over('won'); expect(d.ending).toBeNull(); const t = new Duel(3); t.finale = t.story = true; t.begin(); t.over('won'); expect(t.ending).toBeNull(); });
  for (const arm of WEAPON_IDS) it(`can be played to the end with the ${arm}`, () => { const d = won(arm); play(d, 'player'); const m = moments(d); expect(d.ending!.parried).toBe(true); expect(m.filter((q) => q === 'bell')).toHaveLength(3); expect(m.filter((q) => q === 'knock')).toHaveLength(3); expect(m.filter((q) => q === 'out')).toHaveLength(12); expect(m.at(-1)).toBe('over'); });
  it('wherever he falls', () => { for (const [x, z] of [[0, 8], [7.5, 1], [-6, -5], [3, 3]] as const) { const d = won('sword', x, z); play(d, 'player'); expect(d.ending!.done).toBe(true); } });
  it('mashing every button does not break it or skip any of it', () => { const d = won(); play(d, 'masher'); expect(moments(d).filter((q) => q === 'bell')).toHaveLength(3); expect(d.wick.hp).toBeGreaterThan(0); expect(d.events.some((e) => e.type === 'trick' || e.type === 'spell')).toBe(false); });
  it('left alone he stops his own blow, and then the bell waits for as long as it takes', () => { const d = won(); const hp = d.wick.hp; play(d, 'nobody'); expect(d.ending!.part).toBe('bell'); expect(d.ending!.parried).toBe(false); expect(moments(d)).toContain('mercy'); expect(d.wick.hp).toBe(hp); });
  it('nobody says a word', () => { const d = won(); play(d, 'player'); expect(d.events.some((e) => e.type === 'say')).toBe(false); });
  it('the camera is always above the stone and looking at something', () => { for (const who of ['player', 'nobody'] as Who[]) { const d = won(), o = {} as Shot; play(d, who, () => { for (const k of [0, 0.5, 1]) { d.ending!.shot(o, k, d); for (const v of Object.values(o)) expect(Number.isFinite(v)).toBe(true); expect(o.y).toBeGreaterThan(0.2); expect(Math.hypot(o.ax - o.x, o.ay - o.y, o.az - o.z)).toBeGreaterThan(0.3); } }); } });
  it('every light can be reached by somebody steering for it', () => { const d = won(); const go = (E: NonNullable<Duel['ending']>) => { const l = LIGHTS.find((q) => q.s > E.f / END.flight); return l ? { x: Math.max(-1, Math.min(1, (l.x - E.ox) * 3)), z: Math.max(-1, Math.min(1, (l.y - E.oy) * 3)) } : { x: 0, z: 0 }; }; for (let n = 0; n < 9000 && !d.ending!.done; n++) { const E = d.ending!, a = E.asks(d); let v = { x: 0, z: 0 }; if (E.part === 'flight') v = go(E); else if (a === 'walk') { const x = PLACE.pole.x - d.wick.x, z = PLACE.pole.z - d.wick.z, h = Math.hypot(x, z); v = { x: x / h, z: z / h }; } d.tick({ press: a === 'parry' ? ['parry'] : a && a !== 'walk' && a !== 'steer' ? ['attack'] : [], ...v }); } expect(d.ending!.count).toBe(LIGHTS.length); });
  it('skips from any part of it, and a new fight is a whole one', () => { for (const at of [5, 160, 290, 340, 600, 900, 1200, 1700, 2200]) { const d = won(); let n = 0; play(d, 'player', () => { if (++n === at) d.ending!.skip(d); }); expect(d.ending!.skipped).toBe(true); d.begin(); expect(d.ending).toBeNull(); expect(d.keeper.hp).toBeGreaterThan(100); expect(d.keeper.fixed).toBe(false); expect(d.keeper.state).toBe('stalk'); expect(d.wick.state).toBe('move'); } });
  it('is the same every time', () => { const go = () => { const d = won(); play(d, 'player'); return JSON.stringify(d.events); }; expect(go()).toBe(go()); });
});
