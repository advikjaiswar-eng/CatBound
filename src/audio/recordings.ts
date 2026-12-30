import { clamp, type V3 } from '../core/math';
import boilUrl from './rec/boil.mp3?url';
import irUrl from './rec/ir.wav?url';
import purrUrl from './rec/purr.mp3?url';
import cuts from './rec/sprite.json';
import spriteUrl from './rec/sprite.mp3?url';
import windUrl from './rec/wind.mp3?url';

export type Cut = keyof typeof cuts;
/** Most important first. Each one dips everything after it, so a warning is never buried. */
export const RANK = { danger: 0, deflect: 1, hit: 2, voice: 3, step: 4, ambience: 5 } as const;
export type Rank = keyof typeof RANK;
const NAMES = Object.keys(RANK) as Rank[];
/** How far lower ranks drop, and for how long. */
const DIP: Record<Rank, [gain: number, hold: number]> = { danger: [0.45, 0.4], deflect: [0.55, 0.25], hit: [0.72, 0.14], voice: [0.8, 0.3], step: [1, 0], ambience: [1, 0] };

export interface Play {
  rank: Rank; gain?: number; /** Playback rate before the usual ±3%. */ rate?: number; /** Seconds from now. */ in?: number;
  at?: V3 | null; /** Distance at which it is at full level. */ size?: number; /** 0 dry, 1 all echo. */ wet?: number; /** Always this recording, at exactly this rate: for anything with a tune. */ take?: number;
}

const load = async (url: string): Promise<ArrayBuffer> => url.startsWith('data:') ? Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer : (await fetch(url)).arrayBuffer();

/** Plays recordings. No sound is ever the same one twice running, and nothing here is generated. */
export class Recordings {
  ready = false;
  /** Is there something solid between the listener and this point? */
  blocked: (p: V3) => boolean = () => false;
  readonly log: { t: number; cut: string; i: number; rank: Rank; gain: number }[] = [];
  private readonly bus: Record<Rank, GainNode>; private readonly dips: number[] = NAMES.map(() => 1);
  private readonly echo: ConvolverNode; private readonly send: GainNode;
  private sheet: AudioBuffer | null = null; /** How much silence this browser's MP3 decoder leaves at the front. */ private slip = 0; private readonly beds = new Map<string, AudioBuffer>(); private readonly loops = new Map<string, { gain: GainNode; pan: PannerNode | null }>();
  private readonly last = new Map<Cut, number>(); private live = 0;

  constructor(private readonly ctx: BaseAudioContext, out: AudioNode) {
    this.echo = ctx.createConvolver(); this.send = ctx.createGain(); this.send.gain.value = 0.05; this.send.connect(this.echo).connect(out);
    this.bus = Object.fromEntries(NAMES.map((n) => { const g = ctx.createGain(); g.connect(out); return [n, g]; })) as Record<Rank, GainNode>;
    void this.fetch().catch((err: unknown) => console.warn('Recordings failed to load.', err));
  }

  private async fetch() {
    const get = async (u: string) => this.ctx.decodeAudioData(await load(u));
    const [sheet, ir, wind, boil, purr] = await Promise.all([spriteUrl, irUrl, windUrl, boilUrl, purrUrl].map(get));
    const d = sheet!.getChannelData(0), n = Math.floor(sheet!.sampleRate * 0.3); let top = 0, at = 0; for (let i = 0; i < n; i++) if (Math.abs(d[i]!) > top) { top = Math.abs(d[i]!); at = i; }
    this.slip = top > 0.05 ? at / sheet!.sampleRate - 0.05 : 0; this.sheet = sheet!; this.echo.buffer = ir!; this.beds.set('wind', wind!).set('boil', boil!).set('purr', purr!); this.ready = true;
  }

  /** How much the cliff answers. */
  space(k: number) { this.send.gain.setTargetAtTime(0.03 + 0.2 * k, this.ctx.currentTime, 0.4); }

