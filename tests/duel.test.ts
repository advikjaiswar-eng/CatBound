import { describe, expect, it } from 'vitest';
import { angleDelta } from '../src/core/math';
import { Director, HELD, SHARE, TRIO } from '../src/duel/director';
import { Beat, Duel, type Act, type Cmd, type DuelEvent } from '../src/duel/duel';
import { ALL, KEEPER, MOVES, ringAt, type Name } from '../src/duel/keeper';
import { CHANNELS } from '../src/duel/pose';
import { BINDS, JOBS, mend } from '../src/duel/hands';
import { EFFECT, MANA, POWER_IDS, POWERS, TRICKS } from '../src/duel/powers';
import { LIGHT, READY, WICK } from '../src/duel/wick';
import type { WeaponId } from '../src/data/weapons';
import { BOTS, fight, player, type Fight } from '../tools/bots/minds';

type Ev = DuelEvent & { t: number };
const run = (d: Duel, n: number, f: (k: number) => Partial<Cmd> | void = () => {}, log: Ev[] = []) => { for (let k = 0; k < n; k++) { d.tick({ x: 0, z: 0, press: [], ...(f(k) ?? {}) }); for (const e of d.events) log.push({ ...e, t: d.t }); d.events.length = 0; } return log; };
const of = <T extends DuelEvent['type']>(l: Ev[], t: T) => l.filter((e) => e.type === t) as (Extract<DuelEvent, { type: T }> & { t: number })[];
/** Wick stands `far` away; the keeper waits to be told. At the speed his moves are written in, so the frames below are the brief's. */
const ready = (far = 2.6) => { const d = new Duel(3); d.keeper.still = true; d.keeper.slow = 1; d.keeper.place(0, 0, Math.PI); d.wick.place(0, -far, 0); run(d, 3); d.events.length = 0; return d; };
const strike = (d: Duel, a: Name) => d.keeper.strike(d, a);
/** Presses on these frames of his move. `run` counts from 0 and his move from 1. */
const at = (o: Record<number, Act>) => (k: number): Partial<Cmd> => (o[k + 1] ? { press: [o[k + 1]!] } : {});
const PARRIED = ALL.filter((m) => m.blows.every((b) => b.answer === 'parry'));

describe('his nine moves', () => {
  // The frames in the brief.
  const WANT: Record<Name, number[]> = { Knock: [34], 'False Knock': [58], 'Two-Step': [30, 48], 'Long Walk': [30, 46, 62, 88], 'Low Sweep': [40], Shoulder: [28], Snuff: [52], 'Bell Drop': [56], Swat: [28] };
  for (const m of ALL) for (const far of [m.range[0], m.range[2], m.range[1]]) it(`${m.name} from ${far} m lands on ${WANT[m.name].join(', ')}`, () => {
    const d = ready(Math.max(1, far)); d.wick.hp = 1e4; strike(d, m.name); const l = of(run(d, m.total + 5), 'blow').filter((e) => !e.ring); expect(l.map((e) => e.t - 3)).toEqual(WANT[m.name]); expect(l.every((e) => e.ruling === 'hit')).toBe(true);
  });
  it('28 frames or more before a first hit, 14 or more between hits, and 50 or more to answer a finisher in', () => {
    for (const m of ALL) { expect(m.blows[0]!.f).toBeGreaterThanOrEqual(28); m.blows.slice(1).forEach((b, i) => expect(b.f - m.blows[i]!.f).toBeGreaterThanOrEqual(14)); if (m.roles.includes('finisher')) expect(m.total - m.blows.at(-1)!.f).toBeGreaterThanOrEqual(50); }
  });
  it('stop turning 8 frames before contact', () => { for (const m of ALL) { const d = ready(2), b = m.blows[0]!; strike(d, m.name); run(d, b.f - 8); const y = d.keeper.yaw; d.wick.place(2, 0, 0); run(d, 7); expect([m.name, d.keeper.yaw]).toEqual([m.name, y]); } });
  it('False Knock is a Knock until the frame a Knock would fall', () => { const a = ready(), b = ready(); strike(a, 'Knock'); strike(b, 'False Knock'); for (let f = 1; f <= 25; f++) { run(a, 1); run(b, 1); for (const c of CHANNELS) expect(Math.abs(a.keeper.pose[c] - b.keeper.pose[c])).toBeLessThan(1e-9); } });
  it('Low Sweep is jumped and not parried', () => { for (const [press, want] of [[{ 38: 'parry' }, 'hit'], [{ 28: 'jump' }, 'jumped'], [{ 5: 'jump' }, 'hit']] as const) { const d = ready(2.3); strike(d, 'Low Sweep'); expect(of(run(d, 60, at(press)), 'blow')[0]?.ruling).toBe(want); } });
  it('Snuff cannot be parried, takes every Spark, and is dodged', () => {
    const a = ready(2.2); a.wick.sparks = 2.5; strike(a, 'Snuff'); const b = of(run(a, 60, at({ 49: 'parry' })), 'blow')[0]!; expect([b.ruling, b.stole, a.wick.sparks]).toEqual(['hit', 2.5, 0]);
    const c = ready(2.2); c.wick.sparks = 2; strike(c, 'Snuff'); const l = of(run(c, 60, (k) => (k + 1 === 46 ? { press: ['dodge'], x: 1 } : {})), 'blow'); expect(l.every((e) => e.ruling === 'dodged')).toBe(true); expect(c.wick.sparks).toBe(2);
  });
  it('Bell Drop: out from under it, then over the wave', () => {
    const go = (jump: number) => { const d = ready(3); strike(d, 'Bell Drop'); return of(run(d, 150, (k) => (k + 1 === 50 ? { press: ['dodge'], z: -1 } : k + 1 === jump ? { press: ['jump'] } : {})), 'blow').filter((e) => e.ring); };
    const hit = go(999)[0]!; expect(hit.ruling).toBe('hit'); expect(go(hit.t - 3 - 13)[0]!.ruling).toBe('jumped'); for (let k = 1; k < 90; k++) expect(ringAt(k)).toBeGreaterThan(ringAt(k - 1));
  });
  it('Swat throws Wick back even off a parry', () => { const d = ready(1.8); strike(d, 'Swat'); run(d, 45, at({ 26: 'parry' })); expect(d.wick.hp).toBe(WICK.hp); expect(Math.hypot(d.wick.x - d.keeper.x, d.wick.z - d.keeper.z)).toBeGreaterThan(3); });
  it('cannot reach someone who stood well back', () => { const d = ready(6.4); strike(d, 'Knock'); expect(of(run(d, 90), 'blow')).toHaveLength(0); });
});

