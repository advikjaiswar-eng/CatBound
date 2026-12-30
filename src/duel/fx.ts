import * as THREE from 'three';
import { clamp, type V3 } from '../core/math';
import { Trail } from '../vfx/vfx';
import type { KeeperView, WickView } from './bodies';
import type { Duel, DuelEvent } from './duel';
import { KEEPER } from './keeper';
import { WICK } from './wick';

interface Bit { p: THREE.Vector3; v: THREE.Vector3; t: number; life: number; w: number; len: number; drop: number; drag: number }

/** Short strokes that fly off and are gone in a quarter of a second. Paint, not light. */
class Strokes {
  private readonly mesh: THREE.InstancedMesh; private readonly bits: Bit[] = []; private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly s = new THREE.Vector3(); private readonly d = new THREE.Vector3(); private readonly c = new THREE.Color(); private next = 0; private readonly up = new THREE.Vector3(0, 1, 0);
  constructor(scene: THREE.Scene, private readonly n = 160) {
    const g = new THREE.OctahedronGeometry(0.5, 0); this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff }), n); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) { this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 1, life: 1, w: 0, len: 0, drop: 0, drag: 0 }); this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.mesh.setColorAt(i, this.c); } scene.add(this.mesh);
  }
  add(at: V3, vx: number, vy: number, vz: number, life: number, w: number, len: number, color: number, drop = 9, drag = 3) { const i = this.next, b = this.bits[i]!; this.next = (i + 1) % this.n; b.p.set(at.x, at.y, at.z); b.v.set(vx, vy, vz); Object.assign(b, { t: 0, life, w, len, drop, drag }); this.mesh.setColorAt(i, this.c.set(color)); this.mesh.instanceColor!.needsUpdate = true; }
  update(dt: number) {
    this.bits.forEach((b, i) => {
      if (b.t >= b.life) { if (b.w) { b.w = 0; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); } return; }
      b.t += dt; b.v.y -= b.drop * dt; b.v.multiplyScalar(Math.exp(-b.drag * dt)); b.p.addScaledVector(b.v, dt); if (b.p.y < 0.02) { b.p.y = 0.02; b.v.y = Math.abs(b.v.y) * 0.3; }
      const k = clamp(1 - b.t / b.life, 0, 1), sp = b.v.length(); this.q.setFromUnitVectors(this.up, this.d.copy(b.v).divideScalar(sp || 1)); this.s.set(b.w * k, b.len * (0.35 + 0.65 * k) * clamp(sp * 0.18, 0.5, 1.5), b.w * k); this.mesh.setMatrixAt(i, this.m.compose(b.p, this.q, this.s));
    }); this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** A flat cut-out shape that faces the camera for a few frames where two things met. */
class Mark {
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private t = 1; private life = 1; private size = 1; private turn = 0; private stretch = 1;
  constructor(scene: THREE.Scene, points: [number, number][]) { const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))); this.mesh = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); this.mesh.renderOrder = 6; this.mesh.visible = false; scene.add(this.mesh); }
  show(at: V3, size: number, life: number, color: number, turn: number, stretch = 1) { this.mesh.position.set(at.x, at.y, at.z); this.mesh.material.color.set(color); this.size = size; this.life = life; this.t = 0; this.turn = turn; this.stretch = stretch; this.mesh.visible = true; }
  update(dt: number, cam: THREE.Camera) { if (!this.mesh.visible) return; const k = this.t / this.life; if (k >= 1) { this.mesh.visible = false; return; } this.t += dt; this.mesh.quaternion.copy(cam.quaternion); this.mesh.rotateZ(this.turn); const s = this.size * (0.75 + 0.25 * (1 - (1 - k) ** 3)); this.mesh.scale.set(s * this.stretch, s * (1 - k * k) , s); }
}
const star = (n: number, inner: number): [number, number][] => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * Math.PI * 2, r = i % 2 ? inner : i % 4 ? 0.62 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; });

