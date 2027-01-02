import { HERO, HIT } from '../data/tuning';
import { MAGIC } from '../data/spells';
import { ART, type Art } from '../data/mastery';
import { RIPOSTE, WAY, type AttackMove, type ShotDef, type SlamMove } from '../data/weapons';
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
  /** The weapon used the way it likes best. */ well?: boolean;
  /** Part of a flurry: brief hit-stop, or five hits would freeze the game for half a second. */
  flurry?: boolean;
  /** Where the blow came from, for shield facing. */
  from: V3;
}

/** A seed on its way back to whoever spat it. */
const HOME: ShotDef = { speed: 30, range: 24, radius: 0.5, homing: 12, pierce: false, splash: 0 };

/** One of the staff's own sparks, on its way to somebody else. */
const HUNT: ShotDef = { speed: 22, range: 30, radius: 0.5, homing: 14, pierce: false, splash: 0 };
/** And on its way home. */
const BACK: ShotDef = { speed: WAY.sparks.speed, range: 60, radius: 0.55, homing: 30, pierce: true, splash: 0 };

/** Somewhere the ground has been told what to do. */
export interface Ground { what: 'quake' | 'cobbles' | 'hum'; x: number; y: number; z: number; r: number; /** Until the next. */ t: number; every: number; left: number; mult: number; push: number; stagger: number; trip: number }

/** A pooled hero projectile. */
export class Shot {
  active = false; readonly pos = v3(); readonly prev = v3();
  yaw = 0; travelled = 0; heavy = false; mult = 1; knockback = 0; stagger = 0; mana = 0;
  def!: ShotDef; /** Lies where it lands, until it is fetched. */ stays = false; /** Being fetched. */ home = false; target = -1; closeRange = 0; closeScale = 1; /** Was fetched, or has been round once already. */ second = false; readonly origin = v3(); readonly done = new Set<number>();
}

export class Combat {
  readonly shots = Array.from({ length: 24 }, () => new Shot());
  /** Sparks on the ground, oldest first, and how long each has left. */ readonly parked: { x: number; y: number; z: number; t: number }[] = [];
  get lying() { return this.parked.length; }
  /** Blows still to come out of the ground, and places that go on hurting. */ readonly grounds: Ground[] = [];
  /** Sparks going round him, and how long for. */ readonly ring = { n: 0, t: 0, tick: 0, turn: 0 };
  /** Cuts that have not finished. */ private readonly marks: { e: Enemy; t: number; tick: number }[] = [];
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

