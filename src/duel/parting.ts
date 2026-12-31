import * as THREE from 'three';
import { Shape } from '../assets/shape';
import { lerp, smooth, v3 } from '../core/math';
import type { KeeperView } from './bodies';
import type { Duel, DuelEvent } from './duel';
import { beside, END, LIGHTS, PLACE, type Loose } from './ending';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** One wing of a plain night moth: a long fore wing over a round hind one, veined, and pale at the edge. */
function wing() {
  const line = (pts: [number, number][]) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.splineThru(pts.map(([x, y]) => new THREE.Vector2(x, y))); return new THREE.ShapeGeometry(s, 10); };
  const s = new Shape().add(line([[0.2, 0.19], [0.36, 0.2], [0.37, 0.12], [0.26, 0.0], [0.02, -0.03]]), 0xd8c294).add(line([[0.17, -0.0], [0.26, -0.09], [0.2, -0.2], [0.08, -0.19], [0, -0.05]]), 0xb08d62, { p: [0, 0, -0.004] });
  for (const [x, y, r] of [[0.25, 0.115, 0.03], [0.165, -0.1, 0.024]] as const) s.add(new THREE.CircleGeometry(r, 14), 0x5b4638, { p: [x, y, 0.004] }).add(new THREE.CircleGeometry(r * 0.45, 10), 0xfff6dc, { p: [x, y, 0.007] });
  for (const [w, x, y] of [[0.3, 0.19, 0.17], [0.2, 0.22, 0.065]] as const) s.box(0x7a5b42, w * 0.75, 0.008, 0.002, { p: [x, y, 0.004], r: [0, 0, 0.35] });
  return s.geometry().rotateX(-Math.PI / 2);
}

