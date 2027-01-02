import { MAGIC, SPELLS, type SpellId } from '../data/spells';
import { angleDelta, DEG, distXZ, EPS, SIM_DT, v3, yawOf } from '../core/math';
import type { Sim } from '../core/sim';
import type { Enemy } from '../enemies/enemy';

export interface Vortex { active: boolean; readonly pos: ReturnType<typeof v3>; t: number; time: number; tickT: number; fire: boolean }

/** Spell effects. The player decides when; this decides what happens. */
export class Magic {
  readonly cooldown: Record<SpellId, number> = { flame: 0, frost: 0, thunder: 0, purr: 0, gale: 0, star: 0 };
  readonly vortex: Vortex = { active: false, pos: v3(), t: 0, time: 0, tickT: 0, fire: false };
  /** Said once more, presently. */ private readonly again: { id: SpellId; t: number }[] = [];
  readonly star = { active: false, pos: v3(), t: 0 };
  constructor(private readonly sim: Sim) {}

  reset() { this.vortex.active = false; this.star.active = false; this.again.length = 0; for (const k of Object.keys(this.cooldown) as SpellId[]) this.cooldown[k] = 0; }

  /** Lock-on first, then whatever the hero is roughly facing. */
  target(range: number, yaw: number, deg = 75): Enemy | null {
    const lock = this.sim.lockEnemy;
    if (lock?.hittable && distXZ(lock.pos, this.sim.player.pos) <= range + lock.def.radius) return lock;
    return this.sim.combat.steerTarget(this.sim.player.pos, yaw, range, deg);
  }

  release(id: SpellId, echo = false) {
    const sim = this.sim, p = sim.player, c = sim.combat, twice = sim.worn.has('shell');
    if (!echo) { this.cooldown[id] = SPELLS[id].cooldown * this.sim.perks.cool * (twice ? 2 : 1); if (twice && id !== 'purr') this.again.push({ id, t: id === 'star' ? MAGIC.star.fall + 0.2 : 0.9 }); }
    else if (id === 'thunder') { const t = this.target(MAGIC.thunder.range, p.yaw, 180); if (t) this.thunderHit(t); return; }
    sim.emit({ type: 'spell', spell: id, pos: { ...p.pos }, yaw: p.yaw });
    switch (id) {
      case 'flame': {
        const m = MAGIC.flame;
        const r = m.radius * sim.perks.flame; for (const e of c.inRadius(p.pos, r)) e.ignite();
        c.area(p.pos, r, { mult: m.mult, knockback: m.knockback, stagger: m.stagger, heavy: false, element: 'fire', from: p.pos });
        break;
      }
      case 'frost': {
        const m = MAGIC.frost;
        for (const e of c.inRadius(p.pos, m.reach)) {
          const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
          if (d > e.def.radius + 0.5 && Math.abs(angleDelta(p.yaw, yawOf(dx, dz))) > (m.arcDeg * DEG) / 2 + Math.asin(Math.min(1, e.def.radius / d))) continue;
          e.chill();
          c.apply(e, { mult: m.mult, knockback: m.knockback, stagger: m.stagger, heavy: false, element: 'ice', dx: dx / d, dz: dz / d, from: p.pos });
        }
        break;
      }
      case 'gale': {
        const m = MAGIC.gale, v = this.vortex, t = this.target(m.radius + m.ahead, p.yaw), d = t ? Math.min(distXZ(t.pos, p.pos), m.radius) : m.ahead;
        const yaw = t ? yawOf(t.pos.x - p.pos.x, t.pos.z - p.pos.z) : p.yaw;
        v.active = true; v.t = 0; v.time = m.time + sim.perks.gale; v.tickT = 0; v.fire = false;
        v.pos.x = p.pos.x + Math.sin(yaw) * d; v.pos.z = p.pos.z + Math.cos(yaw) * d; v.pos.y = sim.terrain.heightAt(v.pos.x, v.pos.z);
        break;
      }
      case 'star': {
        const m = MAGIC.star, s = this.star, t = this.target(m.range, p.yaw);
        s.active = true; s.t = 0;
        s.pos.x = t ? t.pos.x : p.pos.x + Math.sin(p.yaw) * m.ahead; s.pos.z = t ? t.pos.z : p.pos.z + Math.cos(p.yaw) * m.ahead; s.pos.y = sim.terrain.heightAt(s.pos.x, s.pos.z);
        sim.telegraphs.start({ pos: s.pos, radius: m.radius * sim.perks.star, duration: m.fall, damage: 0, owner: -1, tone: 'hero' });
        break;
      }
      case 'purr': p.startPurr(); break;
      case 'thunder': p.startPounce(this.target(MAGIC.thunder.range, p.yaw)); break;
    }
  }

