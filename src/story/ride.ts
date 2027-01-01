import type { Sim } from '../core/sim';
import { STOPS } from '../data/folk';
import { placeOf } from '../data/regions';
import { REGION_IDS, type RegionId } from '../data/world';
import type { Who } from './script';
import { clearing, route, smoothed, Walker, type P } from '../world/route';

/** Hob's cart. It goes where the road goes, at the speed of one sheep. Nobody vanishes and nobody appears. */
const OUT: Record<RegionId, string> = {
  meadow: 'The meadow. She can smell the grass from here.', amberwood: 'Amberwood. Mind the plums. They roll.', hollows: 'The Hollows. Don\'t say anything you want kept.', lowtide: 'The coast. Hold on to your hat. You\'ve no hat.', harbour: 'The harbour. Somebody\'s always shouting.',
};
const WAY = ['Walk on, Dumpling. That\'s it. That\'s all of it.', 'She only has the one speed. It gets there.', 'I keep the seat wide enough for three. Couldn\'t say why.', 'That was the bump. There\'s only the one.', 'You can sleep, if you like. I\'ll not tell.', 'People wave. I wave back. It costs nothing.'];
const HERE = ['There. In one piece, both of us.', 'Mind the step. There isn\'t a step.', 'Here we are. Same as ever, nearly.', 'Off you hop. She likes you. I can tell by the ears.'];
const SPEED = 3.3;
/** Wide enough for two wheels, or as wide as it gets. */
export function cartWay(sim: Sim, from: P, to: P): P[] { for (const wide of [1.35, 1, 0.55]) { const r = route(sim.terrain, from, to, 1.5, wide); if (r) return smoothed([{ x: from.x, z: from.z }, ...r, { x: to.x, z: to.z }], 5); } return [{ x: from.x, z: from.z }, { x: to.x, z: to.z }]; }
/** The road from here towards another region leaves by this gate. */
export const gateTowards = (here: RegionId, to: RegionId) => { const on = REGION_IDS.indexOf(to) > REGION_IDS.indexOf(here); return placeOf(here).gates.find((g) => !g.back === on)!; };
export const stopOf = (sim: Sim, r: RegionId) => ({ ...clearing(sim.terrain, STOPS[r], 2), yaw: STOPS[r].yaw });

export class Ride {
  t = 0; speed = 0; readonly walk: Walker; over = false; private end = 0;
  /** A step ago, so that it can be drawn in between. */ readonly was = { x: 0, z: 0 };
  /** A little roll from the road. */ bump = 0;
  constructor(sim: Sim, here: RegionId, readonly phase: 'out' | 'in', /** Where it is going, or where it has come from. */ readonly other: RegionId, private readonly n: number) {
    const g = gateTowards(here, other), d = Math.hypot(g.x, g.z), k = (d - (phase === 'out' ? 3 : 6)) / d, edge = { x: g.x * k, z: g.z * k }, stop = stopOf(sim, here), way = phase === 'out' ? cartWay(sim, stop, edge) : cartWay(sim, edge, stop);
    // Coming in from the far side of somewhere, we join it for the last stretch.
    let from = 0; if (phase === 'in') { let l = 0; for (let i = way.length - 1; i > 0; i--) { l += Math.hypot(way[i]!.x - way[i - 1]!.x, way[i]!.z - way[i - 1]!.z); if (l > 34) { from = i; break; } } }
    this.walk = new Walker(way.slice(from)); this.speed = phase === 'in' ? SPEED : 0; this.was.x = this.walk.x; this.was.z = this.walk.z;
  }
  get line(): { who: Who; text: string } | null {
    const t = this.t, out = this.phase === 'out'; if (out) return t > 0.9 && t < 4.4 ? { who: 'hob', text: OUT[this.other] } : t > 5.6 && t < 9.4 ? { who: 'hob', text: WAY[this.n % WAY.length]! } : null;
    return this.walk.left < 7.5 || this.end ? { who: 'hob', text: HERE[this.n % HERE.length]! } : null;
  }
  skip() { if (this.phase === 'in') this.walk.step(1e4); this.over = true; }
  tick(dt: number) {
    if (this.over) return; this.t += dt; const w = this.walk; this.was.x = w.x; this.was.z = w.z; const want = this.phase === 'in' ? Math.min(SPEED, 0.5 + w.left * 0.7) : this.t < 0.7 ? 0 : SPEED; this.speed += (want - this.speed) * Math.min(1, dt * 1.8); w.step(this.speed * dt); this.bump = Math.sin(w.gone * 1.7) * 0.5 + Math.sin(w.gone * 3.1 + 1) * 0.5;
    if (this.phase === 'out') this.over = w.over || this.t > 11; else if (w.over) { this.speed = 0; this.end += dt; if (this.end > 1.1) this.over = true; }
  }
}
