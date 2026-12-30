import { Rng } from '../../src/core/math';
import { Duel, parried, type Act, type Cmd, type DuelEvent, type Ruling } from '../../src/duel/duel';
import { ALL, REEL, type Answer, type Name } from '../../src/duel/keeper';

/** Something is about to reach Wick, this many frames from now. */
interface Threat { id: string; in: number; answer: Answer; name?: Name }
const threats = (d: Duel): Threat[] => {
  const k = d.keeper, out: Threat[] = [], b = k.coming; if (b) { const i = k.attack.blows.indexOf(b); if (k.f <= b.f + 1) out.push({ id: `${k.mind.total}.${i}`, in: b.f - k.f, answer: b.answer, name: k.attack.name }); const n = k.attack.blows[i + 1]; if (n) out.push({ id: `${k.mind.total}.${i + 1}`, in: n.f - k.f, answer: n.answer }); }
  const r = d.ringDue; if (r !== null) out.push({ id: `r${d.ring!.t}`, in: r, answer: 'jump' }); return out;
};
export type Mind = (d: Duel) => Partial<Cmd>;
/** Frames before contact a player means to press. For a parry that is between the middle of the best part (2.5) and the middle of the whole window (4.5). */
const AIM: Record<Answer, number> = { parry: 4.5, dodge: 7, jump: 13 };
const walk = (d: Duel, want: number, side = 0) => { const k = d.keeper, w = d.wick, dx = k.x - w.x, dz = k.z - w.z, h = Math.hypot(dx, dz) || 1, s = h > want + 0.1 ? 1 : h < want - 0.5 ? -0.6 : 0; return { x: (dx / h) * s + (dz / h) * side, z: (dz / h) * s - (dx / h) * side }; };

export interface Style {
  /** Frames of error, one standard deviation, on every press that answers a blow. */ wobble: number;
  /** Frames before they notice an opening. */ slow?: number; /** How often they take a False Knock for a Knock. */ fooled?: number; /** How often they simply miss that a blow is coming. */ lapse?: number; /** Swings whenever nothing is about to land. */ greedy?: boolean; /** Answers everything with a dodge. */ rolls?: boolean;
  /** Presses parry every so many frames instead of answering. */ mash?: number; /** Never answers a blow. */ blind?: boolean; /** Presses attack every so many frames, whatever is happening. */ hammer?: number; /** Never attacks. */ meek?: boolean;
}
export const player = (s: Style, seed: number): Mind => {
  const g = new Rng(seed * 7919 + 13), when = new Map<string, number>(), done = new Set<string>(); let openAt = -1, spare = 0, has = false, late: { at: number; a: Act } | null = null, duped = -1;
  const normal = () => { if (has) { has = false; return spare; } const u = Math.sqrt(-2 * Math.log(1 - g.next())), v = g.next() * Math.PI * 2; spare = u * Math.sin(v); has = true; return u * Math.cos(v); };
  return (d) => {
    const w = d.wick, k = d.keeper, list = threats(d); let press: Act[] = [], side = 0;
    if (!s.blind && !s.mash) for (const t of list) {
      if (done.has(t.id)) continue; const answer: Act = s.rolls ? 'dodge' : t.answer; let at = when.get(t.id);
      // One error for each blow. After a miss they know the window is smaller, and aim for the middle of that.
      if (at === undefined) { when.set(t.id, (at = normal() * s.wobble)); if (s.lapse && g.next() < s.lapse) { done.add(t.id); continue; } if (t.name === 'False Knock' && s.fooled && g.next() < s.fooled) duped = d.t + t.in - 24 - Math.round(AIM.parry + normal() * s.wobble); }
      const aim = answer === 'parry' ? (w.tier > 0 || d.t - w.missedAt < 50 ? [4, 2, 1][Math.min(2, w.tier + 1)]! : AIM.parry) : answer === 'dodge' && t.answer !== 'jump' ? AIM.dodge : answer === 'dodge' ? 7 : AIM.jump;
      const early = Math.round(aim + at); if (t.in - 1 > Math.max(0, early)) continue; done.add(t.id);
      // A late one still goes in, after it has landed.
      if (early < 0) late = { at: d.t - early, a: answer }; else { press = [answer]; if (answer === 'dodge') side = d.t % 2 ? 1 : -1; }
    }
    if (duped === d.t) press = ['parry'];
    if (late && late.at <= d.t) { if (late.at === d.t) press = [late.a]; late = null; }
    if (s.mash && d.t % s.mash === seed % s.mash) press = ['parry'];
    if (k.open) { if (openAt < 0) openAt = d.t; } else openAt = -1;
    const near = Math.min(99, ...list.map((t) => t.in)), ends = k.state === 'reel' ? REEL.total - k.f : k.attack.total - k.f, chance = k.open && d.t - openAt >= (s.slow ?? 0) && ends > 14 && near > 34;
    if (!press.length && !s.meek && !s.hammer && w.can('attack') && (chance || (s.greedy && near > 16 && Math.hypot(k.x - w.x, k.z - w.z) < 2.6))) press = ['attack'];
    if (s.hammer && d.t % s.hammer === 0) press = ['attack'];
    const dir = side ? { x: walk(d, 9, side).x * 0 + (k.z - w.z) * side, z: -(k.x - w.x) * side } : walk(d, k.open ? 1.5 : 2.1); const h = Math.hypot(dir.x, dir.z) || 1; return { x: side ? dir.x / h : dir.x, z: side ? dir.z / h : dir.z, press };
  };
};

