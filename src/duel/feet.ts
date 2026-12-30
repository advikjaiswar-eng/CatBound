import { clamp, lerp } from '../core/math';
import { toWorld, type Place, type Pose } from './pose';

const v = { x: 0, y: 0, z: 0 };
export interface Foot { x: number; y: number; z: number; /** Not touching the ground. */ up: boolean; k: number; time: number; fx: number; fz: number }
/** How long a stride is and how much of it is spent on the ground, standing start to full run. */
export interface Gait { side: number; stride: readonly [number, number]; ground: readonly [number, number]; lift: number; reach: number; top: number; quick: number }

/**
 * Feet stand on the world, not on the body. A foot that is down does not move at all; to go anywhere it has to be
 * picked up, and it is put down where the body is about to need it.
 */
export class Feet {
  readonly l: Foot = { x: 0, y: 0, z: 0, up: false, k: 0, time: 1, fx: 0, fz: 0 }; readonly r: Foot = { x: 0, y: 0, z: 0, up: false, k: 0, time: 1, fx: 0, fz: 0 };
  phase = 0; /** Set for one frame when a foot lands. */ landed = false;
  constructor(private readonly g: Gait) {}

  stand(at: Place, p: Pose) { for (const [f, x, z] of [[this.l, p.flx, p.flz], [this.r, p.frx, p.frz]] as const) { toWorld(v, at, x, 0, z); f.x = v.x; f.z = v.z; f.y = 0; f.up = false; } }

  /** Walking and running: the ground sets the pace. `vx`, `vz` are metres a frame. */
  walk(at: Place, vx: number, vz: number, speed: number) {
    const g = this.g, w = clamp(speed / g.top, 0, 1), stride = lerp(g.stride[0], g.stride[1], w), hold = lerp(g.ground[0], g.ground[1], w), n = Math.hypot(vx, vz) || 1, per = n / stride;
    this.landed = false; const was = this.phase; this.phase = (was + per) % 1;
    // Starting off, the foot that is further behind goes first.
    [this.l, this.r].forEach((f, i) => {
      const k = (this.phase + i * 0.5) % 1;
      if (k < hold) { if (f.up) { f.up = false; f.y = 0; this.landed = true; } return; }
      const a = (k - hold) / (1 - hold), left = ((1 - k) / per);
      if (!f.up) { f.up = true; f.fx = f.x; f.fz = f.z; f.k = a; }
      const reach = Math.min(g.reach, stride * hold * 0.5), side = i ? -g.side : g.side;
      toWorld(v, at, side, 0, 0); const tx = v.x + vx * left + (vx / n) * reach, tz = v.z + vz * left + (vz / n) * reach;
      const t = clamp((a - f.k) / (1 - f.k), 0, 1), e = t * t * (3 - 2 * t);
      f.x = lerp(f.fx, tx, e); f.z = lerp(f.fz, tz, e); f.y = Math.sin(Math.PI * t ** 0.8) * g.lift * (0.5 + 0.5 * w);
    });
  }

  /** Standing or fighting: a foot steps when the pose has left it behind. */
  pose(at: Place, p: Pose) {
    this.landed = false;
    [this.l, this.r].forEach((f, i) => {
      toWorld(v, at, i ? p.frx : p.flx, 0, i ? p.frz : p.flz);
      if (p.lift > 0.5) { f.x += (v.x - f.x) * 0.5; f.z += (v.z - f.z) * 0.5; f.y += (0.13 + (i ? 0.03 : 0) - f.y) * 0.5; f.up = true; f.k = -1; return; }
      const far = Math.hypot(v.x - f.x, v.z - f.z);
      if (!f.up) { const o = i ? this.l : this.r; if (far > 0.16 && (!o.up || far > this.g.reach)) { f.up = true; f.k = 0; f.fx = f.x; f.fz = f.z; f.time = far > 0.3 ? this.g.quick : this.g.quick + 3; } else return; }
      // Coming down from a jump or a run, start from where it is.
      if (f.k < 0 || f.time <= 1) { f.k = 0; f.fx = f.x; f.fz = f.z; f.time = this.g.quick; }
      f.k += 1 / f.time; const t = Math.min(1, f.k), e = t * t * (3 - 2 * t);
      f.x = lerp(f.fx, v.x, e); f.z = lerp(f.fz, v.z, e); f.y = Math.max(0, Math.sin(Math.PI * t) * Math.min(this.g.lift, 0.03 + Math.hypot(v.x - f.fx, v.z - f.fz) * 0.35));
      if (t >= 1) { f.up = false; f.y = 0; f.time = 1; this.landed = true; }
    });
    this.phase = this.l.up ? 0.9 : this.r.up ? 0.4 : this.phase;
  }
}
