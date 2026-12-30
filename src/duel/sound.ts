import { Recordings, type Cut } from '../audio/recordings';
import type { V3 } from '../core/math';
import type { Duel, DuelEvent } from './duel';

/** Every sound is one of the game's own recordings. A perfect parry is three at once: the edge, the weight, and the ring after. */
export class Sound {
  private ctx: AudioContext | null = null; private r: Recordings | null = null; private master!: GainNode; volume = 0.8;
  constructor(private readonly duel: Duel) {}
  /** Browsers only allow sound after a press. */
  wake() {
    if (this.ctx) { if (this.ctx.state !== 'running') void this.ctx.resume(); return; }
    try { const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' })), comp = c.createDynamicsCompressor(); comp.threshold.value = -7; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.12; this.master = c.createGain(); this.master.gain.value = this.volume * 1.7; this.master.connect(comp).connect(c.destination); this.r = new Recordings(c, this.master); } catch { this.ctx = null; }
  }
  level(v: number) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v * 1.7, this.ctx.currentTime, 0.02); }
  sleep(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }
  listen(p: V3, f: V3) { this.r?.listen(p, f); }
  /** Milliseconds between asking for a sound and it leaving the machine, as far as the browser knows. */
  get late() { return this.ctx ? Math.round((this.ctx.baseLatency + (this.ctx.outputLatency || 0)) * 1000) : null; }

  /** A sound that belongs to an effect: always the same recording, so it can be learned. */
  cue(cut: Cut, take: number, gain: number, who: 0 | 1) { const b = who ? this.duel.keeper : this.duel.wick; this.r?.play(cut, { rank: who ? 'danger' : 'step', gain, take, at: { x: b.x, y: 1.8, z: b.z }, size: 8 }); }

  handle(e: DuelEvent) {
    const r = this.r; if (!r) return; const k = this.duel.keeper, foe = { x: k.x, y: 1.3, z: k.z }, near = { at: foe, size: 6 } as const;
    switch (e.type) {
      case 'swing': r.play('swing', { rank: 'step', gain: e.n === 2 ? 0.75 : 0.5, rate: [1.15, 1.28, 0.86][e.n]!, in: e.n === 2 ? 0.12 : 0.05 }); if (e.n === 2) r.play('strap', { rank: 'step', gain: 0.4 }); return;
      case 'cut': r.play('cut', { rank: 'hit', gain: e.heavy ? 0.85 : 0.6, at: e.at, size: 6 }); r.play('thud', { rank: 'hit', gain: e.heavy ? 1.2 : 0.75, rate: e.heavy ? 0.85 : 1.05, at: e.at, size: 6 }); r.play('cloth', { rank: 'hit', gain: 0.3, in: 0.03, at: e.at }); if (e.heavy) r.play('lid', { rank: 'hit', gain: 0.35, rate: 0.8, in: 0.01, at: e.at }); return;
      case 'parry': r.play('cloth', { rank: 'step', gain: 0.45, rate: 1.3 }); r.play('steel', { rank: 'step', gain: 0.16, rate: 1.5 }); return;
      case 'miss': r.play('swing', { rank: 'step', gain: 0.4, rate: 1.5 }); r.play('cloth', { rank: 'step', gain: 0.4, in: 0.03 }); return;
      case 'dodge': r.play('roll', { rank: 'step', gain: 0.55 }); r.play('cloth', { rank: 'step', gain: 0.5, in: 0.04 }); r.play('land', { rank: 'step', gain: 0.3, rate: 1.2, in: 0.28 }); return;
      case 'step': if (e.who === 'wick') r.play('soil', { rank: 'step', gain: e.run ? 0.34 : 0.2, rate: 1.15 }); else { r.play('land', { rank: 'step', gain: 0.32, rate: 0.75, ...near }); r.play('strap', { rank: 'step', gain: 0.16, rate: 0.8, ...near }); } return;
      // Each attack starts with its own noise: a creak for the lift, a scrape for the sweep.
      case 'wind': if (e.attack === 'Knock') { r.play('creak', { rank: 'danger', gain: 0.7, rate: 1.25, ...near, size: 8 }); r.play('strap', { rank: 'danger', gain: 0.5, rate: 0.75, ...near }); } else { r.play('steel', { rank: 'danger', gain: 0.6, rate: 0.6, ...near, size: 8 }); r.play('stones', { rank: 'danger', gain: 0.4, rate: 1.1, in: 0.05, ...near }); } return;
      case 'heave': r.play('heave', { rank: 'danger', gain: 0.85, rate: 0.8, ...near, size: 8 }); r.play('swing', { rank: 'danger', gain: 0.6, rate: 0.62, ...near, size: 8 }); return;
      case 'floor': r.play('thud', { rank: 'hit', gain: 0.9, rate: 0.75, at: e.at, size: 7 }); r.play('stones', { rank: 'hit', gain: 0.4, at: e.at, size: 6, in: 0.01 }); r.play('clang', { rank: 'hit', gain: 0.22, rate: 0.6, at: e.at, size: 6 }); return;
      case 'blow': {
        if (e.ruling === 'perfect') {
          // Up through the string, and home on the last one.
          const togo = k.attack.blows.length - 1 - e.n, note = [1, 0.75, 0.67, 0.6][Math.min(3, togo)]!;
          r.play('clang', { rank: 'deflect', gain: 1.15, rate: 1.42 * note }); r.play('steel', { rank: 'deflect', gain: 0.5, rate: 1.7 * note }); r.play('thud', { rank: 'deflect', gain: 0.8, rate: 0.9 }); r.play('ring', { rank: 'deflect', gain: e.last ? 0.75 : 0.5, rate: 1.5 * note, take: 1, wet: 0.9, in: 0.006 }); if (e.last) r.play('lid', { rank: 'deflect', gain: 0.45, rate: 0.8, in: 0.05, ...near }); return;
        }
        if (e.ruling === 'guard') { r.play('lid', { rank: 'deflect', gain: 0.8, rate: 0.62 }); r.play('thud', { rank: 'deflect', gain: 1, rate: 0.8 }); r.play('strap', { rank: 'hit', gain: 0.5 }); return; }
        if (e.ruling === 'hit') { r.play('thud', { rank: 'hit', gain: 1.2, rate: 0.85 }); r.play('land', { rank: 'hit', gain: 0.7 }); r.play('strap', { rank: 'hit', gain: 0.5 }); r.play('yowl', { rank: 'voice', gain: 0.35, rate: 1.25, in: 0.03 }); return; }
        r.play('swing', { rank: 'hit', gain: 0.6, rate: 0.7, ...near }); return;
      }
      case 'reel': r.play('strap', { rank: 'voice', gain: 0.6, rate: 0.7, in: 0.12, ...near }); r.play('land', { rank: 'voice', gain: 0.5, rate: 0.7, in: 0.3, ...near }); return;
      case 'dead': r.play('land', { rank: 'hit', gain: 0.8, in: 0.24 }); r.play('cloth', { rank: 'step', gain: 0.6, in: 0.22 }); return;
      case 'won': r.play('drum', { rank: 'hit', gain: 0.8, rate: 0.8 }); r.play('clang', { rank: 'hit', gain: 0.7, rate: 0.6, in: 0.5, ...near }); r.play('land', { rank: 'hit', gain: 1, rate: 0.7, in: 0.48, ...near }); return;
    }
  }
}
