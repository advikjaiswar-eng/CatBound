import * as THREE from 'three';
import { clamp, lerp, TAU } from '../core/math';
import type { Sim } from '../core/sim';

const MARBLES = 110, GLASS = [0x4fc3f7, 0xff6f91, 0x9be564, 0xffe066, 0xc58cff, 0xf6f6ff], WOOL = 0xd94a68, COPPER = 0xd98a52;
interface Bits { add(o: { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; life: number; size: number; end?: number; color: number; glow?: number; drag?: number; grav?: number; stretch?: number }): void }

/** Things the five old ones throw, roll and breathe, and the sparks the staff leaves lying about. Reads the fight and changes nothing in it. */
export class Antics {
  private readonly marbles: THREE.InstancedMesh; private readonly sparks: THREE.InstancedMesh; private readonly lid: THREE.Group; private readonly wool: THREE.Mesh; private readonly m = new THREE.Matrix4(); private readonly c = new THREE.Color();
  private wind = 0; private pullT = 0; private puller = -1; private wick = false; private lidT = 0;
  constructor(scene: THREE.Scene, private readonly sim: Sim, private readonly parts: Bits) {
    this.marbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 2), new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.1 }), MARBLES); for (let i = 0; i < MARBLES; i++) this.marbles.setColorAt(i, this.c.set(GLASS[i % GLASS.length]!));
    this.sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.17), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.4, 1.6) }), 8);
    for (const q of [this.marbles, this.sparks]) { q.frustumCulled = false; q.count = 0; scene.add(q); }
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
    this.sparks.count = k; if (k) this.sparks.instanceMatrix.needsUpdate = true;
  }
}
