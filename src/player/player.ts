import { ATTACK, DODGE, HERO, MOVE, PARRY, SIM } from '../data/tuning';
import { DEFAULT_LOADOUT, MAGIC, MANA, SPELLS, type Loadout, type SpellId } from '../data/spells';
import type { CharmId } from '../data/charms';
import { ART, CHARGED, EDGE, type Art } from '../data/mastery';
import { RAKE, RIPOSTE, WAY, WEAPON_IDS, WEAPONS, type AttackMove, type WeaponDef, type WeaponId } from '../data/weapons';
import { START, WORLD } from '../data/world';
import { GROUP } from '../data/troupe';
import { angleDelta, approachAngle, clamp, copy, DEG, EPS, v3, yawOf, type V3 } from '../core/math';
import type { Sim } from '../core/sim';
import type { Enemy } from '../enemies/enemy';

export type PlayerState = 'move' | 'attack' | 'charge' | 'dodge' | 'slam' | 'slamLand' | 'cast' | 'pounce' | 'parry' | 'hurt' | 'dead';

/** What the player wants this tick. Movement is already in world space. */
export interface Intent {
  moveX: number; moveZ: number;
  attackPressed: boolean; attackHeld: boolean;
  jumpPressed: boolean; dodgePressed: boolean; gallopHeld: boolean; /** The button itself, and not a thumb pushed far. */ braceHeld: boolean;
  interactPressed: boolean; lockPressed: boolean; parryPressed: boolean;
  /** -1 / +1 to cycle lock-on target left / right. */
  lockSwitch: number;
  /** Spell slot pressed this tick, or -1. */
  castSlot: number;
  swapPressed: boolean;
  /** Flicker: 0 dazzle, 1 dust veil, 2 lift, or -1. */
  command: number;
  camYaw: number;
}
export const idleIntent = (): Intent => ({
  moveX: 0, moveZ: 0, attackPressed: false, attackHeld: false, jumpPressed: false, dodgePressed: false,
  gallopHeld: false, braceHeld: false, interactPressed: false, lockPressed: false, parryPressed: false, lockSwitch: 0, camYaw: 0, castSlot: -1, swapPressed: false, command: -1,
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
  /** Marrow's padding raises this. */
  maxHp: number = HERO.maxHp;
  regenDelay: number = HERO.regenDelay;
  hp: number = HERO.maxHp;
  state: PlayerState = 'move';
  stateT = 0;
  grounded = true;
  galloping = false;
  weapon: WeaponDef = WEAPONS.sword;

  move: AttackMove & Art = this.weapon.light[0];
  comboIndex = 0;
  chargeT = 0;
  guaranteedCrit = false;
  dodgeYaw = 0;
  mana: number = MANA.start;
  loadout: Loadout = [...DEFAULT_LOADOUT];
  /** Extra crit chance built by the claws. */
  critStack = 0;
  casting: SpellId = 'flame';
  /** True once the spell being cast has gone off. */
  released = false;
  purrT = 0;

  /** Seconds left in which a cut answers a parry. */ riposteT = 0;
  /** Blows the hammer has taken and not yet given back. */ grudge = 0;
  /** What the charge in hand is worth: 2, if it was held until the watch started. */ swell = 1;
  /** Seconds in which a charge takes no time at all. */ quickT = 0;
  /** Cuts one parry is still good for, and people still to be got behind. */ private answers = 0; private chain = 0; private chainT = 0; private last: Enemy | null = null;
  /** He has rolled in the air, bounced this often, stood this still, changed hands this lately, and the bear has seen it. */ private airRoll = false; private bounces = 0; private stillT = 0; private lacesT = 0; ward = false; private wardT = 0; private drowse = 0; /** The boat has sailed. */ private sailed = false;
  /** Out of a roll, and where it ends. */ private raking: { x: number; z: number; at: Enemy } | null = null;

  private castSlot = -1;
  private castAge = Infinity;
  private pounceTo: Enemy | null = null;
  private strikes = 0;

  private committed = true;
  private nextCombo = 0;
  private comboT = 0; /** Nothing has landed on him yet in this fight. */ private fresh = true; /** The crust has gone. */ private eaten = false;
  private attackQueued = false;
  private attackAge = 0;
  private jumpAge = Infinity;
  private dodgeAge = Infinity;
  private parryAge = Infinity; private sinceMiss = Infinity; private tries = 0;
  /** A blow has been met, and how well. */ met: 'clean' | 'sharp' | null = null;
  private airT = 0;
  private jumped = false;
  private dodgeCd = 0;
  private perfectUsed = false;
  private mercyT = 0;
  private sinceHurt = Infinity;
  private stopRate = 0;
  private lungeSpeed = 0;
  private steerYaw = 0;
  /** The tenth life has been used up, until there is time to sit down. */ spared = false;
  private readonly hitSet = new Set<number>();
  private readonly delta = v3();

  constructor(private readonly sim: Sim) {}

  get alive() { return this.state !== 'dead'; }
  get dodgeReady() { return this.dodgeCd <= EPS; }
  get charged() { return this.quickT > 0 || this.chargeT >= ATTACK.chargeTime * this.sim.perks.charge - EPS; }
  get speedXZ() { return Math.hypot(this.vel.x, this.vel.z); }
  get invulnerable() {
    return this.state === 'pounce' || this.state === 'dodge' && this.stateT >= DODGE.iframeStart - EPS && this.stateT < DODGE.iframeEnd - EPS;
  }

  spawn(x: number, z: number, yaw: number) {
    this.riposteT = this.grudge = this.quickT = this.chain = this.bounces = this.stillT = 0; this.raking = null; this.swell = 1; this.ward = this.airRoll = false;
    this.pos.x = x; this.pos.z = z;
    this.pos.y = this.sim.terrain.heightAt(x, z) + MOVE.skin;
    copy(this.prev, this.pos);
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.yaw = this.prevYaw = yaw;
    this.hp = this.maxHp;
    this.setState('move');
    this.grounded = true;
    this.jumped = false;
    this.attackQueued = false;
    this.jumpAge = this.dodgeAge = this.parryAge = this.sinceMiss = Infinity; this.met = null;
    this.mercyT = 1;
    this.guaranteedCrit = false;
    this.nextCombo = 0;
    this.mana = Math.max(this.mana, MANA.start);
    this.purrT = 0; this.critStack = 0; this.castSlot = -1;
    this.sim.physics.teleport(this.pos);
  }

  /** Put somewhere else without healing or losing anything. */
  carry(x: number, z: number) {
    this.pos.x = x; this.pos.z = z; this.pos.y = this.sim.terrain.heightAt(x, z) + MOVE.skin;
    copy(this.prev, this.pos); this.vel.x = this.vel.y = this.vel.z = 0;
    if (this.alive) this.setState('move');
    this.grounded = true; this.mercyT = Math.max(this.mercyT, 0.8);
    this.sim.physics.teleport(this.pos);
  }

  setWeapon(id: WeaponId) {
    if (this.weapon.id === id) return;
    this.weapon = WEAPONS[id]; this.chain = 0;
    if (this.sim.inCombat && this.lacesT <= 0 && this.has('laces')) { this.lacesT = 3; this.guaranteedCrit = true; this.say('laces'); }
    this.nextCombo = 0; this.critStack = 0; this.riposteT = this.grudge = 0;
    this.sim.emit({ type: 'weapon', id });
  }
  /** What this weapon is holding, out of how many, for the pips beside its name. */
  get held(): [number, number] { const w = this.weapon.id; return w === 'sword' ? [this.riposteT > 0 ? 1 : 0, 1] : w === 'claws' ? [Math.min(5, Math.round(this.critStack * 10)), 5] : w === 'hammer' ? [this.grudge, WAY.grudge.most] : [this.sim.combat.lying, WAY.sparks.most]; }
  get maxMana() { return MANA.max + this.sim.perks.mana; }
  private has(c: CharmId) { return this.sim.worn.has(c); }
  private say(id: CharmId) { this.sim.emit({ type: 'charm', id, pos: { ...this.pos } }); }
  /** Which of three the weapon in hand has been taught. */ private art(row: 0 | 1) { return this.sim.arts[this.weapon.id][row]; }
  /** What a charged attack is, with this weapon and this cat. */ get heavy(): AttackMove & Art { const n = this.art(0); return n ? CHARGED[this.weapon.id][n - 1]! : this.weapon.heavy; }
  /** The next charge will not need charging. */ quick(why: CharmId | null) { this.quickT = 5; if (why) this.say(why); }
  /** There is something to give back. */ get owes() { return this.weapon.id === 'hammer' && this.grudge > 0; }
  /** Can he? Out of mana, a candle end will do it. */ pays(id: SpellId) { return this.mana >= this.cost(id) || this.has('candle') && this.hp > 13; }
  /** What a spell costs this cat. */
  cost(id: SpellId) { return SPELLS[id].mana - (id === 'purr' ? this.sim.perks.purrcost : 0); }
  /** Health out of somebody's oven. */
  feed(n: number) { if (this.alive && n > 0) this.hp = Math.min(this.maxHp, this.hp + n); }
  gainMana(n: number) { this.mana = Math.min(this.maxMana, this.mana + n); }
  startPurr() { this.purrT = MAGIC.purr.time; }

  private setState(s: PlayerState) { this.state = s; this.stateT = 0; }

  tick(i: Intent) {
    copy(this.prev, this.pos);
    this.prevYaw = this.yaw;
    this.dodgeCd -= DT; this.mercyT -= DT; this.sinceHurt += DT; this.riposteT = Math.max(0, this.riposteT - DT); if (!this.sim.inCombat) this.grudge = 0; this.pockets(i);
    this.jumpAge = i.jumpPressed ? 0 : this.jumpAge + DT;
    this.dodgeAge = i.dodgePressed ? 0 : this.dodgeAge + DT;
    this.parryAge = i.parryPressed ? 0 : this.parryAge + DT; this.sinceMiss += DT;
    this.castAge += DT;
    if (i.castSlot >= 0) {
      const id = this.loadout[i.castSlot]!, why = this.sim.magic.cooldown[id] > MANA.buffer ? 'cooldown' : !this.pays(id) ? 'mana' : null;
      if (why) this.sim.emit({ type: 'castFail', reason: why }); else { this.castSlot = i.castSlot; this.castAge = 0; }
    }
    if (i.swapPressed && this.state === 'move') this.setWeapon(WEAPON_IDS[(WEAPON_IDS.indexOf(this.weapon.id) + 1) % WEAPON_IDS.length]!);
    if (this.purrT > 0 && this.alive) {
      this.purrT -= DT;
      this.hp = Math.min(this.maxHp, this.hp + (MAGIC.purr.heal / MAGIC.purr.time) * this.sim.perks.purr * DT);
      if (this.purrT <= 0) this.sim.emit({ type: 'purrStop', broken: false });
    }
    if (this.spared && !this.sim.inCombat && this.hp >= this.maxHp) this.spared = false;
    const q = this.sim.perks, cap = MANA.restCap + q.brew; if (!this.sim.inCombat) { this.fresh = true; this.eaten = false; if (this.mana < cap) this.mana = Math.min(cap, this.mana + MANA.restPerSec * q.steep * DT); }
    if (i.attackPressed) { this.attackQueued = true; this.attackAge = 0; }
    else if (this.attackQueued) {
      this.attackAge += DT;
      // Holding keeps the request alive so a charge can start straight out of a combo.
      if (this.attackAge > ATTACK.buffer + EPS && !i.attackHeld) this.attackQueued = false;
    }
    if (this.state !== 'attack' && this.state !== 'charge') {
      this.comboT += DT;
      if (this.comboT > ATTACK.comboReset + this.sim.perks.combo) this.nextCombo = 0;
    }
    if (this.alive && !this.sim.inCombat && this.sinceHurt > this.regenDelay && !this.has('honey')) this.hp = Math.min(this.maxHp, this.hp + HERO.regenPerSec * q.mend * DT);

    this.stateT += DT;
    switch (this.state) {
      case 'move': if (!this.tryActions(i)) this.locomotion(i, 1); break;
      case 'attack': this.attack(i); break;
      case 'charge': this.charge(i); break;
      case 'dodge': this.dodge(i); break;
      case 'slam': this.slam(); if (this.sim.perks.plug) for (const e of this.sim.combat.inRadius(this.pos, this.weapon.slam.radius * 1.9)) if (!e.def.elite && e.def.mass < MAGIC.freeze.bigMass && Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) > 1.3) e.drag(this.pos, 17 * DT); break;
      case 'cast': this.cast(i); break;
      case 'parry': this.parrying(i); break;
      case 'pounce': this.pounce(); break;
      case 'slamLand':
        this.brake();
        if (this.stateT > 0.06 && (this.tryDodge(i) || this.tryParry())) break;
        if (this.stateT >= this.weapon.slam.recover * (this.has('horseshoe') ? 1.6 : 1) - EPS) this.setState('move');
        break;
      case 'hurt':
        this.vel.x *= 0.88; this.vel.z *= 0.88;
        if (this.stateT >= HERO.hurtTime - EPS) this.setState('move');
        break;
      case 'dead': this.brake(); break;
    }
    this.integrate();
  }

  /** Everything in his pockets that minds the time. */
  private pockets(i: Intent) {
    const s = this.sim; this.quickT = Math.max(0, this.quickT - DT); this.lacesT -= DT; this.wardT -= DT; this.chainT -= DT; if (this.chainT <= 0) this.chain = 0; if (!s.inCombat) this.sailed = false;
    if (!s.worn.size) { this.ward = false; return; }
    if (s.inCombat && this.has('glass') && this.alive) this.mana = Math.min(this.maxMana, this.mana + 6 * DT);
    const idle = this.grounded && this.state === 'move' && Math.hypot(i.moveX, i.moveZ) < 0.1 && s.inCombat && this.has('bear'); this.stillT = idle ? this.stillT + DT : 0;
    if (!this.has('bear') || !s.inCombat) this.ward = false; else if (!this.ward && this.stillT > 1 && this.wardT <= 0) { this.ward = true; this.say('bear'); }
    if (this.purrT > 0 && this.has('bottle') && (this.drowse -= DT) <= 0) { this.drowse = 0.5; for (const e of s.combat.inRadius(this.pos, 5)) if (!e.def.elite && e.def.mass < MAGIC.freeze.bigMass) { e.dazzle(0.6); s.emit({ type: 'trip', pos: { ...e.pos } }); } }
    // Down like a leaf, for as long as Dodge is held.
    if (this.has('kite') && !this.grounded && this.state === 'move' && i.braceHeld && this.vel.y < -1.8) this.vel.y = -1.8;
  }

  // --- movement ---------------------------------------------------------

  private locomotion(i: Intent, scale: number) {
    const len = Math.min(1, Math.hypot(i.moveX, i.moveZ));
    this.galloping = i.gallopHeld && len > 0.3 && !this.sim.inCombat && scale === 1 && (this.grounded || this.galloping);
    const target = len * scale * (this.galloping ? MOVE.gallopSpeed * this.sim.perks.gallop : MOVE.runSpeed) * this.sim.perks.run * (this.grounded && this.sim.telegraphs.tangled(this.pos) ? GROUP.wool : 1);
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
    // The edge of the world is the foot of the hills, however steep they are and however high he jumps. He slides along it.
    const edge = WORLD.rimStart - 1, r = Math.hypot(p.x, p.z);
    if (r > edge) {
      const nx = p.x / r, nz = p.z / r, out = v.x * nx + v.z * nz; p.x = nx * edge; p.z = nz * edge; if (out > 0) { v.x -= out * nx; v.z -= out * nz; }
      const low = this.sim.terrain.heightAt(p.x, p.z); if (p.y < low) p.y = low + MOVE.skin; this.sim.physics.teleport(p);
    }
    // Last-resort safety net: never below the terrain.
    const floor = this.sim.terrain.heightAt(p.x, p.z);
    if (p.y < floor - 0.3) { p.y = floor + MOVE.skin; this.sim.physics.teleport(p); this.grounded = true; }

    if (this.grounded) {
      this.airT = 0; this.jumped = this.airRoll = false; if (this.state !== 'slam') this.bounces = 0;
      v.y = 0;
      if (!wasGrounded) {
        if (this.state === 'slam') this.landSlam();
        else if (falling > 4) this.sim.emit({ type: 'land', pos: { ...p }, speed: falling });
      }
    } else this.airT += DT;
    if (this.state === 'slam' && this.grounded) this.landSlam();
  }

  // --- actions ----------------------------------------------------------

  private tryActions(i: Intent) { return this.tryDodge(i) || this.tryParry() || this.tryCast(i) || this.tryJump() || this.tryAttack(i); }

  // --- magic ------------------------------------------------------------

  private tryCast(i: Intent): boolean {
    if (this.castSlot < 0 || this.castAge > MANA.buffer + EPS || !this.grounded) return false;
    const id = this.loadout[this.castSlot]!;
    if (!this.pays(id) || this.sim.magic.cooldown[id] > EPS) return false;
    this.castSlot = -1;
    this.casting = id;
    this.released = false;
    this.galloping = false;
    this.chargeT = 0;
    this.setState('cast');
    const reach = id === 'star' ? MAGIC.star.range : id === 'thunder' ? MAGIC.thunder.range : MAGIC.gale.radius;
    const want = Math.hypot(i.moveX, i.moveZ) > 0.2 ? yawOf(i.moveX, i.moveZ) : i.camYaw;
    const t = this.sim.magic.target(reach, want);
    this.steerYaw = t ? yawOf(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : want;
    this.sim.emit({ type: 'castStart', spell: id, pos: { ...this.pos } });
    return true;
  }

  private cast(i: Intent) {
    const d = SPELLS[this.casting];
    this.brake();
    this.turnToAim();
    if (this.tryDodge(i)) return;
    if (!this.released && this.stateT >= d.cast - EPS) {
      this.released = true;
      this.yaw = this.steerYaw;
      const c = this.cost(this.casting); if (this.mana >= c) this.mana -= c; else { this.hp -= 12; this.say('candle'); } // paid only when it goes off, so a cancelled cast is free
      this.sim.magic.release(this.casting);
    } else if (this.released && this.stateT >= d.cast + d.recover - EPS) {
      this.setState('move');
      if (!this.tryActions(i)) this.locomotion(i, 1);
    }
  }

  startPounce(target: Enemy | null) { this.pounceTo = target; this.setState('pounce'); }

  private pounce() {
    const m = MAGIC.thunder, t = this.pounceTo?.hittable ? this.pounceTo : null;
    const gap = t ? Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) - t.def.radius - HERO.radius - 0.25 : Infinity;
    if (t) this.yaw = yawOf(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    if (t && gap <= 0.05) { this.endPounce(t); return; }
    if (this.stateT >= (t ? m.maxTime : m.freeDash / m.speed) - EPS) { this.endPounce(gap < 1.5 ? t : null); return; }
    const s = Math.min(m.speed, gap / DT);
    this.vel.x = Math.sin(this.yaw) * s; this.vel.z = Math.cos(this.yaw) * s;
  }
  private endPounce(t: Enemy | null) {
    this.vel.x = this.vel.z = 0; this.pounceTo = null;
    this.setState('move');
    this.mercyT = Math.max(this.mercyT, 0.2);
    if (t) this.sim.magic.thunderHit(t);
  }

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
    if (this.dodgeAge > DODGE.buffer + EPS || !this.dodgeReady || !this.grounded && (this.airRoll || !this.has('shoe'))) return false;
    this.airRoll = !this.grounded; if (this.airRoll) this.say('shoe');
    this.dodgeAge = Infinity;
    this.dodgeCd = DODGE.cooldown * this.sim.perks.roll;
    this.perfectUsed = false;
    const lock = this.sim.lockEnemy;
    if (Math.hypot(i.moveX, i.moveZ) > 0.2) this.dodgeYaw = yawOf(i.moveX, i.moveZ);
    else if (lock) this.dodgeYaw = yawOf(this.pos.x - lock.pos.x, this.pos.z - lock.pos.z);
    else this.dodgeYaw = this.yaw;
    this.yaw = this.dodgeYaw;
    this.setState('dodge'); this.hitSet.clear();
    this.setDodgeVelocity(0);
    this.sim.emit({ type: 'dodge', pos: { ...this.pos }, yaw: this.dodgeYaw });
    return true;
  }

  private setDodgeVelocity(t: number) {
    const a = dodgeCurve(clamp(t / DODGE.duration, 0, 1)), b = dodgeCurve(clamp((t + DT) / DODGE.duration, 0, 1));
    const s = ((b - a) * DODGE.distance * this.sim.perks.tuck * (this.has('anchor') ? 0.5 : 1)) / DT;
    this.vel.x = Math.sin(this.dodgeYaw) * s; this.vel.z = Math.cos(this.dodgeYaw) * s;
  }

  private dodge(i: Intent) {
    if (this.airRoll) this.vel.y = Math.max(this.vel.y, 0);
    if (this.has('tail')) for (const e of this.sim.combat.inRadius(this.pos, 0.55)) if (!this.hitSet.has(e.index)) { this.hitSet.add(e.index); const x = Math.sin(this.dodgeYaw), z = Math.cos(this.dodgeYaw); this.say('tail'); this.sim.combat.apply(e, { mult: 0.3, knockback: 1, stagger: 0, heavy: false, flurry: true, dx: x, dz: z, from: this.pos }); this.sim.combat.nod(e, 0.9); }
    if (this.stateT >= DODGE.iframeEnd - EPS && (this.tryParry() || this.tryRake(i))) return;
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
    if (this.chain > 0 && this.weapon.id === 'claws' && this.tryRake(i, this.last)) return true;
    this.attackQueued = false;
    if (this.riposteT > 0) { this.riposteT = --this.answers > 0 ? RIPOSTE.comboAt + WAY.riposte : 0; this.comboIndex = 2; this.sim.emit({ type: 'riposte', pos: { ...this.pos } }); this.beginMove(RIPOSTE, i, 0, true); return true; }
    this.beginMove(this.weapon.light[this.nextCombo]!, i, 0, false);
    this.comboIndex = this.nextCombo;
    this.nextCombo = (this.nextCombo + 1) % 3;
    return true;
  }

  /** Claws, out of a roll: straight past whoever is nearest to where he is going, and round behind them. */
  private tryRake(i: Intent, not: Enemy | null = null): boolean {
    if (this.weapon.id !== 'claws' || !this.attackQueued || !this.grounded) return false; const R = WAY.rake.range, lock = this.sim.lockEnemy, t = not ? this.sim.combat.inRadius(this.pos, R).filter((e) => e !== not).sort((a, b) => Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z) - Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z))[0] ?? null : lock?.hittable && Math.hypot(lock.pos.x - this.pos.x, lock.pos.z - this.pos.z) < R + lock.def.radius ? lock : this.sim.combat.steerTarget(this.pos, this.dodgeYaw, R, 180); if (!t) return false;
    const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, past = t.def.radius + HERO.radius + 0.45;
    // Behind whichever way it is facing, if that is not too far round; otherwise straight through.
    const bx = t.pos.x - Math.sin(t.yaw) * past, bz = t.pos.z - Math.cos(t.yaw) * past, at = { x: bx, z: bz }; this.sim.terrain.resolveCircle(at, HERO.radius);
    const way = this.art(1); if (way === 1) { this.chain = not ? this.chain - 1 : ART.chain - 1; this.chainT = 0.9; this.last = t; } else if (way === 3) this.sim.flicker.leave(this.pos, this.yaw, ART.stayed);
    this.attackQueued = false; this.comboIndex = 0; this.nextCombo = 1; this.beginMove(RAKE, i, 0, true); this.raking = { ...at, at: t }; this.yaw = this.steerYaw = yawOf(dx / d, dz / d); this.sim.emit({ type: 'rake', pos: { ...this.pos } }); return true;
  }

  private beginMove(move: AttackMove & Art, i: Intent, at: number, committed: boolean) {
    this.setState('attack'); this.raking = this.shown = null; if (!move.heavy || move === RIPOSTE) this.swell = 1;
    this.stateT = at;
    this.move = move;
    this.committed = committed;
    this.galloping = false;
    this.hitSet.clear();
    this.strikes = 0;
    this.lungeSpeed = -1;
    this.aim(i);
    if (committed) this.sim.emit({ type: 'swing', index: this.comboIndex, heavy: move.heavy });
  }

  /** Facing for a swing: lock-on, else stick direction, else current facing - then a gentle assist. The staff follows the camera, so it can be fired while backing away. */
  private aim(i: Intent) {
    const lock = this.sim.lockEnemy;
    let yaw = this.yaw;
    if (lock) yaw = yawOf(lock.pos.x - this.pos.x, lock.pos.z - this.pos.z);
    else if (this.weapon.closeRange) yaw = i.camYaw;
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
        this.chargeT = t; this.swell = 1;
        this.sim.emit({ type: 'chargeStart' }); if (this.quickT > 0) this.sim.emit({ type: 'chargeReady' });
        this.locomotion(i, ATTACK.chargeMoveScale * this.sim.perks.stride);
        return;
      }
    }
    // Only the few active frames are locked in.
    const active = t >= m.hitStart - EPS && t < m.hitEnd - EPS;
    if (!active && (this.tryDodge(i) || this.tryParry() || this.tryCast(i))) return;

    if (this.raking && t < m.hitEnd - EPS) {
      // Wherever its back has got to by now.
      const q = this.raking, o = q.at, b = o.def.radius + HERO.radius + 0.45, w = { x: o.pos.x - Math.sin(o.yaw) * b, z: o.pos.z - Math.cos(o.yaw) * b }; this.sim.terrain.resolveCircle(w, HERO.radius); q.x = w.x; q.z = w.z;
      const left = Math.max(DT, m.hitEnd - t), x = q.x - this.pos.x, z = q.z - this.pos.z; this.vel.x = x / left; this.vel.z = z / left; this.mercyT = Math.max(this.mercyT, 0.05);
      // Claws out as he goes by, and facing it when he stops.
      if (left <= DT * 1.5) { this.yaw = this.steerYaw = yawOf(q.at.pos.x - this.pos.x, q.at.pos.z - this.pos.z); if (active) this.strike(m, t); } this.stopRate = 0; return;
    }
    if (this.raking) { this.vel.x = this.vel.z = 0; this.raking = null; }
    if (t < m.hitStart - EPS) {
      if (t < ATTACK.holdThreshold) this.aim(i);
      this.turnToAim();
      this.brake();
    } else if (active) {
      if (m.dash || m.leap || m.walk) this.going(m, i); else {
      if (this.lungeSpeed < 0) {
        const near = this.sim.combat.steerTarget(this.pos, this.yaw, ATTACK.steerRange, ATTACK.steerAngleDeg);
        const gap = near ? Math.hypot(near.pos.x - this.pos.x, near.pos.z - this.pos.z) - near.def.radius - HERO.radius - 0.35 : Infinity;
        this.lungeSpeed = clamp(gap, 0, m.lunge) / (m.hitEnd - m.hitStart);
      }
      this.vel.x = Math.sin(this.yaw) * this.lungeSpeed; this.vel.z = Math.cos(this.yaw) * this.lungeSpeed;
      }
      this.strike(m, t);
      this.stopRate = 0;
    } else {
      // Gone, before anybody has turned round.
      if (m.away && t < m.hitEnd + 0.18) { const v = m.away / 0.18; this.vel.x = -Math.sin(this.yaw) * v; this.vel.z = -Math.cos(this.yaw) * v; this.mercyT = Math.max(this.mercyT, 0.06); this.stopRate = 0; } else this.brake();
      if (t >= m.moveCancelAt - EPS && this.tryJump()) return;
      if (t >= m.comboAt - EPS && this.tryAttack(i)) { this.comboT = 0; return; }
      const wantsMove = Math.hypot(i.moveX, i.moveZ) > 0.3;
      if (t >= m.duration - EPS || (wantsMove && t >= m.moveCancelAt - EPS)) {
        this.comboT = 0;
        if (m.heavy) this.nextCombo = 0; this.swell = 1;
        this.setState('move');
        this.locomotion(i, 1);
      }
    }
  }

  /** Attacks that go somewhere. */
  private going(m: AttackMove & Art, i: Intent) {
    const span = m.hitEnd - m.hitStart, p = this.pos;
    if (m.walk) { const k = MOVE.runSpeed * m.walk; this.vel.x = i.moveX * k; this.vel.z = i.moveZ * k; if (m.pull) for (const e of this.sim.combat.inRadius(p, m.reach + 2)) if (!e.def.elite && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > e.def.radius + 1.1) e.drag(p, m.pull * DT); return; }
    if (this.lungeSpeed < 0) {
      if (m.dash) this.lungeSpeed = m.dash / span;
      else { const t = this.sim.lockEnemy?.hittable ? this.sim.lockEnemy : this.sim.combat.steerTarget(p, this.yaw, m.leap, 70), d = t ? Math.hypot(t.pos.x - p.x, t.pos.z - p.z) : 0; if (t) this.yaw = this.steerYaw = yawOf(t.pos.x - p.x, t.pos.z - p.z); this.lungeSpeed = clamp(t ? d - t.def.radius - HERO.radius - 0.35 : m.lunge, 0, m.leap!) / 0.16; }
    }
    // A dash lasts as long as the cut does. A leap is over well before.
    const on = m.dash || this.stateT < m.hitStart + 0.16; this.vel.x = on ? Math.sin(this.yaw) * this.lungeSpeed : 0; this.vel.z = on ? Math.cos(this.yaw) * this.lungeSpeed : 0; if (on) this.mercyT = Math.max(this.mercyT, 0.05);
  }

  /** Deal this tick's share of the swing: a sweep, a shockwave or a shot. */
  private strike(m: AttackMove & Art, t: number) {
    const c = this.sim.combat;
    if (m === RIPOSTE && this.art(1) === 1 && this.strikes++ === 0) c.throwEdge(this, EDGE.on, 1.2);
    // Half of it is the straw, and the other half is showing off.
    if (!m.heavy && m !== RAKE && this.has('straw') && this.hp >= this.maxHp - 0.5 && !this.shown) { this.shown = m; c.throwEdge(this, EDGE.straw, 0.55); }
    if (m.shot || m.area) {
      if (this.strikes++ > 0) return;
      if (m.shot) { this.yaw = this.steerYaw; c.shoot(this, m); if (m.heavy && this.weapon.id === 'staff') c.fetch(this); return; }
      const x = this.pos.x + Math.sin(this.yaw) * m.area!.ahead, z = this.pos.z + Math.cos(this.yaw) * m.area!.ahead;
      const pos = { x, y: this.sim.terrain.heightAt(x, z), z };
      this.sim.emit({ type: 'areaHit', pos, radius: m.area!.radius, heavy: m.heavy });
      const well = this.owes, n = this.grudge, power = m.mult * this.swell * this.owed(); if (well && c.inRadius(pos, m.area!.radius).length) this.better(n);
      for (let k = 1; k <= (m.quakes ?? 0); k++) { const d = m.area!.ahead + ART.quake.step * 1.25 * k; c.ground({ what: 'quake', x: this.pos.x + Math.sin(this.yaw) * d, z: this.pos.z + Math.cos(this.yaw) * d, r: m.area!.radius, t: ART.quake.wait * k, every: 1, left: 1, mult: power * ART.quake.mult, push: 5, stagger: 50, trip: 0 }); }
      if (m.cobbles) { const q = ART.cobble; c.ground({ what: 'cobbles', x: pos.x, z: pos.z, r: q.radius, t: 0.7, every: q.tick, left: m.cobbles, mult: q.mult, push: 0, stagger: 4, trip: q.trip }); }
      c.area(pos, m.area!.radius, { well: well || m.heavy && c.inRadius(pos, m.area!.radius).length > 1, mult: this.weapon.power * power, knockback: m.knockback, stagger: m.stagger, heavy: m.heavy, from: this.pos, mana: m.heavy ? 0 : this.weapon.manaPerHit });
      return;
    }
    const hits = m.hits ?? 1;
    if (hits > 1 && Math.floor(((t - m.hitStart) / (m.hitEnd - m.hitStart)) * hits + EPS) > this.strikes) { this.strikes++; this.hitSet.clear(); }
    c.sweep(this, m, this.hitSet, this.weapon.id === 'hammer' && this.grudge ? this.owing(m) : 1 / hits);
  }
  /** The last swing that had a straw in it. */ private shown: AttackMove | null = null;
  /** That's better. */ private better(n: number) { if (this.art(1) === 3) this.feed(ART.better * n); }
  /** Everything the hammer has put up with, given back in one go. */
  private owed() { const k = 1 + WAY.grudge.each * this.grudge; this.grudge = 0; return k; }
  /** A swing lasts several ticks, so the whole of it is owed until it is over. */ private owing(m: AttackMove) { const k = 1 + WAY.grudge.each * this.grudge; if (this.stateT >= m.hitEnd - DT * 1.5) { if (this.hitSet.size) this.better(this.grudge); this.grudge = 0; } return k / (m.hits ?? 1); }
  /** Charging the hammer, letting it go, or on the third swing of it: not going to be talked out of it. The first two are only swings. */
  get stubborn() { return this.weapon.id === 'hammer' && (this.state === 'charge' || this.state === 'attack' && (this.move.heavy || this.comboIndex === 2) && this.stateT < this.move.hitEnd - EPS); }

  private charge(i: Intent) {
    const was = this.charged;
    this.chargeT += DT;
    if (!was && this.charged) this.sim.emit({ type: 'chargeReady' });
    if (this.has('watch') && this.swell === 1 && this.chargeT >= ATTACK.chargeTime * this.sim.perks.charge + 1) { this.swell = 2; this.say('watch'); }
    if (this.tryDodge(i) || this.tryParry() || this.tryCast(i)) { this.chargeT = 0; this.swell = 1; return; }
    this.locomotion(i, ATTACK.chargeMoveScale * this.sim.perks.stride);
    if (!i.attackHeld) {
      if (this.charged) { this.quickT = 0; this.comboIndex = 0; this.beginMove(this.heavy, i, 0, true); }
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
    this.sim.emit({ type: 'slamLand', pos: { ...this.pos }, radius: this.weapon.slam.radius * this.sim.perks.drum });
    const on = this.sim.combat.inRadius(this.pos, this.weapon.slam.radius * this.sim.perks.drum).length > 0; this.sim.combat.radial(this, this.weapon.slam, this.has('horseshoe'));
    // Up again, and the next one on the way.
    if (on && this.has('spring') && this.bounces < 3) { this.bounces++; this.say('spring'); this.setState('move'); this.grounded = false; this.jumped = true; this.airT = MOVE.coyote; this.vel.y = JUMP_V * 0.9; }
  }

  // --- parry ------------------------------------------------------------

  /** Mashing makes it smaller, as it does against the Snuffer. */
  private get window() { return PARRY.windows[this.tries]!; }
  private tryParry(): boolean {
    if (this.parryAge > PARRY.buffer + EPS || !this.grounded) return false;
    // Counted from the press, not from when he got round to it.
    const late = this.parryAge; this.parryAge = Infinity; this.galloping = false; this.met = null;
    this.tries = this.sinceMiss < PARRY.again ? Math.min(2, this.tries + 1) : 0; this.sinceMiss = 0;
    this.setState('parry'); this.stateT = Math.min(late, DT);
    // He turns to whoever is about to land one.
    let soon = Infinity; for (const m of this.sim.telegraphs.pool) if (m.active && m.answer === 'parry' && m.left < soon && m.contains(this.pos)) { soon = m.left; this.steerYaw = yawOf(m.from.x - this.pos.x, m.from.z - this.pos.z); }
    if (soon === Infinity) { const t = this.sim.lockEnemy ?? this.sim.combat.steerTarget(this.pos, this.yaw, 6, 180); this.steerYaw = t ? yawOf(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : this.yaw; }
    this.sim.emit({ type: 'brace' });
    return true;
  }
  private parrying(i: Intent) {
    this.brake(); this.turnToAim(); const t = this.stateT;
    if (this.met) { if (t >= PARRY.free - EPS && this.tryActions(i)) return; if (t >= PARRY.free * 2) this.setState('move'); return; }
    if (t >= PARRY.recover - EPS && this.tryActions(i)) return;
    if (t >= PARRY.total - EPS) this.setState('move');
  }
  /** A blow that can be parried has arrived. */
  meet(_from: V3): 'clean' | 'sharp' | 'guard' | null {
    if (this.state !== 'parry') return null;
    // The guard is still up from the last one: a second blow on its heels is met by the same paw.
    if (this.met) return this.stateT <= PARRY.free ? this.met : null;
    const t = this.stateT; if (t > PARRY.guard + EPS) return null; if (t > this.window + EPS) return 'guard';
    this.met = t <= PARRY.sharp + EPS ? 'sharp' : 'clean'; this.stateT = 0; this.tries = 0; this.sinceMiss = Infinity; this.mercyT = Math.max(this.mercyT, 0.1);
    if (this.met === 'sharp') { this.guaranteedCrit = true; this.feed(this.sim.perks.clapper); if (this.has('whistle')) { this.sim.flicker.hurry(99); this.say('whistle'); } } this.gainMana(PARRY.mana[this.met]); if (this.weapon.id === 'sword') { this.riposteT = WAY.riposte; this.answers = this.art(1) === 2 ? ART.answers : 1; } return this.met;
  }
  /** Too early. The paw was up but not ready: half of it gets through, and he keeps his feet. */
  /** Caught on a loop of wool, and pulled in. Not while the hammer is up. */
  reel(to: V3): boolean { if (!this.alive || this.stubborn || this.has('anchor')) return false; const dx = to.x - this.pos.x, dz = to.z - this.pos.z, d = Math.hypot(dx, dz) || 1, v = Math.min(45, Math.max(0, d - 2.3) * 8); this.setState('hurt'); this.vel.x = dx / d * v; this.vel.z = dz / d * v; return true; }
  guard(damage: number, from: V3) {
    if (this.sim.perks.lid && this.alive && this.mercyT <= EPS) { this.mercyT = 0.2; this.sim.emit({ type: 'guard', pos: { ...this.pos }, damage: 0 }); return; }
    if (this.mercyT > EPS || !this.alive) return; const d = Math.max(1, Math.round(damage / 2 * this.sim.perks.guard * (this.has('bead') ? 2 : 1))), x = this.pos.x - from.x, z = this.pos.z - from.z, l = Math.hypot(x, z) || 1;
    if (d >= this.hp) { this.takeHit(damage, from); return; }
    this.hp -= d; this.sinceHurt = 0; this.mercyT = 0.2; this.vel.x = x / l * 4; this.vel.z = z / l * 4; if (this.purrT > 0 && !this.sim.perks.calm) { this.purrT = 0; this.sim.emit({ type: 'purrStop', broken: true }); }
    this.sim.emit({ type: 'guard', pos: { ...this.pos }, damage: d });
  }

  // --- damage -----------------------------------------------------------

  takeHit(damage: number, from: V3): 'hit' | 'dodged' | 'ignored' {
    if (!this.alive) return 'ignored';
    if (this.invulnerable) {
      if (this.state === 'dodge' && !this.perfectUsed && this.stateT < DODGE.iframeStart + DODGE.perfectWindow + this.sim.perks.window - EPS) {
        this.perfectUsed = true;
        this.guaranteedCrit = true;
        this.sim.slowEnemies(DODGE.slowScale, DODGE.slowTime + this.sim.perks.slow); this.feed(this.sim.perks.nimble); this.sim.flicker.hurry(this.sim.perks.song);
        this.sim.emit({ type: 'perfectDodge', pos: { ...this.pos } });
        if (this.has('match')) { this.say('match'); for (const e of this.sim.combat.inRadius(this.pos, 4.5)) e.ignite(); }
        if (this.sim.perks.marbles) for (const e of this.sim.combat.inRadius(this.pos, 4.5)) if (!e.def.elite && e.def.mass < MAGIC.freeze.bigMass) { e.dazzle(0.9); this.sim.emit({ type: 'trip', pos: { ...e.pos } }); }
      }
      return 'dodged';
    }
    if (this.mercyT > EPS) return 'ignored';
    if (this.ward) { this.ward = false; this.wardT = 5; this.stillT = 0; this.mercyT = 0.4; this.sim.emit({ type: 'guard', pos: { ...this.pos }, damage: 0 }); return 'ignored'; }
    if (this.has('bead')) damage *= 2;
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
    const q = this.sim.perks, guard = q.guard * (this.fresh ? q.first : 1); this.fresh = false; const held = this.stubborn && this.hp > damage * WAY.grudge.hurt + 1; if (guard !== 1 || held) damage = Math.max(1, Math.round(damage * guard * (held ? WAY.grudge.hurt : 1)));
    this.hp = Math.max(0, this.hp - damage);
    if (this.hp < 1 && this.sim.perks.ninth && !this.spared) { this.hp = 1; this.spared = true; this.sim.emit({ type: 'spared', pos: { ...this.pos } }); }
    if (this.hp < 1 && this.sim.fated && this.sim.objective === 'ambush') this.hp = 1;
    if (q.crust && !this.eaten && this.hp >= 1 && this.hp < this.maxHp * 0.3) { this.eaten = true; this.feed(q.crust); this.sim.emit({ type: 'crust', pos: { ...this.pos }, amount: q.crust }); }
    this.mercyT = HERO.mercy + q.mercy;
    this.sinceHurt = 0;
    if (this.has('boat') && !this.sailed && this.hp >= 1 && this.hp < this.maxHp * 0.3) { this.sailed = true; this.sim.slowEnemies(0.3, 3); this.say('boat'); }
    if (this.has('nettle') && this.hp >= 1) { this.say('nettle'); this.sim.combat.area(this.pos, 3.4, { mult: 1, knockback: 9, stagger: 40, heavy: false, from: this.pos }); }
    if (held) { this.grudge = Math.min(WAY.grudge.most, this.grudge + 1); const way = this.art(1); if (way === 1 && this.grudge === WAY.grudge.most) this.quick(null); if (way === 2) { const q = ART.shove; this.sim.emit({ type: 'areaHit', pos: { ...this.pos }, radius: q.radius, heavy: false }); this.sim.combat.area(this.pos, q.radius, { mult: 0.4, knockback: q.push, stagger: q.stagger, heavy: false, from: this.pos }); } if (this.purrT > 0 && !q.calm) { this.purrT = 0; this.sim.emit({ type: 'purrStop', broken: true }); } this.sim.emit({ type: 'shrug', pos: { ...this.pos }, damage, held: this.grudge }); return 'hit'; }
    if (this.has('anchor') && this.hp >= 1) { if (this.purrT > 0 && !q.calm) { this.purrT = 0; this.sim.emit({ type: 'purrStop', broken: true }); } this.sim.emit({ type: 'hurt', pos: { ...this.pos }, damage, dx: dx / d, dz: dz / d }); return 'hit'; }
    this.chargeT = 0; this.swell = 1;
    if (this.purrT > 0 && !q.calm) { this.purrT = 0; this.sim.emit({ type: 'purrStop', broken: true }); }
    this.galloping = false;
    this.vel.x = (dx / d) * HERO.hurtKnock * q.steady; this.vel.z = (dz / d) * HERO.hurtKnock * q.steady;
    this.sim.emit({ type: 'hurt', pos: { ...this.pos }, damage, dx: dx / d, dz: dz / d });
    if (this.hp <= 0) { this.setState('dead'); this.sim.emit({ type: 'death', pos: { ...this.pos } }); }
    else this.setState('hurt');
    return 'hit';
  }

  /** Signed turn speed this tick, for leaning. */
  get turnRate() { return angleDelta(this.prevYaw, this.yaw) / DT; }
}
