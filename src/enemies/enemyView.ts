import * as THREE from 'three';
import { assets, node } from '../assets/registry';
import { personalise } from '../assets/materials';
import { AI } from '../data/tuning';
import { GROUP } from '../data/troupe';
import type { EnemyId } from '../data/enemies';
import { clamp, lerp, lerpAngle, smooth } from '../core/math';
import type { Sim } from '../core/sim';
import type { SimEvent } from '../core/events';
import type { Enemy } from './enemy';
import { softDisc } from '../assets/soft';
import { valueNoise } from '../world/terrain';

const PARTS = ['body', 'head', 'footL', 'footR', 'footBL', 'footBR', 'wingL', 'wingR', 'lid', 'bulb', 'arm'] as const;

/** Posed by `company`. */
const COMPANY: ReadonlySet<EnemyId> = new Set(['kettleback', 'puffspitter', 'dartmoth', 'snagmole']);

class View {
  /** Standing between the camera and him. */
  hid = false;
  readonly root = new THREE.Group();
  readonly n: Record<(typeof PARTS)[number], THREE.Object3D>;
  private readonly rest = new Map<THREE.Object3D, THREE.Vector3>();
  readonly fx: ReturnType<typeof personalise>;
  owner: Enemy | null = null; generation = -1;
  flash = 0; sq = 0; sqV = 0; phase = Math.random() * 9; tilt = 0; clock = 0; dirX = 0; dirZ = 0; spawnT = 0;
  startle = 0; startleT = 1 + Math.random() * 4; startleYaw = 0;

  constructor(readonly type: EnemyId, scene: THREE.Scene) {
    const m = assets.create(type);
    this.fx = personalise(m);
    this.n = Object.fromEntries(PARTS.map((k) => [k, node(m, k)])) as typeof this.n;
    for (const o of Object.values(this.n)) this.rest.set(o, o.position.clone());
    m.traverse((o) => { if (o.name === 'fur') this.hair.push(o); });
    this.root.add(m); scene.add(this.root);
  }
  /** Loose strands are only drawn when you are close enough to see them. */
  hair: THREE.Object3D[] = [];
  home(o: THREE.Object3D) { return this.rest.get(o)!; }
}

/** Pooled per type; a view is lent to a live enemy and returned on death. */
export class EnemyViews {
  private readonly pool: View[] = [];
  private readonly byIndex: (View | null)[];

  constructor(private readonly sim: Sim, private readonly scene: THREE.Scene, private readonly blobs = new Blobs(scene, sim.enemies.length), private readonly soft = new Blobs(scene, sim.enemies.length, true), private readonly props = new Extras(scene, sim.enemies.length)) {
    this.byIndex = sim.enemies.map(() => null);
  }

  /** Build one of each model up front so the first fight does not hitch. */
  warm(counts: Partial<Record<EnemyId, number>>) {
    for (const [t, c] of Object.entries(counts) as [EnemyId, number][]) for (let i = 0; i < c; i++) { const v = new View(t, this.scene); v.root.visible = false; this.pool.push(v); }
  }

  handle(e: SimEvent) {
    if (!('enemy' in e)) return;
    const v = this.byIndex[e.enemy];
    if (!v) return;
    if (e.type === 'hit') { v.flash = 1; v.sqV -= e.crit || e.heavy ? 11 : 7; v.dirX = e.dx; v.dirZ = e.dz; v.tilt = e.heavy ? 0.6 : 0.35; }
    else if (e.type === 'blocked') { v.flash = 0.35; v.sqV -= 2.5; }
    else if (e.type === 'alert' || e.type === 'call' || e.type === 'panic') v.sqV += 7;
    else if (e.type === 'rage') { v.sqV += 12; v.flash = 0.5; }
    else if (e.type === 'parry') { v.flash = e.bolt ? 0 : e.sharp ? 0.9 : 0.5; v.sqV -= 9; v.dirX = e.dx; v.dirZ = e.dz; v.tilt = e.sharp ? 0.8 : 0.45; }
  }

  /** Where the camera is, if there is one. */
  eye: THREE.Vector3 | null = null;

  update(dt: number, realDt: number, time: number, alpha: number, frozen: boolean) {
    this.blobs.begin(); this.soft.begin(); this.props.begin();
    for (const e of this.sim.enemies) {
      let v = this.byIndex[e.index] ?? null;
      if (v && (!e.active || v.generation !== e.generation)) { v.owner = null; v.root.visible = false; this.byIndex[e.index] = v = null; }
      if (!e.active) continue;
      if (!v) {
        v = this.pool.find((q) => !q.owner && q.type === e.def.id) ?? null;
        if (!v) { v = new View(e.def.id, this.scene); this.pool.push(v); }
        v.owner = e; v.generation = e.generation; v.root.visible = true; v.flash = v.sq = v.sqV = v.tilt = 0; v.spawnT = e.there ? 1 : 0;
        this.byIndex[e.index] = v;
      }
      this.pose(v, e, dt, realDt, time, alpha, frozen);
    }
    this.blobs.end(); this.soft.end(); this.props.end();
  }

