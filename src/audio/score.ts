import type { RegionId } from '../data/world';
import { PHONE } from '../core/device';
import lengths from './score.json';

export type Piece = keyof typeof lengths;
/** One recording of silence between phrases is worth ten of music: which layers play on each time round. */
const ROUNDS: Record<'blaze' | 'ember' | 'dark', readonly [bed: number, lead: number][]> = {
  dark: [[1, 0.9], [1, 0], [0, 0], [1, 0.9]], blaze: [[1, 1], [1, 0], [1, 1], [0, 0]], ember: [[0.85, 0], [0.7, 0.8], [0, 0], [0.8, 0]],
};
/** After the ash: the ground under the tune, half as loud, and the tune itself one time in four. */
const HUSHED: readonly [bed: number, lead: number][] = [[0.5, 0], [0, 0], [0.45, 0.3], [0, 0]];
const FIGHT: Record<RegionId, number> = { meadow: 1, amberwood: 1, hollows: 1, lowtide: 1, harbour: 1 };
/** Scenes that have music of their own. Everything else is spoken over the place it happens in. */
const SCENES: Record<string, Piece> = {
  'meadow:named': 'tender', 'meadow:snow': 'sorrow', 'amberwood:gone': 'unease', 'amberwood:son': 'sorrow',
  'hollows:listen': 'unease', 'hollows:who': 'sorrow', 'hollows:ros': 'tender', 'hollows:found': 'tender', 'hollows:sable': 'unease', 'hollows:snow': 'sorrow',
  'lowtide:pages': 'wonder', 'lowtide:boiler': 'wonder', 'lowtide:ledger': 'sorrow', 'lowtide:answer': 'wonder',
  'harbour:pipgame': 'tender', 'harbour:button': 'tender', 'harbour:vote': 'sorrow', 'harbour:after': 'tender', 'harbour:glow': 'end',
};
export const sceneMusic = (region: RegionId, step: string): Piece | null => SCENES[`${region}:${step}`] ?? null;

export interface Mood {
  region: RegionId; flame: 'blaze' | 'ember' | null; combat: boolean;
  /** The one piece that should be playing instead of the region, if any. */
  over: Piece | null; /** Where in it to start, for pictures that keep their own time. */ from?: number;
  /** People are speaking. */ talk: boolean; /** Nobody is playing: the pause screen. */ still: boolean; /** Close to falling over. */ faint: boolean; /** 0 where a place is better without music. */ room: number; /** The sky is still coming down, and nobody feels like a tune. */ hushed?: boolean;
}
const LOOPS = new Set<Piece>(['menu', 'rest', 'tender', 'sorrow', 'unease', 'wonder', 'boss']);
/** Where a piece of music or a long recording is. */ export const recording = (n: string) => new URL(`sound/${n}.mp3`, document.baseURI).href;

/** Plays the score: layers of the same bars for each region, single pieces for scenes, and short phrases for moments. */
export class Score {
  private readonly cache = new Map<string, Promise<AudioBuffer | null>>(); private readonly got = new Map<string, AudioBuffer>();
  private readonly soft: BiquadFilterNode; private readonly bus: GainNode; private readonly land: GainNode; private readonly one: GainNode;
  private layers: { region: RegionId; g: Record<'bed' | 'lead' | 'fight', GainNode>; next: number; round: number; live: AudioBufferSourceNode[] } | null = null;
  private over: { name: Piece; g: GainNode; next: number; live: AudioBufferSourceNode[] } | null = null;
  private quietUntil = 0; private blood = 0; private readonly amb = new Map<string, GainNode>();
  /** What has been started, for tests and the debug page. */
  readonly log: { t: number; name: string }[] = [];

