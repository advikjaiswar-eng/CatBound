import type { CharmId } from '../data/charms';
import { plainStyles, type Styles } from '../data/mastery';
import { AI, CAMERA, HERO, HIT, LOCK, SIM } from '../data/tuning';
import { AMBUSH, CAMPS, LANTERN, MAP, START, WORLD, type CampDef, type Spawn } from '../data/world';
import type { EnemyId } from '../data/enemies';
import { Flicker } from '../story/flicker';
import { Combat } from '../combat/combat';
import { Magic } from '../combat/magic';
import { PLAIN, type Perks } from '../combat/perks';
import { Telegraphs } from '../combat/telegraph';
import { Director, Enemy } from '../enemies/enemy';
import { Player, type Intent } from '../player/player';
import { Physics } from '../world/physics';
import { Terrain } from '../world/terrain';
import type { SimEvent } from './events';
import { angleDelta, copy, distXZ, Rng, smooth, v3, yawOf, type V3 } from './math';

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
  objective: Objective = 'camps'; /** Somebody is on her way. Until she arrives Wick cannot die, and the fight cannot end without her. */ fated = false;
  enemyScale = 1; /** Which way the player is looking. */ camYaw = 0;
  inCombat = false;
  lockTarget = -1;
  private slowT = 0;
  private calmT: number = AI.combatLinger;
  private switchT = 0;
  private respawnT = 0;

  /** Flicker, once she has joined. */
  readonly flicker = new Flicker(this);
  /** Kinds that will not start a fight here. Set by Ember lanterns. */
  readonly calm = new Set<EnemyId>();
  /** Blaze lanterns keep cleared camps empty. */
  quiet = false; /** Which life this is, less one. */ tough = 0; /** Lanterns lit before coming here. */ lamps = 0;
  /** Everything that raises weapon and spell damage: Blaze lanterns and Marrow's forge. */
  power = 1;
  /** Everything else that can be bought. */
  readonly perks: Perks = { ...PLAIN };
  /** Which way each weapon has been taught: nothing, or the first, second or third of three. */ arts: Styles = plainStyles();
  /** Up to three small things, in the pocket that matters. */ readonly worn = new Set<CharmId>();
  /** Sea level now, and seconds until it next turns. */
  sea = -99; tideIn = 0; tideRising = false; private tideT = 0;
  private soaked = 0; private readonly dry = v3();
  /** The story decides when the lantern may be lit. The bare simulation decides for itself. */
  readonly told: boolean;
  /** The night pack of an Ember region: an extra camp, last in line. */
  private night: CampDef | null = null; private nightT = 0;

  /** The host loop installs this; hit-stop is a real-time effect outside the fixed step. */
  onHitStop: (seconds: number) => void = () => {};

  constructor(opts: { seed?: number; lit?: boolean; empty?: boolean; cleared?: readonly string[]; told?: boolean; quiet?: boolean; tough?: number; lamps?: number } = {}) {
    this.tough = opts.tough ?? 0; this.lamps = opts.lamps ?? 0;
    this.told = opts.told ?? false;
    this.rng = new Rng(opts.seed ?? 1);
    this.player = new Player(this);
    this.player.spawn(START.x, START.z, START.yaw);
    this.tickSea(0); copy(this.dry, this.player.pos);
    if (opts.lit) { this.objective = 'lit'; }
    this.quiet = opts.quiet ?? false;
    if (opts.empty) { if (opts.lit) this.campDone.fill(true); return; }
    // A Blaze lantern keeps its camps clear, so there is nothing to put back.
    if (opts.lit && this.quiet) { this.campDone.fill(true); return; }
    CAMPS.forEach((c, i) => { if (!opts.lit && opts.cleared?.includes(c.id)) this.campDone[i] = true; else this.spawnCamp(i); });
    if (!opts.lit && !this.told && this.campsLeft === 0) this.objective = 'kindle';
  }

  emit(e: SimEvent) { this.events.push(e); }
  hitStop(s: number) { this.onHitStop(s); }
  hurtStop() { this.onHitStop(HIT.stopHurt); }
  slowEnemies(scale: number, time: number) { this.enemyScale = scale; this.slowT = time; }

  get lockEnemy(): Enemy | null {
    const e = this.enemies[this.lockTarget];
    return e?.targetable ? e : null;
  }
  /** What enemies think is the hero: the real one, or a decoy of moth dust. */
  get believed(): { pos: V3; vel: V3; alive: boolean; state: string } { return this.flicker.decoy ?? this.player; }
  /** He has stopped to mend himself, and somebody may have noticed. */
  get healing() { const p = this.player; return p.purrT > 0 || p.state === 'cast' && p.casting === 'purr'; }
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

  /** The story may take the hero by the elbow: it edits what the player asked for. */
  steer: ((i: Intent) => void) | null = null;

  tick(intent: Intent) {
    this.steer?.(intent);
    const dt = SIM.step;
    this.time += dt;
    this.slowT -= dt;
    if (this.slowT <= 1e-6) this.enemyScale = 1;
    const edt = dt * this.enemyScale;

    this.camYaw = intent.camYaw; this.updateLock(intent);
    this.player.tick(intent);
    this.flicker.tick(intent);
    if (MAP?.sea) this.tickSea(dt);
    this.magic.tick();
    this.combat.tickShots();
    // Enemies first, markers second: a dash has arrived before its damage is tested.
    for (const e of this.enemies) e.tick(edt);
    this.director.tick(edt);
    this.telegraphs.tick();

    this.calmT = this.enemies.some((e) => e.engaged && distXZ(e.pos, this.player.pos) < 26) ? 0 : this.calmT + dt;
    this.inCombat = this.player.alive && this.calmT < AI.combatLinger;
    this.updateObjective(intent, dt);
    this.tickNight(dt);

    if (!this.player.alive) {
      this.respawnT += dt;
      if (this.respawnT >= HERO.respawnTime) this.respawn();
    }
  }

  /** The tide goes out, waits, comes in, waits. Standing in deep water carries you back to dry sand. */
  private tickSea(dt: number) {
    const s = MAP?.sea; if (!s) return;
    const len = s.ebb + s.flood + s.turn * 2;
    this.tideT = (this.tideT + dt) % len;
    const t = this.tideT, a = s.ebb, b = a + s.turn, c = b + s.flood;
    // Low water first, so the first thing anyone sees is the way across.
    this.sea = t < a ? s.low : t < b ? s.low + (s.high - s.low) * smooth(a, b, t) : t < c ? s.high : s.high + (s.low - s.high) * smooth(c, len, t);
    this.tideRising = t >= a - 1e-6 && t < b;
    this.tideIn = t < a ? a - t : t < b ? 0 : t < c ? c - t : 0;
    if (dt <= 0) return;
    const p = this.player, deep = this.sea - this.terrain.heightAt(p.pos.x, p.pos.z);
    if (deep < 0.15 && p.grounded && p.alive) copy(this.dry, p.pos);
    this.soaked = deep > 0.85 && p.pos.y < this.sea - 0.5 && p.alive ? this.soaked + dt : 0;
    if (this.soaked > 0.35) {
      this.soaked = 0;
      this.emit({ type: 'swept', pos: { ...p.pos } });
      // Dry when last stood on is not always dry now.
      let { x, z } = this.dry;
      for (let k = 0; k < 80 && this.terrain.heightAt(x, z) < this.sea + 0.2; k++) z -= 1;
      p.carry(x, z);
      this.lockTarget = -1;
    }
  }
  /** Seconds of the tide cycle, for tests and for arriving at a kind moment. */
  setTide(t: number) { this.tideT = t; this.tickSea(0); }

  // --- things the story asks for ------------------------------------------

  /** Something hostile that belongs to no camp. */
  spawnFoes(list: readonly Spawn[], x: number, z: number) {
    for (const s of list) { const e = this.spawn(s, x, z, -1, true); if (e) this.emit({ type: 'enemySpawn', pos: { ...e.pos } }); }
  }
  get strays() { let n = 0; for (const e of this.enemies) if (e.targetable && !e.yielded && e.camp < 0) n++; return n; }
  dismissStrays() { for (const e of this.enemies) if (e.camp < 0) e.active = false; this.telegraphs.clear(); }
  /** Let the lantern be lit. */
  allowKindle() { if (this.objective === 'camps') { this.objective = 'kindle'; this.emit({ type: 'lanternReady' }); } }
  /** The hollow things that walk an Ember region after dark. */
  setNight(c: CampDef | null) {
    if (this.night?.id === c?.id) return;
    this.night = c; this.nightT = 0;
    for (const e of this.enemies) if (e.camp === 90) e.active = false;
  }
  private tickNight(dt: number) {
    const c = this.night; if (!c || this.objective !== 'lit') return;
    if (this.enemies.some((e) => e.targetable && e.camp === 90)) { this.nightT = 0; return; }
    this.nightT -= dt;
    if (this.nightT <= 0 && distXZ(this.player.pos, c) > 24) { this.nightT = WORLD.campRespawn; for (const s of c.spawns) this.spawn(s, c.x, c.z, 90); }
  }

  private respawn() {
    this.respawnT = 0;
    this.telegraphs.clear();
    this.magic.reset();
    this.combat.still();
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
    this.flicker.reset(); this.soaked = 0;
    this.player.spawn(START.x, START.z, START.yaw);
    this.emit({ type: 'respawn', pos: { ...this.player.pos } });
  }

  private updateObjective(intent: Intent, dt: number) {
    CAMPS.forEach((c, i) => {
      // Moths who mean no harm do not count as a nest.
      let some = false, foes = false; for (const e of this.enemies) if (e.targetable && e.camp === i) { some = true; if (!this.calm.has(e.def.id) || e.engaged) foes = true; }
      if (foes) { this.campTimer[i] = 0; return; }
      if (!this.campDone[i]) {
        this.campDone[i] = true;
        if (this.objective === 'camps' || this.told && this.objective === 'lit') {
          this.emit({ type: 'campCleared', index: i });
          if (this.campsLeft === 0 && !this.told) { this.objective = 'kindle'; this.emit({ type: 'lanternReady' }); }
        }
      }
      if (some) { this.campTimer[i] = 0; return; }
      if (this.objective !== 'lit' || this.quiet) return;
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
    } else if (this.objective === 'ambush' && !this.fated && this.player.alive && !this.enemies.some((e) => e.targetable && e.camp < 0)) {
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