describe('the parry', () => {
  /** Pressed this many frames before a Knock lands. */
  const press = (early: number, setup: (d: Duel) => void = () => {}) => { const d = ready(); setup(d); strike(d, 'Knock'); const l = run(d, 45, at({ [34 - early]: 'parry' })); return { d, b: of(l, 'blow')[0]!, l }; };
  it('sharp for 0 to 7 frames, clean for 8 to 13, Guard to 24, and nothing before that', () => { for (let e = 0; e <= 33; e++) { const { b } = press(e); expect([e, b.ruling]).toEqual([e, e <= 7 ? 'sharp' : e <= 13 ? 'clean' : e <= 24 ? 'guard' : 'hit']); expect(b.early).toBe(e); } });
  it('pays one Spark and 14 Scorch for sharp, half and 6 for clean, and costs nothing', () => { const s = press(3).d, c = press(10).d; expect([s.wick.sparks, s.keeper.scorch, s.wick.hp]).toEqual([1, 14, WICK.hp]); expect([c.wick.sparks, c.keeper.scorch, c.wick.hp]).toEqual([0.5, 6, WICK.hp]); });
  it('never holds more than 3 Sparks', () => { expect(press(3, (d) => { d.wick.sparks = 3; }).d.wick.sparks).toBe(3); });
  it('Guard costs half, and the half comes back', () => { const g = press(15); expect(g.d.wick.hp).toBe(WICK.hp - 12.5); run(g.d, 240); expect(g.d.wick.hp).toBeCloseTo(WICK.hp, 5); });
  it('Guard only covers a first try', () => { const { b } = press(15, (d) => { run(d, 1, () => ({ press: ['parry'] })); run(d, 30); }); expect(b.ruling).toBe('hit'); });
  it('lets you act on the very next frame', () => { const d = ready(); strike(d, 'Knock'); const l = run(d, 60, at({ 31: 'parry', 35: 'attack' })), b = of(l, 'blow')[0]!; expect(b.ruling).toBe('sharp'); expect(of(l, 'swing')[0]!.t - b.t).toBe(1); });
  it('starts its clock on the frame the sword comes up, not on the press', () => {
    const d = ready(7); run(d, 1, () => ({ press: ['attack'] })); run(d, LIGHT[0]!.on[0] - 2); const was = d.wick.raised; run(d, 1, () => ({ press: ['parry'] })); expect(d.wick.state).toBe('attack'); expect(d.wick.raised).toBe(was);
    for (let k = 0; k < 12 && d.wick.state !== 'parry'; k++) run(d, 1); expect(d.wick.state).toBe('parry'); expect(d.wick.raised).toBe(d.t);
  });
  it('a press still waiting its turn never turns a blow', () => {
    // A miss, then a second press during its 22 frames of recovery, with the blow landing before the sword is free.
    for (let gap = 1; gap <= 6; gap++) { const d = ready(); strike(d, 'Knock'); const l = run(d, 45, at({ 14: 'parry', [34 - gap]: 'parry' })), b = of(l, 'blow')[0]!; const up = 34 - gap >= 14 + WICK.parry.recover + 1; expect([gap, b.ruling]).toEqual([gap, up ? 'sharp' : b.ruling === 'guard' ? 'guard' : 'hit']); expect(b.ruling).not.toBe('sharp'); }
  });
  it('takes 22 frames to recover from a miss', () => { const d = ready(8); const l = run(d, 30, (k) => ({ press: k === 0 || k > 5 ? ['parry'] : [] })), p = of(l, 'parry'); expect(p[1]!.t - p[0]!.t).toBe(22); });
  it('shrinks to 7 and then 4 for trying again, and time or a success opens it', () => {
    const d = ready(8), go = () => { run(d, 1, () => ({ press: ['parry'] })); const w = d.wick.window; run(d, 24); return w; }; expect([go(), go(), go(), go()]).toEqual([13, 7, 4, 4]); run(d, 60); expect(go()).toBe(13);
    const e = ready(); e.wick.tier = 0; run(e, 1, () => ({ press: ['parry'] })); run(e, 12); strike(e, 'Knock'); const l = run(e, 45, at({ 33: 'parry' })); expect(of(l, 'blow')[0]!.ruling).toBe('sharp'); expect(e.wick.window).toBe(13);
  });
  it('does not count it as a miss if the blow was judged right and fell short', () => { for (const [e, miss] of [[4, 0], [13, 0], [16, 1]] as const) { const d = ready(5.6); strike(d, 'Knock'); const l = run(d, 60, at({ [34 - e]: 'parry' })); expect([e, of(l, 'blow').length, of(l, 'miss').length]).toEqual([e, 0, miss]); expect(d.wick.sparks).toBe(0); } });
  it('works 100 degrees to each side and not behind', () => { for (const [deg, want] of [[0, 'sharp'], [95, 'sharp'], [-95, 'sharp'], [110, 'hit'], [180, 'hit']] as const) { const d = ready(); d.wick.lock = false; d.wick.yaw = (deg * Math.PI) / 180; strike(d, 'Knock'); expect([deg, of(run(d, 40, at({ 30: 'parry' })), 'blow')[0]!.ruling]).toEqual([deg, want]); } });
  it('says how late a late press was, and does not count it as another miss', () => { const d = ready(); strike(d, 'Knock'); const l = run(d, 60, at({ 37: 'parry' })); expect(of(l, 'late')[0]!.by).toBe(3); expect(of(l, 'miss')).toHaveLength(0); });
  it('turns every hit of every move that can be parried', () => { for (const m of PARRIED) { const d = ready(m.range[2]); strike(d, m.name); const l = of(run(d, m.total, at(Object.fromEntries(m.blows.map((b) => [b.f - 3, 'parry'])))), 'blow'); expect([m.name, l.map((e) => e.ruling)]).toEqual([m.name, m.blows.map(() => 'sharp')]); } });
  it('a sharp parry on the last hit throws him off for longer than any other opening', () => { const a = press(3).d, b = press(8).d; expect(a.keeper.state).toBe('reel'); expect(b.keeper.state).toBe('attack'); const left = (d: Duel) => { let n = 0; while (d.keeper.open && n < 200) { run(d, 1); n++; } return n; }; expect(left(a)).toBeGreaterThan(left(b)); });
  it('gives the same answer at 30, 60 and 144 frames a second, with any timing offset', () => {
    const go = (fps: number, ms: number, lead: number) => { const d = ready(), log: Ev[] = [], beat = new Beat((p, ago) => run(d, 1, () => ({ press: p, ago }), log)); beat.lead = lead; d.grace = beat.grace; beat.advance(1000); strike(d, 'Knock'); let sent = false; for (let k = 1; k * (1000 / fps) < 900; k++) { const now = 1000 + (k * 1000) / fps; if (!sent && 1000 + ms <= now) { beat.press('parry', 1000 + ms); sent = true; } beat.advance(now); } const b = of(log, 'blow')[0]!; return `${b.ruling} ${b.early}`; };
    const seen = new Set<string>(); for (const lead of [0, 60, -60, 25]) for (let ms = 100; ms < 560; ms += 7) { const a = go(60, ms, lead); seen.add(a.split(' ')[0]!); expect([lead, ms, go(30, ms, lead), go(144, ms, lead)]).toEqual([lead, ms, a, a]); }
    expect(seen).toEqual(new Set(['hit', 'guard', 'clean', 'sharp']));
    // Somebody whose screen is 50 ms behind presses 50 ms late, and the setting gives them the same parry as anybody else.
    for (const ms of [440, 480, 520, 555]) expect(go(60, ms + 50, 50)).toBe(go(60, ms, 0));
  });
});

