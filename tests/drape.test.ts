import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Drape, finer } from '../src/player/drape';

const radius = (d: number) => 0.25 + d * 0.25, drop = 0.6, clear = 0.01;
const skirt = () => { const pts = Array.from({ length: 13 }, (_, i) => new THREE.Vector2(radius((i / 12) * drop), (-i / 12) * drop)), g = new THREE.LatheGeometry(pts, 48); g.deleteAttribute('uv'); return new Drape({ top: 0, drop, radius, wide: 1, deep: 1, clear, give: 2 }, g); };
/** A leg from the hip to a knee this far forward and on down to a foot. */
const leg = (knee: number) => Array.from({ length: 13 }, (_, i) => { const t = i / 12; return new THREE.Vector4(0.1, -0.12 - t * 0.6, Math.sin(Math.PI * t) * knee, 0.1); });
/** How far out the cloth is, straight out through this point. */
const reach = (d: Drape, x: number, y: number, z: number) => {
  const mesh = new THREE.Mesh(d.cloth[0]!, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); d.cloth[0]!.computeBoundingSphere();
  const hit = new THREE.Raycaster(new THREE.Vector3(0, y, 0), new THREE.Vector3(x, 0, z).normalize()).intersectObject(mesh); return hit.length ? hit[hit.length - 1]!.distance : NaN;
};

describe('a skirt over legs', () => {
  it('is exactly as it was made while nothing touches it, before and after a leg has', () => {
    const d = skirt(), pos = d.cloth[0]!.getAttribute('position'), made = Array.from(pos.array), still = leg(0), I = new THREE.Matrix4();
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
    const d = skirt(); d.update(new THREE.Matrix4(), leg(0.4)); const g = d.cloth[0]!, kept = Array.from(g.getAttribute('normal').array); g.computeVertexNormals(); const real = g.getAttribute('normal'); let worst = 1, sum = 0, n = 0;
    // The seam and the two edges have no neighbours to average with, so they are left out.
    for (let i = 13; i < real.count - 13; i++) { if (i % 13 === 0 || i % 13 === 12) continue; const dot = real.getX(i) * kept[i * 3]! + real.getY(i) * kept[i * 3 + 1]! + real.getZ(i) * kept[i * 3 + 2]!; worst = Math.min(worst, dot); sum += dot; n++; }
    expect(sum / n).toBeGreaterThan(0.99); expect(worst).toBeGreaterThan(0.8);
  });
  it('moves what is worn over it only when it has to', () => {
    const layer = (r: number) => { const g = new THREE.LatheGeometry(Array.from({ length: 13 }, (_, i) => new THREE.Vector2(radius((i / 12) * drop) + r, (-i / 12) * drop)), 48); g.deleteAttribute('uv'); return g; }, snug = layer(0.05), loose = layer(0.6);
    const d = new Drape({ top: 0, drop, radius, wide: 1, deep: 1, clear, give: 2 }, layer(0), snug, loose), [skin, near, far] = d.cloth as [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]; d.update(new THREE.Matrix4(), leg(0.4));
    const at = (g: THREE.BufferGeometry, i: number) => Math.hypot(g.getAttribute('position').getX(i), g.getAttribute('position').getZ(i)); let moved = 0;
    for (let i = 0; i < skin.getAttribute('position').count; i++) { expect(at(near, i)).toBeGreaterThan(at(skin, i)); if (at(near, i) > at(snug, i) + 0.01) moved++; }
    expect(moved).toBeGreaterThan(20); expect(Array.from(far.getAttribute('position').array)).toEqual(Array.from(loose.getAttribute('position').array));
  });
  it('lets go when told to', () => {
    const d = skirt(), pos = d.cloth[0]!.getAttribute('position'), made = Array.from(pos.array), I = new THREE.Matrix4(); d.update(I, leg(0.4)); d.update(I, leg(0.4), 0); expect(Array.from(pos.array)).toEqual(made);
  });
  it('cuts cloth finer without a gap or a change of shape', () => {
    const g = new THREE.CylinderGeometry(0.3, 0.3, 0.6, 12, 1, true); g.translate(0, -0.3, 0); const f = finer(g, 0.1, 0.05), p = f.getAttribute('position'), key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((q) => Math.round(q * 1e4)).join(), edges = new Map<string, number>(); let area = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); area += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2; for (const [q, r] of [[0, 1], [1, 2], [2, 0]] as const) { const e = [key(i + q), key(i + r)].sort().join('|'); edges.set(e, (edges.get(e) ?? 0) + 1); } expect(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))).toBeLessThanOrEqual(0.05); }
    expect(area).toBeCloseTo(12 * 2 * 0.3 * Math.sin(Math.PI / 12) * 0.6, 4);
    // Every edge is shared by two triangles, but for the open rims at the top and the bottom.
    for (const [e, n] of edges) { const ys = e.split('|').map((q) => Number(q.split(',')[1])); if (ys[0] === ys[1] && (ys[0] === 0 || ys[0] === -6000 || Object.is(ys[0], -0))) continue; expect(n).toBe(2); }
  });
  it('gives only so far', () => {
    const g = new THREE.LatheGeometry([new THREE.Vector2(0.25, 0), new THREE.Vector2(0.4, -0.6)], 48), d = new Drape({ top: 0, drop, radius, wide: 1, deep: 1, clear, give: 0.1 }, g); d.update(new THREE.Matrix4(), leg(0.9));
    expect(reach(d, 0.1, -0.5, 0.6)).toBeLessThan(radius(0.5) + 0.1);
  });
  it('follows the skirt when it swings', () => {
    const d = skirt(), m = new THREE.Matrix4().makeRotationX(0.3), l = leg(0.4), v = new THREE.Vector3(); d.update(m, l);
    for (const b of l) { v.set(b.x, b.y, b.z).applyMatrix4(m); if (v.y < -0.12 && v.y > -drop + 0.01) expect(reach(d, v.x, v.y, v.z)).toBeGreaterThan(Math.hypot(v.x, v.z) + b.w * 0.9); }
  });
});
