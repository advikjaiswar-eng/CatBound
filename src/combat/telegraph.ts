import { AI, HERO, SIM } from '../data/tuning';
import { angleDelta, clamp, copy, DEG, EPS, v3, yawOf, type V3 } from '../core/math';
import type { Sim } from '../core/sim';

export type MarkerShape = 'cone' | 'circle' | 'line';

/** A pooled ground marker. Its `t / duration` is both the fill and the damage timer. */
export class Telegraph {
  active = false;
  id = 0;
  shape: MarkerShape = 'circle';
  readonly pos = v3();
  yaw = 0;
  radius = 0; arc = 0; length = 0; width = 0;
  duration = 1; t = 0; damage = 0;
  owner = -1;
  lob = false;
  readonly from = v3();
  constructor(readonly index: number) {}

  get fill() { return clamp(this.t / this.duration, 0, 1); }

  contains(p: V3): boolean {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
    if (this.shape === 'line') {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      const along = dx * s + dz * c, side = Math.abs(dx * c - dz * s);
      return along > -HERO.radius && along < this.length && side < this.width / 2 + HERO.radius * 0.5;
    }
    if (d > this.radius + HERO.radius * 0.5) return false;
    return this.shape === 'circle' || d < 0.7 || Math.abs(angleDelta(this.yaw, yawOf(dx, dz))) <= this.arc / 2;
  }
}

export class Telegraphs {
  readonly pool = Array.from({ length: 12 }, (_, i) => new Telegraph(i));
  private nextId = 1;
  constructor(private readonly sim: Sim) {}

  start(set: Partial<Pick<Telegraph, 'shape' | 'yaw' | 'radius' | 'arc' | 'length' | 'width' | 'lob'>> & { pos: V3; from?: V3; duration: number; damage: number; owner: number }): Telegraph | null {
    const m = this.pool.find((q) => !q.active);
    if (!m) return null;
    m.active = true; m.id = this.nextId++;
    // Markers tick after enemies, so start one tick back to stay in step with the owner.
    m.t = -SIM.step * this.sim.enemyScale;
    m.shape = set.shape ?? 'circle'; m.yaw = set.yaw ?? 0;
    m.radius = set.radius ?? 0; m.arc = (set.arc ?? 360) * DEG;
    m.length = set.length ?? 0; m.width = set.width ?? 0; m.lob = set.lob ?? false;
    m.duration = set.duration; m.damage = set.damage; m.owner = set.owner;
    copy(m.pos, set.pos); copy(m.from, set.from ?? set.pos);
    return m;
  }

  /** Marker fill and damage share one clock, including slow motion. */
  tick(dt: number) {
    const p = this.sim.player;
    for (const m of this.pool) {
      if (!m.active) continue;
      m.t += dt;
      if (m.t < m.duration - EPS) continue;
      m.active = false;
      const above = p.pos.y - this.sim.terrain.heightAt(p.pos.x, p.pos.z);
      if (above < AI.jumpClear && m.contains(p.pos)) {
        const src = m.shape === 'line' ? m.from : m.pos;
        if (p.takeHit(m.damage, src) === 'hit') this.sim.hurtStop();
      }
      this.sim.emit({ type: 'impact', pos: { ...m.pos }, lob: m.lob, radius: m.radius || m.width });
    }
  }

  clear() { for (const m of this.pool) m.active = false; }
}
