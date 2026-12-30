import { describe, expect, it } from 'vitest';
import { angleDelta, Rng, yawOf } from '../src/core/math';
import { Beat, Duel, type Act, type Cmd, type DuelEvent, type Ruling } from '../src/duel/duel';
import { ATTACKS, KEEPER } from '../src/duel/keeper';
import { CHANNELS } from '../src/duel/pose';
import { LIGHT, WICK } from '../src/duel/wick';

type Ev = DuelEvent & { t: number };
const run = (d: Duel, n: number, f: (k: number) => Partial<Cmd> | void = () => {}, log: Ev[] = []) => { for (let k = 0; k < n; k++) { d.tick({ x: 0, z: 0, press: [], ...(f(k) ?? {}) }); for (const e of d.events) log.push({ ...e, t: d.t }); d.events.length = 0; } return log; };
const of = <T extends DuelEvent['type']>(l: Ev[], t: T) => l.filter((e) => e.type === t) as (Extract<DuelEvent, { type: T }> & { t: number })[];
/** Wick stands `far` away; the keeper waits to be told. */
const ready = (far = 2.6) => { const d = new Duel(3); d.keeper.still = true; d.keeper.place(0, 0, Math.PI); d.wick.place(0, -far, 0); run(d, 3); d.events.length = 0; return d; };
const strike = (d: Duel, a: 'Knock' | 'Two-Step') => d.keeper.strike(d, a);

describe('his blows land when they say', () => {
  for (const a of ATTACKS) for (const far of [1, 1.6, 2.3, 3, 3.4]) it(`${a.name} from ${far} m`, () => {
    const d = ready(far); strike(d, a.name); const l = of(run(d, a.total + 5), 'blow');
    expect(l.map((e) => e.t - 3)).toEqual(a.blows.map((b) => b.f)); expect(l.every((e) => e.ruling === 'hit')).toBe(true);
  });
  it('winds up for 28 frames, spaces strings by 14 and leaves 45 to answer in', () => {
    for (const a of ATTACKS) { expect(a.blows[0]!.f).toBeGreaterThanOrEqual(28); a.blows.slice(1).forEach((b, i) => expect(b.f - a.blows[i]!.f).toBeGreaterThanOrEqual(14)); expect(a.total - a.blows.at(-1)!.f).toBeGreaterThanOrEqual(45); }
  });
  it('cannot reach someone who stood well back', () => { const d = ready(5.6); strike(d, 'Knock'); expect(of(run(d, 90), 'blow')).toHaveLength(0); });
});

