import * as THREE from 'three';
import { damp } from '../core/math';

/** Follow-the-leader chain. Unconditionally stable at any frame rate, unlike a stiff spring. */
export class Chain {
  readonly pts: THREE.Vector3[];
  live = false;
  private readonly d = new THREE.Vector3(); private readonly w = new THREE.Vector3();
  constructor(readonly count: number, readonly seg: number, private readonly curl: number) {
    this.pts = Array.from({ length: count }, () => new THREE.Vector3());
  }
  update(dt: number, root: THREE.Vector3, dir: THREE.Vector3) {
    this.d.copy(dir).normalize();
    if (!this.live || this.pts[0]!.distanceToSquared(root) > 9) {
      this.pts.forEach((p, i) => p.copy(root).addScaledVector(this.d, i * this.seg));
      this.live = true;
    }
    this.pts[0]!.copy(root);
    for (let i = 1; i < this.count; i++) {
      const p = this.pts[i]!, q = this.pts[i - 1]!, t = i / this.count;
      this.w.copy(q).addScaledVector(this.d, this.seg);
      this.w.y += this.curl * this.seg * t;
      p.lerp(this.w, damp(26 * (1 - t * 0.65), dt));
      p.sub(q); const l = p.length() || 1; p.multiplyScalar(this.seg / l).add(q);
    }
  }
}

/** Round tapered tail. */
export class Tube {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute; private readonly nor: THREE.BufferAttribute;
  private readonly R = 10;
  private readonly t = new THREE.Vector3(); private readonly u = new THREE.Vector3(); private readonly v = new THREE.Vector3();
  constructor(readonly chain: Chain, private readonly radius: (t: number) => number, mat: THREE.Material, color: (t: number) => THREE.Color, surf: [number, number, number, number]) {
    const n = chain.count, R = this.R, g = new THREE.BufferGeometry(), idx: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * R * 3), 3); this.nor = new THREE.BufferAttribute(new Float32Array(n * R * 3), 3);
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < R; k++) { const a = i * R + k, b = i * R + ((k + 1) % R); idx.push(a, b, a + R, b, b + R, a + R); }
    for (let k = 1; k < R - 1; k++) { const o = (n - 1) * R; idx.push(o, o + k, o + k + 1); }
    g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setIndex(idx);
    const col = new Float32Array(n * R * 3);
    for (let i = 0; i < n * R; i++) color(Math.floor(i / R) / (n - 1)).toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const rest = new Float32Array(n * R * 3), sf = new Float32Array(n * R * 4);
    for (let i = 0; i < n * R; i++) { const a = ((i % R) / R) * Math.PI * 2; rest.set([Math.cos(a) * 0.06, Math.floor(i / R) * chain.seg, Math.sin(a) * 0.06], i * 3); sf.set(surf, i * 4); }
    g.setAttribute('rest', new THREE.BufferAttribute(rest, 3)); g.setAttribute('_surf', new THREE.BufferAttribute(sf, 4));
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  update(dt: number, root: THREE.Vector3, dir: THREE.Vector3) {
    this.chain.update(dt, root, dir);
    const p = this.chain.pts, n = p.length;
    for (let i = 0; i < n; i++) {
      this.t.copy(p[Math.min(i + 1, n - 1)]!).sub(p[Math.max(i - 1, 0)]!).normalize();
      this.u.set(0, 1, 0.01).cross(this.t).normalize(); this.v.crossVectors(this.t, this.u);
      const r = this.radius(i / (n - 1));
      for (let k = 0; k < this.R; k++) {
        const a = (k / this.R) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), j = i * this.R + k;
        const x = this.u.x * c + this.v.x * s, y = this.u.y * c + this.v.y * s, z = this.u.z * c + this.v.z * s;
        this.pos.setXYZ(j, p[i]!.x + x * r, p[i]!.y + y * r, p[i]!.z + z * r); this.nor.setXYZ(j, x, y, z);
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

/** Flat scarf tail. */
export class Ribbon {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute; private readonly nor: THREE.BufferAttribute;
  private readonly n = new THREE.Vector3(); private readonly t = new THREE.Vector3();
  constructor(readonly chain: Chain, private readonly width: number, mat: THREE.Material, color: (t: number) => THREE.Color, surf: [number, number, number, number]) {
    const c = chain.count, g = new THREE.BufferGeometry(), idx: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(c * 6), 3); this.nor = new THREE.BufferAttribute(new Float32Array(c * 6), 3);
    for (let i = 0; i < c - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setIndex(idx);
    const rest = new Float32Array(c * 6), col = new Float32Array(c * 6), sf = new Float32Array(c * 8);
    for (let i = 0; i < c * 2; i++) { const t = Math.floor(i / 2) / (c - 1); rest.set([(i % 2) * width, t * c * chain.seg, 0], i * 3); color(t).toArray(col, i * 3); sf.set(surf, i * 4); }
    g.setAttribute('rest', new THREE.BufferAttribute(rest, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('_surf', new THREE.BufferAttribute(sf, 4));
    this.mesh = new THREE.Mesh(g, mat); this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  update(dt: number, root: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3) {
    this.chain.update(dt, root, dir);
    const p = this.chain.pts, n = p.length;
    for (let i = 0; i < n; i++) {
      const w = this.width * (0.62 + 0.38 * (i / (n - 1))) * 0.5, q = p[i]!;
      this.pos.setXYZ(i * 2, q.x + side.x * w, q.y + side.y * w, q.z + side.z * w); this.pos.setXYZ(i * 2 + 1, q.x - side.x * w, q.y - side.y * w, q.z - side.z * w);
      this.t.copy(p[Math.min(i + 1, n - 1)]!).sub(p[Math.max(i - 1, 0)]!);
      this.n.crossVectors(this.t, side).normalize(); if (this.n.y < 0) this.n.negate();
      this.nor.setXYZ(i * 2, this.n.x, this.n.y, this.n.z); this.nor.setXYZ(i * 2 + 1, this.n.x, this.n.y, this.n.z);
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}
