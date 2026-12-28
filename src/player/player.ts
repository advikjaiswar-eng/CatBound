import { ATTACK, DODGE, HERO, MOVE, SIM } from '../data/tuning';
import { WEAPONS, type AttackMove, type WeaponDef } from '../data/weapons';
import { START } from '../data/world';
import { angleDelta, approachAngle, clamp, copy, DEG, EPS, v3, yawOf, type V3 } from '../core/math';
import type { Sim } from '../core/sim';

export type PlayerState = 'move' | 'attack' | 'charge' | 'dodge' | 'slam' | 'slamLand' | 'hurt' | 'dead';

/** What the player wants this tick. Movement is already in world space. */
export interface Intent {
  moveX: number; moveZ: number;
  attackPressed: boolean; attackHeld: boolean;
  jumpPressed: boolean; dodgePressed: boolean; gallopHeld: boolean;
  interactPressed: boolean; lockPressed: boolean;
  /** -1 / +1 to cycle lock-on target left / right. */
  lockSwitch: number;
  camYaw: number;
}
export const idleIntent = (): Intent => ({
  moveX: 0, moveZ: 0, attackPressed: false, attackHeld: false, jumpPressed: false, dodgePressed: false,
  gallopHeld: false, interactPressed: false, lockPressed: false, lockSwitch: 0, camYaw: 0,
});

const DT = SIM.step;
/** Whole ticks that fit inside `t`, so quantisation never makes a move slower than specified. */
const ticksIn = (t: number) => Math.max(1, Math.floor(t / DT + EPS));
const ACCEL = MOVE.runSpeed / (ticksIn(MOVE.accelTime) * DT);
const STOP_TICKS = ticksIn(MOVE.stopTime);
const JUMP_V = (2 * MOVE.jumpHeight) / MOVE.jumpRise;
const GRAVITY = JUMP_V / MOVE.jumpRise;

/** Fraction of the roll distance covered at normalised time x. */
export const dodgeCurve = (x: number) => x * (1 + DODGE.frontLoad * (1 - x));

export class Player {
  readonly pos = v3(); readonly prev = v3(); readonly vel = v3();
  yaw: number = START.yaw; prevYaw: number = START.yaw;
  hp: number = HERO.maxHp;
  state: PlayerState = 'move';
  stateT = 0;
  grounded = true;
  galloping = false;
  weapon: WeaponDef = WEAPONS.sword;

  move: AttackMove = this.weapon.light[0];
  comboIndex = 0;
  chargeT = 0;
  guaranteedCrit = false;
  dodgeYaw = 0;

  private committed = true;
  private nextCombo = 0;
  private comboT = 0;
  private attackQueued = false;
  private attackAge = 0;
  private jumpAge = Infinity;
  private dodgeAge = Infinity;
  private airT = 0;
  private jumped = false;
  private dodgeCd = 0;
  private perfectUsed = false;
  private mercyT = 0;
  private sinceHurt = Infinity;
  private stopRate = 0;
  private lungeSpeed = 0;
  private steerYaw = 0;
  private readonly hitSet = new Set<number>();
  private readonly delta = v3();

  constructor(private readonly sim: Sim) {}

  get alive() { return this.state !== 'dead'; }
  get dodgeReady() { return this.dodgeCd <= EPS; }
  get charged() { return this.chargeT >= ATTACK.chargeTime - EPS; }
  get speedXZ() { return Math.hypot(this.vel.x, this.vel.z); }
  get invulnerable() {
    return this.state === 'dodge' && this.stateT >= DODGE.iframeStart - EPS && this.stateT < DODGE.iframeEnd - EPS;
  }