  listen(p: V3, f: V3) {
    const l = this.ctx.listener;
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; }
    else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  }

  private panner(p: V3, size: number) {
    const n = this.ctx.createPanner(); n.panningModel = 'equalpower'; n.distanceModel = 'inverse'; n.refDistance = size; n.rolloffFactor = 0.9;
    n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z;
    return n;
  }

  private duck(rank: Rank, delay: number) {
    const [g, hold] = DIP[rank], t = this.ctx.currentTime + delay;
    if (g === 1) return;
    for (let i = RANK[rank] + 1; i < NAMES.length; i++) { const p = this.bus[NAMES[i]!].gain; p.setTargetAtTime(g, t, 0.012); p.setTargetAtTime(this.dips[i]!, t + hold, 0.12); }
  }

  play(cut: Cut, o: Play) {
    const all = cuts[cut] as number[][];
    if (!this.sheet || (this.live > 30 && RANK[o.rank] > 2)) return;
    const c = this.ctx, was = this.last.get(cut) ?? -1; let i = Math.floor(Math.random() * all.length); if (i === was) i = (i + 1 + Math.floor(Math.random() * (all.length - 1))) % all.length;
    if (o.take !== undefined) i = o.take % all.length; this.last.set(cut, i);
    const [start, len] = all[i] as [number, number], t = c.currentTime + (o.in ?? 0), src = c.createBufferSource(), g = c.createGain(), rate = (o.rate ?? 1) * (o.take !== undefined ? 1 : 0.97 + Math.random() * 0.06), gain = (o.gain ?? 1) * 10 ** ((Math.random() * 3 - 1.5) / 20);
    src.buffer = this.sheet; src.playbackRate.value = rate; g.gain.value = gain;
    let tail: AudioNode = src.connect(g);
    if (o.at) {
      if (this.blocked(o.at)) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 850; tail = tail.connect(f); }
      tail = tail.connect(this.panner(o.at, o.size ?? 5));
    }
    tail.connect(this.bus[o.rank]);
    const wet = c.createGain(); wet.gain.value = (o.wet ?? 0.5) * this.busLevel(o.rank); tail.connect(wet).connect(this.send);
    src.start(t, Math.max(0, start + this.slip), len); this.live++; src.onended = () => { this.live--; tail.disconnect(); wet.disconnect(); };
    this.duck(o.rank, o.in ?? 0);
    if (this.log.length < 4000) this.log.push({ t, cut, i, rank: o.rank, gain });
  }
  private busLevel(r: Rank) { return this.dips[RANK[r]]!; }

  /** A bed that never stops; set its level each frame. */
  bed(name: 'wind' | 'boil', gain: number, at?: V3) {
    const b = this.beds.get(name); if (!b) return;
    let l = this.loops.get(name);
    if (!l) {
      if (gain < 0.002) return;
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; src.loop = true; g.gain.value = 0;
      const pan = at ? this.panner(at, 2.6) : null; src.connect(g); if (pan) g.connect(pan).connect(this.bus.ambience); else g.connect(this.bus.ambience);
      src.start(0, Math.random() * b.duration); this.loops.set(name, (l = { gain: g, pan }));
    }
    l.gain.gain.setTargetAtTime(clamp(gain, 0, 1), this.ctx.currentTime, 0.25);
  }

  private purring: GainNode | null = null;
  purr(on: boolean, seconds = 3) {
    const t = this.ctx.currentTime, b = this.beds.get('purr');
    if (this.purring) { this.purring.gain.cancelScheduledValues(t); this.purring.gain.setTargetAtTime(0, t, 0.08); this.purring = null; }
    if (!on || !b) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.4, t + 0.35); g.gain.setTargetAtTime(0, t + seconds, 0.2);
    s.connect(g).connect(this.bus.voice); s.start(t, Math.random() * 2); s.stop(t + seconds + 1.5); this.purring = g;
  }
}
