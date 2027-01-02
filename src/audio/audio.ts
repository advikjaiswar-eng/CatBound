import type { SimEvent } from '../core/events';
import type { SpellId } from '../data/spells';
import type { Settings } from '../save/save';
import { clamp, type V3 } from '../core/math';
import type { Sim } from '../core/sim';
import { HEARTH, roomAt } from '../data/room';
import { MAP } from '../data/world';
import { MAGIC } from '../data/spells';
import { gust } from '../world/terrain';
import type { EnemyId } from '../data/enemies';
import { Recordings, type Cut } from './recordings';
import { Score, type Mood } from './score';

type Foe = EnemyId;
/** What each thing in the dark is made of, so it sounds like that when it notices you, winds up, and comes apart. */
const FOES: Record<Foe, { alert: [Cut, number]; wind: [Cut, number]; end: [Cut, number]; hard?: boolean }> = {
  fluffmite: { alert: ['rustle', 1], wind: ['twist', 1], end: ['lint', 1] }, dartmoth: { alert: ['wings', 1.3], wind: ['wings', 1.7], end: ['wings', 0.9] }, puffspitter: { alert: ['pop', 0.8], wind: ['pop', 0.6], end: ['splat', 1.1] },
  kettleback: { alert: ['lid', 1], wind: ['lid', 0.6], end: ['clang', 0.8], hard: true }, dustbunny: { alert: ['lint', 1.3], wind: ['stones', 1.3], end: ['lint', 0.8] },
  fizzbug: { alert: ['buzz', 1.1], wind: ['buzz', 1.6], end: ['pop', 1] }, snagmole: { alert: ['stones', 1], wind: ['stones', 0.8], end: ['stones', 0.7] }, hushbell: { alert: ['chime', 0.5], wind: ['chime', 0.7], end: ['ring', 0.6], hard: true },
  knitwitch: { alert: ['steel', 1.3], wind: ['twist', 1.4], end: ['cloth', 0.8] }, silkblade: { alert: ['steel', 1], wind: ['steel', 0.8], end: ['wings', 0.7] },
};
/** One cat, one voice: which recordings, and how high. */
const VOICES: Record<string, { cut: 'meow' | 'mew'; takes: readonly number[]; rate: number; gain: number }> = {
  tansy: { cut: 'meow', takes: [1, 5], rate: 1.12, gain: 0.2 }, marrow: { cut: 'meow', takes: [3, 0], rate: 0.72, gain: 0.24 }, quince: { cut: 'meow', takes: [2, 4], rate: 1.24, gain: 0.18 }, bristle: { cut: 'meow', takes: [6, 3], rate: 0.88, gain: 0.22 },
  dov: { cut: 'meow', takes: [0, 6], rate: 0.8, gain: 0.2 }, ros: { cut: 'mew', takes: [2, 5], rate: 0.86, gain: 0.2 }, sable: { cut: 'meow', takes: [4, 1], rate: 0.94, gain: 0.16 }, pip: { cut: 'mew', takes: [0, 3, 6], rate: 1.08, gain: 0.22 }, tam: { cut: 'mew', takes: [1, 4], rate: 0.98, gain: 0.16 },
  hob: { cut: 'meow', takes: [5, 0], rate: 0.78, gain: 0.22 }, barley: { cut: 'meow', takes: [2, 6], rate: 0.92, gain: 0.2 }, hazel: { cut: 'meow', takes: [4, 2], rate: 1.18, gain: 0.18 }, nib: { cut: 'mew', takes: [3, 0], rate: 1.26, gain: 0.22 }, tuck: { cut: 'mew', takes: [5, 1], rate: 0.96, gain: 0.18 },
  juniper: { cut: 'meow', takes: [1, 4], rate: 1.02, gain: 0.18 }, mabel: { cut: 'meow', takes: [0, 2], rate: 0.9, gain: 0.22 }, osk: { cut: 'meow', takes: [3, 6], rate: 0.84, gain: 0.18 }, lark: { cut: 'mew', takes: [6, 2], rate: 1.2, gain: 0.2 }, thistle: { cut: 'meow', takes: [4, 5], rate: 1.1, gain: 0.14 },
  sorrel: { cut: 'meow', takes: [0, 3], rate: 0.66, gain: 0.2 }, fen: { cut: 'meow', takes: [6, 1], rate: 1.0, gain: 0.22 }, fennel: { cut: 'meow', takes: [5, 2], rate: 1.28, gain: 0.14 }, cockle: { cut: 'mew', takes: [0, 4], rate: 1.14, gain: 0.24 }, perrin: { cut: 'meow', takes: [2, 0], rate: 0.76, gain: 0.16 }, marl: { cut: 'meow', takes: [1, 6], rate: 0.98, gain: 0.2 },
  burdock: { cut: 'meow', takes: [6, 2], rate: 0.74, gain: 0.2 }, teasel: { cut: 'meow', takes: [1, 3], rate: 1.14, gain: 0.18 }, glim: { cut: 'meow', takes: [5, 4], rate: 1.06, gain: 0.16 }, daub: { cut: 'mew', takes: [4, 1], rate: 0.9, gain: 0.2 }, peg: { cut: 'meow', takes: [2, 5], rate: 0.86, gain: 0.2 },
  agnes: { cut: 'meow', takes: [3, 1], rate: 0.94, gain: 0.22 }, rudd: { cut: 'meow', takes: [4, 0], rate: 0.72, gain: 0.16 }, mina: { cut: 'mew', takes: [2, 6], rate: 0.84, gain: 0.18 }, ivo: { cut: 'meow', takes: [5, 3], rate: 0.8, gain: 0.24 }, tilly: { cut: 'mew', takes: [1, 3], rate: 1.3, gain: 0.2 },
};