  /** The ones who fight together: a body for every blow, so the shape says what is coming as well as the colour. */
  private company(v: View, e: Enemy, time: number, run: number, ph: number, w: number, coil: number, snap: number) {
    const n = v.n, st = Math.sin(ph), q = { sy: 1, wide: 1, lift: 0, pitch: 0, roll: 0 }, busy = e.state === 'telegraph' || e.state === 'attack', pose = busy ? e.atk.pose : e.state === 'search' ? 'look' : '', tired = e.state === 'recover' ? smooth(0, 0.15, e.stateT) * (1 - smooth(e.atk.recover - 0.25, e.atk.recover, e.stateT)) : 0;
    for (const o of [n.body, n.head, n.lid, n.arm, n.wingL, n.wingR]) o.rotation.set(0, 0, 0);
    const look = pose === 'look' ? Math.sin(time * 1.7) * 0.5 : 0;
    switch (e.def.id) {
      case 'kettleback': {
        const s1 = Math.sin(ph * 1.1); q.lift = Math.abs(s1) * 0.05 * run; q.roll = s1 * 0.07 * run;
        for (const [o, s] of [[n.footL, 1], [n.footR, -1], [n.footBL, -1], [n.footBR, 1]] as const) { o.position.z += s1 * s * 0.18 * run; o.position.y += Math.max(0, s1 * s) * 0.12 * run; }
        n.lid.visible = e.shielded; n.lid.position.y += Math.sin(time * 2) * 0.03; n.head.position.z -= e.shielded ? 0.12 : 0; n.head.rotation.y = look;
        if (pose === 'shove') { // Back onto its heels, then the whole weight goes into the lid.
          q.pitch = -0.28 * coil + 0.34 * snap; n.body.position.z += -0.42 * coil + 0.62 * snap; n.lid.position.z += -0.5 * coil + 0.95 * snap; n.lid.position.y += 0.16 * coil; n.lid.rotation.x = 0.45 * coil - 0.2 * snap; n.head.position.z += -0.2 * coil + 0.5 * snap; n.head.rotation.x = 0.3 * coil;
          n.footL.position.z += -0.3 * coil + 0.62 * snap; n.footR.position.z += -0.15 * coil + 0.55 * snap; n.footBL.position.z += -0.2 * coil + 0.45 * snap; n.footBR.position.z += -0.3 * coil + 0.35 * snap;
        } else if (pose === 'stomp') { q.pitch = -0.6 * coil + 0.3 * snap; q.lift += 0.95 * coil; q.wide = 1 + 0.2 * snap; q.sy = 1 - 0.25 * snap; n.lid.position.y += q.lift * 0.8; for (const o of [n.footL, n.footR]) o.position.y += 1.3 * coil; for (const o of [n.footBL, n.footBR]) o.position.y += 0.6 * coil; }
        else if (pose === 'charge') { // Head down, scraping, and steam.
          q.pitch = 0.42 * coil + 0.2 * snap; n.body.position.z -= 0.4 * coil; q.roll = Math.sin(time * 34) * 0.06 * w; n.footL.position.z += Math.sin(time * 15) * 0.25 * coil; n.footR.position.z -= Math.sin(time * 15) * 0.25 * coil; for (const o of [n.footL, n.footR, n.footBL, n.footBR]) o.position.z -= 0.25 * coil; q.sy = 1 + 0.08 * w; }
        else if (pose === 'rivet') { const k = Math.exp(-((w - 0.82) ** 2) * 260); q.pitch = -0.4 * coil + 0.3 * snap; q.sy = 1 + 0.12 * w - 0.16 * k; q.wide = 1 + 0.06 * w; n.body.position.z -= 0.3 * k; } // Builds up, and something lets go.
        else if (pose === 'fling') { n.body.rotation.y = -1.1 * coil + 1.3 * snap; n.head.rotation.y = -0.7 * coil + 0.6 * snap; q.pitch = -0.2 * coil + 0.35 * snap; n.lid.visible = e.state === 'telegraph' && w < 0.7; n.lid.position.x -= 0.9 * coil; n.lid.position.z -= 0.5 * coil; n.lid.position.y += 0.5 * coil; } // Winds right round, and lets go of it.
        else if (pose === 'vent') { q.roll = Math.sin(time * 42) * 0.06; q.sy = 1 + 0.1 * Math.sin(time * 20) * (1 - w * 0.5); q.lift += 0.12 * Math.abs(Math.sin(time * 21)); }
        if (e.angry && !busy) q.roll += Math.sin(time * 22) * 0.03;
        q.pitch += 0.2 * tired; q.sy *= 1 - 0.06 * tired * (1 + Math.sin(time * 8)); break;
      }
      case 'puffspitter': {
        q.lift = Math.abs(Math.sin(ph * 1.2)) * 0.09 * run; q.roll = Math.sin(ph * 1.2) * 0.14 * run; let sw = 1 + Math.sin(time * 3) * 0.02, tip = Math.sin(time * 1.7) * 0.05 + 0.25 * tired; n.body.rotation.y = look;
        if (pose === 'spit') { const fill = smooth(0, 0.7, w) * (1 - smooth(0.74, 0.8, w)), out = smooth(0.74, 0.8, w) * (1 - smooth(0.85, 1, w)); sw = 1 + 0.42 * fill - 0.2 * out; tip = -0.55 * fill + 0.5 * out; } // Fills its cheeks, then lets go.
        else if (pose === 'lob') { const puff = Math.exp(-w * 7); sw = 1 + 0.38 * puff; tip = -0.85 * puff - 0.2 * (1 - w); }
        else if (pose === 'spores') { sw = 1 + 0.5 * smooth(0, 0.8, w) - 0.4 * snap; q.sy = 1 - 0.22 * coil + 0.15 * snap; q.roll += Math.sin(time * 40) * 0.05 * w; tip = 0.3 * coil; }
        else if (e.scared > 0) { q.roll += Math.sin(time * 26) * 0.16; q.lift += Math.abs(Math.sin(time * 13)) * 0.14; }
        n.body.scale.set(sw, 2 - sw > 0.7 ? 1 + (1 - sw) * 0.5 : 0.85, sw); n.body.userData.tip = tip; break;
      }
      case 'dartmoth': {
        let f = Math.sin(time * (26 + 26 * coil)) * (0.75 - 0.55 * snap); q.lift = Math.sin(time * 4 + ph * 0.3) * 0.09; q.roll = Math.sin(time * 2.3) * 0.08; q.pitch = 0.18 * run + 0.05; n.body.rotation.y = look;
        if (pose === 'dart') { q.lift += 0.25 * coil - 0.35 * snap; q.pitch += 0.35 * coil; n.body.position.z -= 0.55 * coil; n.wingL.rotation.y = 0.9 * snap; n.wingR.rotation.y = -0.9 * snap; }
        else if (pose === 'skim') { // Right down in the grass, wings flat.
          q.lift = -0.62 * smooth(0, 0.35, w) * (e.state === 'attack' ? 1 - smooth(0.05, 0.2, e.stateT) : 1); f *= 0.25; q.pitch = -0.12; q.roll = Math.sin(time * 30) * 0.05 * w; n.body.position.z -= 0.35 * coil; }
        else if (pose === 'drop') { q.lift += 2.5 * smooth(0, 0.5, w) * (1 - smooth(0.74, 1, w)); q.pitch = 1.25 * smooth(0.5, 0.8, w) * (e.state === 'attack' ? 1 - smooth(0.05, 0.2, e.stateT) : 1); f *= 1 - 0.8 * smooth(0.6, 0.8, w); }
        q.lift -= 0.45 * tired; q.pitch += 0.25 * tired; f *= 1 - 0.5 * tired;
        n.wingL.rotation.z = f + 0.25; n.wingR.rotation.z = -f - 0.25; break;
      }
      case 'snagmole': {
        const out = pose === 'under' ? (e.state === 'attack' ? 1 : 0) : 0, up = e.state === 'recover' && e.atk.pose === 'under' ? Math.exp(-e.stateT * 5) : 0, o = Math.max(out, up);
        q.lift = Math.abs(st) * 0.05 * run + 0.9 * o; q.roll = st * 0.08 * run; q.pitch = -0.35 * o + 0.22 * tired; q.sy = 1 + 0.2 * o - 0.05 * tired * (1 + Math.sin(time * 9)); n.body.rotation.y = look;
        n.wingL.rotation.x = n.wingR.rotation.x = -1.7 * o + 0.5 * tired; n.wingL.position.z += st * 0.12 * run; n.wingR.position.z -= st * 0.12 * run;
        if (pose === 'clawL' || pose === 'clawR') { const k = pose === 'clawL' ? 1 : -1, a = k > 0 ? n.wingL : n.wingR; a.rotation.x = -2.1 * coil + 0.5 * snap; a.position.y += 0.5 * coil; a.position.z += -0.15 * coil + 0.55 * snap; a.position.x -= 0.3 * k * snap; n.body.rotation.y = k * (0.55 * coil - 0.6 * snap); n.body.position.z += 0.4 * snap; q.pitch = -0.2 * coil + 0.3 * snap; }
        else if (pose === 'breathe') { q.sy = 1 - 0.4 * smooth(0, 0.3, w) + 0.95 * snap; q.wide = 1 + 0.35 * smooth(0, 0.3, w) * (1 - snap); q.lift = -0.25 * smooth(0, 0.3, w) * (1 - snap) + 0.6 * snap; q.pitch = -0.45 * coil; q.roll = Math.sin(time * 18) * 0.05 * w; n.wingL.rotation.z = -1.2 * coil; n.wingR.rotation.z = 1.2 * coil; n.wingL.rotation.x = n.wingR.rotation.x = -1.5 * snap; } // Flat, mouth up, and then shut.
        else if (pose === 'sweep') { const turn = smooth(0.72, 1, w) * Math.PI * 2; q.sy = 1 - 0.34 * smooth(0, 0.4, w) * (1 - snap * 0.6); q.wide = 1 + 0.2 * coil; n.body.rotation.y = -0.9 * coil + (e.state === 'telegraph' ? turn : 0); n.wingL.rotation.z = -1.1 * Math.max(coil, snap); n.wingR.rotation.z = 1.1 * Math.max(coil, snap); }
        n.footL.position.y += q.lift * 0.9; n.footR.position.y += q.lift * 0.9; break;
      }
    }
    return q;
  }
  /** And each of them goes in its own way. */
  private fall(v: View, e: Enemy, time: number) {
    const n = v.n, t = e.stateT, k = clamp(t / GROUP.fall, 0, 1), gone = 1 - smooth(0.78, 1, k) * 0.999, q = { scale: gone, sy: 1, wide: 1, lift: 0, pitch: 0, roll: 0 };
    switch (e.def.id) {
      // Over on its side, rocking, like something dropped in a kitchen.
      case 'kettleback': q.roll = 1.45 * smooth(0, 0.22, t) + Math.sin(t * 15) * 0.22 * Math.exp(-t * 4) * smooth(0.2, 0.3, t); q.lift = 0.3 * Math.sin(Math.PI * smooth(0, 0.22, t)); n.lid.visible = false; break;
      // All the air goes out of it.
      case 'puffspitter': { const f = smooth(0, 0.6, t); n.body.scale.set(1 + 0.2 * Math.sin(t * 40) * (1 - f) + 0.25 * f, 1 - 0.75 * f, 1 + 0.25 * f); n.body.userData.tip = 0.7 * f; q.roll = Math.sin(t * 34) * 0.3 * (1 - f); break; }
      // Round and round, and down, with its wings shut.
      case 'dartmoth': { const f = smooth(0, 0.6, t); n.body.rotation.y = t * 13 * (1 - f * 0.5); q.lift = 0.5 * Math.sin(Math.PI * Math.min(1, t * 2.4)) - 0.85 * f; n.wingL.rotation.z = 0.25 + 1.2 * f + Math.sin(time * 40) * 0.3 * (1 - f); n.wingR.rotation.z = -n.wingL.rotation.z; q.pitch = 0.5 * f; break; }
      // Lies down, and there was hardly anything in it.
      case 'fluffmite': { const f = smooth(0, 0.5, t); q.scale = 1 - smooth(0.3, 0.9, k) * 0.999; q.sy = 1 - 0.72 * f; q.wide = 1 + 0.35 * f; break; }
      // Comes apart from the top down.
      case 'dustbunny': { const f = smooth(0.05, 0.55, t); q.sy = 1 - 0.85 * f; q.wide = 1 + 0.55 * f; q.scale = 1 - smooth(0.4, 0.75, k) * 0.999; q.roll = Math.sin(t * 50) * 0.08 * (1 - f); for (const [o, j] of [[n.wingL, 1], [n.wingR, -1]] as const) o.rotation.set(0.9 * f, 0, -j * (0.2 + 1.2 * f)); break; }
      // Onto its back, legs going, and then the light.
      case 'fizzbug': { const f = smooth(0, 0.2, t); q.pitch = -Math.PI * f; q.lift = 0.5 * Math.sin(Math.PI * f) + 0.45 * f; for (const [o, j] of [[n.footL, 1], [n.footR, -1], [n.footBL, -1], [n.footBR, 1]] as const) o.position.z += Math.sin(t * 34) * 0.12 * j * (1 - smooth(0.4, 0.7, t)); n.bulb.scale.setScalar(Math.max(0.05, (1 - smooth(0.3, 0.8, t)) * (Math.sin(t * 46) > 0 ? 1 : 0.4))); break; }
      // One last swing, and it drops.
      case 'hushbell': { q.roll = Math.sin(t * 12) * 0.7 * Math.exp(-t * 2.5) + 1.3 * smooth(0.3, 0.55, t); q.lift = -0.5 * smooth(0.2, 0.42, t) + 0.12 * Math.sin(Math.PI * clamp((t - 0.42) / 0.2, 0, 1)); n.bulb.position.x += q.roll * 0.15; n.wingL.rotation.z = -0.9; n.wingR.rotation.z = 0.9; break; }
      // Unravels: round and round, and thinner.
      case 'knitwitch': { const f = smooth(0.1, 0.9, t); n.body.rotation.y = t * t * 16; n.head.rotation.x = 0.5 * f; q.wide = 1 - 0.75 * f; q.sy = 1 - 0.35 * f; n.wingL.rotation.set(-1.6 * f, 0, 1.3); n.wingR.rotation.set(-1.6 * f, 0, -1.3); break; }
      // To one knee, then forward, with its wings over it.
      case 'silkblade': { const f = smooth(0, 0.3, t), g = smooth(0.35, 0.65, t); q.pitch = 0.4 * f + 1.05 * g; q.lift = -0.25 * f - 0.15 * g; n.arm.rotation.set(0.95 * f, 0.1, 0); n.wingL.rotation.y = 0.3 + 0.9 * g; n.wingR.rotation.y = -n.wingL.rotation.y; break; }
      // Back where it came from. The hat goes last.
      case 'snagmole': { const f = smooth(0.15, 0.85, t); q.scale = 1; q.lift = -1.5 * f; n.wingL.rotation.x = n.wingR.rotation.x = -2.2; n.wingL.position.y -= 1.5 * f; n.wingR.position.y -= 1.5 * f; n.footL.position.y -= 1.5 * f; n.footR.position.y -= 1.5 * f; q.roll = Math.sin(t * 20) * 0.1 * (1 - f); break; }
    }
    return q;
  }