  spawn(x: number, z: number, yaw: number) {
    this.pos.x = x; this.pos.z = z;
    this.pos.y = this.sim.terrain.heightAt(x, z) + MOVE.skin;
    copy(this.prev, this.pos);
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.yaw = this.prevYaw = yaw;
    this.hp = HERO.maxHp;
    this.setState('move');
    this.grounded = true;
    this.jumped = false;
    this.attackQueued = false;
    this.jumpAge = this.dodgeAge = Infinity;
    this.mercyT = 1;
    this.guaranteedCrit = false;
    this.nextCombo = 0;
    this.sim.physics.teleport(this.pos);
  }

  private setState(s: PlayerState) { this.state = s; this.stateT = 0; }

  tick(i: Intent) {
    copy(this.prev, this.pos);
    this.prevYaw = this.yaw;
    this.dodgeCd -= DT; this.mercyT -= DT; this.sinceHurt += DT;
    this.jumpAge = i.jumpPressed ? 0 : this.jumpAge + DT;
    this.dodgeAge = i.dodgePressed ? 0 : this.dodgeAge + DT;
    if (i.attackPressed) { this.attackQueued = true; this.attackAge = 0; }
    else if (this.attackQueued) {
      this.attackAge += DT;
      // Holding keeps the request alive so a charge can start straight out of a combo.
      if (this.attackAge > ATTACK.buffer + EPS && !i.attackHeld) this.attackQueued = false;
    }
    if (this.state !== 'attack' && this.state !== 'charge') {
      this.comboT += DT;
      if (this.comboT > ATTACK.comboReset) this.nextCombo = 0;
    }
    if (this.alive && !this.sim.inCombat && this.sinceHurt > HERO.regenDelay) this.hp = Math.min(HERO.maxHp, this.hp + HERO.regenPerSec * DT);

    this.stateT += DT;
    switch (this.state) {
      case 'move': if (!this.tryActions(i)) this.locomotion(i, 1); break;
      case 'attack': this.attack(i); break;
      case 'charge': this.charge(i); break;
      case 'dodge': this.dodge(i); break;
      case 'slam': this.slam(); break;
      case 'slamLand':
        this.brake();
        if (this.stateT > 0.06 && this.tryDodge(i)) break;
        if (this.stateT >= this.weapon.slam.recover - EPS) this.setState('move');
        break;
      case 'hurt':
        this.vel.x *= 0.88; this.vel.z *= 0.88;
        if (this.stateT >= HERO.hurtTime - EPS) this.setState('move');
        break;
      case 'dead': this.brake(); break;
    }
    this.integrate();
  }

  // --- movement ---------------------------------------------------------

  private locomotion(i: Intent, scale: number) {
    const len = Math.min(1, Math.hypot(i.moveX, i.moveZ));
    this.galloping = i.gallopHeld && len > 0.3 && !this.sim.inCombat && scale === 1 && (this.grounded || this.galloping);
    const target = len * scale * (this.galloping ? MOVE.gallopSpeed : MOVE.runSpeed);
    if (len < 0.05) { this.brake(); return; }

    const tx = (i.moveX / Math.hypot(i.moveX, i.moveZ)) * target, tz = (i.moveZ / Math.hypot(i.moveX, i.moveZ)) * target;
    const dx = tx - this.vel.x, dz = tz - this.vel.z, d = Math.hypot(dx, dz);
    const opposing = tx * this.vel.x + tz * this.vel.z < 0;
    let rate = opposing ? Math.max(ACCEL, MOVE.runSpeed / (STOP_TICKS * DT)) : ACCEL;
    if (!this.grounded) rate *= MOVE.airControl;
    const step = Math.min(1, (rate * DT) / Math.max(d, EPS));
    this.vel.x += dx * step; this.vel.z += dz * step;
    this.stopRate = 0;

    const lock = this.sim.lockEnemy;
    const want = lock && !this.galloping ? yawOf(lock.pos.x - this.pos.x, lock.pos.z - this.pos.z) : yawOf(i.moveX, i.moveZ);
    this.yaw = approachAngle(this.yaw, want, (this.galloping ? MOVE.gallopTurnRate : MOVE.turnRate) * DT);
  }

