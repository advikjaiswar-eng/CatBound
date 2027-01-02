import * as THREE from 'three';
import { ART } from '../data/mastery';
import { clamp, lerp, TAU } from '../core/math';
import type { Sim } from '../core/sim';

const MARBLES = 110, GLASS = [0x4fc3f7, 0xff6f91, 0x9be564, 0xffe066, 0xc58cff, 0xf6f6ff], WOOL = 0xd94a68, COPPER = 0xd98a52;
interface Bits { add(o: { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; life: number; size: number; end?: number; color: number; glow?: number; drag?: number; grav?: number; stretch?: number }): void }

/** Loose ones, out of somebody's floor. */ export const STONES = [0x9a8c86, 0x857a80, 0xb3a497, 0x766c74];
const P = new THREE.Vector3(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
/** Things the five old ones throw, roll and breathe, and the sparks the staff leaves lying about. Reads the fight and changes nothing in it. */
export class Antics {
  /** A cut with nobody holding it. */ private readonly cuts: THREE.InstancedMesh; /** What the floor is now. */ private readonly stones: THREE.InstancedMesh; private hum = 0;
  private readonly marbles: THREE.InstancedMesh; private readonly sparks: THREE.InstancedMesh; private readonly lid: THREE.Group; private readonly wool: THREE.Mesh; private readonly m = new THREE.Matrix4(); private readonly c = new THREE.Color();
  private wind = 0; private pullT = 0; private puller = -1; private wick = false; private lidT = 0;
  constructor(scene: THREE.Scene, private readonly sim: Sim, private readonly parts: Bits) {
    this.marbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 2), new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.1 }), MARBLES); for (let i = 0; i < MARBLES; i++) this.marbles.setColorAt(i, this.c.set(GLASS[i % GLASS.length]!));
    this.sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.17), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.4, 1.6) }), 20);
    const arc = new THREE.Shape(); arc.absarc(0, 0, 1, 0.35, Math.PI - 0.35, false); arc.absarc(0, -0.5, 1.08, Math.PI - 0.72, 0.72, true); // Fat in the middle, sharp at both ends.
    this.cuts = new THREE.InstancedMesh(new THREE.ShapeGeometry(arc, 14).translate(0, -0.7, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }), 12); for (let i = 0; i < 12; i++) this.cuts.setColorAt(i, this.c.set(0xffffff));
    this.stones = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.2, 0.36), new THREE.MeshLambertMaterial({ color: 0xffffff }), 44); for (let i = 0; i < 44; i++) this.stones.setColorAt(i, this.c.set(STONES[i % STONES.length]!)); this.stones.castShadow = true;
    for (const q of [this.marbles, this.sparks, this.cuts, this.stones]) { q.frustumCulled = false; q.count = 0; scene.add(q); }
    const metal = new THREE.MeshStandardMaterial({ color: COPPER, roughness: 0.35, metalness: 0.45 }), plate = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.16, 28), metal), dome = new THREE.Mesh(new THREE.SphereGeometry(0.72, 24, 10, 0, TAU, 0, Math.PI / 2).scale(1, 0.38, 1), metal), knob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), new THREE.MeshStandardMaterial({ color: 0x4a3340, roughness: 0.6 })); dome.position.y = 0.06; knob.position.y = 0.4;
    this.lid = new THREE.Group(); this.lid.add(plate, dome, knob); this.lid.visible = false; this.lid.traverse((o) => { o.castShadow = true; });
    this.wool = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 7).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshLambertMaterial({ color: WOOL, emissive: WOOL, emissiveIntensity: 0.25 })); this.wool.visible = false; scene.add(this.lid, this.wool);
  }
  /** The wool has gone tight, and somebody is on the end of it. */
  tight(wick: boolean, owner: number) { this.pullT = 0.3; this.wick = wick; this.puller = owner; }
  private line(ax: number, ay: number, az: number, bx: number, by: number, bz: number) { const w = this.wool; w.visible = true; w.position.set(ax, ay, az); w.lookAt(bx, by, bz); w.scale.set(1, 1, Math.max(0.01, Math.hypot(bx - ax, by - ay, bz - az))); }
  update(dt: number, time: number) {
    const sim = this.sim, h = sim.player.pos, ground = (x: number, z: number) => sim.terrain.heightAt(x, z); let n = 0; this.wool.visible = false; let lid = false;
    for (const t of sim.telegraphs.pool) {
      if (!t.active) continue;
      if (t.prop === 'marble' && t.left < 0.16) { // One ring of them, crossing its own strip of ground.
        const k = clamp(1 - t.left / 0.15, 0, 1), r = t.back ? lerp(t.radius, t.inner, k) : lerp(t.inner, t.radius, k), c = Math.min(MARBLES - n, Math.round(8 + r * 3.4));
        for (let i = 0; i < c; i++) { const a = (i / c) * TAU + Math.sin(i * 12.9) * 0.12, q = Math.max(0.2, r + Math.sin(i * 7.3) * 0.35), x = t.pos.x + Math.sin(a) * q, z = t.pos.z + Math.cos(a) * q; this.marbles.setMatrixAt(n++, this.m.makeScale(1 + 0.35 * Math.sin(i * 3.1), 1 + 0.35 * Math.sin(i * 3.1), 1 + 0.35 * Math.sin(i * 3.1)).setPosition(x, ground(x, z) + 0.2 + 0.22 * Math.abs(Math.sin(q * 2.2 + i)), z)); }
      } else if (t.prop === 'lid') {
        const sn = Math.sin(t.yaw), cs = Math.cos(t.yaw), far = clamp((h.x - t.pos.x) * sn + (h.z - t.pos.z) * cs, 1.5, t.length); let d = -1;
        if (!t.back && t.left < 0.3) d = far * (1 - t.left / 0.3); // Out. It reaches him exactly when it counts.
        else if (t.back && sim.enemies[t.owner]) { const out = t.duration - t.left, first = sim.telegraphs.pool.some((o) => o.active && o.prop === 'lid' && !o.back && o.owner === t.owner); if (!first && out > 0) d = t.left < 0.36 ? far * (1 - t.left / 0.36) : 0; }
        if (d < 0) continue; const x = t.pos.x + sn * d, z = t.pos.z + cs * d; lid = true; this.lidT += dt * 22; this.lid.position.set(x, ground(x, z) + 0.95, z); this.lid.rotation.set(0.25 * Math.sin(this.lidT * 0.5), this.lidT, 0.2);
        if (dt > 0) this.parts.add({ x, y: this.lid.position.y, z, life: 0.25, size: 0.16, color: 0xffd9a8, glow: 1.1 });
      } else if (t.prop === 'hook' && t.left < 0.22) {
        const sn = Math.sin(t.yaw), cs = Math.cos(t.yaw), d = clamp((h.x - t.pos.x) * sn + (h.z - t.pos.z) * cs, 1.5, t.length) * (1 - t.left / 0.22); this.line(t.from.x, t.from.y, t.from.z, t.pos.x + sn * d, h.y + 0.7, t.pos.z + cs * d);
      }
      if (t.pull && t.tone === 'danger') { // The ground goes to the middle, and everything loose goes with it.
        this.wind += dt; while (this.wind > 0.02) { this.wind -= 0.02; const a = Math.random() * TAU, r = 3 + Math.random() * 8, x = t.pos.x + Math.sin(a) * r, z = t.pos.z + Math.cos(a) * r; this.parts.add({ x, y: ground(x, z) + 0.12, z, vx: -Math.sin(a) * r * 1.3, vz: -Math.cos(a) * r * 1.3, life: 0.6, size: 0.13, end: 0.05, color: 0xf0d79a, stretch: 0.3 }); }
      }
    }
    if ((this.pullT -= dt) > 0) { const e = sim.enemies[this.puller]; if (e?.active) this.line(e.pos.x, e.pos.y + e.def.height * 0.6, e.pos.z, h.x, h.y + 0.7, h.z); void this.wick; }
    this.marbles.count = n; if (n) this.marbles.instanceMatrix.needsUpdate = true; this.lid.visible = lid;
    let k = 0; for (const q of sim.combat.parked) { const s = Math.min(1, q.t * 2) * (q.t < 3 ? 0.75 + 0.25 * Math.sin(time * 14) : 1); this.sparks.setMatrixAt(k++, this.m.makeRotationY(time * 2.2 + k).scale(new THREE.Vector3(s, s * 1.5, s)).setPosition(q.x, q.y + 0.1 * Math.sin(time * 3 + k), q.z)); if (k >= 8) break; }
    // The ones going round him, and the one that was told to wait.
    const r = sim.combat.ring; if (r.t > 0) for (let i = 0; i < r.n && k < 18; i++) { const a = r.turn + (i / r.n) * TAU, s = Math.min(1, r.t * 2) * 1.15, x = h.x + Math.sin(a) * ART.ring.out, z = h.z + Math.cos(a) * ART.ring.out; this.sparks.setMatrixAt(k++, this.m.makeRotationY(a).scale(new THREE.Vector3(s, s * 1.5, s)).setPosition(x, h.y + 0.75, z)); if (dt > 0) this.parts.add({ x, y: h.y + 0.75, z, life: 0.2, size: 0.09, color: 0x7fe0ff, glow: 1.2 }); }
    let b = 0; this.hum += dt; const puff = this.hum > 0.03; if (puff) this.hum = 0;
    for (const g of sim.combat.grounds) if (g.what === 'hum' && k < 20) { const s = 2 + 0.35 * Math.sin(time * 16); this.sparks.setMatrixAt(k++, this.m.makeRotationY(time * 5).scale(new THREE.Vector3(s, s, s)).setPosition(g.x, g.y + 0.9, g.z)); if (puff) for (let i = 0; i < 3; i++) { const a = Math.random() * TAU; this.parts.add({ x: g.x + Math.sin(a) * g.r, y: ground(g.x + Math.sin(a) * g.r, g.z + Math.cos(a) * g.r) + 0.15, z: g.z + Math.cos(a) * g.r, vx: Math.cos(a) * 3, vz: -Math.sin(a) * 3, life: 0.45, size: 0.11, color: 0x7fe0ff, glow: 1.2 }); } }
      else if (g.what === 'cobbles') for (let i = 0; i < 22 && b < 44; i++) { const a = i * 2.4, q = g.r * Math.sqrt((i + 0.5) / 22), x = g.x + Math.sin(a) * q, z = g.z + Math.cos(a) * q, s = Math.min(1, (g.left - 1 + g.t) * 2.5), j = Math.sin(time * 21 + i * 1.7); this.m.compose(P.set(x, ground(x, z) + 0.04 + 0.05 * Math.max(0, j), z), Q.setFromEuler(E.set(0.35 * Math.sin(i * 5.1) + 0.06 * j, i * 1.9, 0.35 * Math.cos(i * 3.3))), V.setScalar(Math.max(0.01, s) * (0.8 + 0.5 * Math.abs(Math.sin(i * 7.7))))); this.stones.setMatrixAt(b++, this.m); }
    this.stones.count = b; if (b) this.stones.instanceMatrix.needsUpdate = true;
    let c = 0; for (const s of sim.combat.shots) if (s.active && s.def.blade && c < 12) { const w = s.def.radius * 1.35; this.m.makeRotationY(s.yaw).scale(V.set(w, 1, w)).setPosition(s.pos.x, s.pos.y, s.pos.z); this.cuts.setMatrixAt(c, this.m); this.cuts.setColorAt(c++, this.c.set(s.def.radius < 0.8 ? 0xffe28a : 0xdaf0ff)); }
    this.cuts.count = c; if (c) { this.cuts.instanceMatrix.needsUpdate = true; this.cuts.instanceColor!.needsUpdate = true; }
    this.sparks.count = k; if (k) this.sparks.instanceMatrix.needsUpdate = true;
  }
}
