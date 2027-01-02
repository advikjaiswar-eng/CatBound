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
  lob = false; bolt = false; /** Nobody closer in than this is in it. */ inner = 0; /** Drags him to the middle, this fast. */ pull = 0; /** What is thrown or rolled, if it is not just a ball. */ prop: 'marble' | 'lid' | 'hook' | null = null; /** On its way home. */ back = false;
  /** Already got past the one in front of it. */ past = false;
  /** Has left its owner, and lands whatever becomes of them. */ get loose() { return this.lob || this.prop === 'marble' || this.prop === 'lid' && this.back; }
  /** Seconds it stays tangled after it lands. */ stays = 0;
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
    if (d > this.radius + HERO.radius * 0.5 || d < this.inner) return false;
    return this.shape === 'circle' || d < 0.7 || Math.abs(angleDelta(this.yaw, yawOf(dx, dz))) <= this.arc / 2;
  }
}

export class Telegraphs {
  readonly pool = Array.from({ length: 24 }, (_, i) => new Telegraph(i));
  private nextId = 1;
  constructor(private readonly sim: Sim) {}

  start(set: Partial<Pick<Telegraph, 'shape' | 'yaw' | 'radius' | 'arc' | 'length' | 'width' | 'lob' | 'tone' | 'bolt' | 'answer' | 'stays' | 'inner' | 'pull' | 'prop' | 'back'>> & { pos: V3; from?: V3; duration: number; damage: number; owner: number }): Telegraph | null {
    const m = this.pool.find((q) => !q.active);
    if (!m) return null;
    m.active = true; m.id = this.nextId++; m.inner = set.inner ?? 0; m.pull = set.pull ?? 0; m.prop = set.prop ?? null; m.back = set.back ?? false; m.past = false;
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
      if (m.pull && m.tone === 'danger') this.drag(m);
      if (m.tell() && (m.prop !== 'marble' || m.contains(p.pos))) this.sim.emit({ type: 'tell', enemy: m.owner, answer: m.answer!, pos: { ...(m.lob ? m.pos : this.sim.enemies[m.owner]?.pos ?? m.pos) } });
      if (m.t < m.duration - EPS) continue;
      m.active = false;
      if (m.tone === 'hero' || m.tone === 'web') continue;
      if (m.tone === 'danger') {
        if (m.prop === 'marble' && p.state === 'dodge' && p.invulnerable && Math.abs(Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - (m.inner + m.radius) / 2) < 3.5) this.through(m);
        const above = p.pos.y - this.sim.terrain.heightAt(p.pos.x, p.pos.z);
        // Something coloured is only jumped when it is green.
        if ((above < AI.jumpClear || m.answer && m.answer !== 'jump') && !m.past && m.contains(p.pos)) {
          const met = m.answer === 'parry' ? p.meet(m.from) : null;
          if (met === 'clean' || met === 'sharp') { this.sim.combat.turned(m, met === 'sharp'); continue; }
          if (m.prop === 'hook') { const was = p.hp, r = met === 'guard' ? (p.guard(m.damage, m.from), 'hit') : p.takeHit(m.damage, m.from); if (r === 'hit' && p.hp < was && p.reel(this.sim.enemies[m.owner]!.pos)) this.sim.emit({ type: 'hooked', wick: true, pos: { ...p.pos } }); if (r === 'hit') this.sim.hurtStop(); }
          else if (met === 'guard') p.guard(m.damage, m.from); else { const r = p.takeHit(m.damage, m.shape === 'line' ? m.from : m.pos); if (r === 'hit') this.sim.hurtStop(); }
        }
        if (m.prop !== 'marble') this.sim.emit({ type: 'impact', pos: { ...m.pos }, lob: m.lob, radius: m.radius || m.width });
        if (m.stays) { m.active = true; m.id = this.nextId++; m.tone = 'web'; m.answer = null; m.lob = false; m.owner = -1; m.t = 0; m.duration = m.stays; m.stays = 0; continue; }
      }
      if (!m.lob) this.sim.enemies[m.owner]?.markerFull(m);
    }
  }

  /** Rolling through one lot of marbles is rolling through all of them. */
  private through(m: Telegraph) { for (const o of this.pool) if (o.active && o.prop === 'marble' && o.owner === m.owner && o.back === m.back) o.past = true; }
  /** The sand goes, and he goes with it. Only while his feet are on it. */
  private drag(m: Telegraph) {
    const p = this.sim.player; if (!p.grounded || p.state === 'dodge' || !p.alive) return; const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, d = Math.hypot(dx, dz); if (d < 1.7 || d > 15) return;
    const k = m.pull * Math.min(1, m.t * 2) * this.rate(m) * SIM.step / d; p.pos.x += dx * k; p.pos.z += dz * k; this.sim.terrain.resolveCircle(p.pos, HERO.radius); p.pos.y = this.sim.terrain.heightAt(p.pos.x, p.pos.z);
  }
  /** Whoever threw it has gone, and so has everything they threw. */
  drop(owner: number) { for (const m of this.pool) if (m.owner === owner) m.active = false; }

  /** Markers run on their owner's clock, so chills and slow motion delay the hit as well as the pose. */
  private rate(m: Telegraph) {
    if (m.tone === 'hero' || m.tone === 'web') return 1;
    const o = this.sim.enemies[m.owner];
    return this.sim.enemyScale * (o && !m.loose ? o.timeScale : 1);
  }

  /** Is there wool round his feet? */
  tangled(p: V3) { return this.pool.some((m) => m.active && m.tone === 'web' && m.contains(p)); }

  clear() { for (const m of this.pool) m.active = false; }
}