  /** Constant deceleration chosen so any speed reaches zero in stopTime. */
  private brake() {
    const s = this.speedXZ;
    this.galloping = false;
    if (s < 0.01) { this.vel.x = this.vel.z = 0; this.stopRate = 0; return; }
    if (this.stopRate === 0) this.stopRate = Math.max(s, 1) / (STOP_TICKS * DT);
    const k = Math.max(0, s - this.stopRate * (this.grounded ? 1 : MOVE.airControl) * DT) / s;
    this.vel.x *= k; this.vel.z *= k;
  }

  private integrate() {
    const v = this.vel, d = this.delta;
    let dy: number;
    if (this.state === 'slam') {
      v.y = this.stateT < this.weapon.slam.hang ? 0 : -this.weapon.slam.fallSpeed;
      dy = v.y * DT;
    } else {
      const g = GRAVITY * (v.y > 0 ? 1 : MOVE.fallGravityScale);
      dy = v.y * DT - 0.5 * g * DT * DT; // exact for constant acceleration
      v.y = Math.max(-MOVE.maxFall, v.y - g * DT);
    }
    d.x = v.x * DT; d.y = dy; d.z = v.z * DT;
    if (this.grounded && v.y <= 0 && this.state !== 'slam') {
      // Move parallel to the ground so hills never eat horizontal speed.
      const t = this.sim.terrain, here = t.heightAt(this.pos.x, this.pos.z);
      const run = Math.hypot(d.x, d.z), rise = t.heightAt(this.pos.x + d.x, this.pos.z + d.z) - here;
      if (this.pos.y - here < 0.3 && rise < run * Math.tan(MOVE.maxSlopeDeg * DEG)) d.y += rise;
    }
    const falling = -v.y;
    const wasGrounded = this.grounded;
    const p = this.pos, y0 = p.y;
    const touching = this.sim.physics.moveHero(p, d, v.y <= 0);
    if (v.y > 0 && d.y > 0 && p.y - y0 < d.y * 0.4) v.y = Math.min(v.y, 0); // bumped a ceiling

    this.grounded = touching && v.y <= 0;
    // Last-resort safety net: never below the terrain, never beyond the cliffs.
    const floor = this.sim.terrain.heightAt(p.x, p.z);
    if (p.y < floor - 0.3) { p.y = floor + MOVE.skin; this.sim.physics.teleport(p); this.grounded = true; }

    if (this.grounded) {
      this.airT = 0; this.jumped = false;
      v.y = 0;
      if (!wasGrounded) {
        if (this.state === 'slam') this.landSlam();
        else if (falling > 4) this.sim.emit({ type: 'land', pos: { ...p }, speed: falling });
      }
    } else this.airT += DT;
    if (this.state === 'slam' && this.grounded) this.landSlam();
  }

  // --- actions ----------------------------------------------------------

  private tryActions(i: Intent) { return this.tryDodge(i) || this.tryJump() || this.tryAttack(i); }

  private tryJump(): boolean {
    const canJump = !this.jumped && (this.grounded || this.airT < MOVE.coyote - EPS);
    if (this.jumpAge > MOVE.jumpBuffer + EPS || !canJump) return false;
    this.jumpAge = Infinity;
    this.jumped = true;
    this.grounded = false;
    this.airT = MOVE.coyote;
    this.vel.y = JUMP_V;
    this.setState('move');
    this.sim.emit({ type: 'jump', pos: { ...this.pos } });
    return true;
  }

