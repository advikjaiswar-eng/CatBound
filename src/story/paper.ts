import * as THREE from 'three';

export const flat = (pts: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return g; };
export const paperBoat = () => {
  // Pointed at both ends, open along the top, with the peak of the sheet standing up in the middle.
  const L = 0.27, W = 0.085, H = 0.1, p: number[] = [], tri = (...q: number[][]) => { for (const v of q) p.push(...v); };
  for (const s of [-1, 1]) { const a = [0, 0, -L * 0.45], b = [0, 0, L * 0.45], c = [0, H * 1.35, L], d = [0, H * 1.35, -L], m = [s * W, H * 0.92, 0]; if (s > 0) { tri(a, m, b); tri(b, m, c); tri(d, m, a); } else { tri(a, b, m); tri(b, c, m); tri(d, a, m); } }
  tri([0, 0.03, -L * 0.52], [0, 0.03, L * 0.52], [0, H * 2.35, 0]); return flat(p);
};
