import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, type ToonOptions } from './materials';

type Vec = [number, number, number];
interface Place { p?: Vec; r?: Vec; s?: Vec | number }

/** Collects coloured primitives and merges them into one mesh, so a whole body part is one draw call. */
export class Shape {
  private readonly list: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: number, { p = [0, 0, 0], r = [0, 0, 0], s = 1 }: Place = {}): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const sc: Vec = typeof s === 'number' ? [s, s, s] : s;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...sc)));
    g.deleteAttribute('uv');
    if (sc[0] * sc[1] * sc[2] < 0) {
      // Mirrored parts need their winding flipped back or they render inside out.
      for (const name of ['position', 'normal']) {
        const q = g.getAttribute(name), v = new THREE.Vector3(), w = new THREE.Vector3();
        for (let i = 0; i < q.count; i += 3) { v.fromBufferAttribute(q, i + 1); w.fromBufferAttribute(q, i + 2); q.setXYZ(i + 1, w.x, w.y, w.z); q.setXYZ(i + 2, v.x, v.y, v.z); }
      }
    }
    const n = g.getAttribute('position').count, c = new THREE.Color(color), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.list.push(g);
    return this;
  }
  ball(color: number, r: number, at: Place = {}, seg = 16) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))), color, at); }
  cone(color: number, r: number, h: number, at: Place = {}, seg = 12) { return this.add(new THREE.ConeGeometry(r, h, seg), color, at); }
  tube(color: number, r0: number, r1: number, h: number, at: Place = {}, seg = 14) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), color, at); }
  box(color: number, x: number, y: number, z: number, at: Place = {}) { return this.add(new THREE.BoxGeometry(x, y, z), color, at); }
  ring(color: number, r: number, t: number, at: Place = {}, arc = Math.PI * 2, seg = 24) { return this.add(new THREE.TorusGeometry(r, t, 6, seg, arc), color, at); }

  geometry() { return mergeGeometries(this.list)!; }
  mesh(name: string, opts: ToonOptions = {}) {
    const m = new THREE.Mesh(this.geometry(), toon({ vertexColors: true, ...opts }));
    m.name = name;
    return m;
  }
}

export function group(name: string, ...children: THREE.Object3D[]) {
  const g = new THREE.Group();
  g.name = name;
  if (children.length) g.add(...children);
  return g;
}
export const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); return o; };