/** Everything heard in the game is a recording (see SOUND-CREDITS.md). This decides what plays when; score.ts plays the music. */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private sfx!: GainNode; private music!: GainNode;
  rec: Recordings | null = null; score: Score | null = null;
  private floated = false; private voiceAt = -9; private stepN = 0; private said = 0; private room = 0; private crowAt = 14; private sheepAt = 31; private emberAt = 1; private oddAt = 9; private hush = 0;

  constructor(private settings: () => Settings, private sim: Sim) {}
  /** The game moved to another region. */
  follow(sim: Sim) { this.sim = sim; }
  /** How high up the mountain, 0 to 1, or -1 when nowhere near it. */ height = -1; /** Wind across Wick, 0 to 1. */ squall = 0;
  /** A picture that is somewhere else entirely, and what can be heard there. */ trip: { sea: number; wind: number; hull: number } | null = null; private tripped = false;
  /** Water, for as long as there is a boat under Wick: how loud, and how far from land. */ afloat = 0;
  private oar = 0; oars() { for (let i = 1; i <= 6; i++) void this.score?.load(`oar${i}`); }
  /** One stroke. */
  stroke(gain: number) { this.oar = (this.oar + 1 + Math.floor(Math.random() * 4)) % 6; const n = this.oar + 1; void this.score?.load(`oar${n}`).then((b) => { if (!b || !this.ctx) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = 0.92 + Math.random() * 0.14; g.gain.value = gain; s.connect(g).connect(this.sfx); s.start(); }); }
  /** Somebody, a long way up. */
  knock(at: V3, loud = 1) { this.rec?.play('thud', { rank: 'danger', gain: 0.6 * loud, rate: 1.25, take: 2, wet: 1, at, size: 9 }); this.rec?.play('ring', { rank: 'danger', gain: 0.1 * loud, rate: 0.7, take: 1, wet: 1, at, size: 9 }); }
  /** One sound from a scene, by name. */
  foley(cut: Cut, gain = 0.6, rate = 1) { this.rec?.play(cut, { rank: 'hit', gain, rate }); }
  /** A small noise to start a line on. Cats each have their own; moths only move their wings; the dead have glass. */
  speak(who: string) {
    const r = this.rec, v = VOICES[who]; this.said++;
    if (v) r?.play(v.cut, { rank: 'voice', gain: v.gain, rate: v.rate * (0.96 + (this.said * 0.37 % 1) * 0.08), take: v.takes[this.said % v.takes.length]! });
    else if (who === 'flicker' || who === 'button' || who === 'speck') { r?.play('wings', { rank: 'voice', gain: 0.2, rate: who === 'button' ? 1.9 : 1.55 }); r?.play('rustle', { rank: 'voice', gain: 0.16, rate: 1.5, in: 0.05 }); }
    else if (who.startsWith('g-')) this.score?.sting('s_shade', 0.6); else if (who !== '*') r?.play('wings', { rank: 'voice', gain: 0.2, rate: 1 });
  }
  page() { this.rec?.play('cloth', { rank: 'step', gain: 0.22 }); }

  /** Call from a user gesture; safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
      const c = this.ctx;
      // Otherwise the ringer switch on an iPhone silences the game.
      const session = (navigator as { audioSession?: { type: string } }).audioSession; if (session) try { session.type = 'playback'; } catch { /* older Safari */ }
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -7; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.12;
      this.master = c.createGain(); this.sfx = c.createGain(); this.music = c.createGain();
      this.sfx.connect(this.master); this.music.connect(this.master);
      this.master.connect(comp).connect(c.destination);
      this.rec = new Recordings(c, this.sfx); this.rec.blocked = (p) => !this.sim.physics.clearView({ x: p.x, y: p.y + 0.6, z: p.z }, this.ear);
      this.score = new Score(c, this.music, this.sfx);
      this.applyVolumes();
    }
    // Safari also calls it 'interrupted', after a phone call or a trip to another app.
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }

  /** Something else has the speakers for a while. */
  away(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }

  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings(), t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.master * 1.7, t, 0.02);
    this.sfx.gain.setTargetAtTime(s.sfx, t, 0.02);
    this.music.gain.setTargetAtTime(s.music * 2.4, t, 0.05);
  }

  private ear: V3 = { x: 0, y: 0, z: 0 };
  /** Where the camera is and which way it faces. */
  listen(p: V3, f: V3) { this.ear = p; this.rec?.listen(p, f); }

  /** Lids jump when something heavy lands beside the hearth. */
  rattle(at: V3, force: number) { if (this.rec?.ready) for (let i = 0; i < (force > 0.5 ? 3 : 1); i++) this.rec.play('lid', { rank: 'hit', gain: 0.55 * force / (1 + i), in: 0.05 + i * (0.13 + Math.random() * 0.09), at, size: 5 }); }
  /** The sword tip comes to rest on the ground. */
  settle() { if (!this.rec?.ready) return; this.rec.play(this.ground(), { rank: 'step', gain: 0.28, rate: 0.85 }); this.rec.play('strap', { rank: 'step', gain: 0.14, in: 0.03 }); }
  private ground(): 'soil' | 'grass' { const p = this.sim.player.pos; return this.sim.terrain.pathAt(p.x, p.z) > 0.4 ? 'soil' : 'grass'; }

  private foe(i: number) { return FOES[this.sim.enemies[i]?.def.id ?? 'fluffmite']; }
  /** A big blow: weight below, then dirt coming down. */
  private crash(at: V3 | null, k: number) { const r = this.rec!; r.play('drum', { rank: 'hit', gain: 0.9 * k, at, size: 9, wet: 0.7 }); r.play('boom', { rank: 'hit', gain: 0.75 * k, at, size: 9 }); r.play('stones', { rank: 'step', gain: 0.4 * k, in: 0.12, at }); }

  handle(e: SimEvent) {
    const r = this.rec, m = this.score;
    if (!r?.ready) return;
    const p = this.sim.player;
    switch (e.type) {
      case 'swing': {
        // The rush of air peaks as the blade passes in front, not when the button goes down.
        const mv = p.move, wait = Math.max(0, mv.hitStart - 0.03 - p.stateT);
        if (e.heavy) { r.play('heave', { rank: 'step', gain: 0.85, in: Math.max(0, wait - 0.03) }); r.play('strap', { rank: 'step', gain: 0.3, in: 0.02 }); }
        else r.play('swing', { rank: 'step', gain: 0.5 + 0.08 * e.index, in: wait });
        r.play('cloth', { rank: 'step', gain: 0.22 });
        return;
      }
      case 'hit': {
        const big = e.crit || e.heavy, at = e.pos, f = this.foe(e.enemy);
        if (e.element) { r.play({ fire: 'fire', ice: 'frost', bolt: 'frost', wind: 'swing', star: 'boom' }[e.element] as Cut, { rank: 'hit', gain: 0.4, rate: e.element === 'bolt' ? 1.6 : 1.1, at, size: 6 }); r.play('thud', { rank: 'hit', gain: 0.6, at, size: 6 }); return; }
        if (f.hard) r.play('clang', { rank: 'hit', gain: big ? 0.55 : 0.34, rate: 1.15, at, size: 6 }); else r.play('cut', { rank: 'hit', gain: big ? 0.8 : 0.55, at, size: 6 });
        r.play('thud', { rank: 'hit', gain: big ? 1.25 : 0.8, rate: big ? 0.88 : 1, at, size: 6 });
        r.play('lint', { rank: 'hit', gain: big ? 0.42 : 0.24, in: 0.035, at, size: 5 });
        if (big) { r.play('land', { rank: 'hit', gain: 0.7, rate: 0.9, in: 0.008, at, size: 6 }); if (e.crit) r.play('drum', { rank: 'hit', gain: 0.6, rate: 1.2, at, size: 7 }); }
        return;
      }
      case 'jump': r.play('cloth', { rank: 'step', gain: 0.4 }); r.play(this.ground(), { rank: 'step', gain: 0.4 }); return;
      case 'land': { const k = clamp(e.speed / 22, 0.25, 1); r.play('land', { rank: 'step', gain: 0.75 * k }); r.play(this.ground(), { rank: 'step', gain: 0.5 }); r.play('strap', { rank: 'step', gain: 0.35 * k, in: 0.025 }); return; }
      case 'dodge': r.play('roll', { rank: 'step', gain: 0.6 }); r.play('cloth', { rank: 'step', gain: 0.5, in: 0.05 }); r.play('strap', { rank: 'step', gain: 0.3, in: 0.21 }); return;
      case 'slamLand': r.play('land', { rank: 'hit', gain: 1.2, rate: 0.82 }); r.play('thud', { rank: 'hit', gain: 1, rate: 0.85 }); r.play('roll', { rank: 'step', gain: 0.3, in: 0.05 }); r.play('strap', { rank: 'step', gain: 0.5, in: 0.02 }); return;
      case 'hurt': r.play('thud', { rank: 'hit', gain: 1 }); r.play('strap', { rank: 'hit', gain: 0.5 }); this.voice(0.6, 2.2); return;
      case 'death': r.play('land', { rank: 'hit', gain: 0.8, in: 0.32 }); r.play('cloth', { rank: 'step', gain: 0.6, in: 0.3 }); r.play('strap', { rank: 'step', gain: 0.5, in: 0.36 }); this.hush = 6; m?.sting('s_death', 1, 7); return;
      case 'chargeStart': r.play('strap', { rank: 'step', gain: 0.35 }); r.play('cloth', { rank: 'step', gain: 0.3, in: 0.12 }); return;
      case 'chargeReady': r.play('steel', { rank: 'voice', gain: 0.4 }); return;
      case 'alert': { const [cut, rate] = this.foe(e.enemy).alert; r.play(cut, { rank: 'voice', gain: 0.5, rate, at: e.pos }); return; }
      case 'telegraph': { const [cut, rate] = this.foe(e.enemy).wind; r.play(cut, { rank: 'danger', gain: 0.95, rate, at: e.pos, size: 8, wet: 0.2 }); return; }
      // Blue, green and pink, in the Snuffer's own sounds.
      case 'tell': { const [cut, take, gain] = ({ parry: ['chime', 3, 0.5], jump: ['steel', 1, 0.55], dodge: ['drum', 2, 0.8] } as const)[e.answer]; r.play(cut, { rank: 'danger', gain, take, at: e.pos, size: 10 }); return; }
      case 'call': { const [cut, rate] = this.foe(e.enemy).alert; r.play(cut, { rank: 'danger', gain: 1, rate, at: e.pos, size: 12 }); r.play(cut, { rank: 'danger', gain: 0.6, rate: rate * 1.15, in: 0.16, at: e.pos, size: 12 }); return; }
      case 'brace': r.play('cloth', { rank: 'step', gain: 0.4, rate: 1.2 }); r.play('strap', { rank: 'step', gain: 0.25 }); return;
      case 'parry': r.play('clang', { rank: 'deflect', gain: e.sharp ? 0.95 : 0.65, rate: e.sharp ? 1.1 : 1.3 }); r.play('steel', { rank: 'deflect', gain: 0.5, rate: 1.2, in: 0.01 }); if (e.sharp) r.play('chime', { rank: 'deflect', gain: 0.45, take: 1, wet: 0.8, in: 0.03 }); return;
      case 'riposte': r.play('swing', { rank: 'deflect', gain: 0.9, rate: 0.8 }); r.play('steel', { rank: 'deflect', gain: 0.6, rate: 0.9 }); return;
      case 'rake': r.play('swing', { rank: 'step', gain: 0.6, rate: 1.5 }); r.play('swing', { rank: 'step', gain: 0.5, rate: 1.7, in: 0.06 }); r.play('cloth', { rank: 'step', gain: 0.5 }); return;
      case 'shrug': r.play('thud', { rank: 'hit', gain: 0.9, rate: 0.8 }); r.play('heave', { rank: 'hit', gain: 0.4 + 0.15 * e.held, rate: 0.75, in: 0.03 }); return;
      case 'fetch': r.play('gust', { rank: 'voice', gain: 0.5, rate: 1.5 }); for (let i = 0; i < Math.min(4, e.n); i++) r.play('pop', { rank: 'voice', gain: 0.35, rate: 1.2 + 0.15 * i, in: 0.05 * i }); return;
      case 'charm': r.play('glass', { rank: 'step', gain: 0.22, rate: 1.3, at: e.pos }); return;
      case 'lesson': r.play('chime', { rank: 'voice', gain: 0.22, take: 1, rate: 1.3 }); return;
      case 'ground': if (e.what === 'cobbles') { r.play('stones', { rank: 'hit', gain: 0.9, at: e.pos }); r.play('stones', { rank: 'hit', gain: 0.5, rate: 0.8, in: 0.15, at: e.pos }); } else r.play('glass', { rank: 'hit', gain: 0.35, rate: 0.7, at: e.pos }); return;
      case 'parked': r.play('glass', { rank: 'step', gain: 0.1, rate: 1.8, at: e.pos }); return;
      // The five old ones each say what they are about to do, and nobody else makes that noise.
      case 'own': { const at = e.pos; if (e.move === 'marbles') for (let i = 0; i < 6; i++) r.play('glass', { rank: 'danger', gain: 0.22, rate: 1.5 + 0.12 * (i % 3), in: i * 0.11, at, size: 9 }); else if (e.move === 'dinner') for (let i = 0; i < 4; i++) r.play('ring', { rank: 'danger', gain: 0.8, take: 0, in: i * 0.36, at, size: 14, wet: 0.4 }); else if (e.move === 'hook') { r.play('strap', { rank: 'danger', gain: 0.9, rate: 0.7, at, size: 9 }); r.play('swing', { rank: 'danger', gain: 0.7, rate: 0.6, in: 0.35, at, size: 9 }); } else if (e.move === 'breathe') { r.play('gust', { rank: 'danger', gain: 1, rate: 0.6, at, size: 14 }); r.play('stones', { rank: 'danger', gain: 0.6, rate: 0.7, in: 0.4, at, size: 12 }); } else { r.play('lid', { rank: 'danger', gain: 1, rate: 0.7, at, size: 10 }); r.play('swing', { rank: 'danger', gain: 0.9, rate: 0.55, in: 0.66, at, size: 10 }); } return; }
      case 'hooked': r.play('strap', { rank: 'deflect', gain: 1, rate: 0.8, at: e.pos }); r.play('roll', { rank: 'hit', gain: 0.8, in: 0.04, at: e.pos }); return;
      case 'lidHome': r.play('clang', { rank: 'voice', gain: 0.6, rate: 0.8, at: e.pos }); r.play('lid', { rank: 'voice', gain: 0.6, in: 0.05, at: e.pos }); return;
      case 'trip': r.play('glass', { rank: 'hit', gain: 0.25, rate: 1.6, at: e.pos }); r.play('roll', { rank: 'hit', gain: 0.5, at: e.pos }); return;
      case 'guard': r.play('clang', { rank: 'deflect', gain: 0.45, rate: 0.8 }); r.play('thud', { rank: 'hit', gain: 0.6 }); return;
      case 'rage': r.play('clang', { rank: 'voice', gain: 0.8, rate: 0.75, at: e.pos }); r.play('lid', { rank: 'voice', gain: 0.9, in: 0.12, at: e.pos }); r.play('heave', { rank: 'voice', gain: 0.8, rate: 0.6, in: 0.1, at: e.pos }); return;
      case 'panic': r.play('pop', { rank: 'voice', gain: 0.7, rate: 1.5, at: e.pos }); r.play('pop', { rank: 'voice', gain: 0.6, rate: 1.7, in: 0.13, at: e.pos }); r.play('rustle', { rank: 'voice', gain: 0.5, in: 0.05, at: e.pos }); return;
      case 'lost': r.play(this.foe(e.enemy).alert[0], { rank: 'step', gain: 0.35, rate: 0.75, at: e.pos }); return;
      case 'impact': r.play('thud', { rank: 'hit', gain: 0.7, at: e.pos }); r.play(e.lob ? 'splat' : 'stones', { rank: 'hit', gain: 0.35, in: 0.01, at: e.pos }); if (e.radius > 2.6) this.crash(e.pos, 0.55); return;
      case 'enemyDeath': { const [cut, rate] = FOES[e.kind].end; r.play(cut, { rank: 'voice', gain: 0.6, rate, in: 0.06, at: e.pos }); r.play('lint', { rank: 'voice', gain: 0.4, in: 0.1, at: e.pos }); r.play('cloth', { rank: 'voice', gain: 0.35, in: 0.18, at: e.pos }); return; }
      case 'stagger': r.play(this.foe(e.enemy).alert[0], { rank: 'voice', gain: 0.4, rate: 0.85, at: e.pos }); return;
      case 'blocked': r.play('clang', { rank: 'deflect', gain: 0.8, at: e.pos }); r.play('lid', { rank: 'deflect', gain: 0.5, rate: 0.8, in: 0.02, at: e.pos }); return;
      case 'shieldBreak': r.play('clang', { rank: 'deflect', gain: 1, rate: 0.7, at: e.pos }); r.play('crack', { rank: 'hit', gain: 0.8, at: e.pos }); r.play('lid', { rank: 'hit', gain: 0.8, in: 0.09, at: e.pos }); r.play('lid', { rank: 'hit', gain: 0.5, in: 0.24, at: e.pos }); return;
      case 'perfectDodge': r.play('chime', { rank: 'deflect', gain: 0.5, take: 1, wet: 0.9 }); r.play('swing', { rank: 'step', gain: 0.6, rate: 0.6 }); return;
      case 'respawn': m?.sting('s_wake', 1, 2.5); r.play('cloth', { rank: 'step', gain: 0.5 }); return;
      case 'weapon': r.play('steel', { rank: 'step', gain: 0.4 }); r.play('strap', { rank: 'step', gain: 0.5, in: 0.04 }); return;
      case 'castFail': r.play('cloth', { rank: 'step', gain: 0.35, rate: 0.8 }); return;
      case 'castStart': r.play('cloth', { rank: 'step', gain: 0.35, rate: 1.2 }); if (e.spell === 'star') r.play('gust', { rank: 'voice', gain: 0.4, rate: 1.3 }); return;
      case 'areaHit': this.crash(e.pos, e.heavy ? 1 : 0.65); return;
      case 'shoot': r.play(e.heavy ? 'heave' : 'pop', { rank: 'voice', gain: 0.45, rate: e.heavy ? 0.9 : 1.2, at: e.pos }); return;
      case 'arc': r.play('bolt', { rank: 'hit', gain: 0.4, rate: 1.7, at: e.to, size: 7 }); return;
      case 'dot': r.play(e.element === 'fire' ? 'ember' : 'lint', { rank: 'ambience', gain: 0.35, at: e.pos }); return;
      case 'freeze': r.play('frost', { rank: 'hit', gain: 0.6, at: e.pos }); return;
      case 'shatter': r.play('glass', { rank: 'hit', gain: 0.8, at: e.pos, size: 7 }); r.play('drum', { rank: 'hit', gain: 0.6, at: e.pos, size: 7 }); return;
      case 'tornado': r.play('gust', { rank: 'voice', gain: 0.8, rate: 0.8, at: e.pos }); r.play('gust', { rank: 'voice', gain: 0.6, rate: 0.65, in: 0.7, at: e.pos }); return;
      case 'starLand': this.crash(e.pos, 1.3); r.play('bolt', { rank: 'hit', gain: 0.6, rate: 0.7, at: e.pos, size: 10 }); r.play('glass', { rank: 'hit', gain: 0.35, in: 0.05, at: e.pos }); return;
      case 'enemyHeal': r.play('chime', { rank: 'voice', gain: 0.22, rate: 0.75, at: e.pos }); return;
      case 'burrow': case 'emerge': r.play('stones', { rank: 'voice', gain: 0.6, at: e.pos }); r.play('roll', { rank: 'voice', gain: 0.4, rate: 0.7, at: e.pos }); return;
      case 'blast': this.crash(e.pos, 0.9); r.play('fire', { rank: 'hit', gain: 0.5, at: e.pos }); return;
      case 'evade': r.play('wings', { rank: 'step', gain: 0.4, rate: 1.3, at: e.pos }); return;
      case 'enemySpawn': r.play('stones', { rank: 'voice', gain: 0.4, at: e.pos }); r.play('lint', { rank: 'voice', gain: 0.4, in: 0.08, at: e.pos }); return;
      case 'campCleared': m?.sting('s_clear'); return;
      case 'lanternReady': m?.sting('s_find', 1); return;
      case 'ambush': m?.sting('s_warn'); return;
      case 'lanternLit': m?.sting('s_lit', 1, 9.5); r.play('fire', { rank: 'hit', gain: 0.9, rate: 0.75 }); return;
      case 'spell': this.spell(e.spell); return;
      case 'purrStop': r.purr(false); if (e.broken) this.voice(0.4, 1.5); return;
      case 'heal': case 'shotEnd': return;
      case 'dazzle': r.play('rustle', { rank: 'hit', gain: 0.7, at: e.pos }); r.play('lint', { rank: 'hit', gain: 0.6, in: 0.04, at: e.pos }); return;
      case 'veil': case 'decoy': r.play('cloth', { rank: 'hit', gain: 0.6, at: e.pos }); r.play('lint', { rank: 'hit', gain: 0.5, in: 0.05, at: e.pos }); return;
      case 'lift': r.play('swing', { rank: 'hit', gain: 0.6, rate: 0.8, at: e.pos }); r.play('lint', { rank: 'hit', gain: 0.5, at: e.pos }); return;
      case 'nudge': r.play('grass', { rank: 'step', gain: 0.35 + 0.3 * clamp(e.force / 6, 0, 1), at: e.pos }); r.play('cloth', { rank: 'step', gain: 0.35, at: e.pos }); return;
      case 'jar': r.play('glass', { rank: 'hit', gain: 0.7, at: e.pos }); r.play('splat', { rank: 'hit', gain: 0.5, in: 0.03, at: e.pos }); r.play('land', { rank: 'hit', gain: 0.4, at: e.pos }); return;
      case 'jarSafe': r.play('cup', { rank: 'step', gain: 0.4, at: e.pos }); r.play('lid', { rank: 'step', gain: 0.35, rate: 1.4, at: e.pos }); return;
      case 'squeak': r.play('rustle', { rank: 'voice', gain: 0.6, rate: 1.7, at: e.pos }); return;
      case 'found': m?.sting('s_find', 0.8); r.play('rustle', { rank: 'voice', gain: 0.6, rate: 1.2, at: e.pos }); r.play('lint', { rank: 'voice', gain: 0.4, at: e.pos }); return;
      case 'giggle': r.play('mew', { rank: 'voice', gain: 0.3, rate: 1.35, at: e.pos }); r.play('mew', { rank: 'voice', gain: 0.2, rate: 1.5, in: 0.22, at: e.pos }); return;
      case 'bell': r.play('ring', { rank: 'hit', gain: 0.8, take: e.index % 4, wet: 0.7, at: e.pos, size: 9 }); return;
      case 'spared': m?.sting('s_wake', 1, 3); r.play('ring', { rank: 'deflect', gain: 0.5, take: 2, wet: 0.9 }); return;
      case 'baa': r.play('sheep', { rank: 'voice', gain: 0.5, rate: 0.92 + 0.2 * ((this.said++ * 0.37) % 1), at: e.pos }); return;
      case 'tock': r.play('thud', { rank: 'hit', gain: 0.35, rate: 1.7, at: e.pos }); return;
      case 'gust': r.play('gust', { rank: 'voice', gain: 0.6, rate: 0.85 }); return;
      case 'puff': r.play('pop', { rank: 'hit', gain: 0.25, rate: 0.7, at: e.pos }); r.play('cloth', { rank: 'step', gain: 0.25, at: e.pos }); return;
      case 'kindled': r.play('fire', { rank: 'hit', gain: 0.4, rate: 1.35, at: e.pos }); r.play('ember', { rank: 'hit', gain: 0.4, in: 0.1, at: e.pos }); return;
      case 'nailed': r.play('clang', { rank: 'hit', gain: 0.3, rate: 1.5, at: e.pos }); r.play('thud', { rank: 'hit', gain: 0.5, rate: 1.4, at: e.pos }); r.play('clang', { rank: 'hit', gain: 0.25, rate: 1.55, in: 0.24, at: e.pos }); r.play('thud', { rank: 'hit', gain: 0.45, rate: 1.45, in: 0.24, at: e.pos }); return;
      case 'hum': r.play('mew', { rank: 'voice', gain: 0.1, rate: 0.62, at: e.pos, wet: 0.5 }); return;
      case 'rap': if (e.on === 'drum') { r.play('drum', { rank: 'hit', gain: 0.5, rate: 1.25, at: e.pos }); return; } if (e.on === 'hive') r.play('buzz', { rank: 'hit', gain: 0.14, rate: 0.9, at: e.pos }); r.play('thud', { rank: 'hit', gain: 0.75, rate: e.on === 'box' ? 1.6 : e.on === 'tree' ? 1.15 : 0.85, at: e.pos }); if (e.on === 'box') r.play('chime', { rank: 'hit', gain: 0.25, rate: 1.4, at: e.pos }); return;
      case 'flit': r.play(e.look === 'letter' || e.look === 'kite' ? 'paper' : e.look === 'cog' ? 'strap' : 'rustle', { rank: 'voice', gain: 0.5, rate: e.look === 'cog' ? 1.6 : 1.2, at: e.pos }); return;
      case 'petals': r.play('chime', { rank: 'step', gain: 0.1, rate: 2, take: [0, 2, 1, 3][this.said++ % 4]! }); r.play('lint', { rank: 'step', gain: 0.25 }); return;
      case 'phase': m?.sting('s_warn', 0.8); this.crash(e.pos, 0.8); r.play('land', { rank: 'hit', gain: 1.1, rate: 0.7, at: e.pos }); r.play('lid', { rank: 'hit', gain: 0.7, at: e.pos }); return;
      case 'yield': r.play('land', { rank: 'hit', gain: 0.8, at: e.pos }); r.play('strap', { rank: 'hit', gain: 0.6, in: 0.1, at: e.pos }); return;
      case 'swept': r.play('roll', { rank: 'hit', gain: 0.8 }); r.play('cloth', { rank: 'step', gain: 0.6, in: 0.06 }); return;
    }
  }

  /** One small cat noise, and not again until it would mean something. */
  private voice(gain: number, gap: number) {
    const t = this.ctx!.currentTime; if (t - this.voiceAt < gap) return;
    this.voiceAt = t; this.rec!.play('yowl', { rank: 'voice', gain });
  }

  /** Wind that follows the same gusts as the grass, and under it whatever lives in this region. */
  private ambience(dt: number, time: number, mood: Mood) {
    const r = this.rec, m = this.score!; if (!r?.ready) return;
    if (this.trip) { this.tripped = true; const q = this.trip; r.bed('wind', q.wind); r.bed('boil', 0); m.ambience('amb-sea', q.sea); m.ambience('amb-hull', q.hull); for (const n of ['amb-meadow', 'amb-leaves', 'amb-crickets'] as const) m.ambience(n, 0); return; }
    if (this.tripped) { this.tripped = false; m.ambience('amb-hull', 0); }
    this.hush = Math.max(0, this.hush - dt); const place = mood.region, meadow = place === 'meadow', night = mood.flame === 'ember', calm = (this.hush > 0 ? 0.1 : 1) * (mood.talk ? 0.6 : 1) * (mood.over === 'film' || mood.over === 'menu' ? 0.35 : 1), p = this.sim.player.pos; r.space(meadow ? this.room : place === 'hollows' ? 1 : 0.6);
    const out = place === 'harbour' ? clamp((p.z - 40) / 70, 0, 1) : 0;
    const shore = place === 'lowtide' ? clamp((p.z + 30) / 60, 0.2, 1) : place === 'harbour' ? clamp((p.z + 20) / 40, 0.15, 0.8) : 0, hearth = { x: HEARTH.x, y: this.sim.terrain.heightAt(HEARTH.x, HEARTH.z) + 1, z: HEARTH.z };
    r.bed('wind', this.height >= 0 || this.squall > 0 ? calm * Math.min(1.5, 0.2 + 0.4 * Math.max(0, this.height) + 1 * this.squall) : calm * { meadow: 0.35 + 0.65 * this.room, amberwood: 0.5, hollows: 0.85, lowtide: 0.9, harbour: 0.6 }[place] * (0.16 + 0.5 * gust(time))); r.bed('boil', MAP ? 0 : calm * this.room * 0.4, hearth);
    m.ambience('amb-meadow', calm * (night ? 0 : meadow ? 0.34 : place === 'amberwood' ? 0.2 : place === 'harbour' ? 0.1 * (1 - out) : 0)); m.ambience('amb-leaves', calm * (place === 'amberwood' ? 0.4 : place === 'hollows' ? 0.26 : 0) * (0.5 + gust(time)));
    m.ambience('amb-crickets', calm * (night ? 0.26 : place === 'hollows' ? 0.16 : 0)); m.ambience('amb-sea', calm * shore * 0.8 * (1 - 0.72 * out) * (this.height > 0 ? 1.5 - 1.2 * this.height : 1)); if (this.afloat > 0 || this.floated) { this.floated = true; m.ambience('amb-hull', calm * this.afloat * 0.62); }
    if (this.hush > 0) return;
    const far = (cut: Cut, gain: number, d: number, size: number) => { const a = Math.random() * 6.28; r.play(cut, { rank: 'ambience', gain, at: { x: p.x + Math.sin(a) * d, y: p.y + 6, z: p.z + Math.cos(a) * d }, size, wet: 1 }); };
    if (!MAP && this.room > 0.5 && (this.emberAt -= dt) < 0) { this.emberAt = Math.random() < 0.4 ? 0.06 + Math.random() * 0.2 : 0.7 + Math.random() * 3.6; r.play('ember', { rank: 'ambience', gain: 0.1 + Math.random() * 0.22, at: hearth, size: 2.5 }); }
    if (!night && (meadow && this.room > 0.5 || place === 'amberwood') && (this.crowAt -= dt) < 0) { this.crowAt = 28 + Math.random() * 60; far('crow', 0.4, 80, 14); }
    if (meadow && (this.sheepAt -= dt) < 0) { this.sheepAt = 50 + Math.random() * 90; r.play('sheep', { rank: 'ambience', gain: 0.4, at: { x: -70, y: 22, z: 96 }, size: 12, wet: 1 }); }
    if ((this.oddAt -= dt) < 0) {
      this.oddAt = 9 + Math.random() * 22;
      if (place === 'hollows') far(Math.random() < 0.7 ? 'drip' : 'owl', Math.random() < 0.7 ? 0.5 : 0.35, 16, 8); else if (shore) far(place === 'harbour' && Math.random() < 0.5 ? 'creak' : 'gull', 0.36, 34, 11); else if (night) far('owl', 0.3, 40, 12);
    }
  }

  private spell(id: SpellId) {
    const r = this.rec!;
    switch (id) {
      case 'purr': r.purr(true, MAGIC.purr.time); break;
      case 'flame': r.play('fire', { rank: 'voice', gain: 1, rate: 0.9 }); r.play('heave', { rank: 'voice', gain: 0.5 }); r.play('fire', { rank: 'voice', gain: 0.5, rate: 0.7, in: 0.12 }); break;
      case 'frost': r.play('frost', { rank: 'voice', gain: 0.8 }); r.play('gust', { rank: 'voice', gain: 0.4, rate: 1.4 }); r.play('frost', { rank: 'voice', gain: 0.5, rate: 0.8, in: 0.11 }); break;
      case 'thunder': r.play('bolt', { rank: 'voice', gain: 0.95, wet: 0.9 }); r.play('drum', { rank: 'hit', gain: 0.5, rate: 0.8 }); break;
      case 'gale': r.play('gust', { rank: 'voice', gain: 1 }); r.play('gust', { rank: 'voice', gain: 0.6, rate: 0.7, in: 0.5 }); break;
      case 'star': r.play('gust', { rank: 'voice', gain: 0.8, rate: 0.6 }); r.play('chime', { rank: 'voice', gain: 0.3, rate: 0.5, take: 3 }); break;
    }
  }

  step(gallop: boolean) {
    const r = this.rec, n = this.stepN++, g = this.ground(); if (!r) return;
    r.play(g, { rank: 'step', gain: gallop ? 0.42 : 0.3 }); if (gallop) r.play(g, { rank: 'step', gain: 0.34, in: 0.055 + Math.random() * 0.02 });
    r.play('cloth', { rank: 'step', gain: gallop ? 0.17 : 0.1, in: 0.03 }); if (n % 2) r.play('strap', { rank: 'step', gain: gallop ? 0.15 : 0.08, in: 0.02 });
  }
  /** Something on a page goes home: a tin lid, or Marrow's anvil a long way off. */ lock(hard: boolean) { this.rec?.play(hard ? 'clang' : 'lid', { rank: 'voice', gain: hard ? 0.16 : 0.2, rate: hard ? 1 : 1.25 }); }
  ui() { this.rec?.play('pluck', { rank: 'voice', gain: 0.3, take: this.said++ % 3 }); }

  update(mood: Mood, dt: number, time: number, playing: boolean) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    // Kettle Rise has no score. The wind is enough.
    this.room = MAP ? 0 : roomAt(this.sim.player.pos.x, this.sim.player.pos.z); mood.room = mood.over ? 1 : 1 - this.room;
    if (playing) this.ambience(dt, time, mood); this.score!.update(mood);
  }
}
