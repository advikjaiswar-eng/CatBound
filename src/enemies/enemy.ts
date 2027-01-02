import { AI, HERO, SIM } from '../data/tuning';
import { ENEMIES, harder, type EnemyAttack, type EnemyDef, type EnemyId } from '../data/enemies';
import { MAGIC } from '../data/spells';
import { angleDelta, approachAngle, clamp, copy, damp, DEG, distXZ, EPS, smooth, TAU, v3, yawOf, type V3 } from '../core/math';
import type { Sim } from '../core/sim';
import type { Telegraph } from '../combat/telegraph';

export type EnemyState = 'idle' | 'patrol' | 'alert' | 'chase' | 'burrow' | 'telegraph' | 'attack' | 'recover' | 'stagger' | 'dead';

/** Pooled. `index` is stable for the life of the simulation. */
export class Enemy {
  active = false;
  def: EnemyDef = ENEMIES.fluffmite;
  readonly pos = v3(); readonly prev = v3(); readonly vel = v3();
  readonly home = v3();
  yaw = 0; prevYaw = 0;
  hp = 1;
  state: EnemyState = 'idle';
  stateT = 0;
  camp = -1;
  shielded = false;
  /** Permission from the director to approach and attack. */
  ticket = false;
  waitT = 0;
  cooldown = 0;
  staggerFor = 0;
  sinceHit = 10;
  /** Changes on every spawn so views can tell reused slots apart. */
  generation = 0;
  /** Underground: cannot be hit or targeted by attacks. */
  buried = false;
  frozen = false;
  /** 1 normally, lower while chilled. Its attack marker shares it. */
  timeScale = 1;
  /** Position in a multi-hit chain. */
  step = 0;
  /** Seconds left in the air after Flicker's Lift. */
  aloft = 0;
  /** Beaten, kneeling, waiting to be judged. */
  yielded = false;

  private burnT = 0;
  private burnTick = 0;
  private chillT = 0;
  private freezeIn = 0;
  private evadeCd = 0;

  private ticketT = 0;
  private poise = 0;
  private flinch = 0;
  private readonly knock = v3();
  private readonly goal = v3();
  private readonly dashTo = v3();
  private orbit = 1;
  private pause = 0;
  private marker: Telegraph | null = null;
  private markerId = 0;

  constructor(readonly index: number, private readonly sim: Sim) {}

  get targetable() { return this.active && this.state !== 'dead'; }
  get hittable() { return this.targetable && !this.buried && !this.yielded; }
  get burning() { return this.burnT > 0; }
  get chilled() { return this.chillT > 0; }
  /** The attack being performed: the opener, or a follow-up in the chain. */
  get atk(): EnemyAttack { return this.step > 0 ? this.def.chain![this.step - 1]! : this.def.attack; }
  get engaged() { return this.targetable && this.state !== 'idle' && this.state !== 'patrol'; }
  get attacking() { return this.state === 'telegraph' || this.state === 'attack' || this.state === 'burrow'; }
  /** 0-1 progress of the current windup, for posing. */
  get windup() { return this.state === 'telegraph' ? clamp(this.stateT / this.atk.telegraph, 0, 1) : 0; }

  /** Was standing here all along, so it does not grow out of the ground. */ there = false;
  spawn(type: EnemyId, x: number, z: number, camp: number, angry: boolean) {
    this.active = true; this.there = false;
    this.generation++;
    this.def = ENEMIES[type];
    this.pos.x = x; this.pos.z = z; this.pos.y = this.sim.terrain.heightAt(x, z);
    copy(this.prev, this.pos); copy(this.home, this.pos); copy(this.goal, this.pos);
    this.vel.x = this.vel.z = this.knock.x = this.knock.z = 0;
    this.yaw = this.prevYaw = this.sim.rng.range(0, TAU);
    this.hp = this.def.hp; this.poise = this.def.poise;
    this.camp = camp;
    this.shielded = this.def.shieldDeg > 0; if (this.sim.tough || this.sim.lamps) this.become(this.def);
    this.ticket = false; this.waitT = this.sim.rng.next(); this.cooldown = 0.6;
    this.flinch = 0; this.sinceHit = 10; this.buried = this.frozen = false; this.timeScale = 1; this.step = 0;
    this.burnT = this.chillT = this.freezeIn = this.evadeCd = this.aloft = 0; this.marker = null; this.yielded = false;
    this.orbit = this.sim.rng.next() < 0.5 ? -1 : 1;
    this.pause = this.sim.rng.range(0.5, 2.5);
    this.set(angry ? 'chase' : 'idle');
  }

