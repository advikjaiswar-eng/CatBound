import { HERO, HIT } from '../data/tuning';
import { MAGIC } from '../data/spells';
import { WAY, type AttackMove, type ShotDef, type SlamMove } from '../data/weapons';
import { angleDelta, approachAngle, DEG, SIM_DT, v3, yawOf, type V3 } from '../core/math';
import type { Telegraph } from './telegraph';
import type { Element } from '../core/events';
import type { Sim } from '../core/sim';
import type { Player } from '../player/player';
import type { Enemy } from '../enemies/enemy';

export interface Blow {
  mult: number; knockback: number; stagger: number; heavy: boolean; dx: number; dz: number;
  /** Magic goes around shields; weapon blows can be blocked. */
  element?: Element;
  mana?: number;
  /** Part of a flurry: brief hit-stop, or five hits would freeze the game for half a second. */
  flurry?: boolean;
  /** Where the blow came from, for shield facing. */
  from: V3;
}

/** A seed on its way back to whoever spat it. */
const HOME: ShotDef = { speed: 30, range: 24, radius: 0.5, homing: 12, pierce: false, splash: 0 };

/** One of the staff's own sparks, on its way back to it. */
const BACK: ShotDef = { speed: WAY.sparks.speed, range: 60, radius: 0.55, homing: 30, pierce: true, splash: 0 };

/** A pooled hero projectile. */
export class Shot {
  active = false; readonly pos = v3(); readonly prev = v3();
  yaw = 0; travelled = 0; heavy = false; mult = 1; knockback = 0; stagger = 0; mana = 0;
  def!: ShotDef; /** Lies where it lands, until it is fetched. */ stays = false; /** Being fetched. */ home = false; target = -1; closeRange = 0; closeScale = 1; readonly origin = v3(); readonly done = new Set<number>();
}

export class Combat {
  readonly shots = Array.from({ length: 24 }, () => new Shot());
  /** Sparks on the ground, oldest first, and how long each has left. */ readonly parked: { x: number; y: number; z: number; t: number }[] = [];
  get lying() { return this.parked.length; }
  constructor(private readonly sim: Sim) {}

  /** Nearest enemy within the assist range and angle, or null. */
  steerTarget(from: V3, yaw: number, range = this.sim.player.weapon.assistRange, deg = this.sim.player.weapon.assistDeg): Enemy | null {
    let best: Enemy | null = null, bestD = Infinity;
    for (const e of this.sim.enemies) {
      if (!e.hittable) continue;
      const dx = e.pos.x - from.x, dz = e.pos.z - from.z;
      const d = Math.hypot(dx, dz) - e.def.radius;
      const off = Math.abs(angleDelta(yaw, yawOf(dx, dz)));
      // Long-range aim cares about direction as much as distance.
      const score = d + (range > 6 ? off * 9 : 0);
      if (d > range || score >= bestD || Math.abs(e.pos.y - from.y) > (range > 6 ? 8 : 2.5)) continue;
      if (off > deg * DEG) continue;
      best = e; bestD = score;
    }
    return best;
  }

  /** Every hittable enemy whose body touches the circle. */
  inRadius(c: { x: number; z: number }, radius: number): Enemy[] {
    return this.sim.enemies.filter((e) => e.hittable && Math.hypot(e.pos.x - c.x, e.pos.z - c.z) - e.def.radius <= radius);
  }

