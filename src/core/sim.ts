import { AI, CAMERA, HERO, HIT, LOCK, SIM } from '../data/tuning';
import { AMBUSH, CAMPS, LANTERN, START, WORLD, type Spawn } from '../data/world';
import { Combat } from '../combat/combat';
import { Magic } from '../combat/magic';
import { Telegraphs } from '../combat/telegraph';
import { Director, Enemy } from '../enemies/enemy';
import { Player, type Intent } from '../player/player';
import { Physics } from '../world/physics';
import { Terrain } from '../world/terrain';
import type { SimEvent } from './events';
import { angleDelta, distXZ, Rng, yawOf } from './math';

export type Objective = 'camps' | 'kindle' | 'ambush' | 'lit';
const POOL = 56;

/** The whole game minus presentation. Runs headless, which is how the tests drive it. */
export class Sim {
  readonly rng: Rng;
  readonly terrain = new Terrain();
  readonly physics = new Physics(this.terrain, CAMERA.probeRadius);
  readonly combat = new Combat(this);
  readonly magic = new Magic(this);
  readonly telegraphs = new Telegraphs(this);
  readonly director = new Director(this);
  readonly enemies: Enemy[] = Array.from({ length: POOL }, (_, i) => new Enemy(i, this));
  readonly player: Player;
  readonly events: SimEvent[] = [];
  readonly campDone: boolean[] = CAMPS.map(() => false);
  private readonly campTimer = CAMPS.map(() => 0);

  time = 0;
  objective: Objective = 'camps';
  enemyScale = 1;
  inCombat = false;
  lockTarget = -1;
  private slowT = 0;
  private calmT: number = AI.combatLinger;
  private switchT = 0;
  private respawnT = 0;

  /** The host loop installs this; hit-stop is a real-time effect outside the fixed step. */
  onHitStop: (seconds: number) => void = () => {};

  constructor(opts: { seed?: number; lit?: boolean; empty?: boolean; cleared?: readonly string[] } = {}) {
    this.rng = new Rng(opts.seed ?? 1);
    this.player = new Player(this);
    this.player.spawn(START.x, START.z, START.yaw);
    if (opts.lit) { this.objective = 'lit'; }
    if (opts.empty) return;
    CAMPS.forEach((c, i) => { if (!opts.lit && opts.cleared?.includes(c.id)) this.campDone[i] = true; else this.spawnCamp(i); });
    if (!opts.lit && this.campsLeft === 0) this.objective = 'kindle';
  }

  emit(e: SimEvent) { this.events.push(e); }
  hitStop(s: number) { this.onHitStop(s); }
  hurtStop() { this.onHitStop(HIT.stopHurt); }
  slowEnemies(scale: number, time: number) { this.enemyScale = scale; this.slowT = time; }

  get lockEnemy(): Enemy | null {
    const e = this.enemies[this.lockTarget];
    return e?.targetable ? e : null;
  }
  get campsLeft() { return this.campDone.filter((d) => !d).length; }
  get canKindle() {
    return this.objective === 'kindle' && this.player.alive && !this.inCombat && distXZ(this.player.pos, LANTERN) < LANTERN.interactRange;
  }

  spawn(s: Spawn, cx = 0, cz = 0, camp = -1, angry = false): Enemy | null {
    const e = this.enemies.find((q) => !q.active);
    if (!e) return null;
    e.spawn(s.type, cx + s.x, cz + s.z, camp, angry);
    return e;
  }

  private spawnCamp(i: number) {
    const c = CAMPS[i]!;
    for (const s of c.spawns) this.spawn(s, c.x, c.z, i);
  }

  tick(intent: Intent) {
    const dt = SIM.step;
    this.time += dt;
    this.slowT -= dt;
    if (this.slowT <= 1e-6) this.enemyScale = 1;
    const edt = dt * this.enemyScale;

    this.updateLock(intent);
    this.player.tick(intent);
    this.magic.tick();
    this.combat.tickShots();
    // Enemies first, markers second: a dash has arrived before its damage is tested.
    for (const e of this.enemies) e.tick(edt);
    this.director.tick(edt);
    this.telegraphs.tick();

    this.calmT = this.enemies.some((e) => e.engaged && distXZ(e.pos, this.player.pos) < 26) ? 0 : this.calmT + dt;
    this.inCombat = this.player.alive && this.calmT < AI.combatLinger;
    this.updateObjective(intent, dt);

    if (!this.player.alive) {
      this.respawnT += dt;
      if (this.respawnT >= HERO.respawnTime) this.respawn();
    }
  }