export interface Fight { won: boolean; dead: boolean; hp: number; secs: number; moves: Name[]; at: number[]; rulings: Partial<Record<Ruling, number>>; lost: Partial<Record<Name, number>>; cuts: number }
export const fight = (mind: Mind, seed: number, limit = 360): Fight => {
  const d = new Duel(seed), r: Fight = { won: false, dead: false, hp: 0, secs: 0, moves: [], at: [], rulings: {}, lost: {}, cuts: 0 }; let k = 0; d.events.length = 0;
  for (; k < limit * 60 && d.ended < 0; k++) { d.tick({ x: 0, z: 0, press: [], ...mind(d) }); for (const e of d.events as DuelEvent[]) { if (e.type === 'wind') { r.moves.push(e.attack); r.at.push(k / 60); } else if (e.type === 'blow') { r.rulings[e.ruling] = (r.rulings[e.ruling] ?? 0) + 1; if (e.damage) r.lost[e.attack] = (r.lost[e.attack] ?? 0) + e.damage; } else if (e.type === 'cut') r.cuts++; } d.events.length = 0; }
  r.won = d.result === 'won'; r.dead = d.result === 'dead'; r.hp = d.wick.hp; r.secs = k / 60; return r;
};
/** What a person gets wrong besides timing: slow to see an opening, taken in by one False Knock in ten, and blank for one blow in ninety. My guesses, not measurements. */
const HUMAN = { slow: 12, fooled: 0.1, lapse: 0.011 };
export const BOTS: Record<string, Style> = {
  perfect: { wobble: 0 }, 'human 2': { wobble: 2, ...HUMAN }, 'human 3': { wobble: 3, ...HUMAN }, 'human 5': { wobble: 5, ...HUMAN }, 'timing only 2': { wobble: 2, slow: 12 }, 'timing only 3': { wobble: 3, slow: 12 }, 'timing only 5': { wobble: 5, slow: 12 },
  'attack mash': { wobble: 0, blind: true, hammer: 5 }, 'dodge only': { wobble: 0, rolls: true }, 'dodge only, human 2': { wobble: 2, rolls: true, ...HUMAN },
  'greedy, perfect': { wobble: 0, greedy: true }, 'greedy, human 2': { wobble: 2, ...HUMAN, greedy: true },
  ...Object.fromEntries(Array.from({ length: 22 }, (_, i) => [`parry mash ${i + 4}`, { wobble: 0, mash: i + 4 }])),
};
export const moves = ALL.map((m) => m.name); export { parried };
