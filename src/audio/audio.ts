import type { SimEvent } from '../core/events';
import type { SpellId } from '../data/spells';
import type { Settings } from '../save/save';
import { clamp, type V3 } from '../core/math';
import type { Sim } from '../core/sim';
import { HEARTH, roomAt } from '../data/room';
import { MAP } from '../data/world';
import { MAGIC } from '../data/spells';
import { gust } from '../world/terrain';
import { Recordings, type Cut } from './recordings';

type Wave = OscillatorType;
/** A-minor pentatonic across the board, so effects and music always agree. */
const NOTE = (n: number) => 220 * 2 ** (n / 12);
const SCALE = [0, 3, 5, 7, 10];
const degree = (d: number) => NOTE(SCALE[((d % 5) + 5) % 5]! + 12 * Math.floor(d / 5));

/**
 * The hero, the Fluffmite and Kettle Rise are recordings (see SOUND-CREDITS.md).
 * Everything else still uses the old generated sounds until its own area is redone.
 */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private sfx!: GainNode; private music!: GainNode;
  private noise!: AudioBuffer;
  private nextBeat = 0; private beat = 0;
  private intensity = 0;
  private combo = 0; private comboAt = 0;
  rec: Recordings | null = null;
  private voiceAt = -9; private stepN = 0; private room = 0; private crowAt = 14; private sheepAt = 31; private emberAt = 1; private hush = 0;

  constructor(private settings: () => Settings, private sim: Sim) {}
  /** The game moved to another region. */
  follow(sim: Sim) { this.sim = sim; this.mites.clear(); }
  /** Bright lanterns get the full tune. Low ones get a slower, sparser one. */
  low = false;
  /** A page of talk. Nobody has a recorded voice, so only cloth moves. */
  /** One sound from a scene, by name. */
  foley(cut: Cut, gain = 0.6, rate = 1) { this.rec?.play(cut, { rank: 'hit', gain, rate }); }
  /** A mew to start a line on: the same few recorded cats, each at their own pitch. Moths only rustle. */
  speak(who: string) {
    const cat = ({ tansy: 1.5, marrow: 0.95, quince: 1.35, bristle: 1.15, pip: 1.95, dov: 1.05, ros: 1.6, sable: 1.2 } as Record<string, number>)[who];
    if (cat) this.rec?.play('yowl', { rank: 'voice', gain: 0.16, rate: cat }); else if (who !== '*') this.rec?.play('rustle', { rank: 'voice', gain: who === 'flicker' || who === 'button' ? 0.32 : 0.2, rate: 1.25 });
  }
  page() { this.rec?.play('cloth', { rank: 'step', gain: 0.22 }); }

  /** Call from a user gesture; safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
      const c = this.ctx;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -9; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.12;
      this.master = c.createGain(); this.sfx = c.createGain(); this.music = c.createGain();
      this.sfx.connect(this.master); this.music.connect(this.master);
      this.master.connect(comp).connect(c.destination);
      this.rec = new Recordings(c, this.sfx); this.rec.blocked = (p) => !this.sim.physics.clearView({ x: p.x, y: p.y + 0.6, z: p.z }, this.ear);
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

  private ear: V3 = { x: 0, y: 0, z: 0 };
  /** Where the camera is and which way it faces. */
  listen(p: V3, f: V3) { this.ear = p; this.rec?.listen(p, f); }

  /** Lids jump when something heavy lands beside the hearth. */
  rattle(at: V3, force: number) { if (this.rec?.ready) for (let i = 0; i < (force > 0.5 ? 3 : 1); i++) this.rec.play('lid', { rank: 'hit', gain: 0.55 * force / (1 + i), in: 0.05 + i * (0.13 + Math.random() * 0.09), at, size: 5 }); }
  /** The sword tip comes to rest on the ground. */
  settle() { if (!this.rec?.ready) return; this.rec.play(this.ground(), { rank: 'step', gain: 0.28, rate: 0.85 }); this.rec.play('strap', { rank: 'step', gain: 0.14, in: 0.03 }); }
  private ground(): 'soil' | 'grass' { const p = this.sim.player.pos; return this.sim.terrain.pathAt(p.x, p.z) > 0.4 ? 'soil' : 'grass'; }

  private readonly mites = new Set<number>();
  private isMite(i: number) { return this.sim.enemies[i]?.def.id === 'fluffmite'; }

  /** Returns true when a recording has taken care of the event. */
  private recorded(e: SimEvent): boolean {
    const r = this.rec;
    if (!r?.ready) return false;
    const p = this.sim.player;
    switch (e.type) {
      case 'swing': {
        // The rush of air peaks as the blade passes in front, not when the button goes down.
        const mv = p.move, wait = Math.max(0, mv.hitStart - 0.03 - p.stateT);
        if (e.heavy) { r.play('heave', { rank: 'step', gain: 0.85, in: Math.max(0, wait - 0.03) }); r.play('strap', { rank: 'step', gain: 0.3, in: 0.02 }); }
        else r.play('swing', { rank: 'step', gain: 0.5 + 0.08 * e.index, in: wait });
        r.play('cloth', { rank: 'step', gain: 0.22 });
        return true;
      }
      case 'hit': {
        if (!this.isMite(e.enemy) || e.element) return false;
        const big = e.crit || e.heavy, at = e.pos;
        r.play('cut', { rank: 'hit', gain: big ? 0.8 : 0.55, at, size: 6 });
        r.play('thud', { rank: 'hit', gain: big ? 1.25 : 0.8, rate: big ? 0.88 : 1, at, size: 6 });
        r.play('lint', { rank: 'hit', gain: big ? 0.42 : 0.24, in: 0.035, at, size: 5 });
        if (big) r.play('land', { rank: 'hit', gain: 0.7, rate: 0.9, in: 0.008, at, size: 6 });
        return true;
      }
      case 'jump': r.play('cloth', { rank: 'step', gain: 0.4 }); r.play(this.ground(), { rank: 'step', gain: 0.4 }); return true;
      case 'land': { const k = clamp(e.speed / 22, 0.25, 1); r.play('land', { rank: 'step', gain: 0.75 * k }); r.play(this.ground(), { rank: 'step', gain: 0.5 }); r.play('strap', { rank: 'step', gain: 0.35 * k, in: 0.025 }); return true; }
      case 'dodge': r.play('roll', { rank: 'step', gain: 0.6 }); r.play('cloth', { rank: 'step', gain: 0.5, in: 0.05 }); r.play('strap', { rank: 'step', gain: 0.3, in: 0.21 }); return true;
      case 'slamLand': r.play('land', { rank: 'hit', gain: 1.2, rate: 0.82 }); r.play('thud', { rank: 'hit', gain: 1, rate: 0.85 }); r.play('roll', { rank: 'step', gain: 0.3, in: 0.05 }); r.play('strap', { rank: 'step', gain: 0.5, in: 0.02 }); return true;
      case 'hurt': r.play('thud', { rank: 'hit', gain: 1 }); r.play('strap', { rank: 'hit', gain: 0.5 }); this.voice(0.6, 2.2); return true;
      case 'death': r.play('land', { rank: 'hit', gain: 0.8, in: 0.32 }); r.play('cloth', { rank: 'step', gain: 0.6, in: 0.3 }); r.play('strap', { rank: 'step', gain: 0.5, in: 0.36 }); this.hush = 3.5; return true;
      case 'chargeStart': r.play('strap', { rank: 'step', gain: 0.35 }); r.play('cloth', { rank: 'step', gain: 0.3, in: 0.12 }); return true;
      case 'chargeReady': r.play('steel', { rank: 'voice', gain: 0.4 }); return true;
      case 'alert': if (!this.isMite(e.enemy)) return false; r.play('rustle', { rank: 'voice', gain: 0.55, at: e.pos }); return true;
      case 'telegraph': if (!this.isMite(e.enemy)) return false; this.mites.add(e.enemy); r.play('twist', { rank: 'danger', gain: 0.95, at: e.pos, size: 8, wet: 0.2 }); return true;
      case 'impact': {
        for (const i of this.mites) { const m = this.sim.enemies[i]!; if (m.active && Math.hypot(m.pos.x - e.pos.x, m.pos.z - e.pos.z) < 3 && !e.lob) { this.mites.delete(i); r.play('thud', { rank: 'hit', gain: 0.6, at: e.pos }); r.play('lint', { rank: 'hit', gain: 0.25, in: 0.02, at: e.pos }); return true; } }
        return false;
      }
      case 'enemyDeath': if (e.kind !== 'fluffmite') return false; this.mites.delete(e.enemy); r.play('lint', { rank: 'voice', gain: 0.6, in: 0.1, at: e.pos }); r.play('cloth', { rank: 'voice', gain: 0.4, in: 0.18, at: e.pos }); return true;
      case 'stagger': if (!this.isMite(e.enemy)) return false; r.play('rustle', { rank: 'voice', gain: 0.4, at: e.pos }); return true;
      case 'spell': if (e.spell !== 'purr') return false; r.purr(true, MAGIC.purr.time); return true;
      case 'purrStop': r.purr(false); return !e.broken;
      case 'dazzle': r.play('rustle', { rank: 'hit', gain: 0.7, at: e.pos }); r.play('lint', { rank: 'hit', gain: 0.6, in: 0.04, at: e.pos }); return true;
      case 'veil': case 'decoy': r.play('cloth', { rank: 'hit', gain: 0.6, at: e.pos }); r.play('lint', { rank: 'hit', gain: 0.5, in: 0.05, at: e.pos }); return true;
      case 'lift': r.play('swing', { rank: 'hit', gain: 0.6, rate: 0.8, at: e.pos }); r.play('lint', { rank: 'hit', gain: 0.5, at: e.pos }); return true;
      case 'nudge': r.play('grass', { rank: 'step', gain: 0.35 + 0.3 * clamp(e.force / 6, 0, 1), at: e.pos }); r.play('cloth', { rank: 'step', gain: 0.35, at: e.pos }); return true;
      case 'jar': r.play('lid', { rank: 'hit', gain: 0.9, rate: 1.7, at: e.pos }); r.play('lid', { rank: 'hit', gain: 0.5, rate: 2.3, in: 0.05, at: e.pos }); r.play('land', { rank: 'hit', gain: 0.4, at: e.pos }); return true;
      case 'jarSafe': r.play('lid', { rank: 'step', gain: 0.35, rate: 1.4, at: e.pos }); return true;
      case 'squeak': r.play('rustle', { rank: 'voice', gain: 0.6, rate: 1.7, at: e.pos }); return true;
      case 'found': r.play('rustle', { rank: 'voice', gain: 0.6, rate: 1.2, at: e.pos }); r.play('lint', { rank: 'voice', gain: 0.4, at: e.pos }); return true;
      case 'giggle': r.play('yowl', { rank: 'voice', gain: 0.16, rate: 2.3, at: e.pos }); return true;
      // The same lid struck at four speeds, so four notes that always match.
      case 'bell': { const rate = [0.42, 0.5, 0.56, 0.67][e.index % 4]!; r.play('lid', { rank: 'hit', gain: 0.95, rate, take: 0, wet: 0.9, at: e.pos }); r.play('steel', { rank: 'hit', gain: 0.25, rate: rate * 1.4, take: 0, at: e.pos }); return true; }
      case 'petals': r.play('lint', { rank: 'step', gain: 0.3 }); return true;
      case 'phase': r.play('land', { rank: 'hit', gain: 1.1, rate: 0.7, at: e.pos }); r.play('lid', { rank: 'hit', gain: 0.7, at: e.pos }); return true;
      case 'yield': r.play('land', { rank: 'hit', gain: 0.8, at: e.pos }); r.play('strap', { rank: 'hit', gain: 0.6, in: 0.1, at: e.pos }); return true;
      case 'swept': r.play('roll', { rank: 'hit', gain: 0.8 }); r.play('cloth', { rank: 'step', gain: 0.6, in: 0.06 }); return true;
    }
    return false;
  }

  /** One small cat noise, and not again until it would mean something. */
  private voice(gain: number, gap: number) {
    const t = this.ctx!.currentTime; if (t - this.voiceAt < gap) return;
    this.voiceAt = t; this.rec!.play('yowl', { rank: 'voice', gain });
  }

  /** Wind that follows the same gusts as the grass, a kettle, embers, and now and then something alive. */
  private ambience(dt: number, time: number, room: number) {
    const r = this.rec; if (!r?.ready) return;
    this.hush = Math.max(0, this.hush - dt); r.space(room);
    const w = room * (this.hush > 0 ? 0.15 : 1), hearth = { x: HEARTH.x, y: this.sim.terrain.heightAt(HEARTH.x, HEARTH.z) + 1, z: HEARTH.z };
    r.bed('wind', w * (0.16 + 0.5 * gust(time))); r.bed('boil', MAP ? 0 : w * 0.4, hearth);
    if (w < 0.5) return;
    if (!MAP && (this.emberAt -= dt) < 0) { this.emberAt = Math.random() < 0.4 ? 0.06 + Math.random() * 0.2 : 0.7 + Math.random() * 3.6; r.play('ember', { rank: 'ambience', gain: 0.1 + Math.random() * 0.22, at: hearth, size: 2.5 }); }
    if (!(MAP && this.low) && (this.crowAt -= dt) < 0) { this.crowAt = 28 + Math.random() * 60; const a = -0.4 + Math.random() * 1.1; r.play('crow', { rank: 'ambience', gain: 0.45, at: { x: Math.sin(a) * 88, y: 26, z: Math.cos(a) * 88 }, size: 14, wet: 1 }); }
    if (!MAP && (this.sheepAt -= dt) < 0) { this.sheepAt = 50 + Math.random() * 90; r.play('sheep', { rank: 'ambience', gain: 0.4, at: { x: -70, y: 22, z: 96 }, size: 12, wet: 1 }); }
  }

  handle(e: SimEvent) {
    if (!this.ctx || this.recorded(e)) return;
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

  step(gallop: boolean) {
    const r = this.rec, n = this.stepN++;
    if (r?.ready) {
      const g = this.ground();
      r.play(g, { rank: 'step', gain: gallop ? 0.42 : 0.3 }); if (gallop) r.play(g, { rank: 'step', gain: 0.34, in: 0.055 + Math.random() * 0.02 });
      r.play('cloth', { rank: 'step', gain: gallop ? 0.17 : 0.1, in: 0.03 }); if (n % 2) r.play('strap', { rank: 'step', gain: gallop ? 0.15 : 0.08, in: 0.02 });
      return;
    }
    this.oldStep(gallop);
  }
  private oldStep(gallop: boolean) { this.hiss({ f: gallop ? 260 : 380, to: 130, t: 0.06, g: gallop ? 0.2 : 0.09, type: 'lowpass' }); }
  ui() { this.tone({ f: degree(10), t: 0.09, g: 0.1, wave: 'triangle' }); }

  /** Two formant-ish partials with a pitch arc: small, silly, clearly a cat. */
  private meow(cross: boolean) {
    const b = cross ? 620 : 520, d = cross ? 0.18 : 0.42;
    this.tone({ f: b, to: b * 1.5, t: d * 0.5, g: 0.1, wave: 'sawtooth', attack: 0.03 });
    this.tone({ f: b * 1.5, to: b * 0.8, t: d, g: 0.09, wave: 'sawtooth', at: d * 0.4, attack: 0.02 });
  }

  /** Small generative score: plucked melody at rest, drums and bass when fighting. */
  update(inCombat: boolean, dt: number, time: number, playing: boolean) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    // Kettle Rise has no score. The wind is enough.
    this.room = roomAt(this.sim.player.pos.x, this.sim.player.pos.z);
    this.music.gain.setTargetAtTime(this.settings().music * 0.5 * (1 - this.room), c.currentTime, 0.4);
    if (playing) this.ambience(dt, time, this.room);
    this.intensity += ((inCombat ? 1 : 0) - this.intensity) * Math.min(1, dt * 2);
    const len = 60 / (this.low ? 78 : 112) / 2;
    if (this.nextBeat < c.currentTime - 0.5) this.nextBeat = c.currentTime;
    while (this.nextBeat < c.currentTime + 0.12) {
      const at = this.nextBeat - c.currentTime, b = this.beat++, bar = Math.floor(b / 8), bus = this.music;
      const root = [0, 2, 3, 1][bar % 4]!;
      if (b % 8 === 0) this.tone({ f: degree(root) / 2, t: 1.6, g: 0.22, wave: 'triangle', at, bus, attack: 0.02 });
      const pat = [0, 2, 4, 2, 5, 4, 2, 1][b % 8]!;
      if ((b * 7 + bar * 3) % 5 !== 0 && !(this.low && b % 2)) this.tone({ f: degree(root + pat + 5), t: 0.45, g: 0.12, wave: 'triangle', at, bus });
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