  private respawn() {
    this.respawnT = 0;
    this.telegraphs.clear();
    this.magic.reset();
    for (const q of this.combat.shots) q.active = false;
    this.lockTarget = -1;
    if (this.objective === 'ambush') {
      for (const e of this.enemies) if (e.camp < 0) e.active = false;
      this.objective = 'kindle';
    }
    const live = CAMPS.map((_, i) => this.enemies.some((e) => e.active && e.camp === i));
    live.forEach((alive, i) => {
      if (!alive) return;
      for (const e of this.enemies) if (e.camp === i) e.active = false;
      this.spawnCamp(i);
    });
    this.player.spawn(START.x, START.z, START.yaw);
    this.emit({ type: 'respawn', pos: { ...this.player.pos } });
  }

  private updateObjective(intent: Intent, dt: number) {
    CAMPS.forEach((c, i) => {
      if (this.enemies.some((e) => e.targetable && e.camp === i)) { this.campTimer[i] = 0; return; }
      if (!this.campDone[i]) {
        this.campDone[i] = true;
        if (this.objective === 'camps') {
          this.emit({ type: 'campCleared', index: i });
          if (this.campsLeft === 0) { this.objective = 'kindle'; this.emit({ type: 'lanternReady' }); }
        }
      }
      if (this.objective !== 'lit') return;
      this.campTimer[i]! += dt;
      if (this.campTimer[i]! > WORLD.campRespawn && distXZ(this.player.pos, c) > WORLD.campRespawnDistance) this.spawnCamp(i);
    });

    if (intent.interactPressed && this.canKindle) {
      this.objective = 'ambush';
      this.emit({ type: 'ambush' });
      for (const s of AMBUSH) {
        const e = this.spawn(s, LANTERN.x, LANTERN.z, -1, true);
        if (e) this.emit({ type: 'enemySpawn', pos: { ...e.pos } });
      }
    } else if (this.objective === 'ambush' && this.player.alive && !this.enemies.some((e) => e.targetable && e.camp < 0)) {
      this.objective = 'lit';
      this.emit({ type: 'lanternLit', pos: { x: LANTERN.x, y: this.terrain.heightAt(LANTERN.x, LANTERN.z) + 4, z: LANTERN.z } });
    }
  }

  // --- lock-on ----------------------------------------------------------

  private updateLock(i: Intent) {
    this.switchT -= SIM.step;
    const p = this.player.pos;
    const cur = this.lockEnemy;
    if (cur && distXZ(cur.pos, p) > LOCK.breakRange) this.lockTarget = -1;
    // Target died: slide to the next one nearby rather than dropping the camera.
    if (this.lockTarget >= 0 && !this.lockEnemy) this.lockTarget = this.pickLock(i.camYaw, -1)?.index ?? -1;
    if (!this.player.alive) this.lockTarget = -1;
    if (i.lockPressed) {
      this.lockTarget = this.lockTarget >= 0 ? -1 : this.pickLock(i.camYaw, -1)?.index ?? -1;
    } else if (i.lockSwitch !== 0 && this.lockEnemy && this.switchT <= 0) {
      const from = this.lockEnemy, base = yawOf(from.pos.x - p.x, from.pos.z - p.z);
      let best: Enemy | null = null, bestA = Infinity;
      for (const e of this.enemies) {
        if (e === from || !e.targetable || distXZ(e.pos, p) > LOCK.range) continue;
        // Yaw decreases toward screen right.
        const a = -angleDelta(base, yawOf(e.pos.x - p.x, e.pos.z - p.z)) * Math.sign(i.lockSwitch);
        if (a > 0 && a < bestA) { bestA = a; best = e; }
      }
      if (best) { this.lockTarget = best.index; this.switchT = LOCK.switchCooldown; }
    }
  }

  private pickLock(camYaw: number, skip: number): Enemy | null {
    let best: Enemy | null = null, score = Infinity;
    const p = this.player.pos;
    for (const e of this.enemies) {
      if (!e.targetable || e.index === skip) continue;
      const d = distXZ(e.pos, p);
      if (d > LOCK.range) continue;
      const off = Math.abs(angleDelta(camYaw, yawOf(e.pos.x - p.x, e.pos.z - p.z)));
      const s = d + off * 6;
      if (s < score) { score = s; best = e; }
    }
    return best;
  }

  dispose() { this.physics.dispose(); }
}