describe('parry', () => {
  const press = (early: number, a: 'Knock' | 'Two-Step' = 'Knock') => { const d = ready(); strike(d, a); return { d, l: run(d, 60, (k) => (k === a_(a) - early - 1 ? { press: ['parry'] } : {})) }; };
  const a_ = (n: string) => ATTACKS.find((a) => a.name === n)!.blows[0]!.f;
  it('is perfect from 0 to 9 frames early, a guard to 24, and nothing after', () => {
    const got: Record<number, Ruling> = {}; for (let e = 0; e <= 27; e++) { const b = of(press(e).l, 'blow')[0]!; got[e] = b.ruling; expect(b.early).toBe(e); }
    for (let e = 0; e <= 27; e++) expect([e, got[e]]).toEqual([e, e <= 9 ? 'perfect' : e <= 24 ? 'guard' : 'hit']);
  });
  it('costs nothing when perfect and half when guarded, and the half comes back', () => {
    expect(press(4).d.wick.hp).toBe(100); const g = press(15); expect(g.d.wick.hp).toBe(86); run(g.d, 240); expect(g.d.wick.hp).toBeCloseTo(100, 5);
  });
  it('lets you act on the very next frame', () => { const d = ready(); strike(d, 'Knock'); const l = run(d, 60, (k) => (k === 30 ? { press: ['parry'] } : k === 34 ? { press: ['attack'] } : {})); const b = of(l, 'blow')[0]!; expect(b.ruling).toBe('perfect'); expect(of(l, 'swing')[0]!.t - b.t).toBe(1); });
  it('says how late a late press was', () => { const d = ready(); strike(d, 'Knock'); expect(of(run(d, 60, (k) => (k === 36 ? { press: ['parry'] } : {})), 'late')[0]!.by).toBe(3); });
  it('shrinks to 6 and then 4 for hammering, and a success opens it again', () => {
    const d = ready(9 - 1); run(d, 1, () => ({ press: ['parry'] })); expect(d.wick.window).toBe(9); run(d, 16); run(d, 1, () => ({ press: ['parry'] })); expect(d.wick.window).toBe(6); run(d, 16); run(d, 1, () => ({ press: ['parry'] })); expect(d.wick.window).toBe(4);
    run(d, 60); run(d, 1, () => ({ press: ['parry'] })); expect(d.wick.window).toBe(9);
  });
  it('works 100 degrees to each side and not behind', () => {
    for (const [deg, want] of [[0, 'perfect'], [95, 'perfect'], [-95, 'perfect'], [110, 'hit'], [180, 'hit']] as const) { const d = ready(); d.wick.lock = false; d.wick.yaw = (deg * Math.PI) / 180; strike(d, 'Knock'); expect([deg, of(run(d, 40, (k) => (k === 29 ? { press: ['parry'] } : {})), 'blow')[0]!.ruling]).toEqual([deg, want]); }
  });
  it('counts from the press, even if the sword was in the middle of a swing', () => {
    // Attack so that the blow lands just after the swing's active frames.
    for (let start = 22; start <= 30; start++) { const d = ready(2); strike(d, 'Knock'); const l = run(d, 40, (k) => (k === start ? { press: ['attack'] } : k === 31 ? { press: ['parry'] } : {})); expect([start, of(l, 'blow')[0]!.ruling]).toEqual([start, 'perfect']); }
  });
  it('gives the same answer at 30, 60 and 144 frames a second', () => {
    const go = (fps: number, ms: number) => { const d = ready(), log: Ev[] = []; const beat = new Beat((p) => run(d, 1, () => ({ press: p }), log)); beat.advance(1000); strike(d, 'Knock'); let sent = false; for (let k = 1; k * (1000 / fps) < 900; k++) { const now = 1000 + (k * 1000) / fps; if (!sent && 1000 + ms <= now) { beat.press('parry', 1000 + ms); sent = true; } beat.advance(now); } const b = of(log, 'blow')[0]!; return `${b.ruling} ${b.early}`; };
    const seen = new Set<string>(); for (let ms = 100; ms < 560; ms += 3) { const a = go(60, ms); seen.add(a.split(' ')[0]!); expect([ms, go(30, ms), go(144, ms)]).toEqual([ms, a, a]); }
    expect(seen).toEqual(new Set(['hit', 'guard', 'perfect']));
  });
});

describe('answers', () => {
  it('starts every action on the next tick', () => { for (const a of ['attack', 'parry', 'dodge'] as Act[]) { const d = ready(); const before = { ...d.wick.pose }; run(d, 1, () => ({ press: [a] })); expect(d.wick.state).toBe(a); const m = Math.max(...CHANNELS.map((c) => Math.abs(d.wick.pose[c] - before[c]))); expect(m).toBeGreaterThan(0.15); } });
  it('dodges through a blow on frames 3 to 13 only', () => { for (let e = 0; e <= 16; e++) { const d = ready(1.2); strike(d, 'Knock'); const l = run(d, 40, (k) => (k === 33 - e ? { press: ['dodge'], z: 1 } : {})), b = of(l, 'blow')[0]; const f = e + 1; if (b) expect([f, b.ruling]).toEqual([f, f >= 3 && f <= 13 ? 'dodged' : 'hit']); } });
  it('keeps only the newest press', () => { const d = ready(); run(d, 8, (k) => (k === 0 ? { press: ['attack'] } : k === 6 ? { press: ['dodge'] } : k === 7 ? { press: ['parry'] } : {})); run(d, 7); expect(d.wick.state).toBe('parry'); });
  it('never cancels the frames that cut, and cancels all the others', () => { for (const [n, m] of LIGHT.entries()) for (let f = 1; f < m.total - 1; f++) { const d = ready(6); d.wick.n = n; (d.wick as unknown as { next: number; until: number }).next = n; (d.wick as unknown as { until: number }).until = 1e9; run(d, f, (k) => (k === 0 ? { press: ['attack'] } : {})); expect(d.wick.n).toBe(n); run(d, 1, () => ({ press: ['parry'] })); const busy = f + 1 >= m.on[0] && f + 1 <= m.on[1]; expect([n, f, d.wick.state]).toEqual([n, f, busy ? 'attack' : 'parry']); } });
  it('holds only the two who are hit, and never his rhythm', () => { const a = ready(2), b = ready(2); strike(a, 'Two-Step'); strike(b, 'Two-Step'); const parry = (k: number) => ([26, 44].includes(k) ? { press: ['parry'] as Act[] } : {}); const x = of(run(a, 60, parry), 'blow'), y = of(run(b, 60, (k) => (k === 2 ? { press: ['attack'] } : k === 16 ? { press: ['attack'] } : parry(k))), 'blow'); expect(y.map((e) => [e.t, e.ruling])).toEqual(x.map((e) => [e.t, e.ruling])); });
  it('deals 12, 12 and 18, only where the blade is', () => {
    const d = ready(2); d.keeper.still = true; const c = of(run(d, 70, () => ({ press: ['attack'] })), 'cut'); expect(c.slice(0, 3).map((e) => e.damage)).toEqual([12, 12, 18]);
    expect(of(run(ready(3.6), 40, (k) => (k === 0 ? { press: ['attack'] } : {})), 'cut')).toHaveLength(0);
  });
  it('turns no more than 60 degrees for a swing', () => { const d = ready(2); d.wick.yaw = Math.PI; run(d, 12, (k) => (k === 0 ? { press: ['attack'] } : {})); expect(Math.abs(angleDelta(Math.PI, d.wick.yaw))).toBeLessThanOrEqual(WICK.turnMax + 1e-6); });
});