  /** The end of a Thunder Pounce. */
  thunderHit(first: Enemy) {
    const m = MAGIC.thunder, c = this.sim.combat, p = this.sim.player, done = new Set([first.index]);
    const hit = (e: Enemy, mult: number, from: { x: number; y: number; z: number }) => {
      const dx = e.pos.x - from.x, dz = e.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
      this.sim.emit({ type: 'arc', from: { ...from }, to: { x: e.pos.x, y: e.pos.y + e.def.height * 0.5, z: e.pos.z } });
      c.apply(e, { mult, knockback: m.knockback, stagger: m.stagger, heavy: false, element: 'bolt', dx: dx / d, dz: dz / d, from: p.pos });
    };
    hit(first, m.mult, { x: p.pos.x, y: p.pos.y + 3.5, z: p.pos.z });
    let cur = first;
    for (let i = 0; i < m.chains + this.sim.perks.chains; i++) {
      const next = c.inRadius(cur.pos, m.chainRange).filter((e) => !done.has(e.index)).sort((a, b) => distXZ(a.pos, cur.pos) - distXZ(b.pos, cur.pos))[0];
      if (!next) break;
      done.add(next.index);
      hit(next, m.chainMult, { x: cur.pos.x, y: cur.pos.y + cur.def.height * 0.5, z: cur.pos.z });
      cur = next;
    }
  }

  tick() {
    for (let i = this.again.length; i--;) { const q = this.again[i]!; if ((q.t -= SIM_DT) <= 0) { this.again.splice(i, 1); if (this.sim.player.alive) { this.sim.emit({ type: 'charm', id: 'shell', pos: { ...this.sim.player.pos } }); this.release(q.id, true); } } }
    for (const k of Object.keys(this.cooldown) as SpellId[]) this.cooldown[k] = Math.max(0, this.cooldown[k] - SIM_DT);
    const { combat: c } = this.sim, v = this.vortex, s = this.star;
    if (v.active) {
      const m = MAGIC.gale, radius = (v.fire ? MAGIC.tornado.radius : m.radius) * this.sim.perks.pull, inside = c.inRadius(v.pos, radius);
      v.t += SIM_DT; v.tickT -= SIM_DT;
      if (!v.fire && inside.some((e) => e.burning)) {
        v.fire = true; v.time = v.t + MAGIC.tornado.time;
        this.sim.emit({ type: 'tornado', pos: { ...v.pos } });
      }
      for (const e of inside) { e.drag(v.pos, m.pull * SIM_DT); if (v.fire) e.ignite(); }
      if (v.tickT <= EPS) { v.tickT = m.tick; for (const e of inside) c.dot(e, v.fire ? MAGIC.tornado.mult : m.mult, v.fire ? 'fire' : 'wind'); }
      if (v.t >= v.time) {
        v.active = false;
        for (const e of inside) { const dx = e.pos.x - v.pos.x, dz = e.pos.z - v.pos.z, d = Math.hypot(dx, dz) || 1; e.push((dx / d) * m.throwOut, (dz / d) * m.throwOut); }
      }
    }
    if (s.active) {
      s.t += SIM_DT;
      const m = MAGIC.star;
      if (s.t >= m.fall - EPS) {
        s.active = false;
        this.sim.emit({ type: 'starLand', pos: { ...s.pos }, radius: m.radius * this.sim.perks.star });
        c.area(s.pos, m.radius * this.sim.perks.star, { mult: m.mult, knockback: m.knockback, stagger: m.stagger, heavy: true, element: 'star', from: s.pos });
      }
    }
  }
}
