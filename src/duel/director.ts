import { clamp, type Rng } from '../core/math';
import type { Duel } from './duel';
import { ALL, type Move, type Name, type Role } from './keeper';

export type Mood = 'walk' | 'circle' | 'drag' | 'still' | 'feint';
/** No move is more than this much of a fight, and no more than this much of it is held back. */
export const SHARE = 0.15, HELD = 0.2;
/** The same three in a row, at most this often in one fight. */
export const TRIO = 2;

/**
 * Decides what he does next, and never in the middle of a blow. A string is OPENER, any number of LINKS, FINISHER, one to
 * four moves long, and he chooses again after every hit. It knows how far away you are, what you have lately been SEEN to
 * do, and what he has used himself. It is never told about a button.
 */
export class Director {
  readonly count = {} as Record<Name, number>; total = 0; readonly past: Name[] = []; private readonly trios = new Map<string, number>();
  /** How much you have lately done each of these. They fade by half in about six seconds. */ readonly habit = { dodge: 0, parry: 0, jump: 0, far: 0 };
  private moods: Mood[] = []; /** Only these, and never more than `long` together. */ few: readonly Name[] | null = null; long = 4;
  reset() { for (const m of ALL) this.count[m.name] = 0; this.total = 0; this.past.length = 0; this.trios.clear(); Object.assign(this.habit, { dodge: 0, parry: 0, jump: 0, far: 0 }); this.moods.length = 0; }

  /** Once a frame. A dodge counts when the body is well into it, which is when anybody standing there would see it. */
  watch(d: Duel, far: number) {
    const h = this.habit, w = d.wick; h.dodge *= 0.998; h.parry *= 0.998; h.jump *= 0.998; h.far += ((far > 4.4 ? 1 : 0) - h.far) * 0.006;
    if (w.f === 12 && w.stop === 0) { if (w.state === 'dodge') h.dodge++; else if (w.state === 'parry' || w.state === 'deflect' || w.state === 'block') h.parry++; else if (w.state === 'jump') h.jump++; }
  }

  private trio(n: Name) { const p = this.past; return p.length < 2 ? '' : `${p.at(-2)}>${p.at(-1)}>${n}`; }
  allowed(m: Move, slack = 0) {
    const n = this.total, cap = Math.max(1, slack === 0 ? Math.floor(SHARE * (n + 1)) : Math.round(SHARE * (n + (slack === 1 ? 2 : 5))));
    if (this.past.at(-1) === m.name || (this.trios.get(this.trio(m.name)) ?? 0) >= TRIO || this.count[m.name] + 1 > cap) return false;
    return !m.delayed || ALL.reduce((s, q) => s + (q.delayed ? this.count[q.name] : 0), 0) + 1 <= Math.floor(HELD * (n + 1));
  }

  pick(role: Role, far: number, rng: Rng, only: Name | null = null): Move | null {
    if (only) return ALL.find((m) => m.name === only)!;
    const inReach = ALL.filter((m) => m.roles.includes(role) && m.name !== 'Swat' && (!this.few || this.few.includes(m.name)) && far >= m.range[0] && far <= m.range[1]); let list: Move[] = this.few ? inReach.filter((m) => this.past.at(-1) !== m.name) : []; for (let slack = 0; slack < 3 && !list.length; slack++) list = inReach.filter((m) => this.allowed(m, slack)); if (!list.length) return null;
    const h = this.habit, all = h.dodge + h.parry + h.jump + 1, mean = this.total / ALL.length;
    const w = list.map((m) => {
      const b = m.beats ?? {}, fit = Math.exp(-(((far - m.range[2]) / 2.2) ** 2)), ago = [...this.past].reverse().indexOf(m.name);
      return (0.35 + fit) * (1 + ((b.dodge ?? 0) * h.dodge + (b.parry ?? 0) * h.parry + (b.jump ?? 0) * h.jump) * 1.6 / all) * (1 + (b.far ?? 0) * h.far) * (ago >= 0 && ago < 5 ? 0.25 + 0.15 * ago : 1) * clamp(1 + (mean - this.count[m.name]) * 0.7, 0.25, 4);
    });
    let k = rng.next() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < list.length; i++) if ((k -= w[i]!) <= 0) return list[i]!; return list.at(-1)!;
  }

  note(n: Name) { const t = this.trio(n); if (t) this.trios.set(t, (this.trios.get(t) ?? 0) + 1); this.count[n]++; this.total++; this.past.push(n); if (this.past.length > 12) this.past.shift(); }
  /** How many moves the next string has. */
  length(rng: Rng) { const k = rng.next(); return Math.min(this.long, k < 0.08 ? 1 : k < 0.28 ? 2 : k < 0.62 ? 3 : 4); }
  /** The quick answer to somebody who will not stop swinging. Never the same quick answer twice running, or the same three. */
  answer(): Name | null { for (const n of ['Swat', 'Shoulder'] as const) if (this.past.at(-1) !== n && (this.trios.get(this.trio(n)) ?? 0) < TRIO) return n; return null; }
  /** Something to do in between, never the same twice running. */
  mood(far: number, rng: Rng): Mood { const l = (['walk', 'circle', 'drag', 'still', 'feint'] as Mood[]).filter((m) => !this.moods.includes(m) && (m !== 'feint' || far < 4) && (m !== 'walk' || far > 2)), m = rng.pick(l.length ? l : (['circle'] as Mood[])); this.moods.push(m); if (this.moods.length > 2) this.moods.shift(); return m; }
}
