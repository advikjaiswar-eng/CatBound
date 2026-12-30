import * as THREE from 'three';
import { craft, LAYER } from '../assets/craft';
import { Shape } from '../assets/shape';
import { angleDelta, clamp, damp, lerp, yawOf } from '../core/math';
import type { Duel } from './duel';

/** A bare yard at noon. Nothing in it is worth looking at except the other fighter. */
export function room(scene: THREE.Scene) {
  scene.background = new THREE.Color(0x9fd3f5); scene.fog = new THREE.Fog(0xc3e6f2, 26, 90);
  const sun = new THREE.DirectionalLight(0xfff2d0, 3.1), hemi = new THREE.HemisphereLight(0xcbe9ff, 0x96a86a, 1.6); sun.position.set(7, 15, -6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; const c = sun.shadow.camera; c.left = c.bottom = -11; c.right = c.top = 11; c.far = 40; scene.add(sun, sun.target, hemi);
  const lay = (g: THREE.BufferGeometry, color: number, layer: number, y: number, relief = 1) => { const m = new THREE.Mesh(g, craft({ surf: [layer, 0.95, 0, relief], color, world: true })); m.receiveShadow = true; m.position.y = y; scene.add(m); return m; };
  lay(new THREE.CircleGeometry(80, 48).rotateX(-Math.PI / 2), 0x86b556, LAYER.soil, -0.06); lay(new THREE.CircleGeometry(9.2, 72).rotateX(-Math.PI / 2), 0xd8bd8c, LAYER.soil, 0);
  // Pale rings two metres apart, so distance can be read.
  for (const r of [2, 4, 6, 8]) { const m = lay(new THREE.RingGeometry(r - 0.025, r + 0.025, 96).rotateX(-Math.PI / 2), 0xf0dcb2, LAYER.soil, 0.006, 0.5); m.castShadow = false; }
  const wall = new Shape(), N = 54; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, j = Math.sin(i * 12.9) * 0.5 + 0.5, h = 0.42 + j * 0.16; wall.add(new THREE.BoxGeometry(1.02 + j * 0.1, h, 0.42), [0xa9a29a, 0xb8b0a4, 0x9a958f][i % 3]!, { p: [Math.sin(a) * 9.45, h / 2 - 0.03, Math.cos(a) * 9.45], r: [0, a, (j - 0.5) * 0.05] }); }
  const w = new THREE.Mesh(wall.geometry(), craft({ surf: [LAYER.rock, 0.92, 0, 1] })); w.castShadow = w.receiveShadow = true; scene.add(w);
  const hills = new Shape(); for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2 + 0.3, r = 48 + (i % 3) * 7; hills.ball([0x86a86a, 0x93b273, 0x7d9f72][i % 3]!, 13 + (i % 4) * 3, { p: [Math.sin(a) * r, -5, Math.cos(a) * r], s: [1.7, 0.75, 1] }, 20); } scene.add(new THREE.Mesh(hills.geometry(), craft({ surf: [LAYER.soil, 1, 0, 0.6] })));
  return { sun };
}

/** Behind the cat, looking at the man. It runs on real time and never stops for a blow. */
export class Eye {
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 160); yaw = 0; pitch = 0.22; shakeScale = 1; private readonly at = new THREE.Vector3(0, 1, -1); private far = 4.6; private jolt = 0; private jx = 0; private jy = 0; readonly side = -0.24; private readonly want = new THREE.Vector3();
  /** A shove, in metres. Light hits get almost nothing. */ kick(m: number, dx = 0, dy = -1) { if (m >= this.jolt) { this.jolt = m; this.jx = dx; this.jy = dy; } }
  snap(d: Duel) { this.yaw = yawOf(d.keeper.x - d.wick.x, d.keeper.z - d.wick.z) - this.side; this.update(0, d, d.wick, d.keeper, 0, 0, 1); }
  update(dt: number, d: Duel, w: { x: number; z: number }, k: { x: number; z: number }, lx: number, ly: number, force = 0) {
    const gap = Math.hypot(k.x - w.x, k.z - w.z), lock = d.wick.lock && d.keeper.standing; this.pitch = clamp(this.pitch + ly, 0.06, 0.95);
    if (lock) { const to = yawOf(k.x - w.x, k.z - w.z), rate = 6.5 * clamp((gap - 0.6) / 1.6, 0.25, 1); this.yaw += angleDelta(this.yaw, to - this.side) * (force || damp(rate, dt)); this.pitch += (0.22 - this.pitch) * damp(2, dt); } else this.yaw -= lx;
    const m = lock ? 0.42 : 0; this.want.set(lerp(w.x, k.x, m), lock ? 1.22 : 0.95, lerp(w.z, k.z, m)); this.at.lerp(this.want, force || damp(11, dt)); this.far += ((lock ? 3.6 + gap * 0.42 : 4.4) - this.far) * (force || damp(4, dt));
    const cp = Math.cos(this.pitch), c = this.camera; c.position.set(this.at.x - Math.sin(this.yaw) * cp * this.far, Math.max(0.25, this.at.y + Math.sin(this.pitch) * this.far), this.at.z - Math.cos(this.yaw) * cp * this.far); c.lookAt(this.at);
    this.jolt *= Math.exp(-dt * 16); if (this.jolt > 0.0005) { const j = this.jolt * this.shakeScale; c.translateX(this.jx * j); c.translateY(this.jy * j); }
  }
}
