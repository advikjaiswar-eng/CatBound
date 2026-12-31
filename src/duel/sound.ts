import { Recordings, type Cut } from '../audio/recordings';
import type { V3 } from '../core/math';
import type { WeaponId } from '../data/weapons';
import { Battle } from './battle';
import type { AshMoment } from './ash';
import { Dirge, Town } from './dirge';
import type { Duel, DuelEvent } from './duel';
import type { Moment } from './ending';
import type { VigilMoment } from './vigil';
import type { Name } from './keeper';

type Noise = readonly [cut: Cut, gain: number, rate: number, wait: number];
const LIFT: Noise[] = [['creak', 0.7, 1.25, 0], ['strap', 0.5, 0.75, 0]];
/** What you hear on the first frame of each move. */
const WIND: Record<Name, Noise[]> = {
  Knock: LIFT, 'False Knock': LIFT, 'Two-Step': [['steel', 0.6, 0.6, 0], ['stones', 0.4, 1.1, 0.05]], 'Long Walk': [['land', 0.8, 0.6, 0], ['strap', 0.6, 0.95, 0.06], ['land', 0.7, 0.62, 0.26]],
  'Low Sweep': [['stones', 0.6, 0.7, 0], ['cloth', 0.7, 0.6, 0.03]], Shoulder: [['lid', 0.4, 0.75, 0], ['heave', 0.7, 1.15, 0.04]], Snuff: [['gust', 0.9, 0.55, 0], ['ring', 0.5, 0.36, 0.05]], 'Bell Drop': [['twist', 0.7, 0.65, 0], ['creak', 0.6, 0.7, 0.05]], Swat: [['strap', 0.7, 1.5, 0], ['swing', 0.4, 1.3, 0.02]],
};

