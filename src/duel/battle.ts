import type { Duel } from './duel';
import { KEEPER } from './keeper';
import cry from './music/cry.mp3?url';
import drive from './music/drive.mp3?url';
import fury from './music/fury.mp3?url';
import heat from './music/heat.mp3?url';
import { Tapes } from './tapes';

const FILES = { drive, heat, cry, fury }; export type Layer = keyof typeof FILES;
const LAYERS: Layer[] = ['drive', 'heat', 'cry', 'fury'], LOUD: Record<Layer, number> = { drive: 1.25, heat: 1.25, cry: 1.3, fury: 1.25 };
/** 24 bars of four at 152. */ const ROUND = (24 * 4 * 60) / 152;

/** Are they fighting right now? Not while he makes his entrance, not while somebody is being saved, and not once it is over. */
export const fighting = (d: Duel) => !d.result && !d.entrance && !d.ending && (!d.tale || d.tale.phase === 'fight' || d.tale.phase === 'rush');
/** How much of each layer: drums and brass from the first bar, the tune once he is hurt, everything when he is near the end or Wick is. */
export function mix(d: Duel): Record<Layer, number> { const h = d.keeper.hp / KEEPER.hp, last = h < 0.35 || d.wick.hp < 30; return { drive: 1, heat: 1, cry: h < 0.8 || last ? 1 : 0, fury: last ? 1 : 0 }; }

/** The music of the fight, written in tools/sound/battle.py. It looks at how the fight stands, so it can never be left behind by it. */
export class Battle extends Tapes<Layer> {
  playing = false; private now: Record<Layer, number> = { drive: 0, heat: 0, cry: 0, fury: 0 };
  constructor(ctx: BaseAudioContext, out: AudioNode) { super(ctx, out, FILES, LOUD, ROUND); }
  /** A new fight starts it from the top. */ begin() { this.playing = false; this.hush(0.15); }
  tick(d: Duel) {
    if (!fighting(d)) { if (this.playing) { this.playing = false; this.hush(d.result === 'dead' ? 0.9 : 0.12); } return; } const want = mix(d);
    if (!this.playing) { this.playing = true; const t = this.ctx.currentTime + 0.03; for (const k of LAYERS) this.start(k, want[k], k === 'drive' ? 0 : 0.03, true, t); this.now = want; return; }
    for (const k of LAYERS) if (want[k] !== this.now[k]) { this.now[k] = want[k]; this.level(k, want[k], want[k] ? 0.5 : 2); }
  }
  /** Steps back for a moment, so one of his warnings is heard over it. */
  duck() { const g = this.bus.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0.5, t, 0.012); g.setTargetAtTime(1, t + 0.2, 0.09); }
}
