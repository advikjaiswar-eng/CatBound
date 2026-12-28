import { AI, HERO, SIM } from '../data/tuning';
import { ENEMIES, type EnemyDef, type EnemyId } from '../data/enemies';
import { angleDelta, approachAngle, clamp, copy, damp, DEG, distXZ, EPS, smooth, TAU, v3, yawOf, type V3 } from '../core/math';
import type { Sim } from '../core/sim';
import type { Telegraph } from '../combat/telegraph';

export type EnemyState = 'idle' | 'patrol' | 'alert' | 'chase' | 'telegraph' | 'attack' | 'recover' | 'stagger' | 'dead';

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
  get engaged() { return this.targetable && this.state !== 'idle' && this.state !== 'patrol'; }
  get attacking() { return this.state === 'telegraph' || this.state === 'attack'; }
  /** 0-1 progress of the current windup, for posing. */
  get windup() { return this.state === 'telegraph' ? clamp(this.stateT / this.def.attack.telegraph, 0, 1) : 0; }

  spawn(type: EnemyId, x: number, z: number, camp: number, angry: boolean) {
    this.active = true;
    this.generation++;
    this.def = ENEMIES[type];
    this.pos.x = x; this.pos.z = z; this.pos.y = this.sim.terrain.heightAt(x, z);
    copy(this.prev, this.pos); copy(this.home, this.pos); copy(this.goal, this.pos);
    this.vel.x = this.vel.z = this.knock.x = this.knock.z = 0;
    this.yaw = this.prevYaw = this.sim.rng.range(0, TAU);
    this.hp = this.def.hp; this.poise = this.def.poise;
    this.camp = camp;
    this.shielded = this.def.shieldDeg > 0;
    this.ticket = false; this.waitT = this.sim.rng.next(); this.cooldown = 0.6;
    this.flinch = 0; this.sinceHit = 10; this.marker = null;
    this.orbit = this.sim.rng.next() < 0.5 ? -1 : 1;
    this.pause = this.sim.rng.range(0.5, 2.5);
    this.set(angry ? 'chase' : 'idle');
  }

  private set(s: EnemyState) {
    this.state = s; this.stateT = 0;
    if (s !== 'chase' && s !== 'telegraph' && s !== 'attack') this.ticket = false;
  }

  facesPoint(p: V3, halfDeg: number) {
    return Math.abs(angleDelta(this.yaw, yawOf(p.x - this.pos.x, p.z - this.pos.z))) <= halfDeg * DEG;
  }
  push(x: number, z: number) { this.knock.x += x / this.def.mass; this.knock.z += z / this.def.mass; }

  noticeHero() {
    if (this.state !== 'idle' && this.state !== 'patrol') return;
    this.set('alert');
    this.sim.emit({ type: 'alert', enemy: this.index, pos: { ...this.pos } });
  }

  grantTicket() { this.ticket = true; this.ticketT = 0; this.waitT = 0; }

  breakShield() { this.shielded = false; this.staggerNow(AI.shieldBreakStagger); }

  private staggerNow(time: number) {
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
    if (this.hp <= 0) {
      if (this.marker && this.marker.id === this.markerId && !this.marker.lob) this.marker.active = false;
      this.marker = null;
      this.set('dead');
      this.sim.emit({ type: 'enemyDeath', enemy: this.index, kind: this.def.id, pos: { ...this.pos } });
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

  tick(dt: number) {
    if (!this.active) return;
    copy(this.prev, this.pos); this.prevYaw = this.yaw;
    this.stateT += dt; this.cooldown -= dt; this.flinch -= dt; this.sinceHit += dt;
    if (this.sinceHit > 1.5) this.poise = Math.min(this.def.poise, this.poise + AI.poiseRecover * dt);
    let tx = 0, tz = 0;
    const p = this.sim.player, d = distXZ(this.pos, p.pos);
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
        if (p.alive && sees) this.sim.director.alertPack(this);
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
      case 'telegraph': {
        const s = this.def.attack.shape;
        if (s.kind === 'line') {
          // The dash is the last instant of the fill, so arrival and damage coincide.
          const k = smooth(this.def.attack.telegraph - s.dashTime, this.def.attack.telegraph, this.stateT);
          if (k > 0) { this.pos.x = this.home2.x + (this.dashTo.x - this.home2.x) * k; this.pos.z = this.home2.z + (this.dashTo.z - this.home2.z) * k; }
        }
        if (this.stateT >= this.def.attack.telegraph - EPS) { this.marker = null; this.set('attack'); }
        break;
      }
      case 'attack': if (this.stateT >= AI.followThrough - EPS) this.set('recover'); break;
      case 'recover':
        if (this.stateT >= this.def.attack.recover - EPS) { this.cooldown = this.def.attack.cooldown * this.sim.rng.range(0.8, 1.3); this.set('chase'); }
        break;
      case 'stagger': if (this.stateT >= this.staggerFor - EPS) this.set('chase'); break;
      case 'dead': if (this.stateT >= AI.deathTime - EPS) this.active = false; break;
    }

    const k = damp(this.state === 'chase' || this.state === 'patrol' ? 10 : 16, dt);
    this.vel.x += (tx - this.vel.x) * k; this.vel.z += (tz - this.vel.z) * k;
    this.pos.x += (this.vel.x + this.knock.x) * dt; this.pos.z += (this.vel.z + this.knock.z) * dt;
    const drag = Math.exp(-AI.knockDrag * dt);
    this.knock.x *= drag; this.knock.z *= drag;
    this.settle();
  }

  private readonly home2 = v3();

  settle() {
    this.sim.terrain.resolveCircle(this.pos, this.def.radius);
    this.pos.y = this.sim.terrain.heightAt(this.pos.x, this.pos.z);
  }

  private face(x: number, z: number, rate: number, dt: number) {
    if (Math.hypot(x, z) > 0.05) this.yaw = approachAngle(this.yaw, yawOf(x, z), rate * dt);
  }

  private beginAttack() {
    const a = this.def.attack, s = a.shape, p = this.sim.player;
    const base = { duration: a.telegraph, damage: a.damage, owner: this.index };
    const start = this.sim.telegraphs;
    if (s.kind === 'cone') this.marker = start.start({ ...base, shape: 'cone', pos: this.pos, yaw: this.yaw, radius: s.reach, arc: s.arcDeg });
    else if (s.kind === 'circle') this.marker = start.start({ ...base, shape: 'circle', pos: this.pos, radius: s.radius });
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
    if (!this.marker) { this.ticket = false; this.cooldown = 0.5; return; }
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
      if (e.targetable && (e === first || distXZ(e.pos, first.pos) < AI.packAlertRadius)) e.noticeHero();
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
      const free = { melee: this.count('melee') < AI.maxMelee, ranged: this.count('ranged') < AI.maxRanged };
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
      if (!a.targetable) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!;
        if (!b.targetable) continue;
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
