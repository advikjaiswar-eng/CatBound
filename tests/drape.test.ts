import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Drape } from '../src/duel/drape';

const radius = (d: number) => 0.25 + d * 0.25, drop = 0.6, clear = 0.01;
const skirt = () => { const pts = Array.from({ length: 13 }, (_, i) => new THREE.Vector2(radius((i / 12) * drop), (-i / 12) * drop)), g = new THREE.LatheGeometry(pts, 48); g.deleteAttribute('uv'); return new Drape(g, { top: 0, drop, radius, wide: 1, deep: 1, clear, give: 2 }); };
/** A leg from the hip to a knee this far forward and on down to a foot. */
const leg = (knee: number) => Array.from({ length: 13 }, (_, i) => { const t = i / 12; return new THREE.Vector4(0.1, -0.12 - t * 0.6, Math.sin(Math.PI * t) * knee, 0.1); });
/** How far out the cloth is, straight out through this point. */
const reach = (d: Drape, x: number, y: number, z: number) => {
  const mesh = new THREE.Mesh(d.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); d.geometry.computeBoundingSphere();
  const hit = new THREE.Raycaster(new THREE.Vector3(0, y, 0), new THREE.Vector3(x, 0, z).normalize()).intersectObject(mesh); return hit.length ? hit[hit.length - 1]!.distance : NaN;
};

describe('a skirt over legs', () => {
  it('is exactly as it was made while nothing touches it, before and after a leg has', () => {
    const d = skirt(), pos = d.geometry.getAttribute('position'), made = Array.from(pos.array), still = leg(0), I = new THREE.Matrix4();
    d.update(I, still); expect(Array.from(pos.array)).toEqual(made);
    d.update(I, leg(0.35)); expect(Array.from(pos.array)).not.toEqual(made);
    d.update(I, still); expect(Array.from(pos.array)).toEqual(made);
  });
  it('keeps a lifted knee inside, on every side of the leg', () => {
    const d = skirt(), l = leg(0.4); d.update(new THREE.Matrix4(), l); let seen = 0;
    for (const b of l) for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, x = b.x + Math.cos(a) * b.w, z = b.z + Math.sin(a) * b.w; if (b.y < -drop + 0.01) continue; seen++; expect(reach(d, x, b.y, z)).toBeGreaterThan(Math.hypot(x, z)); }
    expect(seen).toBeGreaterThan(200);
  });
  it('hangs straight down below the knee, and stays put behind him', () => {
    const d = skirt(); d.update(new THREE.Matrix4(), leg(0.4)); const at = (y: number, z: number) => reach(d, 0.1 * Math.sign(z), y, z);
    expect(at(-0.58, 0.4)).toBeGreaterThan(at(-0.42, 0.4) - 0.005); expect(at(-0.4, -0.4)).toBeCloseTo(radius(0.4), 2);
  });
  it('turns its faces with the cloth', () => {
    const d = skirt(); d.update(new THREE.Matrix4(), leg(0.4)); const g = d.geometry, kept = Array.from(g.getAttribute('normal').array); g.computeVertexNormals(); const real = g.getAttribute('normal'); let worst = 1, sum = 0, n = 0;
    // The seam and the two edges have no neighbours to average with, so they are left out.
    for (let i = 13; i < real.count - 13; i++) { if (i % 13 === 0 || i % 13 === 12) continue; const dot = real.getX(i) * kept[i * 3]! + real.getY(i) * kept[i * 3 + 1]! + real.getZ(i) * kept[i * 3 + 2]!; worst = Math.min(worst, dot); sum += dot; n++; }
    expect(sum / n).toBeGreaterThan(0.99); expect(worst).toBeGreaterThan(0.8);
  });
  it('gives only so far', () => {
    const g = new THREE.LatheGeometry([new THREE.Vector2(0.25, 0), new THREE.Vector2(0.4, -0.6)], 48), d = new Drape(g, { top: 0, drop, radius, wide: 1, deep: 1, clear, give: 0.1 }); d.update(new THREE.Matrix4(), leg(0.9));
    expect(reach(d, 0.1, -0.5, 0.6)).toBeLessThan(radius(0.5) + 0.1);
  });
  it('follows the skirt when it swings', () => {
    const d = skirt(), m = new THREE.Matrix4().makeRotationX(0.3), l = leg(0.4), v = new THREE.Vector3(); d.update(m, l);
    for (const b of l) { v.set(b.x, b.y, b.z).applyMatrix4(m); if (v.y < -0.12 && v.y > -drop + 0.01) expect(reach(d, v.x, v.y, v.z)).toBeGreaterThan(Math.hypot(v.x, v.z) + b.w * 0.9); }
  });
});