  private pose(v: View, e: Enemy, dt: number, realDt: number, now: number, alpha: number, frozen: boolean) {
    // A chilled enemy animates slowly and a frozen one not at all.
    dt *= e.frozen ? 0 : e.timeScale;
    const time = (v.clock += dt) + v.root.id;
    const n = v.n, h = Math.min(realDt, 1 / 30);
    v.sqV += (-240 * v.sq - 15 * v.sqV) * h; v.sq = clamp(v.sq + v.sqV * h, -0.45, 0.45);
    v.flash = Math.max(0, v.flash - realDt * (frozen ? 2 : 9));
    v.tilt *= Math.exp(-8 * dt); v.spawnT += dt;
    const x = lerp(e.prev.x, e.pos.x, alpha), y = lerp(e.prev.y, e.pos.y, alpha), z = lerp(e.prev.z, e.pos.z, alpha);
    const near = Math.hypot(x - this.sim.player.pos.x, z - this.sim.player.pos.z) < 15; for (const o of v.hair) o.visible = near;
    const speed = Math.hypot(e.vel.x, e.vel.z);
    v.phase += dt * (3 + speed * 2.2);
    const ph = v.phase, w = e.windup, run = clamp(speed / e.def.speed, 0, 1);

    // Struck enemies shiver during hit-stop.
    const j = frozen && v.flash > 0.3 ? 0.05 : 0;
    v.root.position.set(x + Math.sin(now * 190) * j, y, z + Math.cos(now * 170) * j);
    v.root.rotation.y = lerpAngle(e.prevYaw, e.yaw, alpha);
    let sy = 1 + v.sq, wide = 1, lift = 0, pitch = 0, roll = 0;

    // Windup coils back; the strike snaps through on the last 14% so it lands with the marker.
    const coil = smooth(0, 0.55, w) * (1 - smooth(0.86, 1, w)), snap = e.state === 'attack' ? 1 - smooth(0.06, AI.followThrough, e.stateT) : smooth(0.86, 1, w);
    for (const o of Object.values(n)) o.position.copy(v.home(o));
    const s0 = e.atk.shape, pose = e.state === 'telegraph' || e.state === 'attack' ? e.atk.pose : '', tired = e.state === 'recover' ? smooth(0, 0.15, e.stateT) * (1 - smooth(e.atk.recover - 0.25, e.atk.recover, e.stateT)) : 0;
    // How far through the jump it is, for anything that arrives from above.
    const air = s0.kind === 'leap' && e.state === 'telegraph' ? Math.sin(Math.PI * clamp((e.stateT - e.atk.telegraph + s0.dashTime) / s0.dashTime, 0, 1)) : 0;
    for (const o of [n.body, n.head, n.arm]) o.rotation.set(0, 0, 0);
    if (COMPANY.has(e.def.id)) { const q = this.company(v, e, time, run, ph, w, coil, snap); sy *= q.sy; wide = q.wide; lift = q.lift; pitch = q.pitch; roll = q.roll; } else switch (e.def.id) {
      case 'fluffmite': {
        // It weighs nothing and moves like it: a short push, a long float, a soft stop.
        const beat = (ph / Math.PI) % 1, float = Math.sin(Math.PI * beat ** 0.7), hop = float * 0.24 * run, land = Math.exp(-beat * 9) * run;
        lift = hop; sy *= 1 + hop * 0.35 - 0.17 * land;
        // At rest it lies still until some draught startles it. No two on the same draught.
        v.startleT -= dt; if (v.startleT < 0) { v.startleT = 1.6 + Math.random() * 5.5; v.startle = 1; v.startleYaw = (Math.random() - 0.5) * 0.9; }
        v.startle = Math.max(0, v.startle - dt * 1.7); const calm = 1 - Math.max(run, w > 0 ? 1 : 0), jump = Math.sin(Math.PI * Math.min(1, (1 - v.startle) * 3.2)) * calm * (v.startle > 0 ? 1 : 0);
        lift += Math.max(0, jump) * 0.07; sy *= 1 + jump * 0.05; n.body.rotation.y = v.startleYaw * smooth(1, 0.7, v.startle) * smooth(0, 0.6, v.startle) * calm; roll = (valueNoise(time * 0.35, v.root.id) - 0.5) * 0.12 * calm + Math.sin(ph) * 0.06 * run;
        if (pose === 'pounce') { pitch = -0.3 * coil + 0.5 * air; lift += 1.7 * air; sy *= 1 - 0.32 * coil + 0.35 * air - 0.3 * snap * (1 - air); n.body.position.z -= 0.25 * coil; } // Flat, then long, then flat.
        else if (pose === 'tumble') { const go = smooth(e.atk.telegraph - 0.27, e.atk.telegraph, e.stateT) * (e.state === 'telegraph' ? 1 : 0); pitch = -0.5 * coil + go * Math.PI * 2; sy *= 1 - 0.2 * coil; n.body.position.z -= 0.4 * coil; roll += Math.sin(time * 36) * 0.09 * coil; lift += 0.15 * go; }
        else { pitch = -0.55 * coil + 0.75 * snap; lift += 0.35 * coil + 0.1 * snap; sy *= 1 - 0.14 * coil + 0.12 * snap; n.body.position.z += -0.2 * coil + 0.85 * snap; if (e.step === 1) n.body.rotation.y = 0.7 * coil - 0.7 * snap; }
        sy *= 1 - 0.14 * tired * (1 + Math.sin(time * 9) * 0.5);
        n.footL.position.y += lift * 0.85; n.footR.position.y += lift * 0.6;
        n.footL.position.z += Math.cos(ph) * 0.12 * run; n.footR.position.z -= Math.cos(ph) * 0.12 * run;
        break;
      }
      case 'dustbunny': {
        const hop = Math.abs(Math.sin(ph * 0.9)) * 0.3 * run; lift = hop + Math.sin(time * 2.6) * 0.012; sy *= 1 + hop * 0.35; pitch = 0.12 * tired; sy *= 1 - 0.08 * tired * (1 + Math.sin(time * 7));
        let up = -0.25 * run - hop * 1.6, out = 0.16 + Math.max(0, Math.sin(time * 1.3) - 0.9) * 3;
        if (pose === 'hop') { sy *= 1 - 0.38 * coil * (1 - air) + 0.3 * air - 0.34 * snap * (1 - air); wide = 1 + 0.2 * coil * (1 - air) + 0.25 * snap * (1 - air); lift += 2.1 * air; up += 0.9 * coil - 1.3 * air; } // Down into itself like a spring.
        else if (pose === 'hug') { pitch = -0.35 * coil + 0.4 * snap; lift += 0.5 * coil; n.body.position.z += -0.3 * coil + 0.75 * snap; sy *= 1 + 0.14 * coil; up = -1.5 * coil + 0.9 * snap; out = 0.9 * coil - 0.2 * snap; }
        else if (pose === 'sit') { lift += 1.5 * smooth(0, 0.7, w) * (1 - smooth(0.88, 1, w)); sy *= 1 + 0.1 * coil - 0.42 * snap; wide = 1 + 0.35 * snap; pitch = -0.2 * coil; roll = Math.sin(time * 24) * 0.05 * w; up += 0.7 * coil; }
        else if (pose === 'shake') { const s = smooth(0, 0.25, w); roll = Math.sin(time * 30) * 0.22 * s * (1 - snap); n.body.rotation.y = Math.sin(time * 21) * 0.3 * s * (1 - snap); lift += 0.35 * Math.abs(Math.sin(time * 15)) * s * (1 - snap); sy *= 1 + 0.12 * coil - 0.5 * snap; wide = 1 + 0.45 * snap; up += 0.8 * s; } // Like a wet dog, and then everything comes out.
        for (const [o, k] of [[n.wingL, 1], [n.wingR, -1]] as const) o.rotation.set(up, 0, -k * out);
        n.footL.position.y += lift * 0.8; n.footR.position.y += lift * 0.8;
        break;
      }
      case 'fizzbug': {
        const st = Math.sin(ph * 1.5), pulse = Math.sin(w * w * 60) * 0.5 + 0.5, blast = pose === 'blast' ? w : 0;
        lift = Math.abs(st) * 0.08 * run; roll = st * 0.1 * run + (e.angry ? Math.sin(time * 40) * 0.05 : 0); pitch = 0.2 * tired;
        for (const [o, k] of [[n.footL, 1], [n.footR, -1], [n.footBL, -1], [n.footBR, 1]] as const) o.position.z += st * k * 0.12 * run;
        if (blast) { wide = 1 + 0.32 * w + 0.09 * pulse; sy *= 1 + 0.26 * w + 0.06 * pulse; roll = Math.sin(time * 50) * 0.05 * w; v.flash = Math.max(v.flash, pulse * w * 0.6); }
        else if (pose === 'kick') { n.body.rotation.y = Math.PI * smooth(0, 0.35, w) * (e.state === 'attack' ? 1 - smooth(0.08, 0.2, e.stateT) : 1); pitch = 0.5 * coil - 0.55 * snap; lift += 0.1 * coil; n.footBL.position.z -= 0.3 * coil - 0.6 * snap; n.footBR.position.z -= 0.3 * coil - 0.6 * snap; } // Turns its back, like a donkey.
        else if (pose === 'toss') { const puff = Math.exp(-w * 6); pitch = -0.7 * puff; lift += 0.45 * puff; }
        else if (pose === 'sparks') { sy *= 1 - 0.3 * coil + 0.25 * snap; roll = Math.sin(time * 46) * 0.14 * w; wide = 1 + 0.18 * coil; }
        n.bulb.scale.setScalar(0.8 + 0.4 * Math.sin(time * 31) * (1 + (e.angry ? 1 : 0)) + w * (blast ? 1.6 : 0.7));
        break;
      }
      case 'hushbell': {
        lift = Math.sin(time * 2.4) * 0.1 - 0.3 * tired; roll = Math.sin(time * 1.7) * 0.05; pitch = 0.16 * run; let flap = Math.sin(time * 14) * 0.45, clap = 0;
        if (pose === 'mend') { clap = Math.sin(time * 16) * 0.3 * smooth(0, 0.2, w); roll += clap; lift += 0.35 * smooth(0, 0.4, w); }
        else if (pose === 'toll') { lift += 0.75 * coil - 0.35 * snap; roll = Math.sin(w * Math.PI * 4) * 0.55 * smooth(0, 0.15, w) * (1 - snap); clap = roll; wide = 1 + 0.22 * snap; sy *= 1 - 0.12 * snap; flap *= 0.4; } // Swings twice, and then the note comes down.
        else if (pose === 'dinner') { const s = smooth(0, 0.15, w) * (1 - snap); lift += 1.3 * smooth(0, 0.3, w) * (1 - snap) - 0.5 * snap; roll = Math.sin(time * 17) * 0.75 * s; clap = -roll * 1.4; wide = 1 + 0.3 * snap; sy *= 1 - 0.2 * snap; flap *= 2; } // Dinner! Dinner! Dinner!
        else if (pose === 'chime') { pitch = -0.85 * coil + 0.75 * snap; n.body.position.z += -0.3 * coil + 0.3 * snap; clap = 0.3 * snap; }
        else if (pose === 'hush') { lift += 0.5 * Math.exp(-w * 5); sy *= 1 - 0.2 * Math.exp(-w * 6); flap *= 1.6; }
        else if (e.scared > 0) { roll += Math.sin(time * 26) * 0.2; flap *= 2; }
        n.wingL.rotation.z = flap; n.wingR.rotation.z = -flap; n.bulb.position.x -= clap * 0.7;
        break;
      }
      case 'knitwitch': {
        const st = Math.sin(ph), click = Math.sin(time * 18) * (pose ? 0.1 : e.scared > 0 ? 0.5 : 0.12); let a = click, b = -click, o = 0.55;
        lift = Math.abs(st) * 0.06 * run; roll = st * 0.06 * run + (e.scared > 0 ? Math.sin(time * 26) * 0.12 : 0); n.head.rotation.x = 0.12 + Math.sin(time * 2) * 0.05 + 0.3 * tired;
        if (pose === 'needle') { const k = e.step % 2 ? -1 : 1; n.body.rotation.y = k * (0.7 * coil - 0.5 * snap); pitch = -0.15 * coil + 0.25 * snap; if (k > 0) a = -1.9 * coil + 0.9 * snap; else b = -1.9 * coil + 0.9 * snap; n.body.position.z += 0.3 * snap; }
        else if (pose === 'trip') { pitch = 0.55 * coil - 0.1 * snap; lift -= 0.15 * coil; a = b = 0.9 * coil - 0.5 * snap; o = 1.1 * coil + 0.2; } // Right down, pulling a thread tight along the floor.
        else if (pose === 'hook') { a = -2.6 * coil + 1.1 * snap; b = -0.4; o = 0.55 + 0.7 * coil; n.body.rotation.y = -0.9 * coil + 0.7 * snap; n.wingL.position.y += 0.4 * coil; a += Math.sin(time * 20) * 0.35 * coil; pitch = -0.25 * coil + 0.35 * snap; } // Whirls it overhead, and throws.
        else if (pose === 'wool') { const t = Math.exp(-w * 4); a = b = -2.4 * t; pitch = -0.35 * t; lift += 0.25 * t; n.head.rotation.x -= 0.5 * t; }
        n.wingL.rotation.set(a, 0, o); n.wingR.rotation.set(b, 0, -o);
        break;
      }
      case 'silkblade': {
        const st = Math.sin(ph * 0.9), cut = pose === 'cutR' ? -1 : 1;
        lift = Math.abs(st) * 0.05 * run + Math.sin(time * 2) * 0.012; pitch = 0.14 * run;
        n.footL.position.z += st * 0.28 * run; n.footR.position.z -= st * 0.28 * run;
        let fan = 0.25 + 0.35 * run + 0.75 * coil + Math.sin(time * 3) * 0.05;
        n.arm.rotation.set(-0.25, 0.15 + Math.sin(time * 2) * 0.04, 0);
        if (pose === 'lunge') { n.arm.rotation.set(-0.05, 0, 0); n.arm.position.z += -0.42 * coil + 0.4 * snap; pitch = -0.18 * coil + 0.5 * snap; n.footL.position.z += 0.35 * snap; n.footR.position.z -= 0.35 * snap; }
        else if (pose === 'reap') { const turn = smooth(0.74, 1, w) * Math.PI * 2; sy *= 1 - 0.22 * coil - 0.1 * snap; n.arm.rotation.set(0.5, -1.7 * coil, 0); n.body.rotation.y = -0.8 * coil + (e.state === 'telegraph' ? turn : 0); fan = 1.1; } // Low, and all the way round.
        else if (pose === 'fall') { const up = smooth(0, 0.45, w) * (1 - smooth(0.72, 1, w)); lift += 2.6 * up; n.arm.rotation.set(-1.9 * smooth(0, 0.5, w) + 2.3 * snap, 0, 0); pitch = -0.2 * up + 0.45 * snap; fan = 0.4 + 0.9 * Math.abs(Math.sin(time * 16)) * up; }
        else if (pose) { n.arm.rotation.set(-0.55 * coil, cut * (-1.9 * coil + 1.5 * snap), 0); n.body.rotation.y = cut * (-0.6 * coil + 0.7 * snap); pitch = 0.2 * snap; }
        n.wingL.rotation.y = fan; n.wingR.rotation.y = -fan;
        if (e.state === 'recover') { pitch = 0.28 * tired; n.arm.rotation.x = 0.5; }
        break;
      }
    }
    // Feet go up with the rest of it.
    if (pose === 'fall') for (const o of [n.footL, n.footR]) o.position.y += lift;
    // Down on one knee, and staying there.
    if (e.yielded) { pitch = 0.5; lift = -0.22; roll = 0.08; n.footL.position.z += 0.25; n.footR.position.z -= 0.35; n.arm.rotation.set(0.95, 0.1, 0); }
    if (e.frozen) { lift = 0; sy = 1 + v.sq; } else if (e.state === 'stagger') { roll = Math.sin(time * 13) * 0.2; pitch = 0.18; lift = 0; sy *= 0.9; }
    else if (e.state === 'alert') { lift += Math.sin(clamp(e.stateT / 0.3, 0, 1) * Math.PI) * 0.4; }
    let scale = smooth(0, 0.25, v.spawnT);
    if (e.state === 'dead') { const q = this.fall(v, e, time); scale = q.scale; sy = q.sy; wide = q.wide; lift = q.lift; pitch = q.pitch; roll = q.roll; }
    // Lean away along the blow, in local space.
    const ry = v.root.rotation.y, lz = v.dirX * Math.sin(ry) + v.dirZ * Math.cos(ry), lx = v.dirX * Math.cos(ry) - v.dirZ * Math.sin(ry);
    n.body.rotation.x = (e.def.id === 'puffspitter' ? n.body.userData.tip as number ?? 0 : pitch) + lz * v.tilt; n.body.rotation.z = roll - lx * v.tilt;
    n.body.position.y += lift;
    const f = 1 / Math.sqrt(sy);
    scale *= e.def.scale ?? 1;
    v.root.scale.set(f * wide * scale, sy * scale, f * wide * scale);
    v.fx.flash(e.def.id === 'fluffmite' ? (e.state === 'telegraph' ? 0.35 * smooth(0.8, 0.95, w) : 0) : clamp(v.flash + (e.state === 'telegraph' ? 0.22 * smooth(0.8, 0.95, w) : 0), 0, 1));
    const hot = e.burning ? 0.3 + 0.14 * Math.sin(now * 17) : 0;
    if (e.frozen) v.fx.tint(0.75, 1.15, 1.4, 0.75); else if (hot) v.fx.tint(1.5, 0.6, 0.2, hot); else v.fx.tint(0.6, 1, 1.4, e.chilled ? 0.45 : 0);
    if (this.eye && !e.def.elite) { // Nobody gets to be the whole screen: a body this close to the camera steps out of the picture. Its marker stays.
      const c = this.eye, p = this.sim.player.pos, dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz) || 1, k = ((x - c.x) * dx + (z - c.z) * dz) / l, off = Math.abs((x - c.x) * dz - (z - c.z) * dx) / l, m = v.hid ? 0.3 : 0;
      v.hid = k > -0.6 - m && k < Math.min(3.2, l - 1.2) + m && off < e.def.radius + 0.55 + m;
    } else v.hid = false;
    v.root.visible = !e.buried && !v.hid;
    if (e.buried) { this.props.mound(x, this.sim.terrain.heightAt(x, z), z, 0.62 + 0.5 * w + Math.sin(now * 38) * 0.05 * w); return; }
    if (e.frozen) this.props.ice(x, y, z, e.def.radius * 1.3 + 0.12, e.def.height * 1.12, v.root.rotation.y);
    if (e.def.id === 'fluffmite') this.soft.add(x, this.sim.terrain.heightAt(x, z) + 0.04, z, e.def.radius * 1.9 * scale / (e.def.scale ?? 1));
    else this.blobs.add(x, this.sim.terrain.heightAt(x, z) + 0.05, z, e.def.radius * 1.15 * scale / (e.def.scale ?? 1));
  }
}

