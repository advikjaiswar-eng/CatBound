import type { Moment } from './ending';
import bed from './music/bed.mp3?url';
import flight from './music/flight.mp3?url';
import goodnight from './music/goodnight.mp3?url';
import high from './music/high.mp3?url';
import lament from './music/lament.mp3?url';
import last from './music/last.mp3?url';
import song from './music/song.mp3?url';
import warm from './music/warm.mp3?url';

const FILES = { lament, bed, warm, song, high, flight, goodnight, last }; type Piece = keyof typeof FILES;
/** Four layers of one piece, eight bars of three at 66: they start together and go round together, so one can come in at any time. */
const VIGIL = ['bed', 'warm', 'song', 'high'] as const, ROUND = (8 * 3 * 60) / 66;
/** Against the bell, the wind and the stone. The quiet ones need the most help. */
const LOUD: Record<Piece, number> = { lament: 1.5, bed: 2.1, warm: 2, song: 2, high: 1.9, flight: 1.3, goodnight: 2.2, last: 2.2 };
const load = async (url: string) => url.startsWith('data:') ? Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer : (await fetch(url)).arrayBuffer();

/** The music for how he dies, written in tools/sound/dirge.py. It listens to what happens, and never holds anything up. */
export class Dirge {
  /** What was started, and when, for the tests. */ readonly log: { t: number; piece: Piece; to: number }[] = [];
  private readonly tape = new Map<Piece, AudioBuffer>(); private readonly on = new Map<Piece, { src: AudioBufferSourceNode; gain: GainNode }>(); private readonly bus: GainNode;
  /** Asked for before it had loaded. It comes in late, at the place it should have reached. */ private readonly late = new Map<Piece, { to: number; round: boolean; when: number }>();
  constructor(private readonly ctx: BaseAudioContext, out: AudioNode) {
    this.bus = ctx.createGain(); this.bus.gain.value = 1; this.bus.connect(out);
    for (const [k, url] of Object.entries(FILES) as [Piece, string][]) void load(url).then((b) => ctx.decodeAudioData(b)).then((b) => { this.tape.set(k, b); const w = this.late.get(k); if (w) { this.late.delete(k); this.start(k, w.to, 0.4, w.round, w.when); } }).catch((e: unknown) => console.warn('Music failed to load.', k, e));
  }
  get ready() { return this.tape.size === Object.keys(FILES).length; }
  private start(k: Piece, to: number, ease: number, round = false, when = this.ctx.currentTime) {
    const b = this.tape.get(k); this.stop(k, 0.1); if (!b) { this.late.set(k, { to, round, when }); return; } const now = this.ctx.currentTime, gone = Math.max(0, now - when); if (gone >= b.duration && !round) return; when = Math.max(when, now); to *= LOUD[k]; const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(); src.buffer = b; if (round) { src.loop = true; src.loopStart = 0.1; src.loopEnd = 0.1 + ROUND; }
    gain.gain.setValueAtTime(ease ? 0 : to, when); if (ease) gain.gain.linearRampToValueAtTime(to, when + ease); src.connect(gain).connect(this.bus); src.start(when, round ? gone % ROUND : gone); this.on.set(k, { src, gain }); src.onended = () => { gain.disconnect(); if (this.on.get(k)?.src === src) this.on.delete(k); }; this.log.push({ t: when, piece: k, to });
  }
  private level(k: Piece, to: number, secs: number) { const p = this.on.get(k)?.gain.gain, t = this.ctx.currentTime; if (!p) { const w = this.late.get(k); if (w) w.to = to; return; } to *= LOUD[k]; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(to, t + secs); this.log.push({ t, piece: k, to }); }
  private stop(k: Piece, secs: number) { this.late.delete(k); const p = this.on.get(k); if (!p) return; this.level(k, 0, secs); p.src.stop(this.ctx.currentTime + secs + 0.05); this.on.delete(k); }
  hush(secs = 0.5) { this.late.clear(); for (const k of [...this.on.keys()]) this.stop(k, secs); }
  handle(what: Moment, n: number) {
    switch (what) {
      case 'fell': this.hush(0.3); this.start('lament', 1, 0); return;
      // The steel stops it dead. If he spares him it only dies away.
      case 'break': this.stop('lament', 0.06); return; case 'mercy': this.stop('lament', 1.8); return;
      case 'knees': { const t = this.ctx.currentTime + 0.05; for (const k of VIGIL) this.start(k, k === 'bed' ? 1 : 0, k === 'bed' ? 1.5 : 0, true, t); return; }
      case 'bell': this.level(VIGIL[n]!, 1, n === 3 ? 0.5 : 0.9); return;
      case 'moth': this.level('high', 0, 2.5); this.level('warm', 0.45, 2.5); return;
      case 'letgo': for (const k of VIGIL) this.stop(k, 0.9); this.start('flight', 1, 0); return;
      case 'dusk': this.stop('flight', 2.5); this.start('goodnight', 1, 0); return;
      case 'last': this.stop('goodnight', 0.7); this.start('last', 1, 0); return;
      default:
    }
  }
}