describe('answers', () => {
  it('starts every action on the next tick', () => { for (const a of ['attack', 'parry', 'dodge', 'jump'] as Act[]) { const d = ready(); const before = { ...d.wick.pose }; run(d, 1, () => ({ press: [a] })); expect(d.wick.state).toBe(a); const m = Math.max(...CHANNELS.map((c) => Math.abs(d.wick.pose[c] - before[c]))); expect(m).toBeGreaterThan(0.15); } });
  it('dodges through a blow on frames 3 to 13 only', () => { for (let e = 0; e <= 16; e++) { const d = ready(1.2); strike(d, 'Knock'); const l = run(d, 40, (k) => (k === 33 - e ? { press: ['dodge'], z: 1 } : {})), b = of(l, 'blow')[0]; const f = e + 1; if (b) expect([f, b.ruling]).toEqual([f, f >= 3 && f <= 13 ? 'dodged' : 'hit']); } });
  it('keeps only the newest press', () => { const d = ready(); run(d, 8, (k) => (k === 0 ? { press: ['attack'] } : k === 6 ? { press: ['dodge'] } : k === 7 ? { press: ['parry'] } : {})); run(d, 7); expect(d.wick.state).toBe('parry'); });
  it('never cancels the frames that cut, and cancels all the others', () => { for (const [n, m] of LIGHT.entries()) for (let f = 1; f < m.total - 1; f++) { const d = ready(6); d.wick.n = n; (d.wick as unknown as { next: number; until: number }).next = n; (d.wick as unknown as { until: number }).until = 1e9; run(d, f, (k) => (k === 0 ? { press: ['attack'] } : {})); expect(d.wick.n).toBe(n); run(d, 1, () => ({ press: ['parry'] })); const busy = f + 1 >= m.on[0] && f + 1 <= m.on[1]; expect([n, f, d.wick.state]).toEqual([n, f, busy ? 'attack' : 'parry']); } });
  it('holds only the two who are hit, and never his rhythm', () => { const a = ready(2), b = ready(2); strike(a, 'Two-Step'); strike(b, 'Two-Step'); const parry = (k: number) => ([26, 44].includes(k) ? { press: ['parry'] as Act[] } : {}); const x = of(run(a, 60, parry), 'blow'), y = of(run(b, 60, (k) => (k === 2 ? { press: ['attack'] } : parry(k))), 'blow'); expect(y.map((e) => [e.t, e.ruling])).toEqual(x.map((e) => [e.t, e.ruling])); });
  it('deals 8, 8 and 12 in an opening, 40% in a wind-up, less against his guard, and only where the blade is', () => {
    const cuts = (d: Duel, from: number, n: number) => of(run(d, n, (k) => (k >= from ? { press: ['attack'] } : {})), 'cut').map((e) => e.damage);
    const a = ready(2); strike(a, 'Knock'); run(a, 34, at({ 31: 'parry' })); expect(cuts(a, 24, 80).slice(0, 3)).toEqual([8, 8, 12]);
    const b = ready(2); strike(b, 'False Knock'); expect(cuts(b, 0, 20)[0]).toBe(3.2); expect(cuts(ready(2), 0, 20)[0]).toBe(1.2);
    expect(of(run(ready(3.6), 40, (k) => (k === 0 ? { press: ['attack'] } : {})), 'cut')).toHaveLength(0);
  });
  it('leaves the floor on the frame Space is pressed', () => { const d = ready(8); run(d, 1, () => ({ press: ['jump'] })); expect(d.wick.y).toBeGreaterThan(0.1); expect(d.wick.pose.py).toBeGreaterThan(READY.py - 0.02); run(d, 3); expect(d.wick.y).toBeGreaterThan(WICK.jump.clear); });
  it('jumps clear for long enough to matter, and a jump is not a way out of a high blow', () => { const d = ready(8); let up = 0, top = 0; run(d, 1, () => ({ press: ['jump'] })); for (let k = 0; k < 40; k++) { run(d, 1); top = Math.max(top, d.wick.y); if (d.wick.y >= WICK.jump.clear) up++; } expect(up).toBeGreaterThanOrEqual(14); expect(top).toBeGreaterThan(0.9); expect(d.wick.y).toBe(0); const e = ready(); strike(e, 'Knock'); expect(of(run(e, 45, at({ 22: 'jump' })), 'blow')[0]!.ruling).toBe('hit'); });
  it('scorch heals if he is left alone for 3 seconds', () => { const d = ready(7); d.keeper.scorch = 20; d.keeper.scorchT = 0; run(d, 178); expect(d.keeper.scorch).toBe(20); run(d, 100); expect(d.keeper.scorch).toBeLessThan(1); });
  it('turns no more than 60 degrees for a swing', () => { const d = ready(2); d.wick.yaw = Math.PI; run(d, 12, (k) => (k === 0 ? { press: ['attack'] } : {})); expect(Math.abs(angleDelta(Math.PI, d.wick.yaw))).toBeLessThanOrEqual(WICK.turnMax + 1e-6); });
});