/** Soft contact shadows for the whole crowd in one draw call. */
class Blobs {
  private readonly mesh: THREE.InstancedMesh; private i = 0; private readonly m = new THREE.Matrix4();
  constructor(scene: THREE.Scene, n: number, soft = false) {
    this.mesh = new THREE.InstancedMesh((soft ? new THREE.PlaneGeometry(2, 2) : new THREE.CircleGeometry(1, 18)).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft ? softDisc() : null, color: soft ? 0x14110e : 0x1a1030, transparent: true, opacity: soft ? 0.65 : 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), n);
    this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  begin() { this.i = 0; }
  add(x: number, y: number, z: number, r: number) { this.mesh.setMatrixAt(this.i++, this.m.makeScale(r, 1, r).setPosition(x, y, z)); }
  end() { this.mesh.count = this.i; this.mesh.instanceMatrix.needsUpdate = true; }
}

/** Ice around frozen enemies and the travelling mound over a buried one. */
class Extras {
  private readonly ices: THREE.InstancedMesh; private readonly mounds: THREE.InstancedMesh; private a = 0; private b = 0;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private static readonly UP = new THREE.Vector3(0, 1, 0);
  constructor(scene: THREE.Scene, n: number) {
    const g = new THREE.CylinderGeometry(0.72, 1, 1, 6).translate(0, 0.5, 0);
    this.ices = new THREE.InstancedMesh(g, new THREE.MeshPhongMaterial({ color: 0x9fe8ff, emissive: 0x2a6f9a, specular: 0xffffff, shininess: 90, flatShading: true, transparent: true, opacity: 0.5, depthWrite: false }), n);
    this.mounds = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 0.75, 9, 2).translate(0, 0.25, 0), new THREE.MeshLambertMaterial({ color: 0x8a6244, flatShading: true }), n);
    for (const o of [this.ices, this.mounds]) { o.frustumCulled = false; o.count = 0; scene.add(o); }
    this.ices.renderOrder = 5;
  }
  begin() { this.a = this.b = 0; }
  ice(x: number, y: number, z: number, r: number, h: number, yaw: number) { this.ices.setMatrixAt(this.a++, this.m.compose(this.p.set(x, y - 0.05, z), this.q.setFromAxisAngle(Extras.UP, yaw), this.s.set(r, h, r))); }
  mound(x: number, y: number, z: number, r: number) { this.mounds.setMatrixAt(this.b++, this.m.compose(this.p.set(x, y - 0.05, z), this.q.identity(), this.s.set(r, r, r))); }
  end() { this.ices.count = this.a; this.mounds.count = this.b; this.ices.instanceMatrix.needsUpdate = this.mounds.instanceMatrix.needsUpdate = true; }
}
