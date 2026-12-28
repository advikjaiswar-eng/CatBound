import type { SimEvent } from '../core/events';
import type { SpellId } from '../data/spells';
import type { Settings } from '../save/save';
import { clamp } from '../core/math';

type Wave = OscillatorType;
/** A-minor pentatonic across the board, so effects and music always agree. */
const NOTE = (n: number) => 220 * 2 ** (n / 12);
const SCALE = [0, 3, 5, 7, 10];
const degree = (d: number) => NOTE(SCALE[((d % 5) + 5) % 5]! + 12 * Math.floor(d / 5));

/** Every sound is synthesised, so there is nothing to download. */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private sfx!: GainNode; private music!: GainNode;
  private noise!: AudioBuffer;
  private nextBeat = 0; private beat = 0;
  private intensity = 0;
  private combo = 0; private comboAt = 0;

  constructor(private settings: () => Settings) {}

  /** Call from a user gesture; safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
      const c = this.ctx;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.12;
      this.master = c.createGain(); this.sfx = c.createGain(); this.music = c.createGain();
      this.sfx.connect(this.master); this.music.connect(this.master);
      this.master.connect(comp).connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.nextBeat = c.currentTime + 0.3;
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings(), t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.master, t, 0.02);
    this.sfx.gain.setTargetAtTime(s.sfx, t, 0.02);
    this.music.gain.setTargetAtTime(s.music * 0.5, t, 0.05);
  }

  private tone(o: { f: number; to?: number; t: number; g: number; wave?: Wave; at?: number; attack?: number; bus?: GainNode }) {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime + (o.at ?? 0), osc = c.createOscillator(), g = c.createGain();
    osc.type = o.wave ?? 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.t);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.g, t0 + (o.attack ?? 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.t);
    osc.connect(g).connect(o.bus ?? this.sfx);
    osc.start(t0); osc.stop(t0 + o.t + 0.02);
  }

  private hiss(o: { f: number; to?: number; q?: number; t: number; g: number; type?: BiquadFilterType; at?: number; attack?: number; bus?: GainNode }) {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime + (o.at ?? 0), src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise;
    f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.f, t0);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + o.t);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.g, t0 + (o.attack ?? 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.t);
    src.connect(f).connect(g).connect(o.bus ?? this.sfx);
    src.start(t0, Math.random() * 0.5, o.t + 0.05);
  }

  handle(e: SimEvent) {
    if (!this.ctx) return;
    const r = 0.94 + Math.random() * 0.12;
    switch (e.type) {
      case 'swing':
        if (e.heavy) { this.hiss({ f: 300, to: 1500, t: 0.26, g: 0.5, q: 1.2, attack: 0.08 }); this.tone({ f: 90, to: 200, t: 0.2, g: 0.2, wave: 'triangle' }); }
        else this.hiss({ f: (900 + e.index * 260) * r, to: 2600, t: 0.15 + e.index * 0.03, g: 0.3, q: 1.6, attack: 0.05 });
        break;
      case 'hit': {
        // Body, crack and ring: three layers, scaled by weight. Quick chains climb the scale.
        const now = this.ctx.currentTime;
        this.combo = now - this.comboAt < 1.4 ? Math.min(this.combo + 1, 9) : 0;
        this.comboAt = now;
        const w = e.crit ? 1.25 : e.heavy ? 1.15 : 0.85;
        this.tone({ f: (e.heavy ? 150 : 210) * r, to: 45, t: e.heavy ? 0.24 : 0.13, g: 0.75 * w });
        this.hiss({ f: 2400 * r, to: 700, t: 0.07, g: 0.6 * w, q: 0.7 });
        this.tone({ f: degree(5 + this.combo) * r, t: 0.12, g: 0.13, wave: 'triangle' });
        if (e.crit) { this.tone({ f: degree(12), t: 0.4, g: 0.16, wave: 'square' }); this.tone({ f: degree(14), t: 0.5, g: 0.14, wave: 'triangle', at: 0.05 }); this.hiss({ f: 6000, t: 0.25, g: 0.2, type: 'highpass' }); }
        if (e.heavy) this.hiss({ f: 200, to: 60, t: 0.3, g: 0.6, type: 'lowpass' });
        break;
      }
      case 'blocked': this.tone({ f: 1250 * r, t: 0.28, g: 0.2, wave: 'square' }); this.tone({ f: 1890 * r, t: 0.35, g: 0.14, wave: 'triangle' }); this.hiss({ f: 4500, t: 0.05, g: 0.4 }); break;
      case 'shieldBreak': for (let i = 0; i < 5; i++) this.tone({ f: 700 + Math.random() * 1600, t: 0.3, g: 0.12, wave: 'square', at: i * 0.03 }); this.hiss({ f: 900, to: 200, t: 0.4, g: 0.7 }); break;
      case 'stagger': this.tone({ f: 500, to: 260, t: 0.3, g: 0.14, wave: 'triangle' }); break;
      case 'chargeStart': this.tone({ f: 130, to: 390, t: 0.5, g: 0.12, wave: 'sawtooth', attack: 0.2 }); break;
      case 'chargeReady': this.tone({ f: degree(10), t: 0.25, g: 0.22, wave: 'triangle' }); this.tone({ f: degree(12), t: 0.3, g: 0.16, at: 0.04 }); break;
      case 'jump': this.tone({ f: 260 * r, to: 560, t: 0.13, g: 0.18, wave: 'triangle' }); break;
      case 'land': this.hiss({ f: 420, to: 120, t: 0.12, g: clamp(e.speed / 40, 0.1, 0.45), type: 'lowpass' }); break;
      case 'dodge': this.hiss({ f: 500, to: 1900, t: 0.22, g: 0.3, attack: 0.06 }); break;
      case 'perfectDodge': [7, 9, 11, 14].forEach((d, i) => this.tone({ f: degree(d), t: 0.5, g: 0.15, wave: 'triangle', at: i * 0.035 })); this.hiss({ f: 5000, to: 900, t: 0.6, g: 0.18 }); break;
      case 'slamLand': this.tone({ f: 130, to: 32, t: 0.35, g: 0.9 }); this.hiss({ f: 700, to: 90, t: 0.35, g: 0.7, type: 'lowpass' }); break;
      case 'hurt': this.tone({ f: 330, to: 110, t: 0.22, g: 0.4, wave: 'sawtooth' }); this.hiss({ f: 800, to: 200, t: 0.14, g: 0.5 }); this.meow(true); break;
      case 'death': [5, 3, 2, 0].forEach((d, i) => this.tone({ f: degree(d), t: 0.5, g: 0.2, wave: 'triangle', at: i * 0.16 })); break;
      case 'respawn': [0, 2, 4, 5].forEach((d, i) => this.tone({ f: degree(d + 5), t: 0.4, g: 0.14, wave: 'triangle', at: i * 0.07 })); break;
      case 'alert': this.tone({ f: 620 * r, to: 930, t: 0.12, g: 0.14, wave: 'square' }); break;
      case 'telegraph': this.tone({ f: e.lob ? 340 : 480, to: e.lob ? 700 : 520, t: 0.16, g: 0.12, wave: 'triangle' }); break;
      case 'impact': this.tone({ f: 120, to: 48, t: 0.16, g: 0.32 }); this.hiss({ f: e.lob ? 900 : 600, to: 150, t: 0.16, g: 0.3 }); break;
      case 'enemyDeath': this.tone({ f: 420 * r, to: 1100, t: 0.12, g: 0.22, wave: 'triangle' }); this.hiss({ f: 1600, to: 400, t: 0.25, g: 0.35 }); this.tone({ f: degree(10), t: 0.3, g: 0.1, at: 0.08 }); break;
      case 'weapon': this.tone({ f: degree(7), t: 0.12, g: 0.14, wave: 'triangle' }); this.hiss({ f: 3200, to: 5200, t: 0.12, g: 0.16 }); break;
      case 'castFail': this.tone({ f: 170, to: 130, t: 0.14, g: 0.16, wave: 'square' }); break;
      case 'castStart': this.tone({ f: degree(3), to: degree(6), t: e.spell === 'star' ? 0.85 : 0.18, g: 0.12, wave: 'triangle', attack: 0.05 }); break;
      case 'spell': this.spell(e.spell); break;
      case 'areaHit': this.tone({ f: e.heavy ? 105 : 125, to: 30, t: e.heavy ? 0.45 : 0.3, g: 0.85 }); this.hiss({ f: 600, to: 80, t: 0.3, g: 0.6, type: 'lowpass' }); break;
      case 'shoot': this.tone({ f: (e.heavy ? 420 : 780) * r, to: e.heavy ? 160 : 1300, t: e.heavy ? 0.3 : 0.12, g: 0.18, wave: 'triangle' }); this.hiss({ f: 3000, to: 1200, t: 0.1, g: 0.16 }); break;
      case 'arc': this.hiss({ f: 5200 * r, to: 900, t: 0.16, g: 0.34, q: 0.6 }); this.tone({ f: 1400 * r, to: 180, t: 0.12, g: 0.13, wave: 'sawtooth' }); break;
      case 'dot': this.hiss({ f: e.element === 'fire' ? 1500 : 2600, to: 700, t: 0.07, g: 0.07 }); break;
      case 'freeze': [12, 14, 16].forEach((d, i) => this.tone({ f: degree(d), t: 0.25, g: 0.07, at: i * 0.03 })); break;
      case 'shatter': for (let i = 0; i < 7; i++) this.tone({ f: 1500 + Math.random() * 3000, t: 0.22, g: 0.07, wave: 'triangle', at: i * 0.018 }); this.hiss({ f: 5000, to: 1400, t: 0.3, g: 0.5, type: 'highpass' }); break;
      case 'tornado': this.hiss({ f: 220, to: 900, t: 1.4, g: 0.55, q: 0.8, attack: 0.3 }); break;
      case 'starLand': this.tone({ f: 95, to: 24, t: 0.9, g: 1 }); this.hiss({ f: 900, to: 60, t: 0.8, g: 0.9, type: 'lowpass' }); [10, 12, 14, 17].forEach((d, i) => this.tone({ f: degree(d), t: 0.9, g: 0.1, wave: 'triangle', at: i * 0.05 })); break;
      case 'purrStop': if (e.broken) this.tone({ f: 300, to: 150, t: 0.16, g: 0.16, wave: 'sawtooth' }); break;
      case 'enemyHeal': [7, 10].forEach((d, i) => this.tone({ f: degree(d), t: 0.3, g: 0.08, at: i * 0.07 })); break;
      case 'burrow': case 'emerge': this.hiss({ f: 260, to: 110, t: 0.3, g: 0.5, type: 'lowpass' }); break;
      case 'blast': this.tone({ f: 140, to: 28, t: 0.5, g: 0.9 }); this.hiss({ f: 1600, to: 100, t: 0.5, g: 0.8, type: 'lowpass' }); break;
      case 'evade': this.hiss({ f: 1200, to: 2600, t: 0.12, g: 0.2 }); break;
      case 'enemySpawn': this.tone({ f: 90, to: 260, t: 0.4, g: 0.15, wave: 'sawtooth', attack: 0.1 }); break;
      case 'campCleared': case 'lanternReady': [5, 7, 9, 10].forEach((d, i) => this.tone({ f: degree(d), t: 0.5, g: 0.16, wave: 'triangle', at: i * 0.09 })); break;
      case 'ambush': this.tone({ f: 70, to: 55, t: 1.4, g: 0.5, wave: 'sawtooth', attack: 0.2 }); break;
      case 'lanternLit': [0, 2, 4, 5, 7, 9, 10, 12].forEach((d, i) => { this.tone({ f: degree(d + 5), t: 1.6, g: 0.13, wave: 'triangle', at: i * 0.11 }); this.tone({ f: degree(d), t: 1.8, g: 0.1, at: i * 0.11 }); }); this.meow(false); break;
    }
  }

  private spell(id: SpellId) {
    switch (id) {
      case 'flame': this.hiss({ f: 300, to: 1500, t: 0.5, g: 0.7, q: 0.6, attack: 0.03 }); this.tone({ f: 110, to: 55, t: 0.35, g: 0.5 }); break;
      case 'frost': this.hiss({ f: 6500, to: 2200, t: 0.45, g: 0.4, q: 0.7 }); [14, 12, 15].forEach((d, i) => this.tone({ f: degree(d), t: 0.3, g: 0.07, at: i * 0.04 })); break;
      case 'thunder': this.hiss({ f: 700, to: 3400, t: 0.2, g: 0.45 }); break;
      // A real purr is a low tone gated about 25 times a second.
      case 'purr': for (let i = 0; i < 60; i++) this.tone({ f: i % 28 < 15 ? 58 : 50, t: 0.045, g: 0.24, wave: 'sawtooth', at: i * 0.05 }); break;
      case 'gale': this.hiss({ f: 420, to: 1500, t: 1.5, g: 0.4, q: 1.4, attack: 0.25 }); break;
      case 'star': this.tone({ f: 1900, to: 210, t: 1.1, g: 0.16, wave: 'triangle' }); this.hiss({ f: 3500, to: 300, t: 1.1, g: 0.25, attack: 0.5 }); break;
    }
  }

  step(gallop: boolean) { this.hiss({ f: gallop ? 260 : 380, to: 130, t: 0.06, g: gallop ? 0.2 : 0.09, type: 'lowpass' }); }
  ui() { this.tone({ f: degree(10), t: 0.09, g: 0.1, wave: 'triangle' }); }

  /** Two formant-ish partials with a pitch arc: small, silly, clearly a cat. */
  private meow(cross: boolean) {
    const b = cross ? 620 : 520, d = cross ? 0.18 : 0.42;
    this.tone({ f: b, to: b * 1.5, t: d * 0.5, g: 0.1, wave: 'sawtooth', attack: 0.03 });
    this.tone({ f: b * 1.5, to: b * 0.8, t: d, g: 0.09, wave: 'sawtooth', at: d * 0.4, attack: 0.02 });
  }

  /** Small generative score: plucked melody at rest, drums and bass when fighting. */
  update(inCombat: boolean, dt: number) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    this.intensity += ((inCombat ? 1 : 0) - this.intensity) * Math.min(1, dt * 2);
    const len = 60 / 112 / 2;
    if (this.nextBeat < c.currentTime - 0.5) this.nextBeat = c.currentTime;
    while (this.nextBeat < c.currentTime + 0.12) {
      const at = this.nextBeat - c.currentTime, b = this.beat++, bar = Math.floor(b / 8), bus = this.music;
      const root = [0, 2, 3, 1][bar % 4]!;
      if (b % 8 === 0) this.tone({ f: degree(root) / 2, t: 1.6, g: 0.22, wave: 'triangle', at, bus, attack: 0.02 });
      const pat = [0, 2, 4, 2, 5, 4, 2, 1][b % 8]!;
      if ((b * 7 + bar * 3) % 5 !== 0) this.tone({ f: degree(root + pat + 5), t: 0.45, g: 0.12, wave: 'triangle', at, bus });
      const k = this.intensity;
      if (k > 0.15) {
        if (b % 4 === 0) this.tone({ f: 130, to: 42, t: 0.18, g: 0.6 * k, at, bus });
        if (b % 4 === 2) this.hiss({ f: 1800, t: 0.1, g: 0.32 * k, at, bus });
        this.hiss({ f: 8000, t: 0.03, g: 0.1 * k, type: 'highpass', at, bus });
        if (b % 2 === 0) this.tone({ f: degree(root + (b % 8 === 6 ? 1 : 0)) / 2, t: 0.2, g: 0.2 * k, wave: 'sawtooth', at, bus });
      }
      this.nextBeat += len;
    }
  }
}