const ARMS: WeaponId[] = ['sword', 'claws', 'hammer', 'staff'];
/** With this in his paws. */
const armed = (arm: WeaponId, far = 2.6) => { const d = ready(far); run(d, 2, (k) => (k ? {} : { press: [arm] })); d.events.length = 0; expect(d.wick.arm.id).toBe(arm); return d; };
describe('the four weapons', () => {
  it('all parry alike: the same frames, the same pay, whatever he holds', () => {
    for (let e = 0; e <= 26; e++) { const got = ARMS.map((arm) => { const d = armed(arm); strike(d, 'Knock'); const b = of(run(d, 45, at({ [34 - e]: 'parry' })), 'blow')[0]!; return [b.ruling, b.early, b.damage, d.wick.sparks, d.keeper.scorch]; }); for (const g of got) expect([e, ...g]).toEqual([e, ...got[0]!]); expect(got[0]![0]).toBe(e <= 7 ? 'sharp' : e <= 13 ? 'clean' : e <= 24 ? 'guard' : 'hit'); }
  });
  it('all turn every hit of every move that can be parried', () => { for (const arm of ARMS) for (const m of PARRIED) { const d = armed(arm, m.range[2]); strike(d, m.name); const l = of(run(d, m.total, at(Object.fromEntries(m.blows.map((b) => [b.f - 3, 'parry'])))), 'blow'); expect([arm, m.name, l.map((e) => e.ruling)]).toEqual([arm, m.name, m.blows.map(() => 'sharp')]); } });
  it('all hold a parry back, and all can do all four things after a sharp one', () => {
    for (const arm of ARMS) {
      const h = armed(arm); strike(h, 'Knock'); expect([arm, of(run(h, 45, (k) => (k < 30 ? { press: k ? [] : ['parry'], hold: ['parry'] } : {})), 'blow')[0]!.loosed]).toEqual([arm, true]);
      for (const [act, want] of [['attack', 'riposte'], ['jump', 'vault'], ['dodge', 'slip']] as const) { const d = armed(arm); strike(d, 'Knock'); const l = run(d, 70, at({ 31: 'parry', 38: act })); expect([arm, act, of(l, 'slip').length ? 'slip' : of(l, 'swing')[0]?.kind]).toEqual([arm, act, want]); if (act !== 'dodge') expect(of(l, 'cut').length).toBeGreaterThan(0); }
    }
  });
  it('all let go of a swing for a parry, except on the frames that cut', () => { for (const arm of ARMS) { const n = armed(arm, 6).wick.arm.light[0]!; for (let f = 1; f < n.total - 1; f++) { const d = armed(arm, 6); run(d, f, (k) => (k ? {} : { press: ['attack'] })); run(d, 1, () => ({ press: ['parry'] })); const busy = f + 1 >= n.on[0] && f + 1 <= n.on[1]; expect([arm, f, d.wick.state]).toEqual([arm, f, busy ? 'attack' : 'parry']); } } });
  it('none has more than 3 cutting frames in a row', () => { for (const arm of ARMS) { const a = armed(arm).wick.arm; for (const m of [...a.light, ...Object.values(a.more)]) for (const h of m.hits) expect(h.on[1] - h.on[0] + 1).toBeLessThanOrEqual(3); } });
  it('each reaches him with every one of its three', () => { for (const arm of ARMS) { const d = armed(arm, arm === 'staff' ? 4.5 : 1.8); const l = of(run(d, 170, () => (d.wick.n === 2 && d.wick.state === 'attack' ? {} : { press: ['attack'] })), 'cut'); expect([arm, new Set(l.map((e) => e.n)).size]).toEqual([arm, 3]); } });
  it('changing hands never eats a parry or stops a swing halfway', () => { const d = armed('sword', 2); run(d, 1, () => ({ press: ['attack'] })); run(d, 6, () => ({ press: ['hammer'] })); expect(d.wick.arm.id).toBe('sword'); run(d, 40); expect(d.wick.arm.id).toBe('hammer'); const e = ready(); strike(e, 'Knock'); const l = run(e, 45, at({ 30: 'claws', 31: 'parry' })); expect(of(l, 'blow')[0]!.ruling).toBe('sharp'); });
});

