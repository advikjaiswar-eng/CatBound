import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';

/** His coat, on somebody a third of his size: the collar stands up past Wick's ears, the front is drawn together, and the rest lies on the stone behind. */
export function mantle() {
  const A = 56, H = 26, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), dark = new THREE.Color(0x141b1c), lit = new THREE.Color(0x3b483d), edge = new THREE.Color(0x57593f);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= A; i++) {
    const u = (i / A) * 2 - 1, v = j / H, th = u * lerp(2.62, 2.86, smooth(0.05, 0.4, v)), back = 0.5 + 0.5 * Math.cos(th), collar = 1 - smooth(0.0, 0.16, v), fold = Math.sin(th * 7 + Math.sin(th * 3) * 0.8) * 0.6 + Math.sin(th * 13 + 1) * 0.4;
    // Down from the collar over the shoulders, straight, and out over the floor at the back.
    let y = lerp(lerp(0.74, 0.9, back), 0.02, v * 0.86 + 0.14 * v * v), r = lerp(0.21, 0.40, smooth(0.03, 0.42, v) ** 0.8) + 0.06 * smooth(0.3, 1, v) + 0.03 * collar + 0.36 * back ** 2 * smooth(0.72, 1, v); if (v > 0.9) y = lerp(y, 0.016, smooth(0.9, 0.97, v)); y += v < 0.9 ? 0.035 * Math.sin(th + 0.6) * smooth(0.1, 0.6, v) : 0; r += fold * 0.062 * smooth(0.12, 0.7, v) * (1 + back * smooth(0.7, 1, v));
    const x = Math.sin(th) * r * 1.05, z = -Math.cos(th) * r * 0.96 - 0.02; pos.push(x, y + 0.012 * fold * smooth(0.85, 1, v), z); c.copy(dark).lerp(lit, clamp(0.45 + 0.42 * fold + 0.25 * collar, 0, 1)); if (Math.abs(u) > 0.965 || v > 0.975 || v < 0.03) c.lerp(edge, 0.55); if (Math.abs(u - 0.32) < 0.1 && Math.abs(v - 0.52) < 0.09) c.copy(edge); c.toArray(col, col.length);
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.userData.rest = Float32Array.from(pos);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.name = 'mantle'; return m;
}
