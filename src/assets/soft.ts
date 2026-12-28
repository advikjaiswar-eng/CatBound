import * as THREE from 'three';

let disc: THREE.Texture | null = null;
/** Soft round shade for contact shadows. */
export function softDisc(): THREE.Texture {
  if (disc) return disc;
  const S = 64, d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { const r = Math.hypot((i % S) - 31.5, Math.floor(i / S) - 31.5) / 31.5, k = Math.max(0, 1 - r); d.set([255, 255, 255, 255 * k * k * (3 - 2 * k)], i * 4); }
  disc = new THREE.DataTexture(d, S, S); disc.magFilter = disc.minFilter = THREE.LinearFilter; disc.needsUpdate = true;
  return disc;
}
