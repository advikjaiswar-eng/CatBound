import * as THREE from 'three';
import { smooth } from '../core/math';

const N = 70;
/** Wind you can see: thin torn streaks, faint while it is only coming and hard when it is here. */
export class Blow {
  readonly mesh: THREE.InstancedMesh; private readonly s = Array.from({ length: N }, (_, i) => ({ a: (i * 0.618) % 1, b: (i * 0.381) % 1, c: (i * 0.247) % 1, v: 0.7 + ((i * 0.53) % 1) * 0.6 }));
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly k = new THREE.Vector3(); private readonly x = new THREE.Vector3(); private readonly y = new THREE.Vector3(); private readonly z = new THREE.Vector3(); private t = 0;
  constructor(scene: THREE.Scene) {
    const g = new THREE.PlaneGeometry(1, 1), mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vU; uniform float uK; void main(){ float e = 1.0 - abs(vU.y * 2.0 - 1.0); gl_FragColor = vec4(1.0, 0.95, 0.92, uK * e * smoothstep(0.0, 0.55, vU.x) * (1.0 - smoothstep(0.9, 1.0, vU.x))); }' });
    this.mesh = new THREE.InstancedMesh(g, mat, N); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  /** `along` is which way it blows. `warn` and `blow` are 0 to 1. */
  update(dt: number, at: THREE.Vector3, along: THREE.Vector3, camera: THREE.Camera, warn: number, blow: number) {
    const k = Math.max(warn * 0.4, blow); this.mesh.visible = k > 0.01; if (!this.mesh.visible) return; this.t += dt * (7 + 19 * blow);
    (this.mesh.material as THREE.ShaderMaterial).uniforms.uK!.value = 0.13 + 0.3 * k; this.x.copy(along).normalize(); const n = Math.round(N * (0.25 + 0.75 * smooth(0, 1, k)));
    this.s.forEach((s, i) => {
      const run = ((s.a * 26 + this.t * s.v) % 26) - 13, wide = (s.b - 0.5) * 9; this.p.copy(at).addScaledVector(this.x, run); this.p.y += wide + 0.35 * Math.sin(run * 0.6 + i); this.z.copy(camera.position).sub(this.p); const gap = this.z.length(); this.z.normalize(); this.p.addScaledVector(this.z, Math.min(0.6 + s.c * 4.5, gap * 0.5));
      this.y.crossVectors(this.z, this.x).normalize(); this.z.crossVectors(this.x, this.y); this.q.setFromRotationMatrix(this.m.makeBasis(this.x, this.y, this.z)); this.k.set(i < n ? 0.8 + 1.9 * k * s.v : 0, 0.02 + 0.03 * s.c, 1); this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.k));
    }); this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const M = 90;
/** Drops, dust and chips: a small pool of bits that fly up and come down. */
export class Bits {
  readonly mesh: THREE.InstancedMesh; private readonly b = Array.from({ length: M }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 9, life: 1, s: 0.05, g: 9 })); private i = 0; private readonly m = new THREE.Matrix4(); private readonly c = new THREE.Color();
  constructor(scene: THREE.Scene) { this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), M); this.mesh.frustumCulled = false; this.mesh.setColorAt(0, this.c.set(0xffffff)); scene.add(this.mesh); for (let i = 0; i < M; i++) this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); }
  burst(at: THREE.Vector3, n: number, color: number, speed: number, size: number, up = 1, fall = 9) { for (let k = 0; k < n; k++) { const o = this.b[this.i]!, a = Math.random() * 6.28, r = speed * (0.35 + Math.random() * 0.75); Object.assign(o, { x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * r, vz: Math.sin(a) * r, vy: speed * up * (0.5 + Math.random() * 0.8), t: 0, life: 0.45 + Math.random() * 0.5, s: size * (0.5 + Math.random()), g: fall }); this.mesh.setColorAt(this.i, this.c.set(color).multiplyScalar(0.82 + Math.random() * 0.3)); this.i = (this.i + 1) % M; } if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  update(dt: number) { let live = false; this.b.forEach((o, i) => { if (o.t > o.life) return; live = true; o.t += dt; o.vy -= o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; const s = o.t > o.life ? 0 : o.s * (1 - (o.t / o.life) ** 2); this.mesh.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(o.x, o.y, o.z)); }); this.mesh.visible = live; if (live) this.mesh.instanceMatrix.needsUpdate = true; }
}
