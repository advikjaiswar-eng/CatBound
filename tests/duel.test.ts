import { describe, expect, it } from 'vitest';
import { angleDelta } from '../src/core/math';
import { Director, HELD, SHARE, TRIO } from '../src/duel/director';
import { Beat, Duel, type Act, type Cmd, type DuelEvent } from '../src/duel/duel';
import { ALL, MOVES, ringAt, type Name } from '../src/duel/keeper';
import { CHANNELS } from '../src/duel/pose';
import { LIGHT, WICK } from '../src/duel/wick';
import { BOTS, fight, player, type Fight } from '../tools/bots/minds';

type Ev = DuelEvent & { t: number };
const run = (d: Duel, n: number, f: (k: number) => Partial<Cmd> | void = () => {}, log: Ev[] = []) => { for (let k = 0; k < n; k++) { d.tick({ x: 0, z: 0, press: [], ...(f(k) ?? {}) }); for (const e of d.events) log.push({ ...e, t: d.t }); d.events.length = 0; } return log; };
const of = <T extends DuelEvent['type']>(l: Ev[], t: T) => l.filter((e) => e.type === t) as (Extract<DuelEvent, { type: T }> & { t: number })[];
/** Wick stands `far` away; the keeper waits to be told. */
const ready = (far = 2.6) => { const d = new Duel(3); d.keeper.still = true; d.keeper.place(0, 0, Math.PI); d.wick.place(0, -far, 0); run(d, 3); d.events.length = 0; return d; };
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
  it('Swat throws Wick back even off a parry', () => { const d = ready(1.8); strike(d, 'Swat'); run(d, 45, at({ 26: 'parry' })); expect(d.wick.hp).toBe(100); expect(Math.hypot(d.wick.x - d.keeper.x, d.wick.z - d.keeper.z)).toBeGreaterThan(3); });
  it('cannot reach someone who stood well back', () => { const d = ready(6.4); strike(d, 'Knock'); expect(of(run(d, 90), 'blow')).toHaveLength(0); });
});

describe('the parry', () => {
  /** Pressed this many frames before a Knock lands. */
  const press = (early: number, setup: (d: Duel) => void = () => {}) => { const d = ready(); setup(d); strike(d, 'Knock'); const l = run(d, 45, at({ [34 - early]: 'parry' })); return { d, b: of(l, 'blow')[0]!, l }; };
  it('sharp for 0 to 5 frames, clean for 6 to 9, Guard to 24, and nothing before that', () => { for (let e = 0; e <= 33; e++) { const { b } = press(e); expect([e, b.ruling]).toEqual([e, e <= 5 ? 'sharp' : e <= 9 ? 'clean' : e <= 24 ? 'guard' : 'hit']); expect(b.early).toBe(e); } });
  it('pays one Spark and 14 Scorch for sharp, half and 6 for clean, and costs nothing', () => { const s = press(3).d, c = press(8).d; expect([s.wick.sparks, s.keeper.scorch, s.wick.hp]).toEqual([1, 14, 100]); expect([c.wick.sparks, c.keeper.scorch, c.wick.hp]).toEqual([0.5, 6, 100]); });
  it('never holds more than 3 Sparks', () => { expect(press(3, (d) => { d.wick.sparks = 3; }).d.wick.sparks).toBe(3); });
  it('Guard costs half, and the half comes back', () => { const g = press(15); expect(g.d.wick.hp).toBe(87.5); run(g.d, 240); expect(g.d.wick.hp).toBeCloseTo(100, 5); });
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
  it('shrinks to 4 and then 2 for trying again, and time or a success opens it', () => {
    const d = ready(8), go = () => { run(d, 1, () => ({ press: ['parry'] })); const w = d.wick.window; run(d, 24); return w; }; expect([go(), go(), go(), go()]).toEqual([9, 4, 2, 2]); run(d, 60); expect(go()).toBe(9);
    const e = ready(); e.wick.tier = 0; run(e, 1, () => ({ press: ['parry'] })); run(e, 12); strike(e, 'Knock'); const l = run(e, 45, at({ 33: 'parry' })); expect(of(l, 'blow')[0]!.ruling).toBe('sharp'); expect(e.wick.window).toBe(9);
  });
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
  it('deals 12, 12 and 18 in an opening, 40% in a wind-up, less against his guard, and only where the blade is', () => {
    const cuts = (d: Duel, from: number, n: number) => of(run(d, n, (k) => (k >= from ? { press: ['attack'] } : {})), 'cut').map((e) => e.damage);
    const a = ready(2); strike(a, 'Knock'); run(a, 34, at({ 31: 'parry' })); expect(cuts(a, 0, 70).slice(0, 3)).toEqual([12, 12, 18]);
    const b = ready(2); strike(b, 'False Knock'); expect(cuts(b, 0, 20)[0]).toBe(4.8); expect(cuts(ready(2), 0, 20)[0]).toBe(1.8);
    expect(of(run(ready(3.6), 40, (k) => (k === 0 ? { press: ['attack'] } : {})), 'cut')).toHaveLength(0);
  });
  it('jumps clear for long enough to matter, and a jump is not a way out of a high blow', () => { const d = ready(8); let up = 0, top = 0; run(d, 1, () => ({ press: ['jump'] })); for (let k = 0; k < 40; k++) { run(d, 1); top = Math.max(top, d.wick.y); if (d.wick.y >= WICK.jump.clear) up++; } expect(up).toBeGreaterThanOrEqual(14); expect(top).toBeGreaterThan(0.9); expect(d.wick.y).toBe(0); const e = ready(); strike(e, 'Knock'); expect(of(run(e, 45, at({ 22: 'jump' })), 'blow')[0]!.ruling).toBe('hit'); });
  it('scorch heals if he is left alone for 3 seconds', () => { const d = ready(7); d.keeper.scorch = 20; d.keeper.scorchT = 0; run(d, 178); expect(d.keeper.scorch).toBe(20); run(d, 100); expect(d.keeper.scorch).toBeLessThan(1); });
  it('turns no more than 60 degrees for a swing', () => { const d = ready(2); d.wick.yaw = Math.PI; run(d, 12, (k) => (k === 0 ? { press: ['attack'] } : {})); expect(Math.abs(angleDelta(Math.PI, d.wick.yaw))).toBeLessThanOrEqual(WICK.turnMax + 1e-6); });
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
  it('the perfect one wins and is never touched', () => { const l = many('perfect', 15); expect(won(l)).toBe(15); expect(l.every((r) => r.hp === 100 && r.secs > 90 && r.secs < 150)).toBe(true); });
  it('hammering parry never wins, at any speed from 4 to 25 frames', () => { for (let e = 4; e <= 25; e++) expect([e, won(many(`parry mash ${e}`, 6))]).toEqual([e, 0]); }, 30000);
  it('hammering attack never wins, and nor does only dodging', () => { expect(won(many('attack mash', 15))).toBe(0); expect(won(many('dodge only', 15))).toBeLessThanOrEqual(1); });
  it('a steadier hand does better', () => { const [a, b, c] = ['human 2', 'human 3', 'human 5'].map((n) => won(many(n, 25))) as [number, number, number]; expect(a).toBeGreaterThan(b); expect(b).toBeGreaterThan(c); expect(c).toBeLessThanOrEqual(1); }, 30000);
  it('swinging all the time is no short cut', () => { const g = many('greedy, perfect', 10), f = many('perfect', 10), m = (l: Fight[]) => l.reduce((a, r) => a + r.secs, 0) / l.length; expect(m(g)).toBeGreaterThan(m(f)); }, 30000);
});