  sweep(p: Player, m: AttackMove, done: Set<number>, share: number) {
    for (const e of this.sim.enemies) {
      if (!e.hittable || done.has(e.index)) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d - e.def.radius > m.reach * this.sim.perks.reach || Math.abs(e.pos.y - p.pos.y) > 2.2) continue;
      // Widen the arc by the target's angular size so edge contacts count.
      const size = d > e.def.radius ? Math.asin(e.def.radius / d) : Math.PI;
      if (Math.abs(angleDelta(p.yaw, yawOf(dx, dz))) > (m.arcDeg * DEG) / 2 + size) continue;
      done.add(e.index);
      const k = d > 0.01 ? 1 / d : 0;
      // Blend "away from hero" with "where the hero faces" so groups fly together.
      let kx = dx * k + Math.sin(p.yaw), kz = dz * k + Math.cos(p.yaw);
      const kl = Math.hypot(kx, kz) || 1; kx /= kl; kz /= kl;
      this.apply(e, { mult: m.mult * p.weapon.power * share * (p.comboIndex === 2 && !m.heavy ? this.sim.perks.third : 1), knockback: m.knockback, stagger: m.stagger * share, heavy: m.heavy, dx: kx, dz: kz, from: p.pos, mana: m.heavy ? 0 : p.weapon.manaPerHit * share, flurry: share < 1 });
    }
  }

  radial(p: Player, s: SlamMove) { this.area(p.pos, s.radius * this.sim.perks.drum, { mult: s.mult * p.weapon.power * this.sim.perks.slam, knockback: s.knockback, stagger: s.stagger, heavy: false, from: p.pos }); }

  /** Hit everything in a circle, pushing outward. */
  area(c: V3, radius: number, b: Omit<Blow, 'dx' | 'dz'>, skip = -1) {
    for (const e of this.inRadius(c, radius)) {
      if (e.index === skip || Math.abs(e.pos.y - c.y) > 3) continue;
      const dx = e.pos.x - c.x, dz = e.pos.z - c.z, d = Math.hypot(dx, dz) || 1;
      this.apply(e, { ...b, dx: dx / d, dz: dz / d });
    }
  }

  apply(e: Enemy, b: Blow) {
    const sim = this.sim, p = sim.player;
    if (!e.hittable) return;
    const pos = { x: e.pos.x - b.dx * e.def.radius * 0.6, y: e.pos.y + e.def.height * 0.55, z: e.pos.z - b.dz * e.def.radius * 0.6 };
    if (e.shielded && (b.element === 'star' || (!b.element && e.facesPoint(b.from, e.def.shieldDeg)))) {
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
    const shatter = e.frozen && b.heavy;
    // Nobody likes having claws at their back.
    const behind = !b.element && p.weapon.id === 'claws' && !e.facesPoint(b.from, WAY.rake.backDeg);
    const crit = p.guaranteedCrit || behind || sim.rng.next() < HERO.critChance + sim.perks.crit + p.critStack;
    p.guaranteedCrit = false;
    if (!b.element && !behind) p.critStack = crit ? 0 : Math.min(0.6, p.critStack + p.weapon.critBuild);
    const damage = Math.max(1, Math.round(HERO.attack * sim.power * (b.element ? sim.perks.spell : b.heavy ? sim.perks.heavy : 1) * (e.aloft > 0 ? 1.25 + sim.perks.aloft : 1) * (e.def.elite ? sim.perks.big : 1) * (b.mult + (shatter ? MAGIC.shatter.mult : 0)) * (crit ? HIT.critMult * sim.perks.bright : 1)));
    if (b.mana) p.gainMana(b.mana * sim.perks.sip);
    if (shatter) e.thaw();
    const kill = e.takeHit(damage, b.stagger * sim.perks.stagger, b.dx * b.knockback, b.dz * b.knockback);
    if (b.heavy && !b.element && !kill && sim.perks.alight) e.ignite();
    sim.hitStop(b.flurry ? HIT.stopLight : crit ? HIT.stopCrit : b.heavy ? HIT.stopHeavy : HIT.stopLight);
    sim.emit({ type: 'hit', enemy: e.index, pos, dx: b.dx, dz: b.dz, damage, crit, heavy: b.heavy, kill, element: b.element });
    if (shatter) {
      const s = MAGIC.shatter, c = { ...e.pos };
      sim.emit({ type: 'shatter', pos: c, radius: s.radius });
      // Shards are not heavy, so one shatter cannot cascade through a frozen crowd.
      this.area(c, s.radius, { mult: s.splash, knockback: s.knockback, stagger: s.stagger, heavy: false, element: 'ice', from: c }, e.index);
    }
  }

  /** Damage over time: no hit-stop, crits or knockback. */
  dot(e: Enemy, mult: number, element: Element) {
    if (!e.hittable) return;
    const damage = Math.max(1, Math.round(HERO.attack * this.sim.power * this.sim.perks.spell * mult));
    e.takeHit(damage, 0, 0, 0);
    this.sim.emit({ type: 'dot', enemy: e.index, pos: { x: e.pos.x, y: e.pos.y + e.def.height * 0.7, z: e.pos.z }, damage, element });
  }

  /** A blow has been parried. Close to, it costs them their balance. Thrown, it goes home. */
  turned(m: Telegraph, sharp: boolean) {
    const sim = this.sim, p = sim.player, e = sim.enemies[m.owner], x = m.from.x - p.pos.x, z = m.from.z - p.pos.z, l = Math.hypot(x, z) || 1, dx = x / l, dz = z / l;
    sim.emit({ type: 'parry', enemy: m.owner, sharp, bolt: m.bolt, pos: { x: p.pos.x + dx * 0.5, y: p.pos.y + 0.75, z: p.pos.z + dz * 0.5 }, dx, dz }); sim.hitStop(sharp ? HIT.stopCrit : HIT.stopHeavy);
    if (!e?.hittable) return;
    // Wool goes tight both ways, and a lid has nobody on the end of it.
    if (m.prop === 'hook') { e.reel(p.pos, sharp ? 2.1 : 1.5); sim.emit({ type: 'hooked', wick: false, pos: { ...e.pos } }); return; }
    if (m.prop === 'lid') { if (sharp && m.back) e.loseLid(); else if (sharp) e.parried(true, dx, dz); return; }
    if (!m.bolt) { e.parried(sharp, dx, dz); return; }
    if (sim.perks.loose && e.def.mass < MAGIC.freeze.bigMass && !e.def.elite) { e.reel(p.pos, 1.1); sim.emit({ type: 'hooked', wick: false, pos: { ...e.pos } }); }
    const s = this.shots.find((q) => !q.active); if (!s) return;
    s.active = true; s.stays = s.home = false; s.def = HOME; s.yaw = yawOf(dx, dz); s.travelled = 0; s.heavy = false; s.mult = sharp ? 1.8 : 1.2; s.knockback = 5; s.stagger = sharp ? 60 : 24; s.mana = 0; s.closeRange = 0; s.closeScale = 1; s.target = e.index;
    // It was thrown over their shoulders and it goes back over them.
    s.done.clear(); for (const q of sim.enemies) if (q !== e) s.done.add(q.index);
    s.pos.x = p.pos.x + dx * 0.6; s.pos.z = p.pos.z + dz * 0.6; s.pos.y = p.pos.y + 0.8; Object.assign(s.prev, s.pos); Object.assign(s.origin, p.pos);
  }

  // --- hero projectiles -------------------------------------------------

  shoot(p: Player, m: AttackMove) {
    const s = this.shots.find((q) => !q.active);
    if (!s || !m.shot) return;
    const w = p.weapon, t = this.sim.lockEnemy?.hittable ? this.sim.lockEnemy : this.steerTarget(p.pos, p.yaw);
    s.active = true; s.home = false; s.stays = !m.heavy; s.def = m.shot; s.yaw = p.yaw; s.travelled = 0; s.heavy = m.heavy; s.mult = m.mult * w.power; s.knockback = m.knockback; s.stagger = m.stagger;
    s.mana = m.heavy ? 0 : w.manaPerHit; s.closeRange = w.closeRange; s.closeScale = w.closeScale + this.sim.perks.close; s.target = t?.index ?? -1; s.done.clear();
    s.pos.x = p.pos.x + Math.sin(p.yaw) * 0.6; s.pos.z = p.pos.z + Math.cos(p.yaw) * 0.6; s.pos.y = p.pos.y + 0.8;
    Object.assign(s.prev, s.pos); Object.assign(s.origin, p.pos);
    this.sim.emit({ type: 'shoot', pos: { ...s.pos }, heavy: m.heavy });
  }

  /** Comes down a little way past whatever it hit, so that the way back is through it. */
  private park(s: Shot, struck: boolean) {
    const k = struck ? WAY.sparks.past : 0, at = { x: s.pos.x + Math.sin(s.yaw) * k, z: s.pos.z + Math.cos(s.yaw) * k }, r = Math.hypot(at.x, at.z); if (r > 86) { at.x *= 86 / r; at.z *= 86 / r; } this.sim.terrain.resolveCircle(at, 0.3);
    const q = { x: at.x, y: this.sim.terrain.heightAt(at.x, at.z) + 0.3, z: at.z }; this.parked.push({ ...q, t: WAY.sparks.lie }); if (this.parked.length > WAY.sparks.most) this.parked.shift(); this.sim.emit({ type: 'parked', pos: q });
  }
  /** Here. All of you. Through whoever is in the way. */
  fetch(p: Player) {
    const n = this.parked.length; if (!n) return; this.sim.emit({ type: 'fetch', pos: { ...p.pos }, n });
    for (const q of this.parked.splice(0)) { const s = this.shots.find((o) => !o.active); if (!s) break; s.active = s.home = true; s.stays = false; s.def = BACK; s.yaw = yawOf(p.pos.x - q.x, p.pos.z - q.z); s.travelled = 0; s.heavy = false; s.mult = WAY.sparks.mult * p.weapon.power; s.knockback = WAY.sparks.knockback; s.stagger = WAY.sparks.stagger; s.mana = 0; s.closeRange = 0; s.closeScale = 1; s.target = -1; s.done.clear(); s.pos.x = q.x; s.pos.y = q.y + 0.4; s.pos.z = q.z; Object.assign(s.prev, s.pos); Object.assign(s.origin, q); }
  }

  tickShots() {
    const h = this.sim.player; for (let i = this.parked.length; i--;) if ((this.parked[i]!.t -= SIM_DT) <= 0 || h.weapon.id !== 'staff') this.parked.splice(i, 1);
    for (const s of this.shots) {
      if (!s.active) continue;
      Object.assign(s.prev, s.pos);
      const t = this.sim.enemies[s.target];
      if (t?.hittable && !s.done.has(t.index)) s.yaw = approachAngle(s.yaw, yawOf(t.pos.x - s.pos.x, t.pos.z - s.pos.z), s.def.homing * SIM_DT);
      const gap = Math.hypot(h.pos.x - s.pos.x, h.pos.z - s.pos.z); if (s.home) s.yaw = yawOf(h.pos.x - s.pos.x, h.pos.z - s.pos.z);
      const step = s.def.speed * SIM_DT; let struck = false;
      s.pos.x += Math.sin(s.yaw) * step; s.pos.z += Math.cos(s.yaw) * step; s.travelled += step;
      s.pos.y += (this.sim.terrain.heightAt(s.pos.x, s.pos.z) + 0.8 - s.pos.y) * 0.25;
      const mult = s.mult * (s.travelled < s.closeRange ? s.closeScale : 1);
      let spent = s.travelled >= s.def.range || Math.hypot(s.pos.x, s.pos.z) > 88 || s.home && gap < 0.9
        || !s.home && this.sim.terrain.props.some((o) => Math.hypot(o.x - s.pos.x, o.z - s.pos.z) < o.radius + s.def.radius * 0.5);
      if (!spent) {
        for (const e of this.inRadius(s.pos, s.def.radius)) {
          if (s.done.has(e.index)) continue;
          s.done.add(e.index);
          this.apply(e, { mult, knockback: s.knockback, stagger: s.stagger, heavy: s.heavy, dx: Math.sin(s.yaw), dz: Math.cos(s.yaw), from: s.origin, mana: s.mana });
          if (!s.def.pierce) {
            if (s.def.splash) this.area(s.pos, s.def.splash, { mult: mult * 0.6, knockback: s.knockback * 0.7, stagger: s.stagger, heavy: false, from: s.origin }, e.index);
            spent = struck = true; break;
          }
        }
      }
      if (spent) { s.active = false; if (s.stays && h.weapon.id === 'staff') this.park(s, struck); this.sim.emit({ type: 'shotEnd', pos: { ...s.pos }, splash: s.def.splash }); }
    }
  }
}