  private tryDodge(i: Intent): boolean {
    if (this.dodgeAge > DODGE.buffer + EPS || !this.dodgeReady || !this.grounded) return false;
    this.dodgeAge = Infinity;
    this.dodgeCd = DODGE.cooldown;
    this.perfectUsed = false;
    const lock = this.sim.lockEnemy;
    if (Math.hypot(i.moveX, i.moveZ) > 0.2) this.dodgeYaw = yawOf(i.moveX, i.moveZ);
    else if (lock) this.dodgeYaw = yawOf(this.pos.x - lock.pos.x, this.pos.z - lock.pos.z);
    else this.dodgeYaw = this.yaw;
    this.yaw = this.dodgeYaw;
    this.setState('dodge');
    this.setDodgeVelocity(0);
    this.sim.emit({ type: 'dodge', pos: { ...this.pos }, yaw: this.dodgeYaw });
    return true;
  }

  private setDodgeVelocity(t: number) {
    const a = dodgeCurve(clamp(t / DODGE.duration, 0, 1)), b = dodgeCurve(clamp((t + DT) / DODGE.duration, 0, 1));
    const s = ((b - a) * DODGE.distance) / DT;
    this.vel.x = Math.sin(this.dodgeYaw) * s; this.vel.z = Math.cos(this.dodgeYaw) * s;
  }

  private dodge(i: Intent) {
    if (this.stateT < DODGE.duration - EPS) { this.setDodgeVelocity(this.stateT); return; }
    this.setState('move');
    const moving = Math.hypot(i.moveX, i.moveZ) > 0.2;
    const s = moving ? MOVE.runSpeed : 0;
    this.vel.x = Math.sin(this.dodgeYaw) * s; this.vel.z = Math.cos(this.dodgeYaw) * s;
    if (!this.tryActions(i)) this.locomotion(i, 1);
  }

  private tryAttack(i: Intent): boolean {
    if (!this.attackQueued) return false;
    if (!this.grounded) {
      if (this.airT < MOVE.coyote && !this.jumped) return false;
      this.attackQueued = false;
      this.setState('slam');
      this.vel.x *= 0.25; this.vel.z *= 0.25;
      this.sim.emit({ type: 'swing', index: 3, heavy: false });
      return true;
    }
    this.attackQueued = false;
    this.beginMove(this.weapon.light[this.nextCombo]!, i, 0, false);
    this.comboIndex = this.nextCombo;
    this.nextCombo = (this.nextCombo + 1) % 3;
    return true;
  }

  private beginMove(move: AttackMove, i: Intent, at: number, committed: boolean) {
    this.setState('attack');
    this.stateT = at;
    this.move = move;
    this.committed = committed;
    this.galloping = false;
    this.hitSet.clear();
    this.lungeSpeed = -1;
    this.aim(i);
    if (committed) this.sim.emit({ type: 'swing', index: this.comboIndex, heavy: move.heavy });
  }

