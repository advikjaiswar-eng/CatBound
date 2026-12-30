import * as THREE from 'three';
import { LAYER } from '../assets/craft';
import { clamp, lerp, smooth } from '../core/math';

const RINGS = 11, SIDES = 10, CAP = 2, ALL = RINGS + CAP * 2;
/** The rings of the limb, and a small dome over each end: a sleeve or a tail is not always buried in what it joins. `t` is how far along, `c` and `s` how far over the dome. */
const RING = Array.from({ length: ALL }, (_, i) => { const k = i - CAP, a = ((k < 0 ? k : Math.max(0, k - RINGS + 1)) / CAP) * Math.PI * 0.5; return { t: clamp(k / (RINGS - 1), 0, 1), c: Math.cos(a), s: Math.sin(a) }; }), DOME = 0.7;
export interface LimbLook { r0: number; r1: number; colors: (t: number, a: number) => THREE.Color; layer: (t: number) => number; bend: number; pole: THREE.Vector3; /** How much narrower it starts, 0 to 1, so the part inside the clothes stays inside. */ tuck?: number }

/** A sleeve or a leg with a real elbow: the hand is placed, the joint folds to suit, and the cloth bunches there. */
export class Limb {
  readonly mesh: THREE.Mesh; /** Where it runs and how thick it is there, for cloth that has to go round it. */ readonly line = Array.from({ length: RINGS }, () => new THREE.Vector4());
  private readonly pos: THREE.BufferAttribute; private readonly nor: THREE.BufferAttribute;
  private readonly mid = new THREE.Vector3(); private readonly d = new THREE.Vector3(); private readonly t = new THREE.Vector3(); private readonly u = new THREE.Vector3(); private readonly v = new THREE.Vector3(); private readonly p = new THREE.Vector3();

  constructor(private readonly look: LimbLook, mat: THREE.Material) {
    const n = ALL * SIDES, g = new THREE.BufferGeometry(), idx: number[] = [], rest = new Float32Array(n * 3), col = new Float32Array(n * 3), surf = new Float32Array(n * 4);
    for (let i = 0; i < ALL; i++) for (let k = 0; k < SIDES; k++) {
      const j = i * SIDES + k, a = (k / SIDES) * Math.PI * 2, { t, c, s } = RING[i]!, layer = look.layer(t);
      rest.set([Math.cos(a) * look.r0 * c, t * 0.42 + s * look.r0 * DOME, Math.sin(a) * look.r0 * c], j * 3); look.colors(t, a).toArray(col, j * 3); surf.set([layer / 16, 0.95, 0, layer === LAYER.fur ? 0.8 : 0.9], j * 4);
      if (i < ALL - 1) { const b = i * SIDES + ((k + 1) % SIDES); idx.push(j, b, j + SIDES, b, b + SIDES, j + SIDES); }
    }
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setIndex(idx);
    g.setAttribute('rest', new THREE.BufferAttribute(rest, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('_surf', new THREE.BufferAttribute(surf, 4));
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
  }

  update(from: THREE.Vector3, to: THREE.Vector3) {
    const len = this.d.copy(to).sub(from).length(), slack = Math.max(0, 1 - len / this.look.bend);
    // The less the limb is stretched, the more the joint folds.
    this.mid.copy(from).add(to).multiplyScalar(0.5).addScaledVector(this.look.pole, Math.sqrt(slack) * this.look.bend * 0.55 + 0.012);
    for (let i = 0; i < ALL; i++) {
      const { t, c: flat, s: over } = RING[i]!, s = 1 - t;
      this.p.set(0, 0, 0).addScaledVector(from, s * s).addScaledVector(this.mid, 2 * s * t).addScaledVector(to, t * t);
      this.t.set(0, 0, 0).addScaledVector(from, -s).addScaledVector(this.mid, s - t).addScaledVector(to, t).normalize();
      this.u.set(1, 0, 0.02).addScaledVector(this.t, -this.t.x).normalize(); this.v.crossVectors(this.t, this.u);
      const r = lerp(this.look.r0, this.look.r1, t) * (1 + 0.16 * slack * smooth(0.35, 0, Math.abs(t - 0.5)) + (this.look.layer(t) === LAYER.linen ? 0.05 * Math.sin(t * 26) : 0)) * (1 - (this.look.tuck ?? 0) * (1 - smooth(0, 0.5, t)));
      if (!over) this.line[i - CAP]!.set(this.p.x, this.p.y, this.p.z, r); const w = r * flat; this.p.addScaledVector(this.t, over * r * DOME);
      for (let k = 0; k < SIDES; k++) {
        const a = (k / SIDES) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), j = i * SIDES + k, x = this.u.x * c + this.v.x * q, y = this.u.y * c + this.v.y * q, z = this.u.z * c + this.v.z * q;
        this.pos.setXYZ(j, this.p.x + x * w, this.p.y + y * w, this.p.z + z * w); this.nor.setXYZ(j, x * flat + this.t.x * over, y * flat + this.t.y * over, z * flat + this.t.z * over);
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}