  private set(s: EnemyState) {
    this.state = s; this.stateT = 0;
    if (s !== 'chase' && s !== 'telegraph' && s !== 'attack' && s !== 'burrow') this.ticket = false;
    if (s !== 'stagger') this.frozen = false;
  }

  facesPoint(p: V3, halfDeg: number) {
    return Math.abs(angleDelta(this.yaw, yawOf(p.x - this.pos.x, p.z - this.pos.z))) <= halfDeg * DEG;
  }
  push(x: number, z: number) { this.knock.x += x / this.def.mass; this.knock.z += z / this.def.mass; }

  // --- status effects ---------------------------------------------------

  ignite() { if (this.burnT <= 0) this.burnTick = MAGIC.burn.tick; this.burnT = MAGIC.burn.time + this.sim.perks.burn; this.noticeHero(); }
  chill() {
    this.chillT = MAGIC.chill.time;
    if (!this.frozen && this.freezeIn <= 0) this.freezeIn = MAGIC.chill.freezeAfter;
    this.noticeHero();
  }
  thaw() { this.frozen = false; this.chillT = 0; this.freezeIn = 0; if (this.state === 'stagger') this.staggerFor = Math.min(this.staggerFor, this.stateT + 0.5); }
  /** Pulled along the ground. Light enemies lose their footing; heavy ones only lean. */
  drag(to: V3, dist: number) {
    const dx = to.x - this.pos.x, dz = to.z - this.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.6) { const k = Math.min(1, dist / Math.max(1, this.def.mass) / d); this.pos.x += dx * k; this.pos.z += dz * k; }
    if (this.def.mass >= MAGIC.freeze.bigMass) return;
    if (this.state !== 'stagger') this.staggerNow(0.3);
    else this.staggerFor = Math.max(this.staggerFor, this.stateT + 0.3);
  }

  noticeHero() {
    if (this.state !== 'idle' && this.state !== 'patrol') return;
    this.set('alert');
    this.sim.emit({ type: 'alert', enemy: this.index, pos: { ...this.pos } });
  }

  /** Turned into something that is not in the bestiary, such as a boss. */
  become(raw: EnemyDef) { const def = this.sim.tough || this.sim.lamps ? harder(raw, this.sim.tough, this.sim.lamps) : raw; this.def = def; this.hp = def.hp; this.poise = def.poise; this.shielded = def.shieldDeg > 0; }

  /** Flicker's dust in the eyes: stops an attack before it lands. */
  dazzle(time: number) { if (this.targetable && !this.yielded) { this.staggerNow(time); this.noticeHero(); } }
  /** Flicker's Lift. Heavy things only lose their footing. */
  lift(time: number) {
    if (!this.hittable) return;
    const heavy = this.def.mass >= MAGIC.freeze.bigMass;
    this.staggerNow(heavy ? time * 0.45 : time);
    if (!heavy) this.aloft = this.liftFor = time;
  }

  grantTicket() { this.ticket = true; this.ticketT = 0; this.waitT = 0; }

  breakShield() { this.shielded = false; this.staggerNow(AI.shieldBreakStagger); }

  private staggerNow(time: number) {
    this.buried = false;
    this.step = 0;
    // A thrown lob is already in the air; anything else is cancelled with its owner.
    if (this.marker && this.marker.id === this.markerId && !this.marker.lob) this.marker.active = false;
    this.marker = null;
    this.staggerFor = time;
    this.poise = this.def.poise;
    this.set('stagger');
    this.sim.emit({ type: 'stagger', enemy: this.index, pos: { ...this.pos } });
  }

  /** Returns true when this blow is fatal. */
  takeHit(damage: number, stagger: number, kx: number, kz: number): boolean {
    this.hp -= damage;
    this.sinceHit = 0;
    this.push(kx, kz);
    const ph = this.def.phase;
    if (this.hp <= 0 && this.def.yields) {
      this.hp = 1; this.staggerNow(1e9); this.yielded = true; this.aloft = 0;
      this.sim.emit({ type: 'yield', enemy: this.index, pos: { ...this.pos } });
      return false;
    }
    if (ph && this.hp > 0 && this.hp <= this.def.hp * ph.at) {
      this.def = { ...this.def, phase: undefined, ...ph.next };
      if (ph.reshield) this.shielded = true;
      this.staggerNow(1.2);
      this.sim.emit({ type: 'phase', enemy: this.index, pos: { ...this.pos } });
      return false;
    }
    if (this.hp <= 0) {
      if (this.marker && this.marker.id === this.markerId && !this.marker.lob) this.marker.active = false;
      this.marker = null;
      this.buried = false;
      this.set('dead');
      if (this.def.splits) {
        const { type, count } = this.def.splits, a0 = this.sim.rng.range(0, TAU);
        for (let i = 0; i < count; i++) {
          const a = a0 + (i / count) * TAU, kid = this.sim.spawn({ type, x: Math.sin(a) * 0.5, z: Math.cos(a) * 0.5 }, this.pos.x, this.pos.z, this.camp, true);
          if (kid) { kid.push(Math.sin(a) * 6, Math.cos(a) * 6); kid.cooldown = 1.2; }
        }
      }
      this.sim.player.feed(this.sim.perks.crumbs); this.sim.emit({ type: 'enemyDeath', enemy: this.index, kind: this.def.id, pos: { ...this.pos } });
      return true;
    }
    this.poise -= stagger;
    if (this.state === 'stagger') { this.poise = this.def.poise; return false; }
    if (this.poise <= 0) this.staggerNow(AI.staggerTime);
    else {
      this.flinch = AI.flinchTime;
      this.noticeHero();
    }
    return false;
  }

  private statuses(dt: number) {
    if (this.freezeIn > 0) {
      this.freezeIn -= dt;
      if (this.freezeIn <= 0 && !this.buried) {
        this.staggerNow(this.def.mass >= MAGIC.freeze.bigMass ? MAGIC.freeze.bigTime + this.sim.perks.freeze * 0.5 : MAGIC.freeze.time + this.sim.perks.freeze);
        this.frozen = true;
        this.sim.emit({ type: 'freeze', enemy: this.index, pos: { ...this.pos } });
      }
    }
    if (this.burnT > 0) {
      this.burnT -= dt; this.burnTick -= dt;
      if (this.burnTick <= EPS) { this.burnTick += MAGIC.burn.tick; this.sim.combat.dot(this, MAGIC.burn.mult, 'fire'); }
    }
  }

  tick(dt: number) {
    if (!this.active) return;
    copy(this.prev, this.pos); this.prevYaw = this.yaw;
    this.timeScale = this.chillT > 0 && !this.frozen ? MAGIC.chill.scale : 1;
    this.chillT -= dt;
    if (this.state !== 'dead') this.statuses(dt);
    dt *= this.timeScale;
    if (this.aloft > 0) this.aloft = Math.max(0, this.aloft - dt);
    this.evadeCd -= dt;
    this.stateT += dt; this.cooldown -= dt; this.flinch -= dt; this.sinceHit += dt;
    if (this.sinceHit > 1.5) this.poise = Math.min(this.def.poise, this.poise + AI.poiseRecover * dt);
    let tx = 0, tz = 0;
    // Where it believes the hero is. A decoy of dust can make it wrong.
    const p = this.sim.believed, d = Math.max(1e-3, distXZ(this.pos, p.pos));
    const steer = (x: number, z: number, speed: number) => {
      const l = Math.hypot(x, z);
      if (l > 0.05) { tx = (x / l) * speed; tz = (z / l) * speed; }
    };

    switch (this.state) {
      case 'idle':
      case 'patrol': {
        const hx = this.goal.x - this.pos.x, hz = this.goal.z - this.pos.z;
        if (this.state === 'idle') {
          if (this.stateT > this.pause) {
            const a = this.sim.rng.range(0, TAU), r = this.sim.rng.range(1, 4.5);
            this.goal.x = this.home.x + Math.sin(a) * r; this.goal.z = this.home.z + Math.cos(a) * r;
            this.set('patrol');
          }
        } else if (Math.hypot(hx, hz) < 0.4 || this.stateT > 7) {
          this.pause = this.sim.rng.range(1, 3.5);
          this.set('idle');
        } else {
          steer(hx, hz, this.def.speed * (distXZ(this.pos, this.home) > 8 ? 1 : 0.35));
          this.face(hx, hz, 5, dt);
          if (distXZ(this.pos, this.home) > 8) { this.hp = Math.min(this.def.hp, this.hp + this.def.hp * 0.4 * dt); break; }
        }
        const sees = d < this.def.aggro && (this.facesPoint(p.pos, 100) || d < this.def.aggro * 0.55);
        if (p.alive && sees && !this.sim.calm.has(this.def.id)) this.sim.director.alertPack(this);
        break;
      }
      case 'alert':
        this.face(p.pos.x - this.pos.x, p.pos.z - this.pos.z, 12, dt);
        if (this.stateT >= AI.alertTime - EPS) this.set('chase');
        break;
      case 'chase': {
        if (!p.alive || distXZ(p.pos, this.home) > this.def.leash) { copy(this.goal, this.home); this.set('patrol'); break; }
        const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
        this.face(dx, dz, 8, dt);
        this.waitT += dt;
        if (this.flinch > 0) break;
        const a = this.def.attack;
        if (this.def.role === 'support') {
          // Supporters keep their distance and act on their own clock, not the attack queue.
          const away = d < 6 ? -1.3 : clamp((d - this.def.ring) / 1.5, -1, 1);
          steer((dx / d) * away + (dz / d) * 0.3 * this.orbit, (dz / d) * away - (dx / d) * 0.3 * this.orbit, this.def.speed * Math.min(1, Math.abs(away) + 0.3));
          if (this.cooldown <= 0 && this.stateT > 0.6 && this.usefulNow()) this.beginAttack();
          break;
        }
        if (this.def.evade && p.state === 'attack' && d < 3.6 && this.evadeCd <= 0) {
          this.evadeCd = 1.1;
          if (this.sim.rng.next() < this.def.evade) {
            this.knock.x += ((dz * this.orbit) / d - (dx / d) * 0.6) * 13; this.knock.z += ((-dx * this.orbit) / d - (dz / d) * 0.6) * 13;
            this.sim.emit({ type: 'evade', pos: { ...this.pos } });
          }
        }
        if (this.ticket && a.shape.kind === 'burrow') { this.buried = true; this.set('burrow'); this.sim.emit({ type: 'burrow', pos: { ...this.pos } }); break; }
        if (this.ticket) {
          this.ticketT += dt;
          if (d <= a.range && this.facesPoint(p.pos, 25)) { this.beginAttack(); break; }
          if (this.ticketT > AI.ticketTimeout) { this.ticket = false; this.cooldown = 0.5; }
          if (d > a.range * 0.85) steer(dx, dz, this.def.speed * 1.15);
        } else {
          // Hold the ring and drift around it, so a group surrounds instead of queueing.
          const err = d - this.def.ring;
          const radial = clamp(err / 1.2, -1, 1), side = this.orbit * 0.55 * (1 - Math.min(1, Math.abs(err) / 5));
          steer((dx / d) * radial + (dz / d) * side, (dz / d) * radial - (dx / d) * side,
            this.def.speed * Math.min(1, Math.abs(radial) + 0.45));
          if (this.stateT > 2.6) { this.stateT = 0; if (this.sim.rng.next() < 0.45) this.orbit *= -1; }
        }
        break;
      }
      case 'burrow': {
        const s = this.def.attack.shape;
        if (s.kind !== 'burrow') break;
        const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
        this.face(dx, dz, 14, dt);
        steer(dx, dz, s.speed);
        if (d < 0.7 || this.stateT > s.maxTime) this.beginAttack();
        break;
      }
      case 'telegraph': {
        const s = this.atk.shape;
        if (s.kind === 'line') {
          // The dash is the last instant of the fill, so arrival and damage coincide.
          const k = smooth(this.atk.telegraph - s.dashTime, this.atk.telegraph, this.stateT);
          if (k > 0) { this.pos.x = this.home2.x + (this.dashTo.x - this.home2.x) * k; this.pos.z = this.home2.z + (this.dashTo.z - this.home2.z) * k; }
        }
        if (this.stateT >= this.atk.telegraph - EPS) {
          if (this.buried) { this.buried = false; this.sim.emit({ type: 'emerge', pos: { ...this.pos } }); }
          this.marker = null; this.set('attack');
        }
        break;
      }
      case 'attack':
        if (this.stateT < AI.followThrough - EPS) break;
        if (this.def.chain && this.step < this.def.chain.length && p.alive && d <= this.def.chain[this.step]!.range) {
          this.step++;
          this.yaw = yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
          this.beginAttack();
        } else this.set('recover');
        break;
      case 'recover':
        if (this.stateT >= this.atk.recover - EPS) { this.cooldown = this.atk.cooldown * this.sim.rng.range(0.8, 1.3); this.step = 0; this.set('chase'); }
        break;
      case 'stagger': if (this.stateT >= this.staggerFor - EPS) this.set('chase'); break;
      case 'dead': if (this.stateT >= AI.deathTime - EPS) this.active = false; break;
    }

    const k = damp(this.state === 'chase' || this.state === 'patrol' ? 10 : 16, dt);
    this.vel.x += (tx - this.vel.x) * k; this.vel.z += (tz - this.vel.z) * k;
    // Planted while winding up or frozen, so the pose stays on its marker.
    const slide = this.state === 'telegraph' || this.frozen ? 0.15 : 1;
    this.pos.x += (this.vel.x + this.knock.x * slide) * dt; this.pos.z += (this.vel.z + this.knock.z * slide) * dt;
    const drag = Math.exp(-AI.knockDrag * dt);
    this.knock.x *= drag; this.knock.z *= drag;
    this.settle();
  }

  private readonly home2 = v3();
  private liftFor = 1;

  settle() {
    this.sim.terrain.resolveCircle(this.pos, this.def.radius);
    this.pos.y = this.sim.terrain.heightAt(this.pos.x, this.pos.z);
    if (this.aloft > 0) this.pos.y += Math.min(1.35, this.aloft * 4, (this.liftFor - this.aloft) * 6);
  }

  private face(x: number, z: number, rate: number, dt: number) {
    if (Math.hypot(x, z) > 0.05) this.yaw = approachAngle(this.yaw, yawOf(x, z), rate * dt);
  }

  /** Is there anything for a supporter to do? */
  private usefulNow(): boolean {
    const s = this.def.attack.shape, list = this.sim.enemies;
    if (s.kind === 'heal') return list.some((e) => e !== this && e.targetable && e.hp < e.def.hp * 0.7 && distXZ(e.pos, this.pos) < s.radius);
    if (s.kind === 'summon') return list.filter((e) => e.targetable && e.camp === this.camp && e.def.id === s.type).length + s.count <= s.cap;
    return false;
  }

  /** Called on the exact tick this enemy's marker fills. */
  markerFull(m: Telegraph) {
    if (!this.targetable || m.id !== this.markerId) return;
    const s = this.atk.shape, sim = this.sim;
    if (s.kind === 'heal') {
      for (const e of sim.enemies) {
        if (e === this || !e.targetable || e.hp >= e.def.hp || distXZ(e.pos, m.pos) > s.radius) continue;
        const amount = Math.min(e.def.hp - e.hp, Math.round(e.def.hp * s.fraction));
        e.hp += amount;
        sim.emit({ type: 'enemyHeal', pos: { x: e.pos.x, y: e.pos.y + e.def.height, z: e.pos.z }, amount: Math.round(amount) });
      }
    } else if (s.kind === 'summon') {
      for (let i = 0; i < s.count; i++) {
        const e = sim.spawn({ type: s.type, x: (i - (s.count - 1) / 2) * 1.2, z: 0 }, m.pos.x, m.pos.z, this.camp, true);
        if (e) sim.emit({ type: 'enemySpawn', pos: { ...e.pos } });
      }
    } else if (s.kind === 'blast') {
      sim.emit({ type: 'blast', pos: { ...m.pos }, radius: s.radius });
      for (const e of sim.combat.inRadius(m.pos, s.radius)) {
        if (e === this) continue;
        const dx = e.pos.x - m.pos.x, dz = e.pos.z - m.pos.z, d = Math.hypot(dx, dz) || 1;
        e.takeHit(s.foeDamage, 40, (dx / d) * 9, (dz / d) * 9);
      }
      this.takeHit(this.hp, 0, 0, 0);
    }
  }

  private beginAttack() {
    const a = this.atk, s = a.shape, p = this.sim.believed;
    const base = { duration: a.telegraph, damage: a.damage, owner: this.index };
    const start = this.sim.telegraphs;
    if (s.kind === 'cone') this.marker = start.start({ ...base, shape: 'cone', pos: this.pos, yaw: this.yaw, radius: s.reach, arc: s.arcDeg });
    else if (s.kind === 'burrow' || s.kind === 'blast') this.marker = start.start({ ...base, shape: 'circle', pos: this.pos, radius: s.radius });
    else if (s.kind === 'heal') this.marker = start.start({ ...base, shape: 'circle', pos: this.pos, radius: s.radius, tone: 'support' });
    else if (s.kind === 'summon') {
      const f = yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z), at = { x: this.pos.x + Math.sin(f) * 2.4, z: this.pos.z + Math.cos(f) * 2.4 };
      this.sim.terrain.resolveCircle(at, 0.8);
      this.marker = start.start({ ...base, shape: 'circle', pos: { x: at.x, y: this.sim.terrain.heightAt(at.x, at.z), z: at.z }, radius: s.radius, tone: 'support' });
    } else if (s.kind === 'circle') this.marker = start.start({ ...base, shape: 'circle', pos: this.pos, radius: s.radius });
    else if (s.kind === 'line') {
      this.yaw = yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      copy(this.home2, this.pos);
      const end = { x: this.pos.x + Math.sin(this.yaw) * s.length, z: this.pos.z + Math.cos(this.yaw) * s.length };
      this.sim.terrain.resolveCircle(end, this.def.radius);
      this.dashTo.x = end.x; this.dashTo.z = end.z;
      this.marker = start.start({ ...base, shape: 'line', pos: this.pos, yaw: this.yaw, length: s.length, width: s.width });
    } else {
      const lead = { x: p.pos.x + p.vel.x * s.lead, z: p.pos.z + p.vel.z * s.lead };
      const pos = { x: lead.x, y: this.sim.terrain.heightAt(lead.x, lead.z), z: lead.z };
      this.marker = start.start({ ...base, shape: 'circle', pos, radius: s.radius, lob: true, from: { x: this.pos.x, y: this.pos.y + this.def.height, z: this.pos.z } });
    }
    if (!this.marker) { this.buried = false; if (this.state !== 'chase') this.set('chase'); this.step = 0; this.ticket = false; this.cooldown = 0.5; return; }
    this.markerId = this.marker.id;
    this.vel.x = this.vel.z = 0;
    this.set('telegraph');
    this.sim.emit({ type: 'telegraph', enemy: this.index, lob: s.kind === 'lob', pos: { ...this.pos } });
  }
}