describe('healing', () => {
  it('a cup puts back 40 in 36 frames, and there are five', () => { const d = ready(8); d.wick.hp = 10; const l = run(d, 140, () => ({ press: ['drink'] })); expect(of(l, 'gulp').map((e) => e.heal)).toEqual([40, 40, 35]); expect(d.wick.cups).toBe(WICK.drink.cups - 3); expect(of(l, 'fail').some((e) => e.why === 'full')).toBe(true); d.wick.hp = 1; d.wick.cups = 0; expect(of(run(d, 5, at({ 1: 'drink' })), 'fail')[0]!.why).toBe('empty'); expect(of(l, 'drink')[1]!.t - of(l, 'drink')[0]!.t).toBeGreaterThanOrEqual(WICK.drink.total - 1); });
  it('a hit before he has swallowed costs the health and not the cup', () => { const d = ready(); d.wick.hp = 60; strike(d, 'Knock'); run(d, 60, at({ 12: 'drink' })); expect(d.wick.cups).toBe(WICK.drink.cups); expect(d.wick.hp).toBeLessThan(60); });
  it('he comes for you when you drink in front of him', () => { const d = ready(2.6); d.wick.hp = 60; d.keeper.still = false; d.keeper.wait = 500; const l = run(d, 60, at({ 1: 'drink' })); expect(of(l, 'wind')[0]!.t - of(l, 'drink')[0]!.t).toBeLessThan(40); });
  it('Healing Purr puts back what it says while he moves and parries, and through a hit', () => {
    const d = ready(8); d.wick.hp = 20; d.wick.mana = 100; run(d, POWERS.purr.cast + EFFECT.purr.time + 5, (k) => (k ? { x: 0.3 } : { press: ['purr'] })); expect(d.wick.hp).toBeCloseTo(20 + EFFECT.purr.heal, 5); expect(d.wick.mana).toBe(100 - POWERS.purr.mana);
    const p = ready(); p.wick.hp = 30; p.wick.mana = 100; run(p, 40, at({ 1: 'purr' })); strike(p, 'Knock'); run(p, 45, at({ 31: 'parry' })); expect(p.wick.purr).toBeGreaterThan(0); expect(p.wick.hp).toBeGreaterThan(30);
    const h = ready(); h.wick.hp = 90; h.wick.mana = 100; run(h, 40, at({ 1: 'purr' })); strike(h, 'Knock'); const l = run(h, 45); expect(of(l, 'blow')[0]!.ruling).toBe('hit'); expect(h.wick.purr).toBeGreaterThan(0);
  });
});