/** Every sound is one of the game's own recordings. A sharp parry is three at once: the edge, the weight, and the ring after. */
export class Sound {
  private ctx: AudioContext | null = null; private r: Recordings | null = null; dirge: Dirge | null = null; town: Town | null = null; battle: Battle | null = null; private master!: GainNode; private band!: GainNode; volume = 0.8; private song = 0.8; private scraped = -99; /** The sea, a long way down. Only at the summit, and only until the fight. */ private surf: GainNode | null = null; private tide: HTMLAudioElement | null = null; private deep = 0; seaUrl = '';
  constructor(private readonly duel: Duel) {}
  /** Browsers only allow sound after a press. */
  /** Everything the ending needs has loaded. */ get ready() { return !!this.r?.ready && !!this.dirge?.ready && !!this.town?.ready; }
  wake() {
    if (this.ctx) { if (this.ctx.state !== 'running') void this.ctx.resume(); return; }
    try { const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' })), comp = c.createDynamicsCompressor(); comp.threshold.value = -7; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.12; this.master = c.createGain(); this.master.gain.value = this.volume * 1.7; this.master.connect(comp).connect(c.destination); this.r = new Recordings(c, this.master); this.band = c.createGain(); this.band.gain.value = this.song * 1.25; this.band.connect(this.master); this.dirge = new Dirge(c, this.band); this.town = new Town(c, this.master); this.battle = new Battle(c, this.band); this.flood(); } catch { this.ctx = null; }
  }
  level(v: number) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v * 1.7, this.ctx.currentTime, 0.02); }
  /** The music, against everything else. */
  music(v: number) { this.song = v; if (this.ctx) this.band.gain.setTargetAtTime(v * 1.25, this.ctx.currentTime, 0.02); }
  /** After every frame of the fight. */ tick() { this.battle?.tick(this.duel); }
  private flood() { if (!this.seaUrl || !this.ctx) return; const a = (this.tide = new Audio(this.seaUrl)); a.loop = true; this.surf = this.ctx.createGain(); this.surf.gain.value = this.deep; this.ctx.createMediaElementSource(a).connect(this.surf).connect(this.master); if (this.deep > 0) void a.play().catch(() => {}); }
  /** How loud it is, and the seconds it takes to get there. At nothing it stops. */
  private sea(v: number, secs: number) { this.deep = v; if (!this.surf || !this.ctx) return; this.surf.gain.setTargetAtTime(v, this.ctx.currentTime, secs / 3); if (v > 0) void this.tide!.play().catch(() => {}); else { const a = this.tide!; setTimeout(() => { if (this.deep <= 0) a.pause(); }, secs * 1500); } }
  close() { this.tide?.pause(); void this.ctx?.close(); this.ctx = null; }
  sleep(on: boolean) { if (this.tide && this.deep > 0) { if (on) this.tide.pause(); else void this.tide.play().catch(() => {}); } if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }
  listen(p: V3, f: V3) { this.r?.listen(p, f); }
  /** Milliseconds between asking for a sound and it leaving the machine, as far as the browser knows. */
  get late() { return this.ctx ? Math.round((this.ctx.baseLatency + (this.ctx.outputLatency || 0)) * 1000) : null; }

  /** A sound that belongs to an effect: always the same recording, so it can be learned. */
  cue(cut: Cut, take: number, gain: number, who: 0 | 1) { const b = who ? this.duel.keeper : this.duel.wick; if (who) this.battle?.duck(); this.r?.play(cut, { rank: who ? 'danger' : 'step', gain, take, at: { x: b.x, y: 1.8, z: b.z }, size: 8 }); }

  /** For the tapping test: plays a beat `secs` from now, and says when that will be on the page's own clock. */
  beat(secs: number, first: boolean) { const c = this.ctx; if (!c || !this.r) return null; this.r.play('lid', { rank: 'deflect', gain: first ? 0.9 : 0.6, rate: 1.4, take: 2, in: secs }); return performance.now() + secs * 1000; }

  /** The part of a swing that cuts the air. */
  private whoosh(arm: WeaponId, wait: number, force: number, shot: boolean) { const r = this.r!; if (shot) { r.play('fire', { rank: 'step', gain: force > 20 ? 0.7 : 0.4, rate: force > 20 ? 1 : 1.6, in: wait }); r.play('swing', { rank: 'step', gain: 0.35, rate: 1.5, in: wait }); } else r.play('swing', { rank: 'step', gain: Math.min(0.9, 0.35 + force / 50), rate: { sword: 0.95, claws: 1.65, hammer: 0.58, staff: 1.15 }[arm] * (force > 20 ? 0.85 : 1), in: wait }); }

  /** At the lamp. The sea is under all of it, the bell's own music comes back a layer at a time, and nothing here is loud until the lamp itself takes. */
  private vigil(what: VigilMoment, n: number, at: V3) {
    const r = this.r!, near = { at, size: 7 } as const;
    switch (what) {
      case 'spark': r.play('fire', { rank: 'voice', gain: 0.22 + n * 0.002, rate: 1.7 - n * 0.006, ...near }); return;
      case 'touch': r.play('cloth', { rank: 'voice', gain: 0.4, rate: 0.7, ...near }); return;
      case 'sinks': r.play('gust', { rank: 'ambience', gain: 0.16, rate: 0.6 }); return;
      case 'full': r.play('cloth', { rank: 'voice', gain: 0.4, rate: 0.6, ...near }); r.play('chime', { rank: 'voice', gain: 0.3, rate: 0.75, take: 1 }); return;
      case 'run': r.play('fire', { rank: 'voice', gain: 0.5, rate: 1.3 }); r.play('fire', { rank: 'voice', gain: 0.4, rate: 1.6, in: 0.8 }); return;
      case 'lit': if (n) return; r.play('fire', { rank: 'danger', gain: 1.1, rate: 0.55 }); r.play('boom', { rank: 'danger', gain: 0.45, rate: 0.7 }); r.play('gust', { rank: 'hit', gain: 0.5, rate: 0.5, in: 0.05 }); return;
      case 'set': r.play('creak', { rank: 'hit', gain: 0.9, rate: 0.5 }); r.play('creak', { rank: 'hit', gain: 0.7, rate: 0.42, in: 0.7 }); r.play('lid', { rank: 'hit', gain: 0.8, rate: 0.5, in: 1.5 }); if (n) r.play('fire', { rank: 'hit', gain: 0.8, rate: 0.5, in: 0.8 }); return;
      case 'over': this.sea(0.3, 1.2); return; default:
    }
  }

  /** After the light: a great deal of noise a long way down, and then hardly any. */
  private ash(what: AshMoment, n: number) {
    const r = this.r!, D = this.duel.wick, near = { at: { x: D.x, y: 0.7, z: D.z }, size: 5 } as const; switch (what) {
      case 'pour': this.sea(0.5, 2); r.play('gust', { rank: 'hit', gain: 0.5, rate: 0.45 }); return; case 'ship': r.play('creak', { rank: 'voice', gain: 0.35, rate: 0.6, wet: 0.8 }); r.play('creak', { rank: 'voice', gain: 0.3, rate: 0.5, wet: 0.8, in: 4.2 }); return;
      case 'flake': this.sea(0.34, 1.5); r.play('lint', { rank: 'voice', gain: 0.5, rate: 0.7, ...near }); return; case 'falls': r.play('gust', { rank: 'ambience', gain: 0.28, rate: 0.4 }); return;
      case 'coat': r.play('cloth', { rank: 'voice', gain: 0.8, rate: 0.5, ...near }); r.play('strap', { rank: 'voice', gain: 0.25, rate: 0.6, in: 0.35, ...near }); return;
      case 'boats': this.sea(0.42, 3); for (const [t, g, k] of [[0, 0.6, 0.9], [0.55, 0.45, 1.1], [1.1, 0.35, 1.25]] as const) r.play('paper', { rank: 'voice', gain: g, rate: k, in: t }); return;
      // Every bell in the harbour, once. Nobody down there is pulling a rope.
      case 'toll': r.play('ring', { rank: 'danger', gain: [0.5, 0.42, 0.55, 0.48, 0.6, 0.52, 0.66, 0.9][n]!, take: [1, 3, 0, 2, 1, 3, 2, 0][n]!, rate: [0.75, 0.75, 0.75, 0.75, 0.5, 0.5, 0.5, 0.5][n]!, wet: 1 }); return; case 'black': if (!n) r.play('ring', { rank: 'danger', gain: 0.8, take: 0, rate: 0.375, wet: 1 }); this.sea(0.2, 0.3); return; default:
    }
  }
  /** How he dies. His bell, a drum, and at the end a knock; the music under them is in dirge.ts. */
  private last(what: Moment, n: number, at: V3) {
    const r = this.r!, far = { at, size: 14 } as const, bell = (gain: number, rate: number, wait = 0) => r.play('ring', { rank: 'danger', gain, rate, take: 1, wet: 1, in: wait });
    switch (what) {
      case 'fell': r.purr(false); r.play('cut', { rank: 'danger', gain: 1, rate: 0.55 }); r.play('boom', { rank: 'danger', gain: 0.9, rate: 0.55 }); bell(0.5, 0.4, 0.05); r.play('heave', { rank: 'voice', gain: 0.8, rate: 0.55, in: 0.7, ...far }); r.play('land', { rank: 'hit', gain: 1, rate: 0.6, in: 1.5, ...far }); return;
      case 'gather': r.play('gust', { rank: 'hit', gain: 0.3 + n * 0.05, rate: 1.6 - n * 0.08 }); if (n % 2 === 0) r.play('drum', { rank: 'hit', gain: 0.4 + n * 0.06, rate: 0.55 }); if (n === 3) r.play('creak', { rank: 'voice', gain: 0.7, rate: 0.7, ...far }); if (n === 8) r.play('heave', { rank: 'voice', gain: 1, rate: 0.6, ...far }); return;
      case 'break': r.play('clang', { rank: 'danger', gain: 1.4, rate: 0.9 }); r.play('steel', { rank: 'danger', gain: 0.7, rate: 1.2 }); r.play('boom', { rank: 'danger', gain: 1.2, rate: 0.6 }); bell(1, 0.75, 0.01); bell(0.6, 0.5, 0.04); r.play('stones', { rank: 'hit', gain: 0.8, rate: 0.7, in: 0.12 }); for (const t of [1.2, 1.6, 2.0]) r.play('swing', { rank: 'step', gain: 0.35, rate: 0.7, in: t }); return;
      case 'mercy': r.play('heave', { rank: 'voice', gain: 0.8, rate: 0.5, ...far }); r.play('strap', { rank: 'voice', gain: 0.5, rate: 0.6, in: 0.4, ...far }); return;
      case 'stuck': r.play('thud', { rank: 'danger', gain: n ? 1.2 : 0.7, rate: 0.7, ...far }); if (n) r.play('stones', { rank: 'hit', gain: 0.8, rate: 0.8, in: 0.02, ...far }); bell(n ? 0.8 : 0.4, 0.6, 0.02); return;
      case 'knees': r.play('land', { rank: 'hit', gain: 1, rate: 0.6, ...far }); r.play('cloth', { rank: 'step', gain: 0.7, rate: 0.6, in: 0.05 }); return;
      case 'bell': bell(1.2, 0.5); bell(0.6, 0.75, 0.01); if (n > 1) bell(0.5, 1, 0.02); if (n > 2) { bell(0.7, 0.25, 0.03); r.play('boom', { rank: 'danger', gain: 0.7, rate: 0.5 }); } r.play('thud', { rank: 'hit', gain: 0.4, rate: 1.3 }); return;
      case 'moth': r.play('gust', { rank: 'ambience', gain: 0.4, rate: 0.6 }); for (const t of [0.2, 0.9, 1.5, 2.1, 2.7]) r.play('rustle', { rank: 'voice', gain: 0.28, rate: 1.5, in: t }); return;
      case 'lands': r.play('lint', { rank: 'voice', gain: 0.6, rate: 0.8 }); r.play('chime', { rank: 'voice', gain: 0.25, rate: 0.75, take: 1, in: 0.1 }); return;
      case 'gone': r.play('gust', { rank: 'danger', gain: 0.7, rate: 0.5 }); r.play('cloth', { rank: 'voice', gain: 0.9, rate: 0.5, in: 0.15 }); for (const [i, k] of [1, 1.25, 1.5].entries()) r.play('chime', { rank: 'voice', gain: 0.35, rate: k, take: 1, in: 0.2 + i * 0.35 }); r.play('lid', { rank: 'hit', gain: 0.4, rate: 0.9, in: 0.86 }); return;
      // Up a scale with no wrong notes in it.
      case 'light': r.play('chime', { rank: 'voice', gain: 0.4, rate: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3][n % 5]! * [0.5, 1, 2, 3][Math.min(3, Math.floor(n / 5))]!, take: 1 }); return;
      case 'far': r.play('gust', { rank: 'ambience', gain: 0.6, rate: 0.5 }); bell(0.25, 0.5, 0.4); return;
      case 'knock': r.play('thud', { rank: 'danger', gain: 0.8, rate: 1.25 }); if (n === 2) bell(0.35, 0.5, 0.05); return;
      case 'out': r.play('gust', { rank: 'hit', gain: 0.22, rate: 2.2 }); return;
      default:
    }
  }

  handle(e: DuelEvent) {
    if (e.type === 'summit' || e.type === 'wake' && this.duel.summit) this.sea(0.5, 1.5); else if (e.type === 'name' && e.n < 0) this.sea(0, 1.4); else if (e.type === 'entered') this.sea(0, 0.5); else if (e.type === 'vigil' && (e.what === 'wake' || e.what === 'cut')) this.sea(0.62, 2.5);
    const r = this.r; if (!r) return; const k = this.duel.keeper, foe = { x: k.x, y: 1.3, z: k.z }, near = { at: foe, size: 6 } as const;
    switch (e.type) {
      case 'swing': {
        if (e.kind === 'light' && e.arm === 'sword') { r.play('swing', { rank: 'step', gain: e.n === 2 ? 0.75 : 0.5, rate: [1.15, 1.28, 0.86][e.n]!, in: e.n === 2 ? 0.12 : 0.05 }); if (e.n === 2) r.play('strap', { rank: 'step', gain: 0.4 }); return; }
        // Each weapon has its own pitch and its own second noise. The whoosh waits for the part that cuts.
        const m = this.duel.wick.move, held = e.kind === 'heavy' ? 0 : 1; if (e.kind !== 'light') r.play('strap', { rank: 'step', gain: 0.45, rate: 0.9 }); if (e.arm === 'hammer') r.play('creak', { rank: 'step', gain: 0.35, rate: 1.1 }); if (held) for (const h of m.hits) this.whoosh(e.arm, Math.max(0, (h.on[0] - 4) / 60), m.damage, !!h.shot); return;
      }
      case 'cut': if (e.arm !== 'sword' || e.shot) {
        const at = { at: e.at, size: 6 }; if (e.shot) { r.play('thud', { rank: 'hit', gain: e.kind === 'heavy' ? 1.1 : 0.55, rate: 1.3, ...at }); r.play('fire', { rank: 'hit', gain: e.kind === 'heavy' ? 0.6 : 0.3, rate: 1.7, ...at }); } else if (e.arm === 'claws') { r.play('cut', { rank: 'hit', gain: 0.55, rate: 1.45, ...at }); r.play('cloth', { rank: 'hit', gain: 0.45, rate: 1.3, ...at }); }
        else if (e.arm === 'hammer') { r.play('thud', { rank: 'hit', gain: 1.4, rate: 0.7, ...at }); r.play('lid', { rank: 'hit', gain: 0.55, rate: 0.6, in: 0.01, ...at }); r.play('stones', { rank: 'hit', gain: 0.3, in: 0.03, ...at }); } else { r.play('thud', { rank: 'hit', gain: 0.95, rate: 1.1, ...at }); r.play('creak', { rank: 'hit', gain: 0.3, rate: 1.6, ...at }); }
        if (e.crit) { r.play('cut', { rank: 'hit', gain: 0.9, rate: 0.9, ...at }); r.play('chime', { rank: 'hit', gain: 0.3, rate: 1.5, take: 2 }); } return;
      } r.play('cut', { rank: 'hit', gain: e.heavy ? 0.85 : 0.6, at: e.at, size: 6 }); r.play('thud', { rank: 'hit', gain: e.heavy ? 1.2 : 0.75, rate: e.heavy ? 0.85 : 1.05, at: e.at, size: 6 }); r.play('cloth', { rank: 'hit', gain: 0.3, in: 0.03, at: e.at }); if (e.heavy) r.play('lid', { rank: 'hit', gain: 0.35, rate: 0.8, in: 0.01, at: e.at }); return;
      case 'parry': r.play('cloth', { rank: 'step', gain: 0.45, rate: 1.3 }); r.play(this.duel.wick.arm.id === 'staff' ? 'creak' : 'steel', { rank: 'step', gain: 0.16, rate: this.duel.wick.arm.id === 'hammer' ? 1 : 1.5 }); return;
      case 'miss': r.play('swing', { rank: 'step', gain: 0.4, rate: 1.5 }); r.play('cloth', { rank: 'step', gain: 0.4, in: 0.03 }); return;
      case 'dodge': r.play('roll', { rank: 'step', gain: 0.55 }); r.play('cloth', { rank: 'step', gain: 0.5, in: 0.04 }); r.play('land', { rank: 'step', gain: 0.3, rate: 1.2, in: 0.28 }); return;
      case 'step': if (e.who === 'wick') r.play('soil', { rank: 'step', gain: e.run ? 0.34 : 0.2, rate: 1.15 }); else { r.play('land', { rank: 'step', gain: 0.32, rate: 0.75, ...near }); r.play('strap', { rank: 'step', gain: 0.16, rate: 0.8, ...near }); } return;
      case 'jump': r.play('cloth', { rank: 'step', gain: 0.5, rate: 1.2 }); r.play('soil', { rank: 'step', gain: 0.4, rate: 0.9, in: 0.03 }); return;
      case 'land': r.play('land', { rank: 'step', gain: 0.34, rate: 1.35 }); return;
      // Each attack starts with its own noise. Knock and False Knock start with the same one, on purpose.
      case 'wind': for (const [cut, gain, rate, wait] of WIND[e.attack]) r.play(cut, { rank: 'danger', gain, rate, in: (wait ?? 0) * k.tempo, ...near, size: 8 }); return;
      case 'leap': r.play('heave', { rank: 'danger', gain: 1, rate: 0.7, ...near, size: 9 }); r.play('cloth', { rank: 'danger', gain: 0.9, rate: 0.6, ...near }); r.play('stones', { rank: 'hit', gain: 0.5, ...near }); return;
      case 'ring': r.play('boom', { rank: 'danger', gain: 0.9, rate: 0.8, at: e.at, size: 9 }); r.play('ring', { rank: 'danger', gain: 0.8, rate: 0.42, take: 1, wet: 0.7, at: e.at, size: 9 }); r.play('stones', { rank: 'danger', gain: 0.6, rate: 0.7, in: 0.18, at: e.at, size: 9 }); return;
      case 'scrape': { const now = this.duel.t; if (now - this.scraped < (e.hard ? 9 : 24)) return; this.scraped = now; r.play('steel', { rank: 'danger', gain: e.hard ? 0.75 : 0.2, rate: e.hard ? 0.52 : 0.42, at: e.at, size: 7 }); r.play('stones', { rank: 'step', gain: e.hard ? 0.5 : 0.16, rate: 0.8, at: e.at, size: 6 }); return; }
      // Between strings. A feint creaks like a Knock, only softer, for anybody who is listening.
      case 'mood': if (e.mood === 'feint') r.play('creak', { rank: 'voice', gain: 0.3, rate: 1.25, ...near }); else if (e.mood === 'still') { r.play('clang', { rank: 'voice', gain: 0.16, rate: 0.5, in: 0.25, ...near }); r.play('strap', { rank: 'voice', gain: 0.3, rate: 0.7, ...near }); } else if (e.mood === 'walk') r.play('strap', { rank: 'voice', gain: 0.36, rate: 0.85, ...near }); return;
      case 'heave': r.play('heave', { rank: 'danger', gain: 0.85, rate: 0.8, ...near, size: 8 }); r.play('swing', { rank: 'danger', gain: 0.6, rate: 0.62, ...near, size: 8 }); return;
      case 'floor': r.play('thud', { rank: 'hit', gain: 0.9, rate: 0.75, at: e.at, size: 7 }); r.play('stones', { rank: 'hit', gain: 0.4, at: e.at, size: 6, in: 0.01 }); r.play('clang', { rank: 'hit', gain: e.attack === 'Knock' ? 0.22 : 0.4, rate: e.attack === 'Bell Drop' ? 0.42 : 0.6, at: e.at, size: 6 }); if (e.attack === 'Snuff') r.play('lid', { rank: 'hit', gain: 0.9, rate: 0.5, at: e.at, size: 7 }); return;
      case 'blow': {
        if (e.ruling === 'clean') { r.play('steel', { rank: 'deflect', gain: 0.5, rate: 1.05 }); r.play('thud', { rank: 'deflect', gain: 0.75, rate: 1 }); r.play('clang', { rank: 'deflect', gain: 0.32, rate: 1.1 }); r.play('ring', { rank: 'deflect', gain: 0.16, rate: 1.1, take: 1, wet: 0.9 }); return; }
        if (e.ruling === 'sharp') {
          // Up through the string, and home on the last one.
          const togo = e.last ? 0 : Math.max(1, k.attack.blows.length - 1 - e.n), note = [1, 0.75, 0.67, 0.6][Math.min(3, togo)]!;
          r.play('clang', { rank: 'deflect', gain: 1.15, rate: 1.42 * note }); r.play('steel', { rank: 'deflect', gain: 0.5, rate: 1.7 * note }); r.play('thud', { rank: 'deflect', gain: 0.8, rate: 0.9 }); r.play('ring', { rank: 'deflect', gain: e.last ? 0.75 : 0.5, rate: 1.5 * note, take: 1, wet: 0.9, in: 0.006 }); if (e.last) r.play('lid', { rank: 'deflect', gain: 0.45, rate: 0.8, in: 0.05, ...near }); return;
        }
        if (e.ruling === 'guard') { r.play('lid', { rank: 'deflect', gain: 0.8, rate: 0.62 }); r.play('thud', { rank: 'deflect', gain: 1, rate: 0.8 }); r.play('strap', { rank: 'hit', gain: 0.5 }); return; }
        if (e.ruling === 'hit') { if (e.stole) r.play('gust', { rank: 'hit', gain: 0.8, rate: 0.6 }); if (e.attack === 'Shoulder') r.play('lid', { rank: 'hit', gain: 0.6, rate: 0.7 }); r.play('thud', { rank: 'hit', gain: 1.2, rate: 0.85 }); r.play('land', { rank: 'hit', gain: 0.7 }); r.play('strap', { rank: 'hit', gain: 0.5 }); r.play('yowl', { rank: 'voice', gain: 0.35, rate: 1.25, in: 0.03 }); return; }
        if (e.ruling === 'jumped') { r.play('stones', { rank: 'hit', gain: 0.5, rate: 0.9, ...near }); return; }
        r.play('swing', { rank: 'hit', gain: 0.6, rate: 0.7, ...near }); return;
      }
      case 'charged': r.play('chime', { rank: 'step', gain: 0.35, rate: 1.2, take: 1 }); return;
      case 'brace': r.play('strap', { rank: 'step', gain: 0.4, rate: 1.1 }); return;
      case 'loose': r.play('swing', { rank: 'step', gain: 0.6, rate: 0.9 }); r.play('cloth', { rank: 'step', gain: 0.5 }); return;
      case 'swap': r.play('strap', { rank: 'step', gain: 0.5, rate: 1.2 }); r.play(e.arm === 'staff' ? 'creak' : 'steel', { rank: 'step', gain: 0.3, rate: { sword: 1.2, claws: 1.7, hammer: 0.7, staff: 1.3 }[e.arm], in: 0.05 }); return;
      case 'bolt': this.whoosh('staff', 0, e.big ? 30 : 8, true); return;
      case 'quake': r.play(e.by === 'star' ? 'boom' : 'thud', { rank: 'hit', gain: 1.1, rate: e.by === 'star' ? 0.9 : 0.65, at: e.at, size: 8 }); r.play('stones', { rank: 'hit', gain: 0.6, rate: 0.85, in: 0.02, at: e.at, size: 7 }); if (e.by === 'star') r.play('ring', { rank: 'hit', gain: 0.5, rate: 0.8, take: 3, wet: 0.8, at: e.at, size: 8 }); else r.play('land', { rank: 'hit', gain: 0.7, rate: 0.7, at: e.at }); return;
      case 'mark': r.play('swing', { rank: 'step', gain: 0.7, rate: 1.4 }); r.play('roll', { rank: 'step', gain: 0.4, rate: 1.3 }); return;
      case 'waxed': r.play('splat', { rank: 'hit', gain: 0.6, rate: 1.1, at: e.at, size: 6 }); r.play('fire', { rank: 'hit', gain: 0.35, rate: 1.5, in: 0.06, at: e.at }); return;
      case 'pop': r.play('boom', { rank: 'deflect', gain: 0.9, rate: 1.25, at: e.at, size: 8 }); r.play('fire', { rank: 'deflect', gain: 0.9, rate: 0.9, in: 0.02, at: e.at, size: 7 }); r.play('splat', { rank: 'hit', gain: 0.6, rate: 0.8, at: e.at, size: 6 }); return;
      case 'slip': r.play('roll', { rank: 'step', gain: 0.45, rate: 1.25 }); r.play('cloth', { rank: 'step', gain: 0.5 }); return;
      case 'drink': r.play('cup', { rank: 'step', gain: 0.5 }); r.play('cloth', { rank: 'step', gain: 0.35 }); return;
      case 'gulp': r.play('cup', { rank: 'voice', gain: 0.45, rate: 0.8 }); r.play('mew', { rank: 'voice', gain: 0.3, rate: 1.1, in: 0.1 }); return;
      case 'cast': if (e.spell === 'star') { r.play('chime', { rank: 'voice', gain: 0.4, rate: 0.7, take: 0 }); r.play('chime', { rank: 'voice', gain: 0.4, rate: 0.9, take: 1, in: 0.4 }); } else r.play('cloth', { rank: 'step', gain: 0.4, rate: 1.1 }); return;
      // The story's own recordings for each spell.
      case 'spell': switch (e.spell) {
        case 'purr': r.purr(true, 3); return; case 'flame': r.play('fire', { rank: 'voice', gain: 1, rate: 0.9 }); r.play('heave', { rank: 'voice', gain: 0.5 }); r.play('fire', { rank: 'voice', gain: 0.5, rate: 0.7, in: 0.12 }); return;
        case 'frost': r.play('frost', { rank: 'voice', gain: 0.8 }); r.play('gust', { rank: 'voice', gain: 0.4, rate: 1.4 }); r.play('frost', { rank: 'voice', gain: 0.5, rate: 0.8, in: 0.11 }); return; case 'thunder': r.play('drum', { rank: 'voice', gain: 0.4, rate: 1.1 }); r.play('swing', { rank: 'step', gain: 0.6, rate: 0.9 }); return;
        case 'gale': r.play('gust', { rank: 'voice', gain: 1 }); r.play('gust', { rank: 'voice', gain: 0.6, rate: 0.7, in: 0.5 }); return; case 'star': r.play('gust', { rank: 'voice', gain: 0.8, rate: 0.6 }); r.play('chime', { rank: 'voice', gain: 0.3, rate: 0.5, take: 3 }); return;
      } return;
      case 'purrStop': r.purr(false); return;
      case 'zap': r.play('bolt', { rank: 'hit', gain: 0.95, wet: 0.9, at: e.to, size: 8 }); r.play('drum', { rank: 'hit', gain: 0.5, rate: 0.8 }); return;
      case 'fire': r.play('fire', { rank: 'hit', gain: 1, rate: 0.7, ...near }); return;
      case 'held': if (e.why === 'ice') { r.play('frost', { rank: 'hit', gain: 1, rate: 0.7, ...near }); r.play('glass', { rank: 'hit', gain: 0.3, rate: 0.7, ...near }); } else { r.play('heave', { rank: 'voice', gain: 0.7, rate: 1.1, ...near }); r.play('strap', { rank: 'voice', gain: 0.5, rate: 0.8, in: 0.1, ...near }); } return;
      case 'free': if (e.why === 'ice') r.play('glass', { rank: 'hit', gain: e.shattered ? 1 : 0.35, rate: e.shattered ? 0.8 : 1.2, at: e.at, size: 7 }); return;
      case 'trick': r.play(e.trick === 'veil' ? 'cloth' : e.trick === 'lift' ? 'swing' : 'rustle', { rank: 'voice', gain: 0.65, at: e.at }); r.play('lint', { rank: 'voice', gain: 0.6, in: 0.04, at: e.at }); return;
      case 'decoy': r.play('cloth', { rank: 'step', gain: 0.6, at: e.at }); r.play('lint', { rank: 'step', gain: 0.5, in: 0.05, at: e.at }); return;
      case 'fail': r.play('lid', { rank: 'step', gain: 0.25, rate: 1.9 }); return;
      case 'begin': r.purr(false); this.dirge?.hush(); this.battle?.begin(); return;
      // Said without words: a breath from him, a flutter from her.
      case 'say': if (e.who === 'him') { r.play('heave', { rank: 'voice', gain: 0.7, rate: 0.55, ...near }); r.play('strap', { rank: 'voice', gain: 0.4, rate: 0.6, in: 0.3, ...near }); } else r.play('rustle', { rank: 'voice', gain: 0.5, rate: 1.3 }); return;
      case 'hush': r.play('gust', { rank: 'ambience', gain: 0.35, rate: 0.6 }); r.play('chime', { rank: 'ambience', gain: 0.16, rate: 0.5, take: 1, in: 1 }); return;
      // Two flames at a time, and a drum under them that gets nearer.
      case 'puff': r.play('gust', { rank: 'hit', gain: 0.3 + e.n * 0.02, rate: 2.3 - e.n * 0.05 }); r.play('lint', { rank: 'hit', gain: 0.5, rate: 0.7, in: 0.03 }); if (e.n % 2 === 0) r.play('drum', { rank: 'hit', gain: 0.35 + e.n * 0.05, rate: 0.55 }); return;
      case 'whirl': r.play('swing', { rank: 'danger', gain: 0.8, rate: 0.6, ...near, size: 8 }); r.play('ring', { rank: 'danger', gain: 0.2, rate: 0.55, take: 1, wet: 0.8, ...near }); return;
      case 'crater': r.play('boom', { rank: 'danger', gain: 1.2, rate: 0.6, at: e.at, size: 12 }); r.play('stones', { rank: 'hit', gain: 0.9, rate: 0.7, in: 0.05, at: e.at, size: 9 }); r.play('ring', { rank: 'danger', gain: 0.7, rate: 0.35, take: 1, wet: 0.9, in: 0.03, at: e.at, size: 12 }); return;
      case 'entered': case 'summit': case 'shower': return;
      // Every flame at once, and then nothing at all. After that, one small breath for each letter.
      case 'name': if (e.n < 0) { r.play('fire', { rank: 'danger', gain: 1, rate: 0.55 }); r.play('gust', { rank: 'hit', gain: 0.8, rate: 0.5, in: 0.05 }); r.play('fire', { rank: 'hit', gain: 0.5, rate: 0.8, in: 0.45 }); for (const [i, q] of [0.5, 0.75, 1].entries()) r.play('chime', { rank: 'voice', gain: 0.22, rate: q, take: i, in: 0.35 + i * 0.28 }); return; }
        r.play('gust', { rank: 'hit', gain: 0.35, rate: 2.3 - e.n * 0.09 }); r.play('lint', { rank: 'hit', gain: 0.6, rate: 0.7, in: 0.02 }); r.play('drum', { rank: 'hit', gain: 0.25 + e.n * 0.06, rate: 0.55 }); return;
      case 'clang': r.play('clang', { rank: 'danger', gain: 1.3, rate: 0.62, at: e.at, size: 12 }); r.play('steel', { rank: 'danger', gain: 0.8, rate: 0.6 }); r.play('boom', { rank: 'danger', gain: 0.7, rate: 0.8 }); r.play('ring', { rank: 'danger', gain: 0.7, rate: 0.5, take: 1, wet: 0.9, in: 0.01, at: e.at, size: 12 }); return;
      case 'end': this.last(e.what, e.n, e.at); if (e.what === 'over' && this.duel.ending?.skipped) this.dirge?.hush(0.8); else this.dirge?.handle(e.what, e.n); return;
      case 'ash': this.ash(e.what, e.n); this.dirge?.ash(e.what); this.town?.ash(e.what); return;
      case 'vigil': this.vigil(e.what, e.n, e.at); this.dirge?.lamp(e.what, e.n); return;
      case 'pin': r.purr(false); r.play('thud', { rank: 'hit', gain: 1.3, rate: 0.7 }); r.play('land', { rank: 'hit', gain: 1, rate: 0.7, in: 0.12 }); r.play('yowl', { rank: 'voice', gain: 0.35, rate: 1.1, in: 0.04 }); return;
      case 'knock': if (e.ring !== undefined) { r.play('fire', { rank: 'hit', gain: 0.45, rate: 1.5, in: 0.06 }); r.play('chime', { rank: 'voice', gain: 0.2, rate: [0.5, 0.67, 0.75][e.ring]!, take: 1, in: 0.05 }); } r.play('thud', { rank: 'danger', gain: 0.9, rate: 1.25, at: e.at, size: e.ring === undefined ? 9 : 16 }); r.play('ring', { rank: 'danger', gain: 0.35, rate: 0.7, take: 1, wet: 0.9, at: e.at, size: 9 }); return;
      case 'save': r.play('gust', { rank: 'danger', gain: 0.9, rate: 1.5 }); r.play('chime', { rank: 'danger', gain: 0.5, rate: 1.4, take: 1 }); r.play('heave', { rank: 'danger', gain: 1, rate: 0.9, in: 0.05, ...near }); return;
      case 'kindle': r.play('fire', { rank: 'hit', gain: 0.6, rate: 1.5 }); return;
      case 'lantern': r.play('fire', { rank: 'danger', gain: 1.1, rate: 0.6 }); r.play('boom', { rank: 'danger', gain: 0.6, rate: 0.8 }); for (const [i, n] of [0.75, 1, 1.5].entries()) r.play('chime', { rank: 'voice', gain: 0.4, rate: n, take: i, in: 0.35 + i * 0.3 }); return;
      case 'wake': r.play('cloth', { rank: 'step', gain: 0.6, rate: 0.7 }); r.play('mew', { rank: 'voice', gain: 0.3, in: 0.55 }); return;
      case 'reel': r.play('strap', { rank: 'voice', gain: 0.6, rate: 0.7, in: 0.12, ...near }); r.play('land', { rank: 'voice', gain: 0.5, rate: 0.7, in: 0.3, ...near }); return;
      case 'dead': r.play('land', { rank: 'hit', gain: 0.8, in: 0.24 }); r.play('cloth', { rank: 'step', gain: 0.6, in: 0.22 }); return;
      case 'won': if (this.duel.finale && !this.duel.tale) return; r.play('drum', { rank: 'hit', gain: 0.8, rate: 0.8 }); r.play('clang', { rank: 'hit', gain: 0.7, rate: 0.6, in: 0.5, ...near }); r.play('land', { rank: 'hit', gain: 1, rate: 0.7, in: 0.48, ...near }); return;
    }
  }
}
