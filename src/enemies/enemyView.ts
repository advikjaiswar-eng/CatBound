import * as THREE from 'three';
import { assets, node } from '../assets/registry';
import { personalise } from '../assets/materials';
import { AI } from '../data/tuning';
import type { EnemyId } from '../data/enemies';
import { clamp, lerp, lerpAngle, smooth } from '../core/math';
import type { Sim } from '../core/sim';
import type { SimEvent } from '../core/events';
import type { Enemy } from './enemy';

const PARTS = ['body', 'head', 'footL', 'footR', 'footBL', 'footBR', 'wingL', 'wingR', 'lid', 'bulb'] as const;

class View {
  readonly root = new THREE.Group();
  readonly n: Record<(typeof PARTS)[number], THREE.Object3D>;
  private readonly rest = new Map<THREE.Object3D, THREE.Vector3>();
  readonly fx: ReturnType<typeof personalise>;
  owner: Enemy | null = null; generation = -1;
  flash = 0; sq = 0; sqV = 0; phase = Math.random() * 9; tilt = 0; dirX = 0; dirZ = 0; spawnT = 0;

  constructor(readonly type: EnemyId, scene: THREE.Scene) {
    const m = assets.create(type);
    this.fx = personalise(m, true);
    this.n = Object.fromEntries(PARTS.map((k) => [k, node(m, k)])) as typeof this.n;
    for (const o of Object.values(this.n)) this.rest.set(o, o.position.clone());
    this.root.add(m); scene.add(this.root);
  }
  home(o: THREE.Object3D) { return this.rest.get(o)!; }
}

/** Pooled per type; a view is lent to a live enemy and returned on death. */
export class EnemyViews {
  private readonly pool: View[] = [];
  private readonly byIndex: (View | null)[];

  constructor(private readonly sim: Sim, private readonly scene: THREE.Scene, private readonly blobs = new Blobs(scene, sim.enemies.length)) {
    this.byIndex = sim.enemies.map(() => null);
  }

  /** Build one of each model up front so the first fight does not hitch. */
  warm(counts: Record<EnemyId, number>) {
    for (const [t, c] of Object.entries(counts) as [EnemyId, number][]) for (let i = 0; i < c; i++) { const v = new View(t, this.scene); v.root.visible = false; this.pool.push(v); }
  }

  handle(e: SimEvent) {
    if (!('enemy' in e)) return;
    const v = this.byIndex[e.enemy];
    if (!v) return;
    if (e.type === 'hit') { v.flash = 1; v.sqV -= e.crit || e.heavy ? 11 : 7; v.dirX = e.dx; v.dirZ = e.dz; v.tilt = e.heavy ? 0.6 : 0.35; }
    else if (e.type === 'blocked') { v.flash = 0.35; v.sqV -= 2.5; }
    else if (e.type === 'alert') v.sqV += 7;
  }

  update(dt: number, realDt: number, time: number, alpha: number, frozen: boolean) {
    this.blobs.begin();
    for (const e of this.sim.enemies) {
      let v = this.byIndex[e.index] ?? null;
      if (v && (!e.active || v.generation !== e.generation)) { v.owner = null; v.root.visible = false; this.byIndex[e.index] = v = null; }
      if (!e.active) continue;
      if (!v) {
        v = this.pool.find((q) => !q.owner && q.type === e.def.id) ?? null;
        if (!v) { v = new View(e.def.id, this.scene); this.pool.push(v); }
        v.owner = e; v.generation = e.generation; v.root.visible = true; v.flash = v.sq = v.sqV = v.tilt = v.spawnT = 0;
        this.byIndex[e.index] = v;
      }
      this.pose(v, e, dt, realDt, time, alpha, frozen);
    }
    this.blobs.end();
  }