describe('spells and tricks', () => {
  it('each one costs its mana, waits its turn, and every one but the purr hurts him', () => {
    for (const id of POWER_IDS) { const d = ready(2.4); d.wick.hp = 20; d.wick.mana = 100; const hp = d.keeper.hp, l = run(d, 200, at({ 1: id, 90: id })); expect([id, 100 - d.wick.mana]).toEqual([id, POWERS[id].mana]); expect([id, of(l, 'spell').length]).toEqual([id, 1]); expect(of(l, 'fail')[0]!.why).toBe('wait'); expect([id, d.keeper.hp < hp]).toEqual([id, id !== 'purr']); }
    const d = ready(); d.wick.mana = 5; expect(of(run(d, 10, at({ 1: 'flame' })), 'fail')[0]!.why).toBe('mana');
  });
  it('hits fill the mana', () => { const d = ready(2); d.wick.mana = 0; strike(d, 'Knock'); run(d, 90, (k) => (k === 30 ? { press: ['parry'] } : k > 58 ? { press: ['attack'] } : {})); expect(d.wick.mana).toBeGreaterThan(0); expect(MANA.gain).toBeLessThan(1); });
  it('frost never stops him in the middle of a string, and freezes him when he stops', () => { const d = ready(2.2); d.wick.mana = 100; strike(d, 'Two-Step'); const l = run(d, 200, at({ 1: 'frost', 27: 'parry', 45: 'parry' })); expect(of(l, 'blow')).toHaveLength(2); expect(of(l, 'held')[0]!.why).toBe('ice'); expect(of(l, 'held')[0]!.t).toBeGreaterThan(of(l, 'blow')[1]!.t); });
  it('a heavy blow on ice breaks it, for more', () => { const go = (ice: boolean) => { const d = ready(2.2); d.wick.mana = 100; const l = run(d, 90, (k) => (ice && k === 0 ? { press: ['frost'] } : k === 30 ? { press: ['heavy'] } : {})); return { hurt: of(l, 'cut')[0]!.damage, free: of(l, 'free')[0] }; }; const a = go(true), b = go(false); expect(a.free!.shattered).toBe(true); expect(a.hurt).toBeGreaterThan(b.hurt * 2); });
  it('fire and wind together make more of both', () => { const d = ready(2.4); d.wick.mana = 100; run(d, 60, at({ 1: 'flame', 34: 'gale' })); expect(d.storm!.fire).toBe(true); });
  it('Dazzle stops a blow that is already coming, the dust cat takes one, and Lift trips him', () => {
    for (const [t, why] of [['dazzle', 'dust'], ['lift', 'trip']] as const) { const d = ready(); strike(d, 'Knock'); const l = run(d, 60, at({ 20: t })); expect(of(l, 'blow')).toHaveLength(0); expect(of(l, 'held')[0]!.why).toBe(why); expect(d.wick.cool[t]).toBeGreaterThan(TRICKS[t].cooldown - 60); }
    const v = ready(); strike(v, 'Knock'); const l = run(v, 60, (k) => (k === 3 ? { press: ['veil'] } : k === 8 ? { press: ['dodge'], x: 1 } : {})); expect(of(l, 'decoy')).toHaveLength(1); expect(v.wick.hp).toBe(WICK.hp);
  });
});

describe('the wax mark', () => {
  it('spends whole Sparks, and the next sharp parry turns the Scorch into harm, with 40 for each Spark', () => {
    const d = ready(3.2); d.wick.sparks = 2.5; d.keeper.scorch = 30; run(d, 60, at({ 1: 'mark' })); expect(d.wick.sparks).toBe(0.5); expect(d.keeper.marked).toBeGreaterThan(0); d.wick.place(0, -2.6, 0); d.keeper.place(0, 0, Math.PI);
    const hp = d.keeper.hp; strike(d, 'Knock'); const l = run(d, 40, at({ 31: 'parry' })); expect(of(l, 'pop')[0]!.damage).toBe(30 + 14 + 80); expect(d.keeper.hp).toBe(hp - 124); expect(d.keeper.scorch).toBe(0); expect(d.keeper.marked).toBe(0);
  });
  it('a clean parry leaves it where it is, and it goes after 4 seconds', () => { const d = ready(); d.keeper.waxed(d, 1); strike(d, 'Knock'); expect(of(run(d, 40, at({ 26: 'parry' })), 'pop')).toHaveLength(0); expect(d.keeper.marked).toBeGreaterThan(0); run(d, 240); expect(d.keeper.marked).toBe(0); });
  it('needs a Spark', () => { expect(of(run(ready(), 5, at({ 1: 'mark' })), 'fail')[0]!.why).toBe('sparks'); });
});

describe('controls', () => {
  it('has a key and a place on the pad for everything, and no key does two things', () => { const all = Object.values(BINDS).flat().filter(Boolean); expect(new Set(all).size).toBe(all.length); for (const [j] of JOBS) { expect([j, !!BINDS[j][0]]).toEqual([j, true]); expect([j, BINDS[j].length]).toEqual([j, 3]); } });
  it('keeps what somebody had already changed, and gives new controls only keys that are free', () => {
    const b = mend({ attack: ['KeyE', '', 'Pad2'], parry: ['Digit1', 'KeyF', 'Pad4'], retry: ['KeyR', '', 'Pad3'], forward: ['KeyW', 'ArrowUp', 'Pad12'] }, 1); expect(b.attack[0]).toBe('KeyE'); expect(b.parry[0]).toBe('Digit1'); expect(b.purr).not.toContain('Digit1'); expect(b.heavy).not.toContain('KeyE'); expect(b.retry[2]).toBe(BINDS.retry[2]); const all = Object.values(b).flat().filter(Boolean); expect(new Set(all).size).toBe(all.length); expect(mend(undefined, 1)).toEqual(BINDS);
  });
  it('a parry held and let go keeps the time of the release, at 30, 60 and 144 frames a second', () => {
    const go = (fps: number, up: number, lead: number) => { const d = ready(), log: Ev[] = [], beat = new Beat((p, ago, hold) => run(d, 1, () => ({ press: p, ago, hold: [...hold] }), log)); beat.lead = lead; d.grace = beat.grace; beat.advance(1000); strike(d, 'Knock'); let a = false, b = false; for (let k = 1; k * (1000 / fps) < 900; k++) { const now = 1000 + (k * 1000) / fps; if (!a && now >= 1020) { beat.press('parry', 1020); a = true; } if (!b && now >= 1000 + up) { beat.release('parry', 1000 + up); b = true; } beat.advance(now); } const e = of(log, 'blow')[0]!; return `${e.ruling} ${e.early} ${e.loosed}`; };
    const seen = new Set<string>(); for (const lead of [0, 50]) for (let up = 430; up < 600; up += 9) { const s = go(60, up, lead); seen.add(s.split(' ')[0]!); expect([lead, up, go(30, up, lead), go(144, up, lead)]).toEqual([lead, up, s, s]); } expect(seen.has('sharp')).toBe(true); expect(seen.has('hit')).toBe(true);
  });
});