/** What is left when he goes: the moth, the lights that go with it, his hat and his coat. Drawn from the ending and never answering it. */
export class Parting {
  readonly root = new THREE.Group(); private readonly moth = new THREE.Group(); private readonly wings: THREE.Mesh[]; private readonly soul: THREE.Mesh; private readonly lights: THREE.InstancedMesh; private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly at = V(); private readonly was = V(); private readonly o = v3(); private readonly loose: Loose = { x: 0, y: 0, z: 0, tilt: 0, az: 0 }; private readonly trail: THREE.Vector3[] = Array.from({ length: 90 }, () => V()); private laid = 0;
  constructor(scene: THREE.Scene, private readonly duel: Duel, private readonly him: KeeperView, private readonly coat: THREE.Mesh) {
    const pale = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(0.92, 0.84, 0.7) }), g = wing(); this.wings = [1, -1].map((s) => { const w = new THREE.Mesh(g, pale); w.scale.x = s; this.moth.add(w); return w; });
    this.moth.add(new THREE.Mesh(new Shape().ball(0xe9dcbc, 0.04, { p: [0, 0, 0.05], s: [1, 0.9, 1.5] }, 12).ball(0xb79c74, 0.034, { p: [0, -0.005, -0.06], s: [0.9, 0.85, 2.4] }, 12).ball(0x2b1d22, 0.011, { p: [0.022, 0.012, 0.1] }, 8).ball(0x2b1d22, 0.011, { p: [-0.022, 0.012, 0.1] }, 8).tube(0x6e5a48, 0.004, 0.002, 0.13, { p: [0.035, 0.05, 0.14], r: [0.9, 0, -0.5] }, 5).tube(0x6e5a48, 0.004, 0.002, 0.13, { p: [-0.035, 0.05, 0.14], r: [0.9, 0, 0.5] }, 5).geometry(), pale));
    this.soul = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.6, 3.6, 2.0) })); this.soul.position.set(0, -0.13, 0); this.moth.add(this.soul); this.moth.scale.setScalar(0.85);
    this.lights = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.9, 2.1, 0.7) }), LIGHTS.length); this.lights.frustumCulled = false; this.root.add(this.moth, this.lights); for (const o of this.root.children) o.visible = false; scene.add(this.root);
  }
  handle(e: DuelEvent) { if (e.type === 'end' && e.what === 'moth') this.laid = 0; }
  update(k: number, time: number, calm: boolean) {
    const d = this.duel, E = d.ending, L = E ?? d.vigil; this.loose.roll = 0; this.him.left(L?.pole(this.loose, k) ? this.loose : null, !!L?.gone); this.moth.visible = this.lights.visible = false; if (!L) return; const f = L.f - 1 + k, P = PLACE.him;
    if (L.gone) {
      // The coat stands a moment on nothing, and then there is only cloth. The hat comes down last, rocking.
      const n = L.part === 'away' ? f - END.gone : 999, s = smooth(0, 34, n); this.coat.visible = true; this.coat.position.set(P.x, 0, P.z); this.coat.rotation.y = 0.3; this.coat.scale.set(lerp(0.8, 0.9, s), lerp(1.7, 0.5, s ** 0.7), lerp(0.8, 0.9, s));
      const h = Math.min(1, n / 52), rock = (1 - h) * Math.sin(n * 0.2); this.him.hat.position.set(P.x + rock * 0.3, lerp(1.18, 0.1, h * h * (3 - 2 * h)), P.z - 0.1 + rock * 0.1); this.him.hat.rotation.set(0.1 + rock * 0.22, 0.5, -0.12 + rock * 0.26);
    }
    if (!E) return; if (E.moth(this.o, k, d)) {
      this.was.copy(this.at); this.at.set(this.o.x, this.o.y, this.o.z); this.moth.visible = true; const sat = E.part === 'moth' && E.f > END.moth - 40, flap = sat ? 0.95 + 0.25 * Math.sin(time * 1.6) : 0.25 + 0.85 * Math.sin(time * (calm ? 13 : 19)); this.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * flap; });
      this.moth.position.copy(this.at); const dx = this.at.x - this.was.x, dz = this.at.z - this.was.z; if (sat) this.moth.rotation.set(-0.15, 0.2, 0); else if (Math.hypot(dx, dz) > 1e-4) { const y = Math.atan2(dx, dz); this.moth.rotation.set(-0.3, y, 0, 'YXZ'); }
      // What it carries is small, and only there once he is not.
      this.soul.visible = E.gone; this.soul.scale.setScalar(E.gone ? (E.part === 'away' ? smooth(END.gone, END.gone + 30, f) : 1) * (1 + (calm ? 0 : 0.08 * Math.sin(time * 5))) : 0.001);
      if (this.laid !== d.t) { if (!this.laid) this.trail.forEach((p) => p.copy(this.at)); this.laid = d.t; const p = this.trail.pop()!; p.copy(this.at); this.trail.unshift(p); }
    }
    if ((this.lights.visible = E.part === 'flight')) {
      let got = 0; LIGHTS.forEach((l, i) => { let r = 0.07; if (E.caught[i]) { const n = got++, p = this.trail[Math.min(89, 5 + n * 4)]!, a = time * 2.2 + n * 2.4; this.at.set(p.x + Math.sin(a) * 0.3, p.y + Math.cos(a * 0.8) * 0.24, p.z + Math.cos(a) * 0.3); r = 0.036; } else { beside(l.s, l.x, l.y, this.o); const late = Math.max(0, f / END.flight - l.s) * 30; this.at.set(this.o.x, this.o.y + Math.sin(time * 1.3 + i) * 0.1 - late, this.o.z); r *= 1.25 - Math.min(1, late * 0.2); } this.lights.setMatrixAt(i, this.m.compose(this.at, this.q.identity(), V(r, r * 1.35, r))); }); this.lights.instanceMatrix.needsUpdate = true; E.moth(this.o, k, d); this.at.set(this.o.x, this.o.y, this.o.z);
    }
  }
}
