import type { Moment } from './ending';
import bed from './music/bed.mp3?url';
import flight from './music/flight.mp3?url';
import goodnight from './music/goodnight.mp3?url';
import high from './music/high.mp3?url';
import lament from './music/lament.mp3?url';
import last from './music/last.mp3?url';
import song from './music/song.mp3?url';
import warm from './music/warm.mp3?url';
import { Tapes } from './tapes';

const FILES = { lament, bed, warm, song, high, flight, goodnight, last }; type Piece = keyof typeof FILES;
/** Four layers of one piece, eight bars of three at 66: they start together and go round together, so one can come in at any time. */
const VIGIL = ['bed', 'warm', 'song', 'high'] as const, ROUND = (8 * 3 * 60) / 66;
/** Against the bell, the wind and the stone. The quiet ones need the most help. */
const LOUD: Record<Piece, number> = { lament: 1.5, bed: 2.1, warm: 2, song: 2, high: 1.9, flight: 1.3, goodnight: 2.2, last: 2.2 };
/** The music for how he dies, written in tools/sound/dirge.py. It listens to what happens, and never holds anything up. */
export class Dirge extends Tapes<Piece> {
  constructor(ctx: BaseAudioContext, out: AudioNode) { super(ctx, out, FILES, LOUD, ROUND); }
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
