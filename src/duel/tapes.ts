const load = async (url: string) => url.startsWith('data:') ? Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer : (await fetch(url)).arrayBuffer();

/** Pieces of music that start, change level and stop when told to. Ones that go round start together and stay together. */
export class Tapes<P extends string> {
  /** What was started, and when, for the tests. */ readonly log: { t: number; piece: P; to: number }[] = [];
  private readonly tape = new Map<P, AudioBuffer>(); protected readonly on = new Map<P, { src: AudioBufferSourceNode; gain: GainNode }>(); protected readonly bus: GainNode;
  /** Asked for before it had loaded. It comes in late, at the place it should have reached. */ private readonly late = new Map<P, { to: number; round: boolean; when: number }>();
  constructor(protected readonly ctx: BaseAudioContext, out: AudioNode, private readonly files: Record<P, string>, private readonly loud: Record<P, number>, private readonly turn: number) {
    this.bus = ctx.createGain(); this.bus.gain.value = 1; this.bus.connect(out);
    for (const [k, url] of Object.entries(files) as [P, string][]) void load(url).then((b) => ctx.decodeAudioData(b)).then((b) => { this.tape.set(k, b); const w = this.late.get(k); if (w) { this.late.delete(k); this.start(k, w.to, 0.4, w.round, w.when); } }).catch((e: unknown) => console.warn('Music failed to load.', k, e));
  }
  get ready() { return this.tape.size === Object.keys(this.files).length; }
  protected start(k: P, to: number, ease: number, round = false, when = this.ctx.currentTime) {
    const b = this.tape.get(k); this.stop(k, 0.1); if (!b) { this.late.set(k, { to, round, when }); return; } const now = this.ctx.currentTime, gone = Math.max(0, now - when); if (gone >= b.duration && !round) return; when = Math.max(when, now); to *= this.loud[k]; const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(); src.buffer = b; if (round) { src.loop = true; src.loopStart = 0.1; src.loopEnd = 0.1 + this.turn; }
    gain.gain.setValueAtTime(ease ? 0 : to, when); if (ease) gain.gain.linearRampToValueAtTime(to, when + ease); src.connect(gain).connect(this.bus); src.start(when, round ? gone % this.turn : gone); this.on.set(k, { src, gain }); src.onended = () => { gain.disconnect(); if (this.on.get(k)?.src === src) this.on.delete(k); }; this.log.push({ t: when, piece: k, to });
  }
  protected level(k: P, to: number, secs: number) { const p = this.on.get(k)?.gain.gain, t = this.ctx.currentTime; if (!p) { const w = this.late.get(k); if (w) w.to = to; return; } to *= this.loud[k]; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(to, t + secs); this.log.push({ t, piece: k, to }); }
  protected stop(k: P, secs: number) { this.late.delete(k); const p = this.on.get(k); if (!p) return; this.level(k, 0, secs); p.src.stop(this.ctx.currentTime + secs + 0.05); this.on.delete(k); }
  hush(secs = 0.5) { this.late.clear(); for (const k of [...this.on.keys()]) this.stop(k, secs); }
}
