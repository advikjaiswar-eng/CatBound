import type { Answer } from '../data/enemies';
import { AI, HERO, PARRY, SIM } from '../data/tuning';
import { angleDelta, clamp, copy, DEG, EPS, v3, yawOf, type V3 } from '../core/math';
import type { Sim } from '../core/sim';

export type MarkerShape = 'cone' | 'circle' | 'line';
/** Danger hurts the hero. The others are harmless: enemy support magic, and the hero's own Star Fall. */
export type MarkerTone = 'danger' | 'support' | 'hero' | /** Wool on the ground: slow going, and no harm in it. */ 'web';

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
  lob = false; bolt = false; /** Seconds it stays tangled after it lands. */ stays = 0;
  /** What gets past it, if only one thing does. */ answer: Answer | null = null; private told = false;
  /** Seconds of warning left, in its own time. */ get left() { return this.duration - this.t; }
  /** True once, a beat before it lands. */ tell() { if (this.told || !this.answer || this.left > PARRY.tell) return false; this.told = true; return true; }
  begin() { this.told = false; }
  tone: MarkerTone = 'danger';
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
  readonly pool = Array.from({ length: 24 }, (_, i) => new Telegraph(i));
  private nextId = 1;
  constructor(private readonly sim: Sim) {}

  start(set: Partial<Pick<Telegraph, 'shape' | 'yaw' | 'radius' | 'arc' | 'length' | 'width' | 'lob' | 'tone' | 'bolt' | 'answer' | 'stays'>> & { pos: V3; from?: V3; duration: number; damage: number; owner: number }): Telegraph | null {
    const m = this.pool.find((q) => !q.active);
    if (!m) return null;
    m.active = true; m.id = this.nextId++;
    // Markers tick after enemies, so start one tick back to stay in step with the owner.
    m.tone = set.tone ?? 'danger'; m.owner = set.owner; m.lob = set.lob ?? false; m.bolt = set.bolt ?? false; m.stays = set.stays ?? 0; m.answer = set.answer ?? null; m.begin(); // rate() reads these
    m.t = -this.rate(m) * SIM.step;
    m.shape = set.shape ?? 'circle'; m.yaw = set.yaw ?? 0;
    m.radius = set.radius ?? 0; m.arc = (set.arc ?? 360) * DEG;
    m.length = set.length ?? 0; m.width = set.width ?? 0;
    m.duration = set.duration; m.damage = set.damage;
    copy(m.pos, set.pos); copy(m.from, set.from ?? set.pos);
    return m;
  }

  /** Marker fill and damage share one clock, including slow motion. */
  tick() {
    const p = this.sim.player;
    for (const m of this.pool) {
      if (!m.active) continue;
      m.t += this.rate(m) * SIM.step;
      if (m.tell()) this.sim.emit({ type: 'tell', enemy: m.owner, answer: m.answer!, pos: { ...(m.lob ? m.pos : this.sim.enemies[m.owner]?.pos ?? m.pos) } });
      if (m.t < m.duration - EPS) continue;
      m.active = false;
      if (m.tone === 'hero' || m.tone === 'web') continue;
      if (m.tone === 'danger') {
        const above = p.pos.y - this.sim.terrain.heightAt(p.pos.x, p.pos.z);
        // Something coloured is only jumped when it is green.
        if ((above < AI.jumpClear || m.answer && m.answer !== 'jump') && m.contains(p.pos)) {
          const met = m.answer === 'parry' ? p.meet(m.from) : null;
          if (met === 'clean' || met === 'sharp') { this.sim.combat.turned(m, met === 'sharp'); continue; }
          if (met === 'guard') p.guard(m.damage, m.from); else if (p.takeHit(m.damage, m.shape === 'line' ? m.from : m.pos) === 'hit') this.sim.hurtStop();
        }
        this.sim.emit({ type: 'impact', pos: { ...m.pos }, lob: m.lob, radius: m.radius || m.width });
        if (m.stays) { m.active = true; m.id = this.nextId++; m.tone = 'web'; m.answer = null; m.lob = false; m.owner = -1; m.t = 0; m.duration = m.stays; m.stays = 0; continue; }
      }
      if (!m.lob) this.sim.enemies[m.owner]?.markerFull(m);
    }
  }

  /** Markers run on their owner's clock, so chills and slow motion delay the hit as well as the pose. */
  private rate(m: Telegraph) {
    if (m.tone === 'hero' || m.tone === 'web') return 1;
    const o = this.sim.enemies[m.owner];
    return this.sim.enemyScale * (o && !m.lob ? o.timeScale : 1);
  }

  /** Is there wool round his feet? */
  tangled(p: V3) { return this.pool.some((m) => m.active && m.tone === 'web' && m.contains(p)); }

  clear() { for (const m of this.pool) m.active = false; }
}