  constructor(private readonly ctx: AudioContext, out: AudioNode, private readonly air: AudioNode) {
    this.soft = ctx.createBiquadFilter(); this.soft.type = 'lowpass'; this.soft.frequency.value = 18000; this.soft.Q.value = 0.3; this.bus = ctx.createGain(); this.bus.connect(this.soft).connect(out);
    this.land = ctx.createGain(); this.land.connect(this.bus); this.one = ctx.createGain(); this.one.connect(this.bus);
  }
  /** Fetch once. A missing file means silence, never an error in the player's face. */
  load(n: string): Promise<AudioBuffer | null> {
    let p = this.cache.get(n);
    if (!p) { p = fetch(recording(n)).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }).then((b) => this.ctx.decodeAudioData(b)).then((b) => { if (this.cache.has(n)) this.got.set(n, b); return b; }).catch((e: unknown) => { console.warn(`No music: ${n}`, e); return null; }); this.cache.set(n, p); }
    return p;
  }
  /** Decoded sound is large, so only the region being played stays in memory. */
  private forget(keep: (n: string) => boolean) { for (const n of [...this.cache.keys()]) if (!keep(n)) { this.cache.delete(n); this.got.delete(n); } }
  ready(r: RegionId) { return Promise.all([this.load(`a_${r}`), this.load(`${r}-bed`)]); }

  private start(b: AudioBuffer, at: number, to: AudioNode, name: string, from = 0) { const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(to); s.start(at, from); this.log.push({ t: at, name }); if (this.log.length > 400) this.log.shift(); return s; }
  private fade(g: GainNode, v: number, secs: number) { g.gain.setTargetAtTime(v, this.ctx.currentTime, Math.max(0.01, secs / 3)); }
  private stop(live: AudioBufferSourceNode[], secs: number) { for (const s of live) { try { s.stop(this.ctx.currentTime + secs); } catch { /* already over */ } } }

  /** A short phrase over everything. `hold` keeps the region quiet until it has been heard. */
  sting(name: Piece, gain = 1, hold = 0) {
    if (hold) this.quietUntil = Math.max(this.quietUntil, this.ctx.currentTime + hold);
    const play = (b: AudioBuffer) => { const g = this.ctx.createGain(); g.gain.value = gain; g.connect(this.one); this.start(b, this.ctx.currentTime + 0.02, g, name); };
    // What is loaded starts now. A promise would wait until this frame is drawn, and a slow frame would then count as a slow download.
    const b = this.got.get(name); if (b) { play(b); return; }
    const asked = this.ctx.currentTime; void this.load(name).then((late) => { if (late && this.ctx.currentTime - asked <= 1.5) play(late); });
  }
  hush(secs: number) { this.quietUntil = Math.max(this.quietUntil, this.ctx.currentTime + secs); }

  update(m: Mood) {
    const t = this.ctx.currentTime; this.fade(this.bus, m.still ? 0.45 : 1, 0.8); this.soft.frequency.setTargetAtTime(m.still ? 700 : m.faint ? 1500 : 18000, t, 0.25);
    // --- one piece at a time
    if (this.over && this.over.name !== m.over) { const o = this.over; this.over = null; if (PHONE) { this.cache.delete(o.name); this.got.delete(o.name); } this.fade(o.g, 0, 2.2); this.stop(o.live, 3.2); }
    if (m.over && !this.over) {
      const b = this.got.get(m.over); if (!b) void this.load(m.over);
      else { const g = this.ctx.createGain(), from = m.from ?? 0; g.gain.value = from > 0.3 || LOOPS.has(m.over) ? 0 : 1; g.connect(this.one); this.over = { name: m.over, g, next: t + 0.03 + lengths[m.over] - from, live: [this.start(b, t + 0.03, g, m.over, from)] }; }
    }
    if (this.over) {
      const o = this.over; this.fade(o.g, m.talk && o.name !== 'end' ? 0.85 : 1, 1.4);
      if (LOOPS.has(o.name) && t > o.next - 0.5) { const b = this.got.get(o.name); if (b) o.live.push(this.start(b, o.next, o.g, o.name)); o.next += lengths[o.name]; if (o.live.length > 3) o.live.shift(); }
    }
    // --- the place itself
    if (this.layers?.region !== m.region) {
      if (this.layers) { const l = this.layers; for (const g of Object.values(l.g)) this.fade(g, 0, 1.2); this.stop(l.live, 2); this.layers = null; }
      this.forget((n) => n.startsWith('s_') || n.startsWith('amb-') || n.startsWith('oar') && m.region === 'harbour' || n.startsWith(m.region) || n === `a_${m.region}` || n === m.over || !PHONE && ['boss', 'rest', 'tender', 'sorrow', 'unease', 'wonder'].includes(n));
      const names = (['bed', 'lead', 'fight'] as const).map((k) => `${m.region}-${k}` as Piece), b = names.map((n) => this.got.get(n));
      if (b.some((q) => !q)) { for (const n of names) void this.load(n); if (m.over === null || m.over !== 'menu') for (const n of ['s_place', 's_clear', 's_find', 's_done', 's_death', 's_wake', 's_warn', 's_lit', 's_blaze', 's_ember', 's_shade', 's_win']) void this.load(n); }
      else { const mk = () => { const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.land); return g; }; this.layers = { region: m.region, g: { bed: mk(), lead: mk(), fight: mk() }, next: Math.max(t + 0.05, this.quietUntil - 0.6), round: -1, live: [] }; }
    }
    const l = this.layers; this.blood = m.combat ? 1 : Math.max(0, this.blood - 1 / 60 / 3.2);
    if (!l) return;
    if (t > l.next - 0.4) { const L = lengths[`${l.region}-bed`]; for (const k of ['bed', 'lead', 'fight'] as const) { const b = this.got.get(`${l.region}-${k}`); if (b) l.live.push(this.start(b, l.next, l.g[k], `${l.region}-${k}`)); } while (l.live.length > 9) l.live.shift(); l.round++; l.next += L; }
    const on = m.over || t < this.quietUntil ? 0 : 1, [bed, lead] = (m.hushed ? HUSHED : ROUNDS[m.flame ?? 'dark'])[Math.max(0, l.round) % 4]!, hot = this.blood > 0.02 ? 1 : 0;
    this.fade(this.land, on * m.room * (m.talk ? 0.6 : 1), on ? 2.4 : 1.4); this.fade(l.g.bed, hot ? 0.9 : bed, hot ? 0.8 : 3); this.fade(l.g.lead, hot ? 0.35 : lead, hot ? 0.8 : 3); this.fade(l.g.fight, hot * FIGHT[m.region], m.combat ? 0.7 : 3.4);
  }

  /** Birds, leaves, crickets, the sea. Set every frame. */
  ambience(name: 'amb-meadow' | 'amb-leaves' | 'amb-crickets' | 'amb-sea' | 'amb-hull', gain: number) {
    let g = this.amb.get(name);
    if (!g) { if (gain < 0.01) return; g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.air); this.amb.set(name, g); const to = g; void this.load(name).then((b) => { if (!b) return; const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.06; s.loopEnd = b.duration - 0.06; s.connect(to); s.start(0, Math.random() * b.duration * 0.8); }); }
    this.fade(g, gain, 1.6);
  }
}