/** Decides who may attack and keeps the crowd from overlapping. */
export class Director {
  private gap = 0;
  constructor(private readonly sim: Sim) {}

  alertPack(first: Enemy) {
    for (const e of this.sim.enemies) {
      if (e.targetable && (e === first || (distXZ(e.pos, first.pos) < AI.packAlertRadius && !this.sim.calm.has(e.def.id)))) e.noticeHero();
    }
  }

  /** Counted from live state every time, so a dead or staggered enemy can never leak a slot. */
  count(role: 'melee' | 'ranged'): number {
    let n = 0;
    for (const e of this.sim.enemies) if (e.targetable && e.def.role === role && (e.ticket || e.attacking)) n++;
    if (role === 'ranged') {
      for (const m of this.sim.telegraphs.pool) {
        if (m.active && m.lob && !this.sim.enemies[m.owner]?.attacking) n++;
      }
    }
    return n;
  }

  tick(dt: number) {
    this.gap -= dt;
    if (this.gap <= 0 && this.sim.player.alive) {
      const free = { support: false, melee: this.count('melee') < AI.maxMelee, ranged: this.count('ranged') < AI.maxRanged };
      let best: Enemy | null = null, score = -Infinity;
      for (const e of this.sim.enemies) {
        if (!e.targetable || e.state !== 'chase' || e.ticket || e.cooldown > 0 || !free[e.def.role]) continue;
        const s = e.waitT - 0.3 * distXZ(e.pos, this.sim.player.pos);
        if (s > score) { score = s; best = e; }
      }
      if (best) { best.grantTicket(); this.gap = AI.ticketGap; }
    }
    this.separate();
  }

  private separate() {
    const list = this.sim.enemies, p = this.sim.player;
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      if (!a.hittable) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!;
        if (!b.hittable) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, min = a.def.radius + b.def.radius + 0.25;
        const d = Math.hypot(dx, dz);
        if (d >= min || d < 1e-4) continue;
        const push = ((min - d) / d) * 0.35, share = b.def.mass / (a.def.mass + b.def.mass);
        if (!a.attacking) { a.pos.x -= dx * push * share; a.pos.z -= dz * push * share; }
        if (!b.attacking) { b.pos.x += dx * push * (1 - share); b.pos.z += dz * push * (1 - share); }
      }
      // The hero shoulders enemies aside, except while rolling straight through them.
      if (p.alive && !a.attacking && p.state !== 'dodge' && p.pos.y - a.pos.y < a.def.height) {
        const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, min = a.def.radius + HERO.radius, d = Math.hypot(dx, dz);
        if (d < min && d > 1e-4) { const k = ((min - d) / d) * Math.min(1, 24 * SIM.step); a.pos.x += dx * k; a.pos.z += dz * k; }
      }
      a.settle();
    }
  }
}