describe('at the speed he really fights', () => {
  const S = KEEPER.slow, slow = (far: number) => { const d = ready(far); d.keeper.slow = S; return d; }, f = (n: number) => Math.round(n * S);
  it('is slower than the moves are written', () => { expect(S).toBeGreaterThan(1.2); expect(new Duel(1).keeper.slow).toBe(S); });
  for (const m of ALL) { const S = m.name === 'Swat' ? KEEPER.swat : KEEPER.slow, f = (n: number) => Math.round(n * S); it(`${m.name} still lands from every distance, on the frame it says, and can still be answered`, () => {
    for (const far of [Math.max(1, m.range[0]), m.range[2], m.range[1]]) {
      const d = slow(far); d.wick.hp = 1e4; strike(d, m.name); expect([far, of(run(d, f(m.total) + 5), 'blow').filter((e) => !e.ring).map((e) => e.t - 3)]).toEqual([far, m.blows.map((b) => f(b.f))]);
      if (m.blows.every((b) => b.answer === 'parry')) { const p = slow(far); strike(p, m.name); expect([far, of(run(p, f(m.total), at(Object.fromEntries(m.blows.map((b) => [f(b.f) - 3, 'parry'])))), 'blow').map((e) => e.ruling)]).toEqual([far, m.blows.map(() => 'sharp')]); }
    }
  }); }
  it('gives nothing away early: the two Knocks rise the same', () => { const a = slow(2.5), b = slow(2.5); strike(a, 'Knock'); strike(b, 'False Knock'); for (let k = 0; k < f(24); k++) { run(a, 1); run(b, 1); expect(a.keeper.pose).toEqual(b.keeper.pose); } });
});

it('gives the wheel to the abilities, even for somebody who saved the old controls', () => {
  expect([BINDS.next[0], BINDS.prev[0], BINDS.use[0]]).toEqual(['WheelDown', 'WheelUp', 'Mouse1']); const old = structuredClone(BINDS) as Partial<typeof BINDS>; old.swap = ['Tab', 'WheelDown', 'Pad10']; old.lock = ['KeyQ', 'Mouse1', 'Pad11']; delete old.next; delete old.prev; delete old.use;
  const b = mend(old, 2); expect(b).toEqual(BINDS); const mine = mend({ ...b, swap: ['WheelDown', '', ''], next: ['KeyN', '', ''] }, 3); expect(mine.swap[0]).toBe('WheelDown'); expect(mine.next[0]).toBe('KeyN');
});

describe('bodies', () => {
  it('never slides a foot that is on the ground', () => {
    const d = new Duel(5); let worst = 0; const was = new Map<object, { x: number; z: number; up: boolean }>();
    run(d, 3000, (k) => { for (const b of [d.wick, d.keeper]) for (const f of [b.feet.l, b.feet.r]) { const o = was.get(f); if (o && !o.up && !f.up && d.ended < 0) worst = Math.max(worst, Math.hypot(f.x - o.x, f.z - o.z)); was.set(f, { x: f.x, z: f.z, up: f.up }); } if (d.ended > 80) { d.begin(); was.clear(); } if (d.wick.y > 0) was.delete(d.wick.feet.l), was.delete(d.wick.feet.r); if (d.keeper.y > 0) was.delete(d.keeper.feet.l), was.delete(d.keeper.feet.r); const a = k * 0.021; return { x: Math.sin(a), z: Math.cos(a * 1.7), press: k % 47 === 0 ? ['attack'] : k % 61 === 0 ? ['dodge'] : k % 37 === 0 ? ['parry'] : k % 83 === 0 ? ['jump'] : [] }; });
    expect(worst).toBeLessThan(1e-9);
  });
  it('never jumps a hand when a move ends', () => {
    const d = ready(6); let worst = 0; const was = { ...d.wick.pose }; let calm = 0;
    run(d, 900, (k) => { const busy = d.wick.state === 'attack' && d.wick.f < 14 || d.wick.state === 'dodge' && d.wick.f < 5 || d.wick.state === 'parry' && d.wick.f < 4; calm = busy ? 0 : calm + 1; if (calm > 2) for (const c of ['gy', 'gr', 'ly', 'lr', 'ga', 'la', 'py', 'lean'] as const) worst = Math.max(worst, Math.abs(d.wick.pose[c] - was[c])); Object.assign(was, d.wick.pose); return { x: k % 90 > 60 ? 1 : 0, press: k % 150 === 0 ? ['attack'] : k % 150 === 80 ? ['dodge'] : [] }; });
    // A change of 0.4 on any of these is about 15 cm at the hand.
    expect(worst).toBeLessThan(0.45);
  });
});

// --- the director and the players ------------------------------------------