  private pose(v: View, e: Enemy, dt: number, realDt: number, time: number, alpha: number, frozen: boolean) {
    const n = v.n, h = Math.min(realDt, 1 / 30);
    v.sqV += (-240 * v.sq - 15 * v.sqV) * h; v.sq = clamp(v.sq + v.sqV * h, -0.45, 0.45);
    v.flash = Math.max(0, v.flash - realDt * (frozen ? 2 : 9));
    v.tilt *= Math.exp(-8 * dt); v.spawnT += dt;
    const x = lerp(e.prev.x, e.pos.x, alpha), y = lerp(e.prev.y, e.pos.y, alpha), z = lerp(e.prev.z, e.pos.z, alpha);
    const speed = Math.hypot(e.vel.x, e.vel.z);
    v.phase += dt * (3 + speed * 2.2);
    const ph = v.phase, w = e.windup, run = clamp(speed / e.def.speed, 0, 1);

    // Struck enemies shiver during hit-stop.
    const j = frozen && v.flash > 0.3 ? 0.05 : 0;
    v.root.position.set(x + Math.sin(time * 190) * j, y, z + Math.cos(time * 170) * j);
    v.root.rotation.y = lerpAngle(e.prevYaw, e.yaw, alpha);
    let sy = 1 + v.sq, wide = 1, lift = 0, pitch = 0, roll = 0;

    // Windup coils back; the strike snaps through on the last 14% so it lands with the marker.
    const coil = smooth(0, 0.55, w) * (1 - smooth(0.86, 1, w)), snap = e.state === 'attack' ? 1 - smooth(0.06, AI.followThrough, e.stateT) : smooth(0.86, 1, w);
    for (const o of Object.values(n)) o.position.copy(v.home(o));
    switch (e.def.id) {
      case 'fluffmite': {
        const hop = Math.abs(Math.sin(ph)) * 0.22 * run;
        lift = hop + Math.sin(time * 3 + ph) * 0.015; sy *= 1 + (hop - 0.08) * 0.4 * run;
        pitch = -0.55 * coil + 0.75 * snap; lift += 0.35 * coil + 0.1 * snap; sy *= 1 - 0.14 * coil + 0.12 * snap;
        n.body.position.z += -0.2 * coil + 0.85 * snap;
        n.footL.position.y += lift * 0.7; n.footR.position.y += lift * 0.7;
        n.footL.position.z += Math.sin(ph) * 0.14 * run; n.footR.position.z -= Math.sin(ph) * 0.14 * run;
        break;
      }
      case 'dartmoth': {
        const flap = Math.sin(time * (26 + 26 * coil)) * (0.75 - 0.55 * snap);
        n.wingL.rotation.z = flap + 0.25; n.wingR.rotation.z = -flap - 0.25;
        n.wingL.rotation.y = 0.9 * snap; n.wingR.rotation.y = -0.9 * snap;
        lift = Math.sin(time * 4 + ph * 0.3) * 0.09 + 0.25 * coil - 0.35 * snap;
        pitch = 0.18 * run + 0.35 * coil + 0.05; n.body.position.z -= 0.45 * coil;
        roll = Math.sin(time * 2.3) * 0.08;
        break;
      }
      case 'puffspitter': {
        lift = Math.abs(Math.sin(ph * 1.2)) * 0.09 * run; roll = Math.sin(ph * 1.2) * 0.12 * run;
        // The shot leaves at the start of the telegraph: puff, then recover while it flies.
        const puff = e.state === 'telegraph' ? Math.exp(-w * 7) : 0;
        n.body.scale.set(1 + 0.38 * puff, 1 - 0.22 * puff + Math.sin(time * 3) * 0.02, 1 + 0.38 * puff); n.body.rotation.x = -0.45 * puff + Math.sin(time * 1.7) * 0.05;
        break;
      }
      case 'kettleback': {
        const st = Math.sin(ph * 1.1);
        lift = Math.abs(st) * 0.05 * run; roll = st * 0.07 * run;
        for (const [o, s] of [[n.footL, 1], [n.footR, -1], [n.footBL, -1], [n.footBR, 1]] as const) { o.position.z += st * s * 0.18 * run; o.position.y += Math.max(0, st * s) * 0.12 * run; }
        pitch = -0.6 * coil + 0.3 * snap; lift += 0.75 * coil; wide = 1 + 0.16 * snap; sy *= 1 - 0.22 * snap;
        n.lid.visible = e.shielded; n.lid.position.y += Math.sin(time * 2) * 0.03 + lift * 0.6; n.lid.position.z += e.state === 'telegraph' ? -0.15 : 0;
        n.head.position.z -= e.shielded ? 0.12 : 0;
        break;
      }
    }
    if (e.state === 'stagger') { roll = Math.sin(time * 13) * 0.2; pitch = 0.18; lift = 0; sy *= 0.9; }
    else if (e.state === 'alert') { lift += Math.sin(clamp(e.stateT / 0.3, 0, 1) * Math.PI) * 0.4; }
    let scale = smooth(0, 0.25, v.spawnT);
    if (e.state === 'dead') {
      const k = e.stateT / AI.deathTime;
      scale = k < 0.35 ? 1 + k * 0.9 : Math.max(0.001, 1.3 * (1 - (k - 0.35) / 0.65)); v.flash = Math.max(v.flash, 0.6 * k); pitch -= k * 1.6; lift += k * 0.9;
    }
    // Lean away along the blow, in local space.
    const ry = v.root.rotation.y, lz = v.dirX * Math.sin(ry) + v.dirZ * Math.cos(ry), lx = v.dirX * Math.cos(ry) - v.dirZ * Math.sin(ry);
    n.body.rotation.x = (e.def.id === 'puffspitter' ? n.body.rotation.x : pitch) + lz * v.tilt; n.body.rotation.z = roll - lx * v.tilt;
    n.body.position.y += lift;
    const f = 1 / Math.sqrt(sy);
    v.root.scale.set(f * wide * scale, sy * scale, f * wide * scale);
    v.fx.flash(clamp(v.flash + (e.state === 'telegraph' ? 0.22 * smooth(0.8, 0.95, w) : 0), 0, 1));
    this.blobs.add(x, this.sim.terrain.heightAt(x, z) + 0.05, z, e.def.radius * 1.15 * scale);
  }
}

/** Soft contact shadows for the whole crowd in one draw call. */
class Blobs {
  private readonly mesh: THREE.InstancedMesh; private i = 0; private readonly m = new THREE.Matrix4();
  constructor(scene: THREE.Scene, n: number) {
    this.mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a1030, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), n);
    this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  begin() { this.i = 0; }
  add(x: number, y: number, z: number, r: number) { this.mesh.setMatrixAt(this.i++, this.m.makeScale(r, 1, r).setPosition(x, y, z)); }
  end() { this.mesh.count = this.i; this.mesh.instanceMatrix.needsUpdate = true; }
}