export class Fx {
  private readonly strokes: Strokes; private readonly stars: Mark[]; private readonly slashes: Mark[]; private readonly wick: Trail; private readonly keeper: Trail; private i = 0; reduced = false; private readonly shapes: THREE.Group; private readonly swords: THREE.Mesh[];
  constructor(scene: THREE.Scene, private readonly duel: Duel, private readonly views: { wick: WickView; keeper: KeeperView }) {
    this.strokes = new Strokes(scene); this.stars = [0, 1].map(() => new Mark(scene, star(6, 0.2))); this.slashes = [0, 1, 2].map(() => new Mark(scene, [[-1, 0], [-0.2, 0.085], [1, 0], [0.1, -0.085]])); this.wick = new Trail(scene); this.keeper = new Trail(scene);
    const wire = (c: number) => new THREE.MeshBasicMaterial({ color: c, wireframe: true, depthTest: false, transparent: true, opacity: 0.6 }), post = (r: number, h: number, c: number) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14, 1, true), wire(c)); m.position.y = h / 2; m.renderOrder = 9; return m; };
    this.swords = [new THREE.Mesh(new THREE.CylinderGeometry(WICK.thick, WICK.thick, 1, 8), wire(0xff3b30)), new THREE.Mesh(new THREE.CylinderGeometry(KEEPER.thick, KEEPER.thick, 1, 8), wire(0xff3b30))]; for (const s of this.swords) s.renderOrder = 9;
    this.shapes = new THREE.Group(); this.shapes.add(post(WICK.radius, WICK.height, 0x1d6bff), post(KEEPER.radius, KEEPER.height, 0x1d6bff), ...this.swords); this.shapes.visible = false; scene.add(this.shapes);
  }
  set show(v: boolean) { this.shapes.visible = v; }
  private spray(at: V3, n: number, speed: number, dx: number, dz: number, colors: number[], life: number, w: number, len: number, spread = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 0.6, k = speed * (0.45 + Math.random() * 0.75), h = Math.hypot(1, u); this.strokes.add(at, (Math.cos(a) * spread / h) * k + dx * k, (u / h) * k * 0.9 + 0.6, (Math.sin(a) * spread / h) * k + dz * k, life * (0.6 + Math.random() * 0.7), w * (0.7 + Math.random() * 0.6), len, colors[i % colors.length]!); } }

  handle(e: DuelEvent) {
    const w = this.duel.wick, k = this.duel.keeper, fx = Math.sin(w.yaw), fz = Math.cos(w.yaw), side = this.duel.t % 2 ? 1 : -1;
    if (e.type === 'cut') {
      const big = e.heavy; this.views.keeper.flash = 0.7; this.slashes[this.i++ % 3]!.show(e.at, big ? 0.95 : 0.7, big ? 0.13 : 0.1, 0xfff6e0, big ? Math.PI / 2 + 0.15 : e.n ? 0.35 : -0.2);
      const dir = big ? 0 : e.n ? -1 : 1; this.spray(e.at, big ? 14 : 8, big ? 4.2 : 3.2, fz * dir * 0.7 + fx * 0.2, -fx * dir * 0.7 + fz * 0.2, [0x46553f, 0x6a6a45, 0xe9dcc0], 0.34, 0.035, 0.12, 0.6);
    } else if (e.type === 'blow') {
      if (e.ruling === 'perfect') { this.stars[this.i++ % 2]!.show(e.at, e.last ? 0.46 : 0.38, this.reduced ? 0.06 : 0.1, 0xfffbe8, Math.random() * 3); this.spray(e.at, e.last ? 26 : 18, e.last ? 8 : 6.5, (e.n % 2 ? -1 : 1) * fz * 0.5 - fx * 0.15, -(e.n % 2 ? -1 : 1) * fx * 0.5 - fz * 0.15, [0xfff2c2, 0xffd36b, 0xffa43a, 0xffffff], 0.26, 0.03, 0.2); }
      else if (e.ruling === 'guard') this.spray(e.at, 7, 3, Math.sin(k.yaw) * 0.6, Math.cos(k.yaw) * 0.6, [0xb7bdc9, 0x8d94a0], 0.2, 0.026, 0.1, 0.7);
      else if (e.ruling === 'hit') { this.views.wick.flash = this.reduced ? 0.3 : 0.9; this.slashes[this.i++ % 3]!.show(e.at, 0.55, 0.12, 0xff5d57, side * 0.6); this.spray(e.at, 10, 3.6, Math.sin(k.yaw) * 0.7, Math.cos(k.yaw) * 0.7, [0x5e6c9c, 0x2f9c8c, 0xf0822e], 0.4, 0.035, 0.1, 0.6); }
    } else if (e.type === 'floor') this.spray({ ...e.at, y: 0.06 }, 16, 2.6, 0, 0, [0xcdb58c, 0xb59c74, 0xe3cfa6], 0.4, 0.05, 0.06, 1.2);
    else if (e.type === 'dodge') this.spray({ x: w.x, y: 0.04, z: w.z }, 7, 1.6, 0, 0, [0xcdb58c, 0xe3cfa6], 0.3, 0.045, 0.05, 1);
  }
  update(dt: number, cam: THREE.Camera) {
    const d = this.duel, w = d.wick, k = d.keeper; this.strokes.update(dt); for (const m of [...this.stars, ...this.slashes]) m.update(dt, cam);
    const on = w.state === 'attack' && w.f >= w.move.on[0] - 1 && w.f <= w.move.on[1] + 2 || w.state === 'deflect' && w.f <= 4; this.wick.update(dt, on, this.views.wick.tip, this.views.wick.base, w.state === 'attack' && w.n === 2 ? 0xf6e2b4 : 0xdcebe8, 0.62);
    const f = k.f - k.lag, hot = k.state === 'attack' && k.attack.blows.some((b) => f >= b.f - 5 && f <= b.f + 4); this.keeper.update(dt, hot, this.views.keeper.tip, this.views.keeper.base, 0x9aa3b5, 1);
    if (this.shapes.visible) {
      const put = (o: THREE.Object3D, v: { root: THREE.Object3D }) => { o.position.x = v.root.position.x; o.position.z = v.root.position.z; }; put(this.shapes.children[0]!, this.views.wick); put(this.shapes.children[1]!, this.views.keeper);
      const live = [w.striking, k.state === 'attack' && k.attack.blows.some((b) => k.f >= b.f && k.f < b.f + k.attack.on)]; [this.views.wick, this.views.keeper].forEach((v, i) => { const s = this.swords[i]!, a = v.tip, part = i ? KEEPER.blade : WICK.blade, len = part[1] - part[0], q = new THREE.Vector3().copy(v.dir).applyQuaternion(v.root.quaternion); s.visible = live[i]!; s.scale.y = len; s.position.copy(a).addScaledVector(q, -len / 2); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q); });
    }
  }
}
