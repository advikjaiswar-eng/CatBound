import { ATTACK, HERO, HIT } from '../data/tuning';
import type { AttackMove, SlamMove } from '../data/weapons';
import { angleDelta, DEG, yawOf, type V3 } from '../core/math';
import type { Sim } from '../core/sim';
import type { Player } from '../player/player';
import type { Enemy } from '../enemies/enemy';

interface Blow { mult: number; knockback: number; stagger: number; heavy: boolean; dx: number; dz: number }

export class Combat {
  constructor(private readonly sim: Sim) {}

  /** Nearest enemy within the assist range and angle, or null. */
  steerTarget(from: V3, yaw: number): Enemy | null {
    let best: Enemy | null = null, bestD = Infinity;
    for (const e of this.sim.enemies) {
      if (!e.targetable) continue;
      const dx = e.pos.x - from.x, dz = e.pos.z - from.z;
      const d = Math.hypot(dx, dz) - e.def.radius;
      if (d > ATTACK.steerRange || d >= bestD || Math.abs(e.pos.y - from.y) > 2.5) continue;
      if (Math.abs(angleDelta(yaw, yawOf(dx, dz))) > ATTACK.steerAngleDeg * DEG) continue;
      best = e; bestD = d;
    }
    return best;
  }

  sweep(p: Player, m: AttackMove, done: Set<number>) {
    for (const e of this.sim.enemies) {
      if (!e.targetable || done.has(e.index)) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d - e.def.radius > m.reach || Math.abs(e.pos.y - p.pos.y) > 2.2) continue;
      // Widen the arc by the target's angular size so edge contacts count.
      const size = d > e.def.radius ? Math.asin(e.def.radius / d) : Math.PI;
      if (Math.abs(angleDelta(p.yaw, yawOf(dx, dz))) > (m.arcDeg * DEG) / 2 + size) continue;
      done.add(e.index);
      const k = d > 0.01 ? 1 / d : 0;
      // Blend "away from hero" with "where the hero faces" so groups fly together.
      let kx = dx * k + Math.sin(p.yaw), kz = dz * k + Math.cos(p.yaw);
      const kl = Math.hypot(kx, kz) || 1; kx /= kl; kz /= kl;
      this.apply(p, e, { mult: m.mult, knockback: m.knockback, stagger: m.stagger, heavy: m.heavy, dx: kx, dz: kz });
    }
  }

  radial(p: Player, s: SlamMove) {
    for (const e of this.sim.enemies) {
      if (!e.targetable) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d - e.def.radius > s.radius || Math.abs(e.pos.y - p.pos.y) > 2.2) continue;
      this.apply(p, e, { mult: s.mult, knockback: s.knockback, stagger: s.stagger, heavy: false, dx: dx / d, dz: dz / d });
    }
  }

  private apply(p: Player, e: Enemy, b: Blow) {
    const sim = this.sim;
    const pos = { x: e.pos.x - b.dx * e.def.radius * 0.6, y: e.pos.y + e.def.height * 0.55, z: e.pos.z - b.dz * e.def.radius * 0.6 };
    if (e.shielded && e.facesPoint(p.pos, e.def.shieldDeg)) {
      if (!b.heavy) {
        e.push(b.dx * b.knockback * 0.3, b.dz * b.knockback * 0.3);
        e.noticeHero();
        sim.hitStop(HIT.stopLight);
        sim.emit({ type: 'blocked', enemy: e.index, pos, dx: b.dx, dz: b.dz });
        return;
      }
      e.breakShield();
      sim.emit({ type: 'shieldBreak', enemy: e.index, pos });
    }
    const crit = p.guaranteedCrit || sim.rng.next() < HERO.critChance;
    p.guaranteedCrit = false;
    const damage = Math.round(HERO.attack * b.mult * (crit ? HIT.critMult : 1));
    const kill = e.takeHit(damage, b.stagger, b.dx * b.knockback, b.dz * b.knockback);
    sim.hitStop(crit ? HIT.stopCrit : b.heavy ? HIT.stopHeavy : HIT.stopLight);
    sim.emit({ type: 'hit', enemy: e.index, pos, dx: b.dx, dz: b.dz, damage, crit, heavy: b.heavy, kill });
  }
}