const many = (name: string, n: number) => Array.from({ length: n }, (_, i) => fight(player(BOTS[name]!, i + 1), i + 1));
const won = (l: Fight[]) => l.filter((r) => r.won).length;
describe('the combo director', () => {
  const l = many('perfect', 12), human = many('human 2', 12);
  it('shows at least 8 different moves in the first minute', () => { for (const r of l) expect(new Set(r.moves.filter((_, i) => r.at[i]! < 60)).size).toBeGreaterThanOrEqual(8); });
  it('keeps every move to its share, and never says the same three things three times', () => {
    const all = l.flatMap((r) => r.moves); for (const m of ALL) expect(all.filter((x) => x === m.name).length / all.length).toBeLessThanOrEqual(SHARE + 0.005);
    for (const r of [...l, ...human]) { const c: Record<string, number> = {}; let held = 0; r.moves.forEach((n, i) => { if (i > 1) { const k = r.moves.slice(i - 2, i + 1).join('>'); expect((c[k] = (c[k] ?? 0) + 1)).toBeLessThanOrEqual(TRIO); } if (MOVES[n].delayed) held++; expect(held).toBeLessThanOrEqual(HELD * (i + 1)); }); }
  });
  it('starts the same way and ends differently', () => { const ends: Record<string, Set<string>> = {}; for (const r of l) r.moves.forEach((n, i) => { if (i) (ends[r.moves[i - 1]!] ??= new Set()).add(n); }); for (const m of ['Knock', 'Two-Step', 'Long Walk']) expect(ends[m]!.size).toBeGreaterThanOrEqual(4); });
  it('answers habits: more to catch a roll from somebody who rolls, more reach for somebody who stands off', () => {
    const share = (set: (m: Director) => void, far: number, want: (n: Name) => boolean) => { let hit = 0, n = 0; const d = new Duel(9); for (let i = 0; i < 400; i++) { const m = new Director(); m.reset(); set(m); for (const r of ['opener', 'link', 'finisher'] as const) { const p = m.pick(r, far, d.rng); if (p) { n++; if (want(p.name)) hit++; } } } return hit / n; };
    const rolls = (n: Name) => (MOVES[n].beats?.dodge ?? 0) > 0, off = (n: Name) => (MOVES[n].beats?.far ?? 0) > 0; expect(share((m) => { m.habit.dodge = 6; }, 2.4, rolls)).toBeGreaterThan(share(() => {}, 2.4, rolls) * 1.2); expect(share((m) => { m.habit.far = 1; }, 4.2, off)).toBeGreaterThan(share(() => {}, 4.2, off) * 1.1);
  });
  it('sees what a body does and never a button', () => { const d = ready(8); d.wick.state = 'dead'; const h = { ...d.keeper.mind.habit }; run(d, 40, () => ({ press: ['dodge', 'parry', 'attack', 'jump'] })); expect(d.keeper.mind.habit.dodge).toBeLessThanOrEqual(h.dodge); expect(d.keeper.mind.habit.parry).toBeLessThanOrEqual(h.parry); });
  it('three cuts outside an opening bring the back of his hand', () => { const d = ready(1.8); d.keeper.still = false; d.keeper.wait = 400; const l = run(d, 90, () => ({ press: ['attack'] })); expect(of(l, 'wind')[0]?.attack).toBe('Swat'); expect(of(l, 'cut').filter((e) => e.t <= of(l, 'wind')[0]!.t)).toHaveLength(3); });
  it('is the same fight every time for the same presses', () => { const a = fight(player(BOTS['human 2']!, 5), 5), b = fight(player(BOTS['human 2']!, 5), 5); expect(b).toEqual(a); });
});
/** Small samples, to catch a break. The real table is `node tools/bots/run.mjs`. */
describe('players', () => {
  it('the perfect one wins and is never touched', () => { const l = many('perfect', 15); expect(won(l)).toBe(15); expect(l.every((r) => r.hp === WICK.hp && r.secs > 40 && r.secs < 100)).toBe(true); });
  it('hammering parry never wins, at any speed from 4 to 25 frames', () => { for (let e = 4; e <= 25; e++) expect([e, won(many(`parry mash ${e}`, 6))]).toEqual([e, 0]); }, 30000);
  it('hammering attack never wins, and nor does only dodging', () => { expect(won(many('attack mash', 15))).toBe(0); expect(won(many('dodge only', 15))).toBeLessThanOrEqual(1); });
  it('a steadier hand does better', () => { const [a, b, c] = ['human 2', 'human 3', 'human 5'].map((n) => won(many(n, 25))) as [number, number, number]; expect(a).toBeGreaterThanOrEqual(b); expect(b).toBeGreaterThanOrEqual(c); }, 30000);
  // He is slow and easy to parry now, so somebody who swings all the time and parries well is a little quicker. It must still cost health, and never be much quicker.
  it('swinging all the time costs health, and saves little time', () => { const g = many('greedy, human 2', 25), f = many('human 2', 25), m = (l: Fight[]) => { const w = l.filter((r) => r.won); return w.reduce((a, r) => a + r.secs, 0) / w.length; }; expect(m(g)).toBeGreaterThan(m(f) * 0.75); const hp = (l: Fight[]) => l.reduce((a, r) => a + r.hp, 0) / l.length; expect(hp(g)).toBeLessThan(hp(f) - 4); expect(won(f)).toBe(25); }, 30000);
  it('wins with every weapon, unhurt if it is perfect', () => { for (const a of ARMS) { const l = many(a === 'sword' ? 'perfect' : `${a}, perfect`, 6); expect([a, won(l), Math.min(...l.map((r) => r.hp))]).toEqual([a, 6, WICK.hp]); } }, 30000);
  it('hammering any weapon, or any button, never wins', () => { for (const n of ['attack mash, claws', 'attack mash, hammer', 'attack mash, staff', 'any button mash']) expect([n, won(many(n, 8))]).toEqual([n, 0]); }, 30000);
});