  sweep(p: Player, m: AttackMove & Art, done: Set<number>, share: number) {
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
      this.apply(e, { mult: m.mult * p.weapon.power * share * p.swell * (p.comboIndex === 2 && !m.heavy ? this.sim.perks.third : 1), knockback: m.knockback, stagger: m.stagger * share, heavy: m.heavy, dx: kx, dz: kz, from: p.pos, mana: m.heavy ? 0 : p.weapon.manaPerHit * share, flurry: share < 1, well: m === RIPOSTE || p.owes || m.heavy && p.weapon.id === 'hammer' && this.inRadius(p.pos, m.reach).length > 1 });
      if (m.lift && e.hittable && !e.move?.own) e.lift(m.lift); if (m === RIPOSTE && this.art(1) === 3) this.nod(e, ART.sit);
    }
  }

  radial(p: Player, s: SlamMove, heavy = false) { this.area(p.pos, s.radius * this.sim.perks.drum, { mult: s.mult * p.weapon.power * this.sim.perks.slam, knockback: s.knockback, stagger: s.stagger, heavy, from: p.pos }); }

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
    const behind = !b.element && p.weapon.id === 'claws' && !e.facesPoint(b.from, WAY.rake.backDeg), worn = sim.worn;
    if (behind || b.well) this.taught(e);
    if (behind && this.art(1) === 2) this.mark(e); if (worn.has('globe') && !b.element && !b.heavy && p.state === 'attack' && p.comboIndex === 2) e.chill();
    const crit = p.guaranteedCrit || behind || sim.rng.next() < HERO.critChance + sim.perks.crit + p.critStack;
    p.guaranteedCrit = false;
    if (!b.element && !behind) p.critStack = crit ? 0 : Math.min(0.6, p.critStack + p.weapon.critBuild);
    const damage = Math.max(1, Math.round(HERO.attack * sim.power * (b.element ? sim.perks.spell : b.heavy ? sim.perks.heavy : 1) * (worn.has('bead') ? 2 : 1) * (e.aloft > 0 ? 1.25 + sim.perks.aloft : 1) * (e.def.elite ? sim.perks.big : 1) * (b.mult + (shatter ? MAGIC.shatter.mult : 0)) * (crit ? HIT.critMult * sim.perks.bright : 1)));
    if (b.mana && !worn.has('glass')) p.gainMana(b.mana * sim.perks.sip); if (crit && worn.has('honey')) p.feed(5);
    if (shatter) e.thaw();
    const kill = e.takeHit(damage, b.stagger * sim.perks.stagger, b.dx * b.knockback, b.dz * b.knockback);
    if (b.heavy && !b.element && !kill && sim.perks.alight) e.ignite(); if (kill && worn.has('thread')) p.quick('thread');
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

  /** Which of the three the weapon in hand has been taught: 0 is none. */ private art(row: 0 | 1) { return this.sim.arts[this.sim.player.weapon.id][row]; }
  /** One lesson from each of them. Three from the big ones, one at a time. */
  private taught(e: Enemy) { const most = e.def.elite ? 3 : 1; if (e.lessons >= most || e.lessons && this.sim.time - e.lessonT < 4) return; e.lessons++; e.lessonT = this.sim.time; this.sim.emit({ type: 'lesson', weapon: this.sim.player.weapon.id, n: 1, pos: { ...e.pos } }); }
  /** Down, for a moment. The big ones only think about it. */
  nod(e: Enemy, time: number) { if (e.hittable && !e.move?.own) e.dazzle(e.def.elite || e.def.mass >= MAGIC.freeze.bigMass ? time * 0.4 : time); }
  private mark(e: Enemy) { const q = this.marks.find((o) => o.e === e); if (q) q.t = ART.mark.time; else this.marks.push({ e, t: ART.mark.time, tick: ART.mark.tick }); }
  /** Something the ground will do, now or presently. */
  ground(g: Omit<Ground, 'y'>) { this.grounds.push({ ...g, y: this.sim.terrain.heightAt(g.x, g.z) }); if (g.what !== 'quake') this.sim.emit({ type: 'ground', what: g.what, pos: { x: g.x, y: this.sim.terrain.heightAt(g.x, g.z), z: g.z }, radius: g.r, time: g.every * g.left }); }
  /** A cut that leaves the blade. */
  throwEdge(p: Player, def: ShotDef, mult: number, turn = 0) { const s = this.shots.find((q) => !q.active); if (!s) return; this.ready(s, p, def, p.yaw + turn); s.heavy = false; s.mult = mult * p.weapon.power; s.knockback = 4; s.stagger = 12; s.mana = 0; s.target = -1; }
  private ready(s: Shot, p: Player, def: ShotDef, yaw: number) { s.active = true; s.home = s.stays = s.second = false; s.def = def; s.yaw = yaw; s.travelled = 0; s.closeRange = 0; s.closeScale = 1; s.done.clear(); s.pos.x = p.pos.x + Math.sin(yaw) * 0.6; s.pos.z = p.pos.z + Math.cos(yaw) * 0.6; s.pos.y = p.pos.y + 0.8; Object.assign(s.prev, s.pos); Object.assign(s.origin, p.pos); }

  /** Everything that goes on without him. */
  private tickGrounds() {
    const sim = this.sim, p = sim.player;
    for (let i = this.grounds.length; i--;) { const g = this.grounds[i]!; if ((g.t -= SIM_DT) > 1e-6) continue; g.t += g.every; g.left--;
      if (g.what === 'quake') sim.emit({ type: 'areaHit', pos: { x: g.x, y: g.y, z: g.z }, radius: g.r, heavy: false });
      this.area({ x: g.x, y: g.y, z: g.z }, g.r, { mult: g.mult * p.weapon.power, knockback: g.push, stagger: g.stagger, heavy: false, flurry: true, from: { x: g.x, y: g.y, z: g.z } });
      if (g.trip) for (const e of this.inRadius(g, g.r)) { this.nod(e, g.trip); sim.emit({ type: 'trip', pos: { ...e.pos } }); }
      if (g.left <= 0) this.grounds.splice(i, 1); }
    for (let i = this.marks.length; i--;) { const q = this.marks[i]!; q.t -= SIM_DT; if ((q.tick -= SIM_DT) <= 0) { q.tick += ART.mark.tick; this.dot(q.e, ART.mark.mult, 'wind'); } if (q.t <= 0 || !q.e.hittable) this.marks.splice(i, 1); }
    const r = this.ring; if (r.t > 0) { r.t -= SIM_DT; r.turn += SIM_DT * 5.5; if (r.t <= 0 || p.weapon.id !== 'staff') { r.t = r.n = 0; } else if ((r.tick -= SIM_DT) <= 0) { r.tick += ART.ring.tick; for (const e of this.inRadius(p.pos, ART.ring.out + ART.ring.radius)) { const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1; this.apply(e, { mult: ART.ring.mult * p.weapon.power * Math.min(1, r.n / 3), knockback: 2.5, stagger: 7, heavy: false, flurry: true, well: true, dx: dx / d, dz: dz / d, from: p.pos }); } } }
    if (p.weapon.id === 'staff' && this.art(1) === 1) for (let i = this.parked.length; i--;) { const q = this.parked[i]!; if (WAY.sparks.lie - q.t < ART.step.wait || !this.inRadius(q, ART.step.radius).length) continue; this.parked.splice(i, 1); sim.emit({ type: 'areaHit', pos: q, radius: ART.step.blast, heavy: false }); this.area(q, ART.step.blast, { mult: ART.step.mult * p.weapon.power, knockback: 4, stagger: 12, heavy: false, from: { ...q } }); }
  }
  /** Nothing of it is left. */ still() { this.grounds.length = this.marks.length = this.parked.length = 0; this.ring.t = this.ring.n = 0; for (const s of this.shots) s.active = false; }

  // --- hero projectiles -------------------------------------------------

  shoot(p: Player, m: AttackMove & Art, turn = 0) {
    if (m.fan && !turn) { this.shoot(p, m, m.fan); this.shoot(p, m, -m.fan); }
    const s = this.shots.find((q) => !q.active);
    if (!s || !m.shot) return;
    const w = p.weapon, t = this.sim.lockEnemy?.hittable ? this.sim.lockEnemy : this.steerTarget(p.pos, p.yaw);
    s.active = true; s.home = s.second = false; s.stays = !m.heavy && p.weapon.id === 'staff'; s.def = m.shot; s.yaw = p.yaw + turn; s.travelled = 0; s.heavy = m.heavy; s.mult = m.mult * w.power; s.knockback = m.knockback; s.stagger = m.stagger;
    s.mana = m.heavy ? 0 : w.manaPerHit; s.closeRange = w.closeRange; s.closeScale = w.closeScale + this.sim.perks.close; s.target = turn || m.shot.blade ? -1 : t?.index ?? -1; s.done.clear(); if (m.heavy) s.mult *= p.swell;
    s.pos.x = p.pos.x + Math.sin(s.yaw) * 0.6; s.pos.z = p.pos.z + Math.cos(s.yaw) * 0.6; s.pos.y = p.pos.y + 0.8;
    Object.assign(s.prev, s.pos); Object.assign(s.origin, p.pos);
    if (!turn) this.sim.emit({ type: 'shoot', pos: { ...s.pos }, heavy: m.heavy });
  }

  /** Comes down a little way past whatever it hit, so that the way back is through it. */
  private park(s: Shot, struck: boolean) {
    const k = struck ? WAY.sparks.past : 0, at = { x: s.pos.x + Math.sin(s.yaw) * k, z: s.pos.z + Math.cos(s.yaw) * k }, r = Math.hypot(at.x, at.z); if (r > 86) { at.x *= 86 / r; at.z *= 86 / r; } this.sim.terrain.resolveCircle(at, 0.3);
    const q = { x: at.x, y: this.sim.terrain.heightAt(at.x, at.z) + 0.3, z: at.z }; this.parked.push({ ...q, t: WAY.sparks.lie }); if (this.parked.length > WAY.sparks.most) this.parked.shift(); this.sim.emit({ type: 'parked', pos: q });
  }
  /** Here. All of you. Through whoever is in the way. */
  fetch(p: Player) {
    const n = this.parked.length; if (!n) return; this.sim.emit({ type: 'fetch', pos: { ...p.pos }, n });
    const way = this.art(1); if (way === 2) { const r = this.ring; r.n = Math.max(r.t > 0 ? r.n : 0, n); r.t = ART.ring.time; r.tick = 0; this.parked.length = 0; return; }
    const near = way === 3 ? this.sim.enemies.filter((e) => e.hittable && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 22).sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z)) : []; let k = 0;
    for (const q of this.parked.splice(0)) { const s = this.shots.find((o) => !o.active); if (!s) break; const at = near.length ? near[k++ % near.length]! : null; s.active = s.second = true; s.home = !at; s.stays = false; s.def = at ? HUNT : BACK; s.yaw = at ? yawOf(at.pos.x - q.x, at.pos.z - q.z) : yawOf(p.pos.x - q.x, p.pos.z - q.z); s.travelled = 0; s.heavy = false; s.mult = WAY.sparks.mult * p.weapon.power; s.knockback = WAY.sparks.knockback; s.stagger = WAY.sparks.stagger; s.mana = 0; s.closeRange = 0; s.closeScale = 1; s.target = at?.index ?? -1; s.done.clear(); s.pos.x = q.x; s.pos.y = q.y + 0.4; s.pos.z = q.z; Object.assign(s.prev, s.pos); Object.assign(s.origin, q); }
  }

  tickShots() {
    const h = this.sim.player; for (let i = this.parked.length; i--;) if ((this.parked[i]!.t -= SIM_DT) <= 0 || h.weapon.id !== 'staff') this.parked.splice(i, 1);
    this.tickGrounds();
    for (const s of this.shots) {
      if (!s.active) continue;
      Object.assign(s.prev, s.pos);
      const t = this.sim.enemies[s.target];
      if (t?.hittable && !s.done.has(t.index)) s.yaw = approachAngle(s.yaw, yawOf(t.pos.x - s.pos.x, t.pos.z - s.pos.z), s.def.homing * SIM_DT);
      const gap = Math.hypot(h.pos.x - s.pos.x, h.pos.z - s.pos.z); if (s.home) s.yaw = yawOf(h.pos.x - s.pos.x, h.pos.z - s.pos.z);
      const step = s.def.speed * SIM_DT; let struck = false;
      s.pos.x += Math.sin(s.yaw) * step; s.pos.z += Math.cos(s.yaw) * step; s.travelled += step;
      s.pos.y += (this.sim.terrain.heightAt(s.pos.x, s.pos.z) + 0.8 - s.pos.y) * 0.25;
      if (s.def.returns && !s.home && s.travelled >= s.def.range) { s.home = s.second = true; s.travelled = -60; s.done.clear(); }
      const mult = s.mult * (s.travelled < s.closeRange ? s.closeScale : 1);
      let spent = s.travelled >= s.def.range || Math.hypot(s.pos.x, s.pos.z) > 88 || s.home && gap < 0.9
        || !s.home && this.sim.terrain.props.some((o) => Math.hypot(o.x - s.pos.x, o.z - s.pos.z) < o.radius + s.def.radius * 0.5);
      if (!spent) {
        for (const e of this.inRadius(s.pos, s.def.radius)) {
          if (s.done.has(e.index)) continue;
          s.done.add(e.index);
          this.apply(e, { mult, knockback: s.knockback, stagger: s.stagger, heavy: s.heavy, dx: Math.sin(s.yaw), dz: Math.cos(s.yaw), from: s.origin, mana: s.mana, well: s.second && !s.def.blade });
          if (!s.def.pierce) {
            if (s.def.splash) this.area(s.pos, s.def.splash, { mult: mult * 0.6, knockback: s.knockback * 0.7, stagger: s.stagger, heavy: false, from: s.origin }, e.index);
            spent = struck = true; break;
          }
        }
      }
      if (spent) { s.active = false; if (s.def.waits && struck === false) { const H = ART.hum; this.ground({ what: 'hum', x: s.pos.x, z: s.pos.z, r: H.radius, t: 0, every: H.tick, left: Math.round(s.def.waits / H.tick), mult: H.mult, push: -2.2, stagger: 9, trip: 0 }); } if (s.stays && h.weapon.id === 'staff') this.park(s, struck); this.sim.emit({ type: 'shotEnd', pos: { ...s.pos }, splash: s.def.splash }); }
    }
  }
}
