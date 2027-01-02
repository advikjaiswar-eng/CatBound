import { ELITES } from '../data/elites';
import type { RegionId } from '../data/world';
import { distXZ, Rng } from '../core/math';
import type { Sim } from '../core/sim';
import type { Enemy } from '../enemies/enemy';
import { clearing } from '../world/route';
import type { Who } from './script';
import { won, type StoryState } from './state';

/** Seconds of quiet before anybody mentions it, and until it might turn up after all; how near its bed has to be before it is in it. */
const QUIET = 25, AGAIN = 210, NEAR = 46, FAR = 62, SAID = 30;
/** What to do about the one thing it does that nobody else does. Said the first few times. */
const TIPS: Record<string, string> = {
  marbles: 'Jump each lot as it gets to you.', dinner: 'Get right up beside it! Quick!', hook: 'Parry the wool. Then you get to pull.',
  breathe: 'Don\'t run. Jump when it snaps shut.', lid: 'It comes back! Parry it twice.',
};

/** The old thing that sometimes sleeps in a place. Most days it is out. */
export class Lair {
  /** It is home today. */ home = false; foe: Enemy | null = null; private t = 0; private told = false; private close = false; private tips = 0;
  constructor(private readonly d: { s: StoryState; sim: Sim; bark: (who: Who, text: string) => void; friend: () => boolean; /** Somebody has asked for it to be seen to, so it is their business. */ asked: () => boolean }) {}
  private get r(): RegionId { return this.d.s.region; }
  private get q() { return ELITES[this.r]; }
  get beaten() { return this.d.s.flags[`big-${this.r}`] === true; }
  /** It is up, and it has seen him. */ get fighting() { const e = this.foe; return e?.active && e.state !== 'dead' && e.engaged ? e : null; }
  /** The longer it has been out, the likelier it is to be back. Three times out is enough for anybody. */
  private roll() { const s = this.d.s, k = `dry:${this.r}`, dry = s.tally[k] ?? 0, rng = new Rng(s.petals * 131 + (s.tally.won ?? 0) * 17 + dry * 7919 + this.r.length * 53 + 11); rng.next(); this.home = rng.next() < (1 + dry) / 4; s.tally[k] = this.home ? 0 : dry + 1; }
  tick(dt: number, free: boolean) {
    const { s, sim } = this.d, p = sim.player; if (!free || this.beaten || this.d.asked()) { this.leave(); return; }
    this.t += dt; if (!this.home) { if (this.t < (this.told ? AGAIN : QUIET)) return; this.t = 0; this.told = true; this.roll(); if (this.home) { this.told = false; this.t = 0; } return; }
    if (!this.told && this.t > 2 && !sim.inCombat) { this.told = true; this.d.bark(this.d.friend() ? 'flicker' : '*', this.q.hint); }
    const d = distXZ(this.q, p.pos); if (!p.alive) { this.put(); return; }
    if (this.foe && !this.foe.active) this.foe = null;
    if (!this.foe && d < NEAR) { const at = clearing(sim.terrain, this.q, 1.6); this.foe = sim.spawn({ type: this.q.def.id, ...at }, 0, 0, 80, false); if (this.foe) { this.foe.become(this.q.def); this.foe.there = true; } }
    else if (this.foe && d > FAR && !this.foe.engaged) this.put();
    if (!this.close && this.foe && d < SAID) { this.close = true; this.d.bark('*', this.q.near); }
    void s;
  }
  /** For the test button: it is home, today. */ come() { this.home = this.told = true; }
  /** Back to bed. */ private put() { if (this.foe?.active && this.foe.state !== 'dead') { this.foe.active = false; this.d.sim.telegraphs.drop(this.foe.index); } this.foe = null; }
  private leave() { this.put(); this.home = this.told = this.close = false; this.t = 0; }
  /** It has started on the thing only it does. */
  own(move: string) { const k = `own:${move}`, n = this.d.s.tally[k] ?? 0; if (n >= 3 || this.tips > 1) return; this.tips++; this.d.s.tally[k] = n + 1; this.d.bark(this.d.friend() ? 'flicker' : '*', TIPS[move]!); }
  /** Is there anything here that has not been won before? */ get fresh() { return !won(this.d.s, this.r); }
}