  /** Facing for a swing: stick direction, else lock-on, else current facing - then a gentle assist. */
  private aim(i: Intent) {
    const lock = this.sim.lockEnemy;
    let yaw = this.yaw;
    if (lock) yaw = yawOf(lock.pos.x - this.pos.x, lock.pos.z - this.pos.z);
    else if (Math.hypot(i.moveX, i.moveZ) > 0.2) yaw = yawOf(i.moveX, i.moveZ);
    const t = this.sim.combat.steerTarget(this.pos, yaw);
    this.steerYaw = t ? yawOf(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : yaw;
  }

  private turnToAim() { this.yaw = approachAngle(this.yaw, this.steerYaw, ATTACK.turnRate * DT); }

  private attack(i: Intent) {
    const m = this.move, t = this.stateT;
    if (!this.committed) {
      if (!i.attackHeld) { this.committed = true; this.sim.emit({ type: 'swing', index: this.comboIndex, heavy: false }); }
      else if (t >= ATTACK.holdThreshold - EPS) {
        this.setState('charge');
        this.chargeT = t;
        this.sim.emit({ type: 'chargeStart' });
        this.locomotion(i, ATTACK.chargeMoveScale);
        return;
      }
    }
    // Only the few active frames are locked in.
    const active = t >= m.hitStart - EPS && t < m.hitEnd - EPS;
    if (!active && this.tryDodge(i)) return;

    if (t < m.hitStart - EPS) {
      if (t < ATTACK.holdThreshold) this.aim(i);
      this.turnToAim();
      this.brake();
    } else if (active) {
      if (this.lungeSpeed < 0) {
        const near = this.sim.combat.steerTarget(this.pos, this.yaw);
        const gap = near ? Math.hypot(near.pos.x - this.pos.x, near.pos.z - this.pos.z) - near.def.radius - HERO.radius - 0.35 : Infinity;
        this.lungeSpeed = clamp(gap, 0, m.lunge) / (m.hitEnd - m.hitStart);
      }
      this.vel.x = Math.sin(this.yaw) * this.lungeSpeed; this.vel.z = Math.cos(this.yaw) * this.lungeSpeed;
      this.sim.combat.sweep(this, m, this.hitSet);
      this.stopRate = 0;
    } else {
      this.brake();
      if (t >= m.moveCancelAt - EPS && this.tryJump()) return;
      if (t >= m.comboAt - EPS && this.tryAttack(i)) { this.comboT = 0; return; }
      const wantsMove = Math.hypot(i.moveX, i.moveZ) > 0.3;
      if (t >= m.duration - EPS || (wantsMove && t >= m.moveCancelAt - EPS)) {
        this.comboT = 0;
        if (m.heavy) this.nextCombo = 0;
        this.setState('move');
        this.locomotion(i, 1);
      }
    }
  }

  private charge(i: Intent) {
    const was = this.charged;
    this.chargeT += DT;
    if (!was && this.charged) this.sim.emit({ type: 'chargeReady' });
    if (this.tryDodge(i)) { this.chargeT = 0; return; }
    this.locomotion(i, ATTACK.chargeMoveScale);
    if (!i.attackHeld) {
      if (this.charged) this.beginMove(this.weapon.heavy, i, 0, true);
      // Let go early: the windup has already played, so the light attack comes out at once.
      else this.beginMove(this.weapon.light[this.comboIndex]!, i, ATTACK.holdThreshold, true);
      this.chargeT = 0;
    }
  }

  private slam() { this.vel.x *= 0.9; this.vel.z *= 0.9; }

  private landSlam() {
    if (this.state !== 'slam') return;
    this.setState('slamLand');
    this.attackQueued = false;
    this.sim.emit({ type: 'slamLand', pos: { ...this.pos }, radius: this.weapon.slam.radius });
    this.sim.combat.radial(this, this.weapon.slam);
  }

  // --- damage -----------------------------------------------------------

  takeHit(damage: number, from: V3): 'hit' | 'dodged' | 'ignored' {
    if (!this.alive) return 'ignored';
    if (this.invulnerable) {
      if (!this.perfectUsed && this.stateT < DODGE.iframeStart + DODGE.perfectWindow - EPS) {
        this.perfectUsed = true;
        this.guaranteedCrit = true;
        this.sim.slowEnemies(DODGE.slowScale, DODGE.slowTime);
        this.sim.emit({ type: 'perfectDodge', pos: { ...this.pos } });
      }
      return 'dodged';
    }
    if (this.mercyT > EPS) return 'ignored';
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
    this.hp = Math.max(0, this.hp - damage);
    this.mercyT = HERO.mercy;
    this.sinceHurt = 0;
    this.chargeT = 0;
    this.galloping = false;
    this.vel.x = (dx / d) * HERO.hurtKnock; this.vel.z = (dz / d) * HERO.hurtKnock;
    this.sim.emit({ type: 'hurt', pos: { ...this.pos }, damage, dx: dx / d, dz: dz / d });
    if (this.hp <= 0) { this.setState('dead'); this.sim.emit({ type: 'death', pos: { ...this.pos } }); }
    else this.setState('hurt');
    return 'hit';
  }

  /** Signed turn speed this tick, for leaning. */
  get turnRate() { return angleDelta(this.prevYaw, this.yaw) / DT; }
}