describe('bodies', () => {
  it('never slides a foot that is on the ground', () => {
    const d = new Duel(5); let worst = 0; const was = new Map<object, { x: number; z: number; up: boolean }>();
    run(d, 3000, (k) => { for (const b of [d.wick, d.keeper]) for (const f of [b.feet.l, b.feet.r]) { const o = was.get(f); if (o && !o.up && !f.up && d.ended < 0) worst = Math.max(worst, Math.hypot(f.x - o.x, f.z - o.z)); was.set(f, { x: f.x, z: f.z, up: f.up }); } if (d.ended > 80) { d.begin(); was.clear(); } const a = k * 0.021; return { x: Math.sin(a), z: Math.cos(a * 1.7), press: k % 47 === 0 ? ['attack'] : k % 61 === 0 ? ['dodge'] : k % 37 === 0 ? ['parry'] : [] }; });
    expect(worst).toBeLessThan(1e-9);
  });
  it('never jumps a hand when a move ends', () => {
    const d = ready(6); let worst = 0; const was = { ...d.wick.pose }; let calm = 0;
    run(d, 900, (k) => { const busy = d.wick.state === 'attack' && d.wick.f < 14 || d.wick.state === 'dodge' && d.wick.f < 5 || d.wick.state === 'parry' && d.wick.f < 4; calm = busy ? 0 : calm + 1; if (calm > 2) for (const c of ['gy', 'gr', 'ly', 'lr', 'ga', 'la', 'py', 'lean'] as const) worst = Math.max(worst, Math.abs(d.wick.pose[c] - was[c])); Object.assign(was, d.wick.pose); return { x: k % 90 > 60 ? 1 : 0, press: k % 150 === 0 ? ['attack'] : k % 150 === 80 ? ['dodge'] : [] }; });
    // A change of 0.4 on any of these is about 15 cm at the hand.
    expect(worst).toBeLessThan(0.45);
  });
});

// --- players --------------------------------------------------------------

type Mind = (d: Duel, k: number, m: Record<string, number>) => Partial<Cmd>;
const toward = (d: Duel, want = 1.9) => { const dx = d.keeper.x - d.wick.x, dz = d.keeper.z - d.wick.z, h = Math.hypot(dx, dz) || 1, s = h > want ? 1 : 0; return { x: (dx / h) * s, z: (dz / h) * s }; };
const fight = (mind: Mind, seed: number, secs = 120) => { const d = new Duel(seed), m: Record<string, number> = {}, log: Ev[] = []; let k = 0; for (; k < secs * 60 && d.ended < 0; k++) run(d, 1, () => mind(d, k, m), log); return { d, won: d.result === 'won', dead: d.result === 'dead', secs: k / 60, hp: d.wick.hp, log }; };
const open = (d: Duel) => { const k = d.keeper; return k.state === 'reel' ? k.f < 52 : k.state === 'attack' && k.due === null && k.attack.total - k.f > 16; };

/** Sees everything, presses on time, and hits back only when it is safe. */
export const perfect: Mind = (d) => { const k = d.keeper, due = k.due, w = d.wick; if (due !== null && due - k.f <= 6 && w.state !== 'parry' && w.held !== 'parry') return { press: ['parry'] }; return { ...toward(d), press: open(d) && w.can('attack') ? ['attack'] : [] }; };
/** A person: 250 ms behind, a shaky thumb, and they only know a rhythm once they have been hit by it. */
export const person = (seed: number, know: Record<string, number>): Mind => { const g = new Rng(seed * 77 + 5), wob = (s: number) => (g.next() + g.next() + g.next() - 1.5) * s; return (d, _k, m) => {
  const k = d.keeper, w = d.wick, SLOW = 15; let press: Act[] = [];
  if (k.state === 'attack' && k.f === SLOW) { const id = k.attack.name, seen = (know[id] = (know[id] ?? 0) + 1), spread = Math.max(4.2, 15 - seen * 0.9);
    // New to it, they take one attack for the other.
    const read = g.next() < 0.3 - seen * 0.02 ? ATTACKS.find((a) => a !== k.attack)! : k.attack; read.blows.forEach((b, i) => { m[`p${i}`] = d.t + (b.f - SLOW) - 4 + Math.round(wob(spread)); }); }
  for (const i of [0, 1]) if (m[`p${i}`] === d.t) press = ['parry'];
  // Goes on hitting for a moment after the chance has gone.
  if (!press.length && open(d)) m.open = d.t; const chance = d.t - (m.open ?? -99) < SLOW && (k.f > SLOW || k.state === 'reel');
  if (!press.length && chance && w.can('attack')) press = ['attack'];
  return { ...toward(d, 2.1), press }; }; };
const mash = (a: Act, every: number, mix_?: number): Mind => (d, k) => ({ ...toward(d), press: k % every === 0 ? [a] : mix_ && k % mix_ === 0 ? ['attack'] : [] });

describe('players', () => {
  const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
  it('the perfect one is never touched', () => { const a = seeds.map((s) => fight(perfect, s)); expect(a.every((r) => r.won && r.hp === 100)).toBe(true); console.log(`perfect: ${(a.reduce((q, r) => q + r.secs, 0) / 12).toFixed(0)} s a win`); }, 60000);
  for (const [name, m] of [['attack', mash('attack', 5)], ['parry, never attacking', mash('parry', 15)], ['parry and attack', mash('parry', 16, 23)], ['dodge and attack', mash('dodge', 34, 20)], ['dodge only', mash('dodge', 30)]] as const) it(`hammering ${name} does not win`, () => {
    const a = seeds.map((s) => fight(m, s)); console.log(`${name}: ${a.filter((r) => r.won).length} won, ${a.filter((r) => r.dead).length} died, ${(a.reduce((q, r) => q + r.secs, 0) / 12).toFixed(0)} s`); expect(a.filter((r) => r.won).length).toBeLessThanOrEqual(0);
  }, 60000);
  it('someone with 250 ms hands who learns wins sometimes, after losing first', () => {
    const first: number[] = [], all: boolean[] = [], secs: number[] = []; for (let s = 1; s <= 12; s++) { const know = {}; let n = 0; for (let t = 1; t <= 14; t++) { const r = fight(person(s * 100 + t, know), s * 31 + t); all.push(r.won); if (r.won) { secs.push(r.secs); if (!n) n = t; } } first.push(n); }
    console.log(`person: first win on try ${first.join(' ')}; ${all.filter(Boolean).length} of ${all.length}; ${(secs.reduce((a, b) => a + b, 0) / secs.length).toFixed(0)} s a win`);
    expect(first.filter((n) => n > 0).length).toBeGreaterThanOrEqual(9); expect(first.filter((n) => n === 1).length).toBeLessThanOrEqual(3); expect(all.slice().filter((w) => !w).length).toBeGreaterThan(12);
  }, 60000);
});
void KEEPER; void yawOf;
